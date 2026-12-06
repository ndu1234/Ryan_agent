"""
Web chat UI for Ryan's agent.

Run locally:   .venv/bin/streamlit run app.py
"""

import os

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


# messages = full API history (includes tool calls); chat = what we display
st.session_state.setdefault("messages", [])
st.session_state.setdefault("chat", [])

with st.sidebar:
    st.caption(f"Model: {MODEL}")
    if st.button("New chat"):
        st.session_state.messages = []
        st.session_state.chat = []
        st.rerun()

for role, text in st.session_state.chat:
    with st.chat_message(role):
        st.markdown(text)

if prompt := st.chat_input("Message Ryan's agent..."):
    with st.chat_message("user"):
        st.markdown(prompt)

    messages = st.session_state.messages
    start = len(messages)
    messages.append({"role": "user", "content": prompt})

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
        st.session_state.chat.append(("user", prompt))
        st.session_state.chat.append(("assistant", reply))
    else:
        # Roll back to before this turn so the history stays valid.
        del messages[start:]
