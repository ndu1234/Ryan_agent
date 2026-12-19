"""
Shared library storage (Vercel Blob, private store) for essays and chats.

POST /api/library   Header: X-App-Password (always required here)
  {"op": "list"}                                   -> {"items": {"essays/ID": [rev]}, "deleted": ["essays/ID"]}
  {"op": "get", "refs": ["essays/ID/REV"]}         -> {"items": {ref: {"parents": [rev], "item": {...}}}, "more": bool}
  {"op": "put", "kind", "id", "item", "parents"}   -> {"rev": REV}
  {"op": "delete", "kind", "id"}                   -> {"ok": true}

Blobs are never overwritten. A save writes a new revision, then removes the ones it
replaces, so two devices saving at once leave two revisions for the browser to merge.
A delete leaves a marker, so a missing item is never mistaken for a deleted one.
"""

import hmac
import json
import os
import re
import secrets
import time
from concurrent.futures import ThreadPoolExecutor
from http.server import BaseHTTPRequestHandler

from vercel.blob import sync as blob
from vercel.blob.errors import BlobError, BlobNotFoundError

KINDS = ("essays", "chats")
ID = r"[A-Za-z0-9_-]{1,64}"
REF = re.compile(rf"(essays|chats)/({ID})/({ID})")
ROOT = os.getenv("LIBRARY_PREFIX", "library/")
MAX_BODY = 4_300_000       # Vercel caps requests and responses near 4.5 MB
MAX_REPLY = 3_800_000


class BadRequest(Exception):
    pass


def check_target(data):
    kind, item_id = data.get("kind"), data.get("id")
    if kind not in KINDS or not isinstance(item_id, str) or not re.fullmatch(ID, item_id):
        raise BadRequest("Bad item.")
    return kind, item_id


def op_list(_):
    items, deleted = {}, []
    for b in blob.query_blobs(prefix=ROOT, page_size=1000):
        path = b.pathname[len(ROOT):].removesuffix(".json")
        if REF.fullmatch(path):
            key, _, rev = path.rpartition("/")
            items.setdefault(key, []).append(rev)
        elif path.startswith("deleted/"):
            deleted.append(path[len("deleted/"):])
    return {"items": items, "deleted": deleted}


def read_ref(ref):
    try:
        return blob.get_blob(f"{ROOT}{ref}.json", access="private").body
    except BlobNotFoundError:
        return None      # replaced since it was listed; the next list has the new one


def op_get(data):
    refs = data.get("refs")
    if not isinstance(refs, list) or len(refs) > 20 or not all(isinstance(r, str) and REF.fullmatch(r) for r in refs):
        raise BadRequest("Bad request.")
    out, size, more = {}, 0, False
    with ThreadPoolExecutor(8) as pool:
        for ref, body in zip(refs, pool.map(read_ref, refs)):
            if body is None:
                continue
            if out and size + len(body) > MAX_REPLY:
                more = True
                continue
            size += len(body)
            out[ref] = json.loads(body)
    return {"items": out, "more": more}


def op_put(data):
    kind, item_id = check_target(data)
    item, parents = data.get("item"), data.get("parents") or []
    if not isinstance(item, dict) or item.get("id") != item_id:
        raise BadRequest("Bad item.")
    if not isinstance(parents, list) or len(parents) > 50 or not all(isinstance(p, str) and re.fullmatch(ID, p) for p in parents):
        raise BadRequest("Bad request.")
    rev = f"{int(time.time() * 1000):x}-{secrets.token_hex(4)}"
    body = json.dumps({"parents": parents, "item": item}, ensure_ascii=False).encode()
    blob.put_blob(f"{ROOT}{kind}/{item_id}/{rev}.json", body, access="private", content_type="application/json")
    if parents:
        try:
            blob.delete_blob([f"{ROOT}{kind}/{item_id}/{p}.json" for p in parents])
        except BlobError:
            pass         # harmless: browsers skip revisions named as parents
    return {"rev": rev}


def op_delete(data):
    kind, item_id = check_target(data)
    blob.put_blob(f"{ROOT}deleted/{kind}/{item_id}", b"{}", access="private",
                  content_type="application/json", allow_overwrite=True)
    paths = [b.pathname for b in blob.query_blobs(prefix=f"{ROOT}{kind}/{item_id}/")]
    if paths:
        blob.delete_blob(paths)
    return {"ok": True}


OPS = {"list": op_list, "get": op_get, "put": op_put, "delete": op_delete}


class handler(BaseHTTPRequestHandler):
    def _send(self, status, payload):
        body = json.dumps(payload, ensure_ascii=False).encode()
        self.send_response(status)
        self.send_header("Content-Type", "application/json; charset=utf-8")
        self.send_header("Cache-Control", "no-store")
        self.send_header("Content-Length", str(len(body)))
        self.end_headers()
        self.wfile.write(body)

    def do_POST(self):
        password = os.getenv("APP_PASSWORD", "")
        if not password or not os.getenv("BLOB_READ_WRITE_TOKEN"):
            return self._send(503, {"error": "Shared storage isn't set up.", "off": True})
        given = self.headers.get("X-App-Password", "")
        if not hmac.compare_digest(given.encode(), password.encode()):
            return self._send(401, {"error": "Wrong password."})
        try:
            length = int(self.headers.get("Content-Length", 0))
            if length > MAX_BODY:
                return self._send(413, {"error": "That item is too big to save online."})
            data = json.loads(self.rfile.read(length) or b"{}")
            op = OPS.get(data.get("op")) if isinstance(data, dict) else None
            if not op:
                raise BadRequest("Bad request.")
            result = op(data)
        except BadRequest as e:
            return self._send(400, {"error": str(e)})
        except ValueError:
            return self._send(400, {"error": "Bad request."})
        except BlobError as e:
            print(f"library error: {type(e).__name__}: {e}")
            return self._send(502, {"error": "Couldn't reach the shared storage."})
        self._send(200, result)
