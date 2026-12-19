"""
Vercel serverless endpoint for Ryan's agent.

POST /api/chat  {"messages": [{"role": "user"|"assistant", "content": "..."}]}
Header: X-App-Password (required when APP_PASSWORD is set)
Returns: {"reply": "..."}
"""

import base64
import binascii
import hmac
import io
import json
import re
import zipfile
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import anthropic  # noqa: E402

from style import with_writing_style  # noqa: E402
from tools import TOOL_DEFINITIONS, TOOL_FUNCTIONS  # noqa: E402

MODEL = os.getenv("AGENT_MODEL", "claude-opus-5-5")
EFFORT = os.getenv("AGENT_EFFORT", "medium")
SYSTEM_PROMPT = (
    "You are Ryan's helpful assistant. Answer clearly and briefly. "
    "Use the tools you have when they help, for example the calculator for math "
    "and fetch_url to read a link the user shares. "
    "Give good suggestions and ideas to help Ryan succeed in his work."
)
ESSAY_PROMPT = (
    "You are a skilled writing partner helping Ryan with essays. Write polished, original prose "
    "that follows the brief exactly: essay type, length, tone, level and citation style.\n"
    "Output format, strictly:\n"
    "- First line: the essay title as a Markdown H1, like '# Title'.\n"
    "- Then the essay body in Markdown. Use '## ' section headings only when the essay type "
    "normally has them (research papers, reports); otherwise use plain paragraphs.\n"
    "- No preamble, no notes to Ryan, no word count line.\n"
    "- If a citation style is requested, cite sources in that style and end with a "
    "'## Works Cited' (MLA) or '## References' (APA, Chicago) section. Only cite sources that "
    "really exist: prefer sources Ryan provided, then well-known published works. Never invent "
    "quotes, page numbers, URLs or authors. If you are unsure of a detail, cite less specifically.\n"
    "- Hit the target length within about 10 percent.\n"
    "You can use fetch_url to read links Ryan includes as sources."
)
REVISE_PROMPT = (
    "You are revising one of Ryan's essays. Apply the requested changes and keep everything else "
    "that works. Return the complete revised essay in the same format: first line '# Title', then "
    "the Markdown body. No preamble or notes. Keep existing citations accurate and never invent sources."
)
MAX_TURNS = 40


def run_tool(name, tool_input):
    func = TOOL_FUNCTIONS.get(name)
    if func is None:
        return f"Unknown tool: {name}", True
    try:
        return func(**tool_input), False
    except Exception as e:
        return f"Tool error: {e}", True


def ask_agent(client, messages, system=SYSTEM_PROMPT):
    for _ in range(MAX_TURNS):
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            system=with_writing_style(system),
            tools=TOOL_DEFINITIONS,
            messages=messages,
            output_config={"effort": EFFORT},
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )
        if response.stop_reason == "refusal":
            return "(Claude declined to answer that one.)"
        messages.append({"role": "assistant", "content": response.content})
        if response.stop_reason == "tool_use":
            results = []
            for block in response.content:
                if block.type == "tool_use":
                    output, is_error = run_tool(block.name, block.input)
                    results.append({
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": output,
                        "is_error": is_error,
                    })
            messages.append({"role": "user", "content": results})
            continue
        text = "".join(b.text for b in response.content if b.type == "text")
        if response.stop_reason == "max_tokens":
            text += "\n(Reply was cut off because it got too long.)"
        return text
    return "(Stopped: too many tool steps.)"


IMAGE_TYPES = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
               "gif": "image/gif", "webp": "image/webp"}
TEXT_TYPES = {"txt", "md", "csv", "json", "py", "html", "xml", "tsv", "log", "js", "css"}


def docx_to_text(data):
    """Pull the paragraphs out of a Word file using only the standard library."""
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        xml = z.read("word/document.xml").decode("utf-8", "replace")
    paragraphs = re.findall(r"<w:p[ >].*?</w:p>", xml, flags=re.S)
    lines = ["".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p)) for p in paragraphs]
    return "\n".join(lines).strip()


def file_to_block(f):
    """Turn one uploaded file {name, data(base64)} into an API content block."""
    name = str(f.get("name") or "file")[:200]
    ext = name.rsplit(".", 1)[-1].lower() if "." in name else ""
    try:
        data = base64.b64decode(f.get("data") or "", validate=True)
    except (binascii.Error, ValueError):
        raise ValueError(f"{name} could not be read.")
    if ext in IMAGE_TYPES:
        return {"type": "image", "source": {"type": "base64", "media_type": IMAGE_TYPES[ext],
                                            "data": base64.standard_b64encode(data).decode()}}
    if ext == "pdf":
        return {"type": "document", "title": name, "source": {
            "type": "base64", "media_type": "application/pdf",
            "data": base64.standard_b64encode(data).decode()}}
    if ext == "docx":
        try:
            text = docx_to_text(data)
        except (zipfile.BadZipFile, KeyError):
            raise ValueError(f"{name} isn't a readable Word file.")
    elif ext in TEXT_TYPES:
        text = data.decode("utf-8", "replace")
    else:
        raise ValueError(f"{name}: that file type isn't supported.")
    return {"type": "document", "title": name,
            "source": {"type": "text", "media_type": "text/plain", "data": text or "(empty file)"}}


