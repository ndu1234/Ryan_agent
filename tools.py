"""
Tools the agent can use.

To add a new tool:
  1. Write a normal Python function below.
  2. Add a description of it to TOOL_DEFINITIONS (this is what Claude reads).
  3. Add it to TOOL_FUNCTIONS so the agent knows which function to run.
"""

import ast
import operator
from datetime import datetime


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
]


# ---------- 3. Name -> function lookup ----------

TOOL_FUNCTIONS = {
    "get_current_time": get_current_time,
    "calculator": calculator,
}
