#!/usr/bin/env python3
"""udx.018: compare two PMTiles archives tile by tile (MVT decoded here, no extra deps besides the `pmtiles` reader).
Per tile: same layers, same feature count and order, identical geometry command streams and feature ids; property values
are compared key by key and every difference is reported as (key, old, new).
Run with a Python that has the `pmtiles` package (e.g. /workspace/ultredex/geo/.venv/bin/python).
Usage: tools/diff_pmtiles.py old.pmtiles new.pmtiles"""
import sys, gzip, collections
from pmtiles.reader import Reader, MmapSource, all_tiles

def varint(b, i):
    r = s = 0
    while True:
        c = b[i]; i += 1; r |= (c & 0x7f) << s; s += 7
        if not c & 0x80: return r, i
def fields(b):
    i = 0
    while i < len(b):
        k, i = varint(b, i); f, w = k >> 3, k & 7
        if w == 0: v, i = varint(b, i)
        elif w == 2: n, i = varint(b, i); v = b[i:i + n]; i += n
        elif w == 5: v = b[i:i + 4]; i += 4
        elif w == 1: v = b[i:i + 8]; i += 8
        else: raise ValueError(w)
        yield f, w, v
def packed(b):
    out, i = [], 0
    while i < len(b): v, i = varint(b, i); out.append(v)
    return out
def value(b):
    import struct
    for f, w, v in fields(b):
        if f == 1: return v.decode()
        if f == 2: return struct.unpack("<f", v)[0]
        if f == 3: return struct.unpack("<d", v)[0]
        if f in (4, 5): return v
        if f == 6: return (v >> 1) ^ -(v & 1)
        if f == 7: return bool(v)
def tile(data):
    if data[:2] == b"\x1f\x8b": data = gzip.decompress(data)
    layers = []
    for f, w, v in fields(data):
        if f != 3: continue
        name, keys, vals, feats = None, [], [], []
        for g, _, x in fields(v):
            if g == 1: name = x.decode()
            elif g == 3: keys.append(x.decode())
            elif g == 4: vals.append(value(x))
            elif g == 2: feats.append(x)
        fs = []
        for fb in feats:
            fid, tags, typ, geom = None, [], None, []
            for g, _, x in fields(fb):
                if g == 1: fid = x
                elif g == 2: tags = packed(x)
                elif g == 3: typ = x
                elif g == 4: geom = packed(x)
            fs.append((fid, typ, tuple(geom), {keys[tags[j]]: vals[tags[j + 1]] for j in range(0, len(tags), 2)}))
        layers.append((name, fs))
    return layers
def tiles(p):
    f = open(p, "r+b"); r = Reader(MmapSource(f))
    return {zxy: d for zxy, d in all_tiles(r.get_bytes)}
A, B = tiles(sys.argv[1]), tiles(sys.argv[2])
geom_diff = struct_diff = 0; prop = collections.Counter(); keys = collections.Counter(); same_bytes = 0
for zxy in sorted(A.keys() | B.keys()):
    if zxy not in A or zxy not in B: struct_diff += 1; continue
    if A[zxy] == B[zxy]: same_bytes += 1; continue
    la, lb = tile(A[zxy]), tile(B[zxy])
    if [(n, len(f)) for n, f in la] != [(n, len(f)) for n, f in lb]: struct_diff += 1; continue
    for (_, fa), (_, fb) in zip(la, lb):
        for a, b in zip(fa, fb):
            if a[:3] != b[:3]: geom_diff += 1
            for k in a[3].keys() | b[3].keys():
                if a[3].get(k) != b[3].get(k):
                    keys[k] += 1; prop[(k, a[3].get(k), b[3].get(k))] += 1
print(f"tiles: {len(A)} old, {len(B)} new; byte-identical {same_bytes}; tiles with layer/feature-count differences {struct_diff}; "
      f"features with geometry/id/type differences {geom_diff}")
print(f"property differences by key: {dict(keys)}; unique (key, old, new): {len(prop)}")
for (k, a, b), n in sorted(prop.items(), key=lambda x: -x[1])[:15]: print(f"  {k}: {a!r} -> {b!r} ({n} tile features)")
