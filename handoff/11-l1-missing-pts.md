# L1: missing brand pts packs

Full report of the 75 `snap/udx046/pts/*.json` packs missing from Workers `ultredex` and `v1`. The filename/sha256 table is the `pts/` keys in live `/snap/udx046/meta.92496da7.json`. No deploy was run for this note.

No pull request. The 71 brand `pts/` URLs 404 because those files are missing from the Workers asset bundle. The loader path, the worker, and the manifest layout already agree, so a repo edit cannot make the existing `points_ref` URLs return 200.

## Root cause

Brand profiles with more than 200 locations point at `map.points_ref` values such as `pts/6f2290646a46.fea2549d.json`. The dex145 bundle joins that onto the snapshot directory (`ot` is the manifest URL with the filename removed), so the request is `/snap/udx046/pts/6f2290646a46.fea2549d.json`. The first 12 hex digits are `sha1(id)[:12]` (`wikidata:Q259340` is 7-Eleven, `ddc57ce603f3` is Starbucks, `838f05d360c7` is Home Depot). The second token is `sha256(file)[:8]`. `app/tools/export_snapshot.py` `pts_payload()` writes those files.

The worker serves `/snap/*.json` from static assets. A hit never enters the worker: `/snap/udx046/lp/35e4df14/nat.json` and `s42.json` return 200 with no `x-ultredex-worker` header. A miss under the same prefix returns the worker’s 9-byte `Not found` (`x-ultredex-worker: 1`). Every probed `pts/` path does that, on both `ultredex` and `v1`. Gzip variants and `/snap/udx045/pts/…` do the same. The manifest’s omission of `pts/` is the udx.035 slim manifest: the client loads these files from `points_ref`, not from `manifest.files`.

`/snap/udx046/meta.92496da7.json` still lists **75** `pts/` keys under `sha256`. `tools/meta_sha.mjs` refuses to refresh that table if a hashed file is gone, so those 75 files were on disk when this meta was sealed (snapshot `built_at` 2026-11-10). The deployed tree kept that meta and the `lp/35e4df14/` set (59 files in meta: 56 state files plus `nat.json`, `cd119.json`, `index.json`) and does not contain `pts/`.

That matches the dex140 restore. After the 17 Nov wipe, dex140 put back the 58 `lp/35e4df14` store-dot files from an old workers.dev preview. The named recovery archive is `ultredex-recovered-lp-lpa-dex131.zip` (Drive id `1B1MMosonzwdn70AnSPSnNkgAGRlAhJ0-`), which is `lp/` and `lpa/` only. Later udx046 batches say “no store points,” and `dex088` / `dex089c` record `pts_files: 0`, so these 75 objects are the earlier export’s packs, carried in meta and then left out of the asset upload. `lp/` cannot stand in for them: `nat.json` counts **99,746** points with no state polygon (7-Eleven 47,212 of 54,073, Starbucks 18,220, McDonald’s 21,271). Those coordinates exist only in `pts/`.

## What to upload

Upload all **75** objects into the existing live snapshot for Workers `ultredex` and `v1`, at `snap/udx046/pts/<filename>`. Each file’s sha256 must equal the value below (the filename suffix is the first 8 hex digits). Leave profiles, `points_ref`, the manifest, and `app.js` as they are.