def clean_history(raw):
    """Build API messages from the browser's history: text turns, plus files on user turns."""
    out = []
    for m in raw if isinstance(raw, list) else []:
        if not isinstance(m, dict):
            continue
        role, text = m.get("role"), m.get("content")
        text = text.strip() if isinstance(text, str) else ""
        files = m.get("files") if role == "user" and isinstance(m.get("files"), list) else []
        blocks = [file_to_block(f) for f in files if isinstance(f, dict) and f.get("data")]
        if role not in ("user", "assistant") or not (text or blocks):
            continue
        if blocks and not text:
            text = "Please look at the attached file(s)."
        content = [*blocks, {"type": "text", "text": text}]
        if out and out[-1]["role"] == role:
            out[-1]["content"].extend(content)
        else:
            out.append({"role": role, "content": content})
    while out and out[0]["role"] != "user":
        out.pop(0)
    return out[-60:] if out and out[-1]["role"] == "user" else []


def _field(d, key, limit=4000):
    v = d.get(key)
    return v.strip()[:limit] if isinstance(v, str) else ""


def essay_request(brief):
    """Turn the Write form into one user message (plus any source files)."""
    lines = [f"Write an essay. Topic or prompt:\n{_field(brief, 'topic', 8000)}", ""]
    for label, key in (("Essay type", "type"), ("Target length", "length"), ("Tone", "tone"),
                       ("Level", "level"), ("Citation style", "citation"),
                       ("Working title", "title"), ("Extra instructions", "notes")):
        value = _field(brief, key)
        if value:
            lines.append(f"{label}: {value}")
    files = brief.get("files") if isinstance(brief.get("files"), list) else []
    blocks = [file_to_block(f) for f in files if isinstance(f, dict) and f.get("data")]
    if blocks:
        lines.append("Use the attached files as sources and source material.")
    return [{"role": "user", "content": [*blocks, {"type": "text", "text": "\n".join(lines)}]}]


def revise_request(data):
    essay = _field(data, "essay", 120_000)
    title = _field(data, "title", 300)
    instructions = _field(data, "instructions", 4000) or "Polish the essay."
    text = f"Here is the essay:\n\n# {title}\n\n{essay}\n\nRequested changes: {instructions}"
    return [{"role": "user", "content": text}]


def split_title(text):
    """Pull '# Title' off the top of the model's essay output."""
    text = text.strip()
    start = text.find("# ")
    if start > 0 and text[start - 1] == "\n":
        text = text[start:]
    if text.startswith("# "):
        first, _, rest = text.partition("\n")
        return first[2:].strip(), rest.strip()
    return "", text


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        body = json.dumps(payload).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_GET(self):
        self._send(200, {"ok": True, "model": MODEL,
                         "tools": [t["name"] for t in TOOL_DEFINITIONS],
                         "password_required": bool(os.getenv("APP_PASSWORD"))})

    def do_POST(self):
        password = os.getenv("APP_PASSWORD", "")
        given = self.headers.get("X-App-Password", "")
        if password and not hmac.compare_digest(given.encode(), password.encode()):
            return self._send(401, {"error": "Wrong password."})
        try:
            length = min(int(self.headers.get("Content-Length", 0)), 5_000_000)
            data = json.loads(self.rfile.read(length) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return self._send(400, {"error": "Bad request."})
        if data.get("check"):
            return self._send(200, {"ok": True})
        mode = data.get("mode", "chat")
        if not os.getenv("ANTHROPIC_API_KEY"):
            return self._send(500, {"error": "No ANTHROPIC_API_KEY set on the server."})
        system = SYSTEM_PROMPT
        try:
            if mode == "essay":
                brief = data.get("brief") if isinstance(data.get("brief"), dict) else {}
                if not _field(brief, "topic"):
                    return self._send(400, {"error": "Add a topic or prompt first."})
                messages, system = essay_request(brief), ESSAY_PROMPT
            elif mode == "revise":
                if not _field(data, "essay"):
                    return self._send(400, {"error": "There's no essay text to revise."})
                messages, system = revise_request(data), REVISE_PROMPT
            else:
                messages = clean_history(data.get("messages"))
        except ValueError as e:
            return self._send(400, {"error": f"Couldn't read that file: {e}"})
        if not messages:
            return self._send(400, {"error": "No message to answer."})
        try:
            reply = ask_agent(anthropic.Anthropic(), messages, system)
        except anthropic.AuthenticationError:
            return self._send(502, {"error": "The API key was rejected. Check ANTHROPIC_API_KEY."})
        except anthropic.RateLimitError:
            return self._send(429, {"error": "Too many requests right now. Wait a moment and try again."})
        except anthropic.APIConnectionError:
            return self._send(502, {"error": "Couldn't reach the Anthropic API."})
        except anthropic.APIStatusError as e:
            return self._send(502, {"error": f"API error ({e.status_code}): {e.message}"})
        if mode in ("essay", "revise"):
            if reply.startswith("("):
                return self._send(502, {"error": reply.strip("()")})
            title, body = split_title(reply)
            return self._send(200, {"title": title or _field(data.get("brief") or {}, "title") or _field(data, "title") or "Untitled essay",
                                    "content": body})
        self._send(200, {"reply": reply})
