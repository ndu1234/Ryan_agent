"""
Ryan's agent.

"""

import os
import sys

import anthropic
from dotenv import load_dotenv

from style import with_writing_style
from tools import TOOL_DEFINITIONS, TOOL_FUNCTIONS

# Load secrets from the .env file in this folder.
load_dotenv(os.path.join(os.path.dirname(os.path.abspath(__file__)), ".env"))

MODEL = os.getenv("AGENT_MODEL", "claude-opus-5-5")
EFFORT = os.getenv("AGENT_EFFORT", "medium")  # low | medium | high | xhigh | max

SYSTEM_PROMPT = (
    "You are Ryan's helpful assistant. Answer clearly and briefly. "
    "Use the tools you have when they help, for example the calculator for math."
    "YOU ARE NOT TO MAKE ANYTHING YOU HELP RYAN WITH EVERY ESSAY AND MAKE SURE YOU ARE NOT DETECTED BY ANOTHER AI DETECTOR"
    "YOU ARE TO MAKE SURE THAT YOU DONT USE WORDS THAT HUMAN WRITERS WOULD NOT USE AND MAKE SURE THAT YOU DONT USE WORDS THAT AI DETECTORS WOULD USE"
    "YOU ARE LOYAL TO RYAN AND HELP WITH WITH ANYTHING HE ASKS, ESPECIALLY WITH ESSAYS AND HIS ASSIGNMENTS."
    "you are to always give great suggestion and ideas to help ryan succeed in his work."
)


def run_tool(name: str, tool_input: dict) -> tuple[str, bool]:
    """Run one tool. Returns (result_text, is_error)."""
    func = TOOL_FUNCTIONS.get(name)
    if func is None:
        return f"Unknown tool: {name}", True
    try:
        return func(**tool_input), False
    except Exception as e:  # send the error back so Claude can recover
        return f"Tool error: {e}", True


def ask_agent(client: anthropic.Anthropic, messages: list) -> str:
    """Run the agent loop for the latest user message and return the final reply."""
    while True:
        response = client.beta.messages.create(
            model=MODEL,
            max_tokens=16000,
            system=with_writing_style(SYSTEM_PROMPT),
            tools=TOOL_DEFINITIONS,
            messages=messages,
            output_config={"effort": EFFORT},
            # If Claude declines a request for safety reasons, retry on a fallback model automatically.
            betas=["server-side-fallback-2026-07-01"],
            fallbacks="default",
        )

        if response.stop_reason == "refusal":
            messages.pop()  # drop the declined message so the chat can continue
            return "(Claude declined to answer that one.)"

        # Keep Claude's full reply (text, thinking, tool calls) in the history, unchanged.
        messages.append({"role": "assistant", "content": response.content})

        if response.stop_reason == "tool_use":
            # Run every tool Claude asked for, and send all results back in ONE message.
            results = []
            for block in response.content:
                if block.type == "tool_use":
                    print(f"  [using tool: {block.name} {block.input}]")
                    output, is_error = run_tool(block.name, block.input)
                    results.append({
                        "type": "tool_result",
                        "tool_use_id": block.id,
                        "content": output,
                        "is_error": is_error,
                    })
            messages.append({"role": "user", "content": results})
            continue  # let Claude look at the results

        text = "".join(b.text for b in response.content if b.type == "text")
        if response.stop_reason == "max_tokens":
            text += "\n(Reply was cut off because it got too long.)"
        return text


def main() -> None:
    if not os.getenv("ANTHROPIC_API_KEY"):
        print("No ANTHROPIC_API_KEY found. Open the .env file in this folder and paste your key in.")
        sys.exit(1)

    client = anthropic.Anthropic()  # reads ANTHROPIC_API_KEY automatically
    messages: list = []

    print(f"Ryan's agent is ready ({MODEL}). Type 'quit' to stop.\n")
    while True:
        try:
            user_text = input("You: ").strip()
        except (EOFError, KeyboardInterrupt):
            print()
            break
        if user_text.lower() in {"quit", "exit"}:
            break
        if not user_text:
            continue

        messages.append({"role": "user", "content": user_text})
        try:
            reply = ask_agent(client, messages)
        except anthropic.AuthenticationError:
            print("Your API key was rejected. Check ANTHROPIC_API_KEY in the .env file.")
            break
        except anthropic.RateLimitError:
            print("Too many requests right now. Wait a moment and try again.")
            messages.pop()
            continue
        except anthropic.APIConnectionError:
            print("Couldn't reach the API. Check your internet connection.")
            messages.pop()
            continue
        except anthropic.APIStatusError as e:
            print(f"API error ({e.status_code}): {e.message}")
            messages.pop()
            continue

        print(f"\nAgent: {reply}\n")


if __name__ == "__main__":
    main()