| Path | sha256 |
| --- | --- |
| `pts/045b1b441dc4.3a30d663.json` | `3a30d663fd5daf3082893c548ed3808058b67e5feb9db15ba47befb186f5516c` |
| `pts/09d14396f954.fdddd685.json` | `fdddd685f3d92447ca52fd0c9bbf1b201316bb3e7d1856da5e970bccaa1bd1da` |
| `pts/0ea8d6078ff7.e20005de.json` | `e20005de9dbaac199f911058156ffa27e3cdfe76c91ee832278b91b0a625e568` |
| `pts/1810d934f968.c9ced847.json` | `c9ced847bde7ca9995d7276c578d58015bc9accf1ee13ad55620996b15fe3b36` |
| `pts/18686974995b.7f47cc71.json` | `7f47cc71017f3b61bed091108a2b060b86dd0ff2731ee13f5032808193b21052` |
| `pts/1abaf35e1565.4a5df50d.json` | `4a5df50d0f95b5b457ab113ee2d8e966234c80d9e167d91f6220559d9e9ec88a` |
| `pts/27dc16a38913.3b1e4b31.json` | `3b1e4b315e67ff95bef9a5e73ba0bd95da494c2bf253b80fba156e58af9dad6e` |
| `pts/28c90444eca2.d7dd0ea4.json` | `d7dd0ea49c249bb42d859c53cdedea4077d769b5c2a2883471ac13bd5fec13d2` |
| `pts/2a31016fb1ee.e79b8351.json` | `e79b8351080042acd71fd9e878b12cdaf5407c67cfa44bddcfaf19a72291391b` |
| `pts/2f52be4f7d47.f789e715.json` | `f789e7155c3f884bf4fd3d563e5b94acdde5861b523dc263bb02ffd5a3b11730` |
| `pts/32507d0b4d5d.3cfb7909.json` | `3cfb7909d6df647137ff8d49130f5abe71781c07b0abc548f1966e3d563f05f9` |
| `pts/35a6fc8ca7fb.712fe6c9.json` | `712fe6c91e3467cf2babf2570d3ca1ef2d8c1436b7c9cad725e93c42a84b0110` |
| `pts/37e6dc67728d.0f24040b.json` | `0f24040b1be1f1d9018c77dd1ac3ae5551c5031cf1b151ea7f3b9d34359f7a2f` |
| `pts/37f052ffa37e.e59d3b0d.json` | `e59d3b0db78c0530bc1855db674b0f5f9be274d4621814436e025d3a6c1ff322` |
| `pts/3e4940758ac5.ca90c24d.json` | `ca90c24d1ee09afa7dcd8b4f1c25b4b4295fb6e311f05def67ae0eaaff39020b` |
| `pts/40c1a66455d9.1a51a235.json` | `1a51a2357151adaa5b516a83aca496980a8ef74351b6ea5a82517b87bdf8f54c` |
| `pts/415733dc48f3.9f00a864.json` | `9f00a86423c04b551ec5a26eaf96370f7db6a4c7c4d3be2aca4ef76f7bbc2be7` |
| `pts/41d5deb81596.3a121579.json` | `3a1215799628e6db89cc9547bbc1e497e650929ef4c3f0baf3170eb8253bf7d9` |
| `pts/428f2a1e015b.d26174fe.json` | `d26174fed6ae6873485b4fc7c0f57fef753721040e164e63eb8a1cba44399bfc` |
| `pts/5680726ba5d6.b64179f6.json` | `b64179f60a81d4c30727921bd4b4bed4bb91a973f8e1bb77774a93ee9b646b93` |
| `pts/585b733ad1e4.6e1054ed.json` | `6e1054ed4741efff4fdb0647bd2c37ca7b40a1e3db4a6d4cbf768a4bdec1660a` |
| `pts/5a96689dacaf.dd5c39d4.json` | `dd5c39d47111f5bcc2cdc9fccd48b54d36e32b0efebea2ad07bd00fe675e1c3d` |
| `pts/5b4ff8535fba.8f915239.json` | `8f915239fd46eb106e5dc484346d7a663b320dc167e421262827509a6353888a` |
| `pts/5f179c8beed8.98534622.json` | `9853462254a07e7bfe88f2fdd357ea7da28227d56fcca541a861ef10892f99ac` |
| `pts/5f23239f7102.14262a44.json` | `14262a44d692bc856275284673b9d4258699fc3054f6e978eae8a5afeccaf54a` |
| `pts/60cf0ed02f32.d3f71ead.json` | `d3f71eadbc1e8d81629611d0e9cf45cc2b5c7ada1737553498f8a7d1dd9da8b0` |
| `pts/63425290deeb.d8a6307e.json` | `d8a6307ec52ca66fc77da489e3be6922232b1f8541afb43552d1d7cf3f1c3868` |
| `pts/6870082edab4.594526e3.json` | `594526e3122066fc0a0fdab06bd3e797ae565f620fb7ca80cab5a56c2caaa29c` |
| `pts/6db11cd4da4d.e2735bcf.json` | `e2735bcf98ef62395f7ce5b08eb8a6691f12aa5d0db7cd112639d5aa41274792` |
| `pts/6f2290646a46.fea2549d.json` | `fea2549d17d26aa0df5a5fb777f0bf132f15d717ecaf3467aa3576a53c43cfb2` |
| `pts/6fcd17d21eae.b3f7ca4b.json` | `b3f7ca4b049a25e5bd75e87173c59f363b2032d3f27d07c4537ba6ba06ca59f9` |
| `pts/73f06e57a424.c4c25a13.json` | `c4c25a13ec7a69750a9ee9ba26a7cf2b35b1c14a3210c2158307e4b83e3edcc9` |
| `pts/7496c6f2233d.90484819.json` | `904848192d5a80c4b1542b09f0030d493e318c466dd380e06bba172dee42a61b` |
| `pts/77b46f08b2c9.30a13114.json` | `30a13114bff0d793e75990bc40b60302717c606e303db929161355e6e057ee93` |
| `pts/77ea0a76d3ad.47d7db5e.json` | `47d7db5ee9a5466f24920cda1e246851aee4536c7c2b0cd6f1e3390c385bf954` |
| `pts/7c77cf513a2f.b275c87f.json` | `b275c87fa434155f8e4e61dfdd2c24e5cad28df7ed4b45b14a32d3c4e9abd0eb` |
| `pts/7cf41079416f.aee6ed2f.json` | `aee6ed2f612127f1a4319609c8484cc4c432cdb6732868e4c22f4ffd678e43cf` |
| `pts/80102320bd97.2e9cfb86.json` | `2e9cfb8688fd788fc9b4b751762045277ec299faebc613f5ed92d9b6efa0cd06` |
| `pts/82bfce38faa5.958631c4.json` | `958631c4b2704a54753aa027a7384e2fb24b3f83a083b09c253e812cc4b2abd3` |
| `pts/836b177c4c74.df6e8ef8.json` | `df6e8ef8a6c400231c8dab95c6f177afea3351f59a1792204fe08293d4a143d9` |
| `pts/838f05d360c7.6b0de9fa.json` | `6b0de9fa6a94627f7dda2b66cc152891786b3a40836c780b10e6799023cbb056` |
| `pts/878b7d837ed5.4013af9d.json` | `4013af9d98b6caa83267657c4c008cfa959d41567d2be5d92e98c790c9e69971` |
| `pts/8c31fafce8ef.23210512.json` | `232105124a6e327f2d0c04cd6479d2673baf2dea7773f2d65824b622d6c45f65` |
| `pts/8cdac30c4d7f.d17478c3.json` | `d17478c3566a1a48c366468d0748e6c9dc23dda1ba927d8bb0c16ab70beb4852` |
| `pts/915406a86dfd.041b30b5.json` | `041b30b5368e4733dc5be56d84ca5e0c46c898a162d98e35a688cea62a993183` |
| `pts/92c050b25747.97480218.json` | `97480218b109938a69a90cdd80b65b5e2478accc49ef64c3a809e81876c1b52e` |
| `pts/9a8ed9b86f46.86c25298.json` | `86c252982c193bf2d2d744a2d060f67d7c86436b0ee7efb35f01ba7e75f2e733` |
| `pts/a2755415ea5e.588e6199.json` | `588e6199a73a0bb9bc16786c418b53becfaae74f15a2c88781811800e08c597a` |
| `pts/a7a65572dff8.8588fb44.json` | `8588fb44c5ead46b2cc6b7c3906bb9ea6c9620b9472c8ed1b8afd0a15f4268a3` |
| `pts/b0b003eb4ed0.a6318da4.json` | `a6318da4597107446df84b4f132e09dbd5f93447c7ef3e9ade5456389524f5b9` |
| `pts/b91c3c232804.3fd39be1.json` | `3fd39be1625123063eb68a4853cef6de75d879459bc5081f8e032deff70d9a86` |
| `pts/b998e2a5f0fe.3d8a6813.json` | `3d8a6813a2931bd39acac7f4d6f53b467129e60bf74445709bda435111cefdba` |
| `pts/bcd30285f32f.bc6df78b.json` | `bc6df78b718a3923e71e68c2d02e2fc4542e313473d18d3c77070beb2df88972` |
| `pts/bf1e23c366cb.63b922bc.json` | `63b922bc11da0948a8aeeedeaa3174ecf29f164b46018b1f1f031b2f6bcbf264` |
| `pts/c07b262b9682.ffa6b125.json` | `ffa6b12565d3a34e2848c6e86adbc7d053b2df740499244e6b8ebfdfb3e2569c` |
| `pts/c1754a7b6fb3.e02c2c77.json` | `e02c2c777c8950c062c6fe0b5458d3212b54c35b4eabd50f36639004b1aaabb1` |
| `pts/c1ef6d32a087.da333de4.json` | `da333de4b237eda76f52bf4ab7c5aa1e75f8d5491096359faa8ccabf69de3323` |
| `pts/c1f3212c991d.c149e77f.json` | `c149e77fe713bf0928a0b11796f05970235c5401e99c7bc4287dd2fbb83fd510` |
| `pts/c3224e6b4191.ebd9a952.json` | `ebd9a952233ad6ff04c85242da988f48e2406f87c1b52747da4ca2f56201ee39` |
| `pts/ccf75ca6b3bf.e03e0bca.json` | `e03e0bcadd39589019fd54c020cd33b900ffb7b1c2ce9098e39f5a80e0f40b5e` |
| `pts/cdb4612a0ea4.5faace63.json` | `5faace6393dfa96ed2616bdec2861e53a983f743cd898a013f5cfa086b2d932c` |
| `pts/d19d998a88c5.054e7f3e.json` | `054e7f3efe0dd4717bed5f28ccc49d66d3ea62e461445e474d1e64207893e00a` |
| `pts/d285e036d972.73f4dcdb.json` | `73f4dcdb84792f304d787f277e90081e681f1a5a6557cdc5d1a71e56ed989494` |
| `pts/d40396b3922e.bd34a88c.json` | `bd34a88cfb9cb93e6436020f0e2ede40a29c8bdd5815c7679271b69a63359c54` |
| `pts/d6cd8fe594ac.0c04deaa.json` | `0c04deaa37457c65a5ca1ee223c084eea4c198b29a3af341b303499ae5942f08` |
| `pts/d8f8a4865fad.eb19f0e6.json` | `eb19f0e6ff08a6ebdd194bc43c710bd64d00e95b3cd1436fac7cb15816820de8` |
| `pts/ddc57ce603f3.a1a5653d.json` | `a1a5653d1873a94523cbdbd243bee49d1ebe0d9a871568115a8085d013181ad5` |
| `pts/e46b235be2c8.b7c8a638.json` | `b7c8a6387a921ba13d68ccc629cfccb62c82c490628cefa59873b006e5d1e0b3` |
| `pts/e50cb8c73221.8beb2f4a.json` | `8beb2f4a1452fde5826709fcaaac803d48e544abd7da6a1d74d8db90d24a4095` |
| `pts/eec0bddc8c86.bec7b851.json` | `bec7b85135f9fc11f147eb2ce6d1d262ee9ea844a0f0917ff42af779219dde18` |
| `pts/f29a2f86d797.9776a0e5.json` | `9776a0e5b7a9f5aac10ac7cf02b1ac911849afb4c985cd7ee8cdd27e7191834e` |
| `pts/f672b4891ac1.acfceece.json` | `acfceece3390bcbbd6be2568bfe40e02eea06f3e161480bb580db35f6ea619d5` |
| `pts/f807cb8de94c.c596997a.json` | `c596997a470e1649b6bdb8b2e8ce5801a242a0ebf0c4a37636bb357f700035b5` |
| `pts/f9ca7d096cba.b4f30fdb.json` | `b4f30fdb4ac8b064bef17654b4769d1971b4066a7b5d13a98c64e7b4210be83f` |
| `pts/ff92dbdbc41f.cb68ec47.json` | `cb68ec47e44ae0eff432091afb56a7f93cd682f3695a15bafa2a9bfced6cf443` |

