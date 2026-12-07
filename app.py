"""
Web chat UI for Ryan's agent.

Run locally:   .venv/bin/streamlit run app.py
"""

import base64
import io
import os
import re
import zipfile

import anthropic
import streamlit as st

# Streamlit Cloud stores secrets in st.secrets; copy them into the environment
# so agent.py and the Anthropic client can read them like they read .env.
try:
    for key in ("ANTHROPIC_API_KEY", "AGENT_MODEL", "AGENT_EFFORT", "APP_PASSWORD"):
        if key in st.secrets and not os.getenv(key):
            os.environ[key] = str(st.secrets[key])
except FileNotFoundError:
    pass  # no secrets.toml; fine when running locally with .env

from agent import MODEL, ask_agent  # noqa: E402  (import after env is set)

st.set_page_config(page_title="Ryan's Agent", page_icon="💬")
st.title("Ryan's Agent")


# ---------- Password gate (keeps strangers from spending your API credits) ----------
password = os.getenv("APP_PASSWORD")
if password and not st.session_state.get("authed"):
    entered = st.text_input("Password", type="password")
    if entered == password:
        st.session_state.authed = True
        st.rerun()
    elif entered:
        st.error("Wrong password.")
    st.stop()


if not os.getenv("ANTHROPIC_API_KEY"):
    st.error("No ANTHROPIC_API_KEY found. Add it to .env (local) or the app's Secrets (cloud).")
    st.stop()


@st.cache_resource
def get_client() -> anthropic.Anthropic:
    return anthropic.Anthropic()


# ---------- Turning uploaded files into something Claude can read ----------
IMAGE_TYPES = {"png": "image/png", "jpg": "image/jpeg", "jpeg": "image/jpeg",
               "gif": "image/gif", "webp": "image/webp"}
TEXT_TYPES = ["txt", "md", "csv", "json", "py", "html", "xml", "tsv", "log", "js", "css"]
ALLOWED_TYPES = list(IMAGE_TYPES) + ["pdf", "docx"] + TEXT_TYPES
MAX_FILE_MB = 20


def docx_to_text(data: bytes) -> str:
    """Pull the paragraphs out of a Word file using only the standard library."""
    with zipfile.ZipFile(io.BytesIO(data)) as z:
        xml = z.read("word/document.xml").decode("utf-8", "replace")
    paragraphs = re.findall(r"<w:p[ >].*?</w:p>", xml, flags=re.S)
    lines = ["".join(re.findall(r"<w:t[^>]*>([^<]*)</w:t>", p)) for p in paragraphs]
    return "\n".join(lines).strip()


def file_to_block(f) -> dict:
    """Convert one uploaded file into an API content block."""
    data = f.getvalue()
    if len(data) > MAX_FILE_MB * 1024 * 1024:
        raise ValueError(f"{f.name} is larger than {MAX_FILE_MB} MB.")
    ext = f.name.rsplit(".", 1)[-1].lower()

    if ext in IMAGE_TYPES:
        return {"type": "image", "source": {
            "type": "base64", "media_type": IMAGE_TYPES[ext],
            "data": base64.standard_b64encode(data).decode()}}
    if ext == "pdf":
        return {"type": "document", "title": f.name, "source": {
            "type": "base64", "media_type": "application/pdf",
            "data": base64.standard_b64encode(data).decode()}}
    if ext == "docx":
        text = docx_to_text(data)
    else:
        text = data.decode("utf-8", "replace")
    return {"type": "document", "title": f.name,
            "source": {"type": "text", "media_type": "text/plain", "data": text or "(empty file)"}}


# messages = full API history (includes files and tool calls); chat = what we display
st.session_state.setdefault("messages", [])
st.session_state.setdefault("chat", [])

with st.sidebar:
    st.caption(f"Model: {MODEL}")
    st.caption("Attach files with the 📎 in the message box: PDF, Word (.docx), images, or text files.")
    st.caption("Paste a link (e.g. a public LinkedIn profile or post) and the agent can read it.")
    if st.button("New chat"):
        st.session_state.messages = []
        st.session_state.chat = []
        st.rerun()

for role, text, files in st.session_state.chat:
    with st.chat_message(role):
        if files:
            st.caption("📎 " + ", ".join(files))
        st.markdown(text)

submission = st.chat_input(
    "Message Ryan's agent, paste a link, or attach files...",
    accept_file="multiple",
    file_type=ALLOWED_TYPES,
)

if submission:
    prompt = (submission.text or "").strip()
    uploads = list(submission.files or [])
    names = [f.name for f in uploads]

    try:
        blocks = [file_to_block(f) for f in uploads]
    except Exception as e:  # unreadable or too-large file
        st.error(f"Couldn't read that file: {e}")
        st.stop()

    if not prompt:
        prompt = "Please look at the attached file(s)." if uploads else ""
    if not prompt:
        st.stop()

    with st.chat_message("user"):
        if names:
            st.caption("📎 " + ", ".join(names))
        st.markdown(prompt)

    messages = st.session_state.messages
    start = len(messages)
    content = blocks + [{"type": "text", "text": prompt}] if blocks else prompt
    messages.append({"role": "user", "content": content})

    with st.chat_message("assistant"):
        with st.spinner("Thinking..."):
            try:
                reply = ask_agent(get_client(), messages)
                ok = True
            except anthropic.AuthenticationError:
                reply, ok = "The API key was rejected. Check ANTHROPIC_API_KEY.", False
            except anthropic.RateLimitError:
                reply, ok = "Too many requests right now. Wait a moment and try again.", False
            except anthropic.APIConnectionError:
                reply, ok = "Couldn't reach the API. Check the internet connection.", False
            except anthropic.APIStatusError as e:
                reply, ok = f"API error ({e.status_code}): {e.message}", False
        st.markdown(reply)

    if ok:
        st.session_state.chat.append(("user", prompt, names))
        st.session_state.chat.append(("assistant", reply, []))
    else:
        # Roll back to before this turn so the history stays valid.
        del messages[start:]
