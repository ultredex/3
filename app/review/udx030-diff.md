# udx.030 US territories: diff vs udx029

Snapshot `udx030` (exporter at udx.030, `ultredex_main`, read-only). Raw: `review/udx030-vs-udx029.json` (tools/diff_snapshots.py), entity diff `review/udx030-entities-vs-udx029.json` (tools/diff_entities.py, ledger `fixes/ledger-main-20261029.tsv`).

- Files: 1,029 common, 971 identical, 57 changed, 0 added, 0 removed. 1 string leaf change, 28 non-string differences.
- Entities: 1 changed id, `country:us` (no ledger row; this is the exporter territory rule, not a DB correction). No listing row added or removed.
- `country:us` profile: map areas 56 → 51 (50 states + DC; PR/GU/VI/AS/MP left out of the outline), relations 1 → 6 (`n_relations` 1 → 6): territory:74 now resolves to `country:um` (in_snapshot), and country:as/gu/mp/pr/vi are added as `rel: territory, dir: down, src: geo`.
- Dex listing `country:us`: `na` 56 → 51.
- geo-index: `ter` {iso, sd, par} on 5 TIGER states (60 AS, 66 GU, 69 MP, 72 PR, 78 VI).
- world/countries: `ter` on 6 world rows (as, gu, mp, pr, um, vi).
- manifest: `id_alias_exact` +12 (subdiv:us-xx and territory:NN → country:xx), new `us_territories` {rule, rows, geo_set_at, um_note}.
- UM: no TIGER/Line state (FIPS 74 not in TIGER 2024 STATE), so it lives only in the world layer (`subdiv:us-um` → `country:um`).
- Client (udx.030 main.ts): the Geo menu lists each territory once (the TIGER state row, labelled "US territory · United States"; the duplicate world row with the same subdivision is hidden), UM as a world row; territory profiles show parent United States and a "US territory" detail block.
- Boot gz (tools/snap_size.py): 423,805 → 424,384 B (+579 B).
