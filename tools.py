"""
Tools the agent can use.

To add a new tool:
  1. Write a normal Python function below.
  2. Add a description of it to TOOL_DEFINITIONS (this is what Claude reads).
  3. Add it to TOOL_FUNCTIONS so the agent knows which function to run.
"""

import ast
import ipaddress
import json
import operator
import socket
import urllib.request
from datetime import datetime
from html.parser import HTMLParser
from urllib.parse import urlparse


# ---------- 1. The actual functions ----------

def get_current_time() -> str:
    """Return the current local date and time."""
    return datetime.now().strftime("%A, %B %d, %Y at %I:%M %p")


_ALLOWED_OPS = {
    ast.Add: operator.add,
    ast.Sub: operator.sub,
    ast.Mult: operator.mul,
    ast.Div: operator.truediv,
    ast.Pow: operator.pow,
    ast.Mod: operator.mod,
    ast.USub: operator.neg,
}


def _safe_eval(node):
    if isinstance(node, ast.Constant) and isinstance(node.value, (int, float)):
        return node.value
    if isinstance(node, ast.BinOp) and type(node.op) in _ALLOWED_OPS:
        return _ALLOWED_OPS[type(node.op)](_safe_eval(node.left), _safe_eval(node.right))
    if isinstance(node, ast.UnaryOp) and type(node.op) in _ALLOWED_OPS:
        return _ALLOWED_OPS[type(node.op)](_safe_eval(node.operand))
    raise ValueError("Only plain math is allowed (+ - * / ** %).")


def calculator(expression: str) -> str:
    """Safely work out a math expression like '12 * (3 + 4)'."""
    result = _safe_eval(ast.parse(expression, mode="eval").body)
    return str(result)


class _PageParser(HTMLParser):
    """Pulls the title, meta descriptions, JSON-LD data and visible text out of a page."""

    SKIP = {"script", "style", "noscript", "svg", "head", "template"}

    def __init__(self):
        super().__init__()
        self.title = ""
        self.meta = {}
        self.json_ld = []
        self.text = []
        self._stack = []
        self._in_ld = False

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag == "meta":
            key = a.get("property") or a.get("name")
            if key in ("og:title", "og:description", "description", "twitter:description"):
                self.meta[key] = a.get("content", "")
            return
        if tag == "script" and a.get("type") == "application/ld+json":
            self._in_ld = True
        self._stack.append(tag)

    def handle_endtag(self, tag):
        if tag == "script":
            self._in_ld = False
        if tag in self._stack:
            while self._stack and self._stack.pop() != tag:
                pass

    def handle_data(self, data):
        if self._in_ld:
            self.json_ld.append(data)
        elif self._stack and self._stack[-1] == "title":
            self.title += data
        elif not any(t in self.SKIP for t in self._stack):
            line = " ".join(data.split())
            if line:
                self.text.append(line)


def _check_public_host(host: str) -> None:
    """Refuse links that point at this computer or a private network."""
    for info in socket.getaddrinfo(host, None):
        ip = ipaddress.ip_address(info[4][0])
        if ip.is_private or ip.is_loopback or ip.is_link_local or ip.is_reserved:
            raise ValueError("That link points to a private network address.")


def fetch_url(url: str) -> str:
    """Download a web page (e.g. a public LinkedIn profile, company page or post) and return its text."""
    parsed = urlparse(url.strip())
    if parsed.scheme not in ("http", "https") or not parsed.hostname:
        raise ValueError("Please give a full link starting with http:// or https://")
    _check_public_host(parsed.hostname)

    req = urllib.request.Request(url.strip(), headers={
        "User-Agent": "Mozilla/5.0 (Macintosh; Intel Mac OS X 14_0) AppleWebKit/537.36 "
                      "(KHTML, like Gecko) Chrome/126 Safari/537.36",
        "Accept-Language": "en-US,en;q=0.9",
    })
    with urllib.request.urlopen(req, timeout=20) as resp:
        _check_public_host(urlparse(resp.geturl()).hostname or "")
        html = resp.read(3_000_000).decode(resp.headers.get_content_charset() or "utf-8", "replace")
        final_url = resp.geturl()

    page = _PageParser()
    page.feed(html)

    parts = [f"URL: {final_url}", f"Title: {page.title.strip()}"]
    for key, value in page.meta.items():
        parts.append(f"{key}: {value}")
    for block in page.json_ld:
        try:
            parts.append("Structured data: " + json.dumps(json.loads(block), ensure_ascii=False)[:6000])
        except ValueError:
            pass
    parts.append("Page text:\n" + "\n".join(page.text))
    result = "\n".join(parts)[:20000]

    if "linkedin.com" in final_url and ("authwall" in final_url or "/login" in final_url):
        result += "\n\nNote: LinkedIn asked for a login, so only public details are available."
    return result


# ---------- 2. What Claude sees about each tool ----------

TOOL_DEFINITIONS = [
    {
        "name": "get_current_time",
        "description": "Get the current local date and time.",
        "input_schema": {
            "type": "object",
            "properties": {},
            "required": [],
            "additionalProperties": False,
        },
        "strict": True,
    },
    {
        "name": "calculator",
        "description": "Work out a math expression exactly. Use this for any arithmetic.",
        "input_schema": {
            "type": "object",
            "properties": {
                "expression": {
                    "type": "string",
                    "description": "A math expression, e.g. '12 * (3 + 4)'.",
                }
            },
            "required": ["expression"],
            "additionalProperties": False,
        },
        "strict": True,
    },
    {
        "name": "fetch_url",
        "description": (
            "Read the content of a web page from a link the user gives, including public LinkedIn "
            "profiles, company pages and posts. Returns the page title, description, structured "
            "data and visible text. Content behind a LinkedIn login is not available."
        ),
        "input_schema": {
            "type": "object",
            "properties": {
                "url": {"type": "string", "description": "The full link, starting with https://"}
            },
            "required": ["url"],
            "additionalProperties": False,
        },
        "strict": True,
    },
]


# ---------- 3. Name -> function lookup ----------

TOOL_FUNCTIONS = {
    "get_current_time": get_current_time,
    "calculator": calculator,
    "fetch_url": fetch_url,
}
