import json, urllib.request, urllib.error, os
URL = open(os.environ.get("NEON_URL_FILE", "/tmp/wadm-sec/url")).read().strip()
HOST = URL.split("@")[1].split("/")[0]
def q(sql, params=None):
    body = json.dumps({"query": sql, "params": params or []}).encode()
    r = urllib.request.Request(f"https://{HOST}/sql", data=body, headers={"Neon-Connection-String": URL, "Content-Type": "application/json", "Neon-Raw-Text-Output": "true", "Neon-Array-Mode": "true"})
    try: return json.loads(urllib.request.urlopen(r, timeout=300).read())
    except urllib.error.HTTPError as e: raise RuntimeError(e.read()[:500].decode()) from None
