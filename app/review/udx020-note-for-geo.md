# Note for Geo: bboxes that cross 180° (from udx.020, 2026-10-29)

**What we found (read-only scan of every `*_index.csv` under `geo/`).**

1. **TIGER 2024 indexes: 7 Alaska rows have a naive bbox `minx -179.23109, maxx 179.85968`.** That box is 359° wide and covers the whole world. The 7 rows:
   - `state:02` (states_2024_index.csv)
   - `county:02016` Aleutians West (county_2024_index.csv)
   - `muni:cousub:0201601615` (cousub_2024_index.csv)
   - `cd118:0200`, `cd119:0200` (ushouse_cd118/119_index.csv)
   - `sldl:02037` (sld_sldl_2024_index.csv)
   - `sldu:0200S` (sld_sldu_2024_index.csv)

   The superseded copy in `build/superseded_mojibake/` has the same county/cousub rows. Places, NH floterials and all four Canada indexes have none.
2. **World index (lsib11_4): 6 rows use the RFC 7946 form, west > east.** They are `country:fj`, `ki`, `nz`, `ru`, `um` and `us`; for example RU is `19.63866 … -168.99697`. This is valid GeoJSON, but it is a different convention from the TIGER rows. Tools that assume `west <= east`, such as Leaflet `fitBounds`, centre on the wrong side of the world. `country:aq` is `-180 … 180`, which is correct because it circles the pole. The FJ west edge in the index (176.87902) differs slightly from the s002 geometry (176.90078). That is expected from simplification and is not an error.

**What we did on our side (no change needed from Geo to unblock us).** The exporter now computes each crossing area's longitude span from its own geometry, using the widest empty arc of longitude. It writes the bbox continuously, with `west <= east` and the centre in [-180, 180]:
- Alaska: `-187.6522 … -129.9742`
- Russia: `19.63866 … 191.00303`
- Fiji: `176.87902 … 181.77037`

For the world rows we keep Geo's own edge values and only add or subtract 360, checked against the s002 geometry to within 0.05°. Every change is listed in our snapshot manifest under `bbox_fixes` with Geo's value, ours, the rule and the source file. There are 13 rows: the 7 TIGER rows and the 6 world rows.

**Suggestion.**
- Pick one convention for all indexes and say which in each MANIFEST. Either RFC 7946 west > east everywhere, or continuous (east may exceed 180 / west may go below -180).
- Add a `crosses_antimeridian` column to the TIGER indexes, as the world index already has.
- At minimum, stop emitting the naive -179.2…179.9 box for the 7 Alaska rows.
