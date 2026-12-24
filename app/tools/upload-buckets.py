#!/usr/bin/env python3
"""Upload Workers static assets with a per-part Content-Type.

The assets-upload-session manifest only carries {hash, size}. Cloudflare
attaches the multipart part Content-Type to each file and serves it later.
A JSON body (or a typeless part) is stored/served as application/octet-stream,
which makes Safari download HTML instead of rendering it.

Usage:
  umask 077
  ./upload-buckets.py --stage DIR --manifest manifest.json \\
      --session-jwt /path/to/session.jwt --out-jwt /path/to/completion.jwt \\
      [--force-all] [--hashes-file hashes.txt]

Reads the session JWT from a 0600 file. Writes the completion JWT to --out-jwt
(0600). Prints only token prefix + length, never the token itself.
"""
from __future__ import annotations

import argparse, base64, json, mimetypes, os, sys, time
from pathlib import Path

try:
    import requests
except ImportError:
    sys.exit("need requests")

ACCOUNT = "70fb78652c6b23388e9701fdc675342d"
UPLOAD_URL = f"https://api.cloudflare.com/client/v4/accounts/{ACCOUNT}/workers/assets/upload?base64=true"

# Align with wrangler (mime npm) plus production observations on 6cf9b474.
# Unknown / extensionless paths use application/null so Cloudflare omits
# Content-Type (pmtiles.r sidecars are served with an empty type today).
EXT_TYPES = {
    ".html": "text/html",
    ".htm": "text/html",
    ".js": "application/javascript",
    ".mjs": "application/javascript",
    ".cjs": "application/javascript",
    ".css": "text/css",
    ".json": "application/json",
    ".map": "application/json",
    ".webmanifest": "application/manifest+json",
    ".geojson": "application/geo+json",
    ".txt": "text/plain",
    ".md": "text/plain",
    ".csv": "text/csv",
    ".tsv": "text/tab-separated-values",
    ".xml": "application/xml",
    ".svg": "image/svg+xml",
    ".png": "image/png",
    ".jpg": "image/jpeg",
    ".jpeg": "image/jpeg",
    ".gif": "image/gif",
    ".webp": "image/webp",
    ".ico": "image/x-icon",
    ".woff": "font/woff",
    ".woff2": "font/woff2",
    ".ttf": "font/ttf",
    ".otf": "font/otf",
    ".eot": "application/vnd.ms-fontobject",
    ".wasm": "application/wasm",
    ".gz": "application/gzip",
    ".pmtiles": "application/vnd.pmtiles",
    ".bin": "application/octet-stream",
}

def content_type_for(path: str) -> str:
    name = path.rsplit("/", 1)[-1]
    # compound suffixes first
    lower = name.lower()
    if lower.endswith(".json.gz") or lower.endswith(".tsv.gz") or lower.endswith(".csv.gz") or lower.endswith(".gz"):
        return "application/gzip"
    if "." not in name:
        return "application/null"
    ext = "." + name.rsplit(".", 1)[-1].lower()
    if ext in EXT_TYPES:
        return EXT_TYPES[ext]
    guessed, _ = mimetypes.guess_type(name)
    if guessed:
        return guessed
    return "application/null"


def read_jwt(path: Path) -> str:
    token = path.read_text().strip()
    if not token or "\n" in token:
        sys.exit(f"bad jwt file: {path}")
    return token


def token_brief(token: str) -> str:
    prefix = token[:6] if len(token) >= 6 else "?"
    return f"{prefix}… len={len(token)}"


def dest_for(stage: Path, path: str) -> Path:
    assert path.startswith("/")
    return stage / path[1:]


def main() -> int:
    ap = argparse.ArgumentParser()
    ap.add_argument("--stage", required=True)
    ap.add_argument("--manifest", required=True, help="CF assets manifest {path: {hash, size}}")
    ap.add_argument("--session-jwt", required=True)
    ap.add_argument("--out-jwt", required=True)
    ap.add_argument("--hashes-file", help="if set, only upload these hashes (one per line)")
    ap.add_argument("--force-all", action="store_true", help="upload every manifest file, even if the session omitted it")
    ap.add_argument("--batch-size", type=int, default=400)
    args = ap.parse_args()

    stage = Path(args.stage)
    manifest = json.loads(Path(args.manifest).read_text())
    # path -> hash
    by_hash = {}
    for path, meta in manifest.items():
        h = meta["hash"] if isinstance(meta, dict) else meta
        by_hash.setdefault(h, []).append(path)

    if args.hashes_file:
        want = [ln.strip() for ln in Path(args.hashes_file).read_text().splitlines() if ln.strip()]
    else:
        want = list(by_hash)

    missing_files = []
    for h in want:
        paths = by_hash.get(h)
        if not paths:
            missing_files.append(("unknown-hash", h))
            continue
        p = dest_for(stage, paths[0])
        if not p.is_file():
            missing_files.append((paths[0], h))
    if missing_files:
        print("missing stage files", len(missing_files), missing_files[:10], flush=True)
        return 2

    jwt = read_jwt(Path(args.session_jwt))
    print(f"session jwt {token_brief(jwt)} files={len(want)}", flush=True)

    batches = [want[i:i + args.batch_size] for i in range(0, len(want), args.batch_size)]
    completion = None
    t0 = time.time()
    for bi, batch in enumerate(batches, 1):
        files = []
        types = {}
        for h in batch:
            path = by_hash[h][0]
            data = dest_for(stage, path).read_bytes()
            b64 = base64.b64encode(data).decode("ascii")
            ctype = content_type_for(path)
            types[ctype] = types.get(ctype, 0) + 1
            # (field_name, (filename, fileobj/str, content_type))
            files.append((h, (h, b64, ctype)))
        headers = {"Authorization": f"Bearer {jwt}"}
        # do not set a request-level Content-Type; requests builds multipart
        r = requests.post(UPLOAD_URL, headers=headers, files=files, timeout=180)
        if r.status_code not in (200, 201, 202):
            # never print response if it might echo the jwt; print status + short error
            try:
                err = r.json()
                errors = err.get("errors") or err
            except Exception:
                errors = r.text[:300]
            print(f"batch {bi}/{len(batches)} HTTP {r.status_code} errors={errors}", flush=True)
            return 3
        body = r.json()
        if not body.get("success"):
            print(f"batch {bi}/{len(batches)} success=false errors={body.get('errors')}", flush=True)
            return 3
        result = body.get("result") or {}
        if result.get("jwt"):
            completion = result["jwt"]
        print(
            f"batch {bi}/{len(batches)} n={len(batch)} status={r.status_code} "
            f"types={types} elapsed={time.time()-t0:.1f}s "
            f"completion={'yes '+token_brief(completion) if completion else 'no'}",
            flush=True,
        )

    if not completion:
        print("no completion jwt returned", flush=True)
        return 4
    out = Path(args.out_jwt)
    os.makedirs(out.parent, exist_ok=True)
    # write privately
    fd = os.open(out, os.O_WRONLY | os.O_CREAT | os.O_TRUNC, 0o600)
    with os.fdopen(fd, "w") as f:
        f.write(completion)
        if not completion.endswith("\n"):
            f.write("\n")
    os.chmod(out, 0o600)
    print(f"wrote completion jwt {token_brief(completion)} -> {out}", flush=True)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
