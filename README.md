# Ryan's Agent

A simple chat agent powered by Claude that can use tools (a calculator and a clock to start).

## What's in this folder

| File | What it's for |
|---|---|
| `agent.py` | The agent itself - run this |
| `tools.py` | The tools the agent can use. Add new ones here |
| `.env` | **Your secrets** (API keys). Private - never share |
| `.env.example` | A blank copy of `.env` that's safe to share |
| `requirements.txt` | The Python packages needed |
| `.venv/` | Python environment with the packages already installed |
| `.gitignore` | Keeps `.env` and `.venv` out of git |

## Get started

1. Open `.env` and paste your Anthropic API key after `ANTHROPIC_API_KEY=`
2. In a terminal in this folder, run:
   ```
   .venv/bin/python agent.py
   ```
3. Chat with it. Try: "What's 1234 * 5678?" or "What day is it?" Type `quit` to stop.

## If you need to reinstall packages

```
python3 -m venv .venv
.venv/bin/pip install -r requirements.txt
```

## Note on cost

Each message uses the Anthropic API, which is billed per use on your API account.

## Web UI (Streamlit)

Run it on your computer:
```
.venv/bin/streamlit run app.py
```
It opens at http://localhost:8501.

### Use it from anywhere (Streamlit Community Cloud, free)

1. Put this folder in a GitHub repo (`.env` and `.venv` are already ignored, so your key stays private).
2. Go to https://share.streamlit.io, click **Create app**, pick the repo, and set the main file to `app.py`.
3. Under **Advanced settings → Secrets**, paste:
   ```
   ANTHROPIC_API_KEY = "sk-ant-..."
   APP_PASSWORD = "pick-a-password"
   ```
4. Deploy. You get a public `https://<name>.streamlit.app` link.

**Set `APP_PASSWORD`.** Without it, anyone who finds the link can chat on your API key, and you pay for every message.

## Web app on Vercel

`index.html` (chat page) and `api/chat.py` (serverless function running the same agent loop and tools) deploy to Vercel. Streamlit does not run on Vercel, so this is a separate front end; the files above still work as before.

- Pushes to `main` deploy automatically.
- Set these in the Vercel project's Environment Variables: `ANTHROPIC_API_KEY` (required), `APP_PASSWORD` (recommended), and optionally `AGENT_MODEL` and `AGENT_EFFORT`.
- The web app has three areas: **Chat** (history saved, files and links), **Write** (essay brief to full draft), and **Essays** (library with search, filters, four document templates, editing, AI revisions with version history, and Word/Markdown/text/PDF export).
- Chats and essays are saved to one shared library (`api/library.py`, a private Vercel Blob store), so everyone with the password sees the same items on any device. Each browser also keeps a copy and syncs when it's back online. Attached files aren't stored, only their names. It needs `BLOB_READ_WRITE_TOKEN` (added by connecting the store in Vercel) and `APP_PASSWORD`. The menu can export or import a backup.
- Front end: `index.html`, `assets/app.css`, `assets/app.js` (no build step).
- `api/requirements.txt` holds the functions' packages (`anthropic` and `vercel-blob`), so Streamlit isn't installed on Vercel.