## Where to copy them from

There is no copy of these bytes in git, in this checkout, or on either live worker. Version preview hostnames for ultredex v68 (`0d0d7b7c-1e1f-4e56-95ef-dc5c95f67a76`), dex074 (`4db4b3b8-de11-42f4-84d9-70939b7da362`), and v1 v36 are not published. This environment’s Google Drive account cannot open the ultrevote Drive. In-repo wrangler configs have no R2 binding, and Cloudflare listing was not available here.

Copy from the first place that still has the same filenames:

1. The workers.dev preview dex140 used to recover `lp/35e4df14`. The URL is not in git. If that host still has the pre-wipe snapshot, its `pts/` directory is the matching set. Take files whose sha256 equals the table.
2. An ultrevote Drive snapshot tree that contains `snap/udx045/pts/` or `snap/udx046/pts/`. The dex145 **source** zip `17CfWYGquUPxt-MOE3R6iG90uX7Ay4kqw` is 136,823 bytes, which is the frontend only. Candidates that might hold the packs: dex145 QA `1f9UBB5Kwde7M-HekUcyisQVR2wWGWyF9` (69,935,084 bytes), dex144 source `1pdkX-7tTu34Pz4yuZiJmr_6Rzy8KwInS`, dex144 QA `11LmVfxxlTa6ZuJ463bXbSP1xBxe1PEUZ`. Several live names, including `pts/7c77cf513a2f.b275c87f.json`, are already the udx028 names in `app/review/udx028-vs-udx026.json`, so an udx028-or-later `pts/` tree can supply those files unchanged. The udx046 build was stacked on udx045 with later batches marked “no store points,” so an udx045 `pts/` directory is the likely full set.
3. Skip `ultredex-recovered-lp-lpa-dex131.zip`. That archive is the lp/lpa recovery.

