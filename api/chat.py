"""
Vercel serverless endpoint for Ryan's agent.

POST /api/chat  {"messages": [{"role": "user"|"assistant", "content": "..."}]}
Header: X-App-Password (required when APP_PASSWORD is set)
Returns: {"reply": "..."}
"""

import hmac
import json
import os
import sys
from http.server import BaseHTTPRequestHandler

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

import anthropic  # noqa: E402

from tools import TOOL_DEFINITIONS, TOOL_FUNCTIONS  # noqa: E402

MODEL = os.getenv("AGENT_MODEL", "claude-opus-5-5")
EFFORT = os.getenv("AGENT_EFFORT", "medium")
SYSTEM_PROMPT = (
    "You are Ryan's helpful assistant. Answer clearly and briefly. "
    "Use the tools you have when they help, for example the calculator for math. "
    "Give good suggestions and ideas to help Ryan succeed in his work."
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


def ask_agent(client, messages):
    for _ in range(MAX_TURNS):
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            system=SYSTEM_PROMPT,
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


def clean_history(raw):
    """Accept only plain text turns from the browser, alternating, ending on user."""
    out = []
    for m in raw if isinstance(raw, list) else []:
        role, content = m.get("role"), m.get("content")
        if role in ("user", "assistant") and isinstance(content, str) and content.strip():
            if out and out[-1]["role"] == role:
                out[-1]["content"] += "\n\n" + content
            else:
                out.append({"role": role, "content": content})
    while out and out[0]["role"] != "user":
        out.pop(0)
    return out[-60:] if out and out[-1]["role"] == "user" else []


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
                         "password_required": bool(os.getenv("APP_PASSWORD"))})

    def do_POST(self):
        password = os.getenv("APP_PASSWORD", "")
        given = self.headers.get("X-App-Password", "")
        if password and not hmac.compare_digest(given.encode(), password.encode()):
            return self._send(401, {"error": "Wrong password."})
        try:
            length = min(int(self.headers.get("Content-Length", 0)), 1_000_000)
            data = json.loads(self.rfile.read(length) or b"{}")
        except (ValueError, json.JSONDecodeError):
            return self._send(400, {"error": "Bad request."})
        if data.get("check"):
            return self._send(200, {"ok": True})
        if not os.getenv("ANTHROPIC_API_KEY"):
            return self._send(500, {"error": "No ANTHROPIC_API_KEY set on the server."})
        messages = clean_history(data.get("messages"))
        if not messages:
            return self._send(400, {"error": "No message to answer."})
        try:
            reply = ask_agent(anthropic.Anthropic(), messages)
        except anthropic.AuthenticationError:
            return self._send(502, {"error": "The API key was rejected. Check ANTHROPIC_API_KEY."})
        except anthropic.RateLimitError:
            return self._send(429, {"error": "Too many requests right now. Wait a moment and try again."})
        except anthropic.APIConnectionError:
            return self._send(502, {"error": "Couldn't reach the Anthropic API."})
        except anthropic.APIStatusError as e:
            return self._send(502, {"error": f"API error ({e.status_code}): {e.message}"})
        self._send(200, {"reply": reply})
