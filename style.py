"""
Loads Ryan's writing style guide (writing_style.md) and adds it to the agent's instructions.

The file is re-read on every request, so edits take effect on the next message
without restarting the app.
"""

import os

STYLE_FILE = os.path.join(os.path.dirname(os.path.abspath(__file__)), "writing_style.md")
TEMPLATE_MARKER = "<!-- TEMPLATE: replace everything below -->"


def load_style() -> str:
    """Return the style guide text, or "" if the file is missing or still the blank template."""
    try:
        with open(STYLE_FILE, encoding="utf-8") as f:
            text = f.read().strip()
    except FileNotFoundError:
        return ""
    if not text or TEMPLATE_MARKER in text:
        return ""
    return text


def with_writing_style(system_prompt: str) -> str:
    """Append the style guide to a system prompt, with a rule to check it before every reply."""
    style = load_style()
    if not style:
        return system_prompt
    return (
        f"{system_prompt}\n\n"
        "## Ryan's writing style (check this before every reply)\n"
        "Before you write anything, re-read the style guide below. Write in this style. "
        "Then, before you send your reply, check your draft against each rule and example "
        "in the guide and fix anything that does not match. This applies to every piece "
        "of writing: essays, emails, summaries, short answers and rewrites. If the user asks "
        "for a different style in a message, follow the user's request for that message.\n\n"
        "<writing_style_guide>\n"
        f"{style}\n"
        "</writing_style_guide>"
    )
