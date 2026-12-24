"""Base (boot) size of a snapshot: the files the app fetches before first render, plus the total on disk."""
import glob, gzip, json, os, sys
D = sys.argv[1]
M = glob.glob(f"{D}/manifest.*.json")[0]
man = json.load(open(M))
boot = [M] + [f"{D}/{p}" for p in man["files"].values()]
raw = sum(os.path.getsize(f) for f in boot)
gz = sum(len(gzip.compress(open(f, "rb").read(), 6)) for f in boot)
# udx.033: .br/.gz copies from tools/precompress.mjs are not snapshot files (output unchanged)
def is_variant(p): return p.endswith(".br") or (p.endswith(".gz") and os.path.exists(p[:-3]))
allf = [os.path.join(r, f) for r, _, fs in os.walk(D) for f in fs]
orig = [f for f in allf if not is_variant(f)]
tot = sum(os.path.getsize(f) for f in orig)
lazy = sum(os.path.getsize(f"{D}/{p}") for p in (man.get("lazy_muni") or {}).values())
print(json.dumps({"dv": man["dataset_version"], "boot_files": len(boot), "boot_bytes": raw, "boot_gzip_bytes": gz,
                  "manifest_bytes": os.path.getsize(M), "total_bytes": tot, "lazy_muni_bytes": lazy, "files_on_disk": len(orig)}))