If those copies are gone, the generator input is `static/points/org_location-establishment-main-20261029.tsv.gz`, sha256 `ddbdf5daf3cec5f4cf622a1ab3cbc4444ed2a9785d863464cddb890bfcf7019c` (recorded in the live meta `db_schema.static_packs`). `pts_payload()` emits delta-encoded `dx`/`dy` at scale `1e5`, ordered by `(nid, loc_id)`, with the filename rule above. That pack is not in the repo. A regenerate that is not byte-identical will not match `points_ref` and will still 404. Establishment points were stored in that pack; they are not in `dex.org_location`.

## Deploy step

Do this from a stage that is already the full live tree. `deploy/prepare-worker-assets.sh` does not copy snapshot data, and deploying `app/public` alone would drop the snapshot.

```bash
STAGE=deploy/stage   # full live tree, snap/udx046 already present
mkdir -p "$STAGE/snap/udx046/pts"
# copy the 75 files into "$STAGE/snap/udx046/pts/"
python3 - << 'PY'
import hashlib, json, urllib.request
from pathlib import Path
meta = json.load(urllib.request.urlopen(
    "https://ultredex.ultredex.workers.dev/snap/udx046/meta.92496da7.json"))
root = Path("deploy/stage/snap/udx046")
bad = []
n = 0
for rel, want in sorted(meta["sha256"].items()):
    if not rel.startswith("pts/"):
        continue
    n += 1
    p = root / rel
    if not p.is_file():
        bad.append(rel + " MISSING")
        continue
    got = hashlib.sha256(p.read_bytes()).hexdigest()
    if got != want:
        bad.append(rel + " HASH")
print(f"pts {n} bad {len(bad)}")
print("\n".join(bad))
raise SystemExit(1 if bad else 0)
PY
# only after that prints "pts 75 bad 0":
#   cd wr && npx wrangler deploy
# then upload the same snap/udx046/pts files onto Worker v1
# (this repo has no wrangler config with "name": "v1")
```

After deploy, `GET /snap/udx046/pts/ddc57ce603f3.a1a5653d.json` (Starbucks) and `GET /snap/udx046/pts/6f2290646a46.fea2549d.json` (7-Eleven) should return 200 JSON with `scale`, `n`, `dx`, and `dy`. I did not deploy, upload, or query Neon.
