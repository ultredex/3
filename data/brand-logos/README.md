# Brand logos, batch 1 (migration 0023)

Written 2026-11-27 (America/New_York). Migration: `migrations/0023_brand_logos_batch1.sql`. Test:
`tools/verify/brand_logos_batch1_test.sh` (shared schema `tools/verify/local_schema.sql`).
Citations for the nine files (brand, image source URL, license, attribution) are only in the table below.
Brands that still have locations and no logo or thumb: `tools/sql/logoless_brands.sql`. How to run it is below.

## What it does

Nine brands that show the generic glyph get a logo from Wikimedia Commons, stored the way
`migrations/0009_college_logos.sql` stores college logos: one `dex.image` row (`role` logo, `url` NULL, `file` = the Commons
file name, `license_id` pd, `license_raw` = the exact Commons license template, `attribution` = the Commons author field,
`source_url` = the Commons file page, `is_trademark` true) and `dex.org.thumb_image_id` set to it. `dex.image_x` builds
`https://commons.wikimedia.org/wiki/Special:FilePath/<file>`; the snapshot exporter reads that URL for the listing `th`
and the profile `thumb` when the image is public, not `fair-use`, and https (all nine are). No image files are stored in
the repo (same as the 3,000+ existing logos). `dex.change` gets one row per image and one per thumb; the source is
`wikimedia-commons-brand-logos-2026-11-27`.

## Citation tables (all batches)

Each loaded table below has four columns only: Brand, License (the dex license id plus the templates on the source file
page), Attribution (as stored in `dex.image.attribution`) and Source (the file page, or for the brand's own files the brand page; it is `dex.image.source_url`).
Hash, size and pixel columns were dropped: Commons logos are fetched live by file name, and the logos hosted in the repo
(batch 5) carry the first 8 hex digits of their sha256 in the file name and the full sha256 in `dex.image.sha256`. The
entity ids, Commons file names and license text per brand are in the migration for the batch. Caveats that the dropped
columns carried: ShopRite is tagged `{{PD-logo}}` (not PD-textlogo) and has a graphic, so lower confidence; Publix and
Starbucks come from third-party logo sites and rest on the PD-textlogo originality threshold; McDonald's was re-tagged
PD-textlogo on Commons from an en.wikipedia fair-use upload; Family Fare has no `{{Trademarked}}` tag and is a JPG;
Comcast Business is wide (about 3:1), good for lists and profiles, not round markers.

## Rules applied

Allowed: a Commons file whose own file page carries a free or public-domain template (read from the Commons API: extmetadata
and wikitext), or an official press kit / site SVG whose published terms allow reuse. Not allowed: non-free or fair-use
files (en.wikipedia uploads), redrawn or generated logos, historical logos (Wikidata end-dated or named by year), a CC0 or
other tag that only a third-party uploader attached. Each logo was also viewed and compared with the brand's current mark.
Every file here is tagged `{{PD-textlogo}}` (ShopRite `{{PD-logo}}`) plus `{{Trademarked}}`: the copyright is waived or
absent, the trademark is not. Showing it as a brand identifier is how the dex uses it; it must not imply endorsement.

Superseded for brand marks on 2026-12-02: Ultredex treats a brand's current logo, shown to identify that brand, as fair
use, so the non-free/fair-use exclusion above no longer holds a brand back (see batch 5). Wrong-entity and
historical-only marks are still held. Nobody is asked for permission.

## Loaded (9)

| Brand | License | Attribution | Source |
|---|---|---|---|
| Aldi Süd | pd (PD-textlogo, Trademarked) | Unknown author | [File:Aldi Süd 2017 logo.svg](https://commons.wikimedia.org/wiki/File:Aldi_Süd_2017_logo.svg) |
| Publix | pd (PD-textlogo, Trademarked) | Unknown author | [File:Publix Retail Logo.png](https://commons.wikimedia.org/wiki/File:Publix_Retail_Logo.png) |
| Safeway | pd (PD-textlogo, Trademarked) | Unknown author | [File:Safeway logo.svg](https://commons.wikimedia.org/wiki/File:Safeway_logo.svg) |
| Whole Foods Market | pd (PD-textlogo, Trademarked) | Unknown author | [File:Whole Foods Market logo.svg](https://commons.wikimedia.org/wiki/File:Whole_Foods_Market_logo.svg) |
| Stop & Shop | pd (PD-textlogo, Trademarked) | Unknown author | [File:Stop & Shop Logo.svg](https://commons.wikimedia.org/wiki/File:Stop_&_Shop_Logo.svg) |
| ShopRite | pd (PD-logo, Trademarked) | ShopRite Co. | [File:ShopRite Logo.png](https://commons.wikimedia.org/wiki/File:ShopRite_Logo.png) |
| Winn-Dixie | pd (PD-textlogo, Trademarked) | Winn-Dixie | [File:Winn-Dixie logo (new).svg](https://commons.wikimedia.org/wiki/File:Winn-Dixie_logo_(new).svg) |
| Hy-Vee | pd (PD-textlogo, Trademarked) | Unknown author | [File:Hy-Vee logo.svg](https://commons.wikimedia.org/wiki/File:Hy-Vee_logo.svg) |
| Meijer | pd (PD-textlogo, Trademarked) | Meijer, Inc. | [File:Meijer logo.svg](https://commons.wikimedia.org/wiki/File:Meijer_logo.svg) |

`dex.image.license_raw` for each file is `Public domain (<template>); restrictions: trademarked ({{Trademarked}})`, with `<template>` the license template in the table. ShopRite is `Public domain ({{PD-logo}}); restrictions: trademarked ({{Trademarked}})`. Meijer is `Public domain ({{PD-textlogo|simple}}); restrictions: trademarked ({{Trademarked}})`. The other seven are `Public domain ({{PD-textlogo}}); restrictions: trademarked ({{Trademarked}})`. The image source URL is the Commons file page linked above. `dex.image_x` builds `https://commons.wikimedia.org/wiki/Special:FilePath/<file>` from the file name (spaces become underscores).

Why each file (current logo, not a historical one):

- Aldi Süd: Wikidata P154 preferred-rank value, valid from 2017 with no end date; the 2006 logo (Aldi Süd Logo (2006).svg) ends 2017 and is not used. Also Wikidata P8972 (small logo).
- Publix: Wikidata P154 value (first of two; the other is the wordmark Publix Logo.svg). Chosen for the square green-circle "p" mark: it stays legible at map-marker size, the wordmark does not.
- Safeway: Only Wikidata P154 value.
- Whole Foods Market: Only Wikidata P154 value.
- Stop & Shop: Only Wikidata P154 value.
- ShopRite: Only Wikidata P154 value. Replace with a vector file if one with a stronger PD basis appears.
- Winn-Dixie: No Wikidata P154. Same red check-mark wordmark as the official 2026 logo File:Winn-Dixie logo 2026.jpg (PD-textlogo, from winndixie.com); chosen over the jpg because it is a transparent SVG.
- Hy-Vee: Only Wikidata P154 value.
- Meijer: Only Wikidata P154 value.

Lower-confidence notes: ShopRite (`{{PD-logo}}`, uploaded from the third-party site Logonoid, mark has a graphic) and
Publix and Meijer (Commons Source field is the third-party site Brands of the World). The PD basis is the Commons
community's threshold-of-originality call, not an owner release. Swap in a vector file with a stronger basis if one appears.
Aldi Süd: the file is the ALDI SÜD variant (the entity's own Wikidata logo); US stores use the same mark without "SÜD".

## Held (4): nothing written

- **Wawa** (wikidata:Q5936320, 1318 points): No Wikidata P154 and no Wawa logo file on Wikimedia Commons (searched file names, search and categories). The only Wawa logos are en.wikipedia non-free uploads. wawa.com Terms of Use (https://www.wawa.com/terms) forbid copying or displaying Wawa content, logos included, without written permission, and the Public Relations page (https://www.wawa.com/about-us/public-relations) publishes no logo reuse terms. Needs written permission from public.relations@wawa.com.
- **Quality Inn** (wikidata:Q113152195, 1551 points): No Wikidata P154. The only Commons files are (a) Quality Inn logo 1990.svg, a historical logo, and (b) Quality Inn Logo.png, tagged {{cc-zero}} by a third-party uploader (Jiblolds, 2025, who mostly uploads album-art files) who names Choice Hotels International as author. Choice never released it; the CC0 tag is unverifiable. Choice Hotels Terms of Use (https://www.choicehotels.com/legal/terms-of-use, section 6B) allow only unmodified download for the user's own device and need written consent for any other use. Needs permission from Choice Hotels, or an official CC0/open-license statement.
- **Comfort Inn** (wikidata:Q113152349, 1254 points): Wikidata P154 is File:Strašnice Comfort Hotel logo.jpg, which is the logo of a different (Czech) hotel, not the brand. The only brand file on Commons is Comfort Inn logo 1990.svg, a historical logo (Choice rebranded Comfort recently, per media.choicehotels.com/comfort-press-kit). Choice Hotels Terms of Use need written consent for reuse. Needs permission from Choice Hotels.
- **DoubleTree by Hilton** (wikidata:Q2504643, 605 points): No Wikidata P154 and no DoubleTree logo file on Commons (searched titles, search and categories). Hilton publishes a media library (https://stories.hilton.com/doubletree-by-hilton/media-library) but no reuse terms for logos; the brand spec sheet (doubletreespecs.pdf) says the name and logo are registered trademarks of Hilton Hospitality, Inc. Needs written permission from Hilton.

## Already have a thumb in production (3): nothing to do

These were on the batch-1 list but already have a public Commons logo (license pd) set as thumb; the live snapshot udx046
(2026-11-10) predates them, so they appear at the next export.

- Fairfield by Marriott (wikidata:Q5430314, 1470 points): image 12766, `Fairfield by Marriott logo.png`
- Residence Inn by Marriott (wikidata:Q7315394, 979 points): image 12771, `Residence Inn logo.svg`
- Marriott Hotels & Resorts (wikidata:Q3918608, 651 points): image 12760, `Marriott hotels logo14.svg`

## Sources read for the held brands (2026-11-27)

- Wawa Terms of Use: https://www.wawa.com/terms (section 2, section 8); Public Relations page: https://www.wawa.com/about-us/public-relations
- Choice Hotels Terms of Use (effective 2026-08-25): https://www.choicehotels.com/legal/terms-of-use (section 6B, section 7);
  media center: https://media.choicehotels.com/image-gallery
- Hilton media library: https://stories.hilton.com/doubletree-by-hilton/media-library
- Commons searches (file-name prefix, full-text, category members) for Wawa, DoubleTree, Quality Inn, Comfort Inn, Winn-Dixie.

## Logo-less brands still to do

Brands with map locations and no logo or thumb are not stored as a file. `tools/sql/logoless_brands.sql` is one read-only SELECT. It lists kind `brand` where `n_points` > 0 (the location count), `thumb_image_id` is null, and there is no `dex.image` row with role `logo`.

Columns match the 2026-11-27 census: `rank`, `entity_id`, `name`, `country`, `n_points`, `store_points(n_points>=2)`, `website`. `store_points(n_points>=2)` is `yes` when `n_points` >= 2 and `no (1 point)` when there is a single point. Rank is `n_points` descending, then `entity_id`. That census also had `wikidata_P154 (logo)` and `wikidata_P8972 (small logo)`, filled from a one-time Wikidata read. Those values are not in `dex`, so the query does not return them.

Run it from a checkout. The file does not open a connection and does not write:

```
psql -v ON_ERROR_STOP=1 -f tools/sql/logoless_brands.sql
```

`psql` uses its usual connection settings. Do not commit the output.

## Test

`tools/verify/brand_logos_batch1_test.sh` loads the shared trimmed schema `tools/verify/local_schema.sql` and a handful of synthetic rows per case (the nine targets, the four held brands, the three that already have a thumb, and one extra org that already has a thumb). It applies the migration, checks the exporter's thumb join, re-runs it (no-op), and checks that a brand with an existing thumb is skipped and that a wrong database fails closed. Throwaway local Postgres only.

## Batch 2 (migration 0024)

Written 2026-11-27 (America/New_York). Migration: `migrations/0024_brand_logos_batch2.sql`. Test:
`tools/verify/brand_logos_batch2_test.sh`. Stacks after 0023 but does not depend on its image or org rows; it only
shares the `dex.source` row `wikimedia-commons-brand-logos-2026-11-27`, upserted with `ON CONFLICT DO NOTHING`. Same
storage as batch 1 (Commons file name on `dex.image`, `thumb_image_id` set, 0005 ledger). Citations for batch 2 are
in this section; there is no separate TSV.

Rules: the same as batch 1 above. Every license was read from the Commons file page (extmetadata and wikitext), not from
Wikidata P154 alone, and each file was compared with the brand's current logo.

### Loaded (5)

| Brand | License | Attribution | Source |
|---|---|---|---|
| Starbucks | pd (PD-textlogo, Trademarked) | Unknown author | [File:Starbucks coffee wordmark.png](https://commons.wikimedia.org/wiki/File:Starbucks_coffee_wordmark.png) |
| McDonald's | pd (PD-textlogo, Trademark) | McDonald's | [File:McDonald's Golden Arches.svg](https://commons.wikimedia.org/wiki/File:McDonald's_Golden_Arches.svg) |
| Crowne Plaza | pd (PD-textlogo, Trademarked) | Unknown author | [File:Crowne Plaza logo.svg](https://commons.wikimedia.org/wiki/File:Crowne_Plaza_logo.svg) |
| Ralphs | pd (PD-textlogo, Trademarked) | Ralphs | [File:Ralphs.svg](https://commons.wikimedia.org/wiki/File:Ralphs.svg) |
| Giant Food | pd (PD-textlogo, Trademark) | The original uploader was SchuminWeb at English Wikipedia. | [File:Giant Food logo.svg](https://commons.wikimedia.org/wiki/File:Giant_Food_logo.svg) |

Why each file (current logo, not a historical one):

- **Starbucks**: Only Wikidata P154 value (role qualifier: wordmark, Q837816). WORDMARK ONLY: the siren is the brand's main mark and no free siren exists on Commons (Category:Starbucks logos has only wordmarks, Frappuccino and Ethos logos; File:Starbucks Siren.jpg is a CC0 photo of a siren sign, not a license to the logo). Text-only lettering, so the PD-textlogo basis is the strongest of the set. 578x63, so it is unreadable below about 100 px wide: use it in lists and profiles on a white pill, not in a round map marker. Alternative with the same license: Starbucks-wordmark-green.svg (vector, green, uploaded 2026-09-22 from brandlogos.net, no Trademarked tag).
- **McDonald's**: Wikidata P8972 (small logo) preferred value, and the file the dex185 app patch already uses (same 389-byte SVG). Wikidata P154 lists it with an end date of 2020 because the 2020 lockup adds the "i'm lovin' it" slogan (McDonald's with slogan 2020.svg); the arches themselves are unchanged and are the brand mark in current use. Alternative with the same license: McDonald's square 2020.svg (arches on the red tile).
- **Crowne Plaza**: No Wikidata P154. Matches the current logo (oval flag emblem of three wavy lines above CROWNE PLAZA, in use since about 2013 and kept in the 2018 identity refresh, Design Week 2018-02-01). The other Commons file, Crowne Plaza Hotels & Resorts - Logo.png, is a self-uploaded CC BY-SA 3.0 claim over a trademark and is not used. Lower confidence: the mark has a small graphic emblem, tagged PD-textlogo by the Commons uploader.
- **Ralphs**: Only Wikidata P154 value; red oval with white script, still the banner logo. Kroger is adding its fruit-cart icon next to or inside the oval on remodeled stores in 2026 (Retail Watchers threads, North Coast Current 2026-06-19), but the oval remains the Ralphs logo and no standalone replacement exists.
- **Giant Food**: Only Wikidata P154 value. Giant Food of Landover (Maryland), not The Giant Company of Carlisle (a different entity with its own logo). Still current: introduced 2008-08-21 (Baltimore Sun, Supermarket News), and the 2025 "old logo is coming back" post was an April Fools joke. This stacked version is nearly square, so it reads best at small size; Giant Food 2008 logo.svg is the horizontal version of the same mark (also PD-textlogo + PD-shape).

**Starbucks is the wordmark only, and it is for list and profile use, not round map markers.** The wordmark
(`Starbucks coffee wordmark.png`) is a valid `{{PD-textlogo}}` file (plain lettering; Wikidata P154 with role "wordmark").
It is 578x63, unreadable below about 100 px wide: show it on a white pill in lists and profiles. The brand's main mark is
the siren, and no free siren exists on Commons (Category:Starbucks logos holds only wordmarks, the Frappuccino logo and an
Ethos Water logo; File:Starbucks Siren.jpg and File:STARBUCKS logo (monochrome).jpg are photographs of signs, not a license
to the logo). The local app file `/img/logos/starbucks-siren.svg` (stage-only, dex185 patch) was copied from starbucks.com
`/assets/icons/siren.svg` on 2026-11-10; its header says there is no Commons licence, the hold was lifted for Directory
location-list row icons only, and it is "Not stacked into the snapshot or Neon. (c) Starbucks Coffee Company. All rights reserved."
That file cannot back a DB row. In the app, `_udxLocalLogo()` still shows the siren first, so the wordmark only appears where
nothing overrides it. Markers should keep using the local siren until Starbucks gives permission.

McDonald's uses the same 389-byte file the dex185 app patch already ships (`app/public/img/logos/mcdonalds-golden-arches.svg`),
byte-identical to the Commons file (sha1 `c0959f14b3462e472663ef3f97ae1662bbe6fd64`, checked 2026-11-27). The patch is
`dex185-mcdonalds-logo.patch` (local commit 315fc092).

Lower-confidence notes: Crowne Plaza (the mark has a small emblem; the uploader's PD-textlogo call), Giant Food (graphic fruit
bowl, PD-textlogo/PD-shape call), McDonald's (the file started on en.wikipedia under a fair-use rationale in 2009 and was
re-tagged PD-textlogo on Commons; arches are plain geometry). The PD basis is the Commons community's threshold-of-originality
call, not an owner release. At 24 to 48 px McDonald's, Ralphs and Giant Food read well; the Starbucks wordmark and Crowne Plaza
are lettering and need a white pill, not a round marker.

### Held (5): nothing written

- **Sleep Inn** (wikidata:Q69588194, 384 points): The only current-looking Commons file is File:Sleep in 2019.svg (Wikidata P154; it matches the 2019 logo Choice announced on 2019-05-02). It is tagged {{PD-textlogo}} and {{Trademarked}}, but the Commons Source field is "Logos fandom" (a third-party wiki) and the file page still carries a pending {{licensereview}} tag. A pending license review and a fandom-wiki origin do not count as verified. The 1989 files (Sleep Inn logo 1989.svg and the abbreviated one) are historical and not used. Choice Hotels Terms of Use (https://www.choicehotels.com/legal/terms-of-use, section 6B) need written consent for reuse. Needs a completed Commons license review, or an official file with a free license, or written permission from Choice Hotels.
- **Econo Lodge** (wikidata:Q5333330, 530 points): No Wikidata P154. All three Commons files (Econo Lodge logo 1989.svg, Econo-Lodge-old-logo.svg, Econolodgelogo.png) are the old red-text-in-a-red-frame logo; the Commons description of Econolodgelogo.png says it "was used through 2007". Choice introduced the current logo in May 2007 (red badge, white lettering, yellow "E" swirl above it; https://media.choicehotels.com/2007-05-15-Choice-Hotels-Unveils-New-Econo-Lodge-Logo-To-Better-Convey-Brands-More-Contemporary-Sleek-Amenities-and-Offerings), and it is not on Commons. Loading the old one would put a historical logo on the profile. Choice Hotels Terms of Use (https://www.choicehotels.com/legal/terms-of-use, section 6B) need written consent for reuse. Needs permission from Choice Hotels, or a current logo file with a free license.
- **Candlewood Suites** (wikidata:Q5032010, 445 points): No Wikidata P154 or P8972 and no Candlewood Suites logo file on Wikimedia Commons (searched file titles and descriptions, Category:Candlewood Suites has 6 photos, Category:InterContinental Hotels Group logos has none for it). IHG's terms of use (https://www.ihg.com/content/gb/en/customer-care/tc.html; wording from a search snippet, the page itself returned 403 to this box) say IHG trademarks and logos may not be used or displayed publicly without prior written permission. Needs permission from IHG.
- **InterContinental** (wikidata:Q1825730, 251 points): No Wikidata P154 or P8972 and no InterContinental brand logo on Commons. The only nearby files are the parent company's logos (InterContinental Hotels Group logo 2017.svg, IHG Hotels & Resorts logo.svg), which are a different entity and would show the wrong logo, so they are not used. IHG terms as for Candlewood Suites. Needs permission from IHG.
- **Hannaford Bros. Co.** (wikidata:Q5648760, 189 points): No Wikidata P154 or P8972 and no Hannaford logo on Commons (Category:Hannaford supermarkets has 18 store photos and no logo). Hannaford's Terms of Use (https://www.hannaford.com/custserv/custserv.jsp?pageName=Terms; wording from a search snippet, the page returned 403 to this box) prohibit using its names, marks and logos except as expressly permitted. Needs permission from Hannaford (Ahold Delhaize).

Still held from batch 1 (unchanged): Wawa, Quality Inn, Comfort Inn, DoubleTree by Hilton. Also held, though not a formal
batch-1 or batch-2 target: **Comfort Suites** (wikidata:Q55525150, 532 points) — its Wikidata P154 is the same Czech-hotel
file as Comfort Inn's. Nobody was contacted.

### Test

`tools/verify/brand_logos_batch2_test.sh` uses the same shared schema as the batch-1 verifier,
`tools/verify/local_schema.sql`. Fixtures are in the shared file
`tools/verify/brand_logos_fixtures.sql` (minimal synthetic rows, not copies of production rows;
also used by the batch-3 verifier). The test applies
0023 then 0024, checks the exporter's thumb join, re-runs both (no-ops), applies 0024 alone and then 0023, skips a brand
that already has a thumb, and checks that a wrong database fails closed. See the PR body for the run output and size figures.

# Brand logos, batch 3 (migration 0025)

Written 2026-11-28 (America/New_York). Migration: `migrations/0025_brand_logos_batch3.sql`. Test:
`tools/verify/brand_logos_batch3_test.sh` (shared schema `tools/verify/local_schema.sql`).
Citations for this batch are in this section only (no per-batch TSV).
Brands that still have locations and no logo or thumb: `tools/sql/logoless_brands.sql`.

## What it does

Six more brands that show the generic glyph get a logo from Wikimedia Commons, stored the same way as batches 1 and 2
(`role` logo, `url` NULL, `file` = the Commons file name, `license_id` pd, `license_raw` = the exact Commons license
templates, `attribution` = the Commons author field, `source_url` = the Commons file page, `is_trademark` true,
`retrieved_at` 2026-11-28) and `dex.org.thumb_image_id` set to it. The shared source row
`wikimedia-commons-brand-logos-2026-11-27` is upserted (`ON CONFLICT DO NOTHING`); 0025 does not depend on 0023 or
0024's image or org rows. Nothing is deleted or overwritten. Re-run is a no-op once all six have a thumb.

Licenses were read from each Commons file page (API extmetadata and wikitext) on 2026-11-28, not from the Wikidata P154
claim alone. Each file was compared with the brand's current mark. Production orgs (read-only SELECT on
`br-sparkling-river-b445pvqb`) all six match `entity_id` + `wikidata_q` + kind `brand`, and none already has a thumb or
a logo image.

## Loaded (6)

| Brand | License | Attribution | Source |
|---|---|---|---|
| Food 4 Less | pd (PD-textlogo, Trademarked) | Food 4 Less | [File:Food4Less logo.svg](https://commons.wikimedia.org/wiki/File:Food4Less_logo.svg) |
| Family Fare | pd (PD-textlogo) | Family Fare | [File:Family fare 2022.jpg](https://commons.wikimedia.org/wiki/File:Family_fare_2022.jpg) |
| Lunds and Byerlys | pd (PD-textlogo, Trademarked) | Lunds & Byerlys | [File:Lunds & Byerlys logo.svg](https://commons.wikimedia.org/wiki/File:Lunds_%26_Byerlys_logo.svg) |
| Graduate by Hilton | pd (PD-textlogo, trademark) | Graduate Hotels | [File:Graduate Hotels logo.svg](https://commons.wikimedia.org/wiki/File:Graduate_Hotels_logo.svg) |
| Waldorf Astoria Hotels and Resorts | pd (PD-textlogo, Trademarked) | Waldorf Astoria Hotels & Resorts | [File:WaldorfLogo.svg](https://commons.wikimedia.org/wiki/File:WaldorfLogo.svg) |
| Even Hotels | pd (PD-logo, Trademarked) | Even Hotels | [File:Even-tm-endorsed-logo-evergreen-rgb-en.png](https://commons.wikimedia.org/wiki/File:Even-tm-endorsed-logo-evergreen-rgb-en.png) |

Uploader and date per Commons: Food 4 Less: Alpha Quadrant, 2012-02-06; Family Fare: Circeus, 2022-05-04; Lunds and Byerlys: Benstown, 2018-08-16; Graduate by Hilton: Hinnk, 2025-11-29 (FileImporter from en.wikipedia); Waldorf: Instant Null, 2018-11-16 (transferred from en.wikipedia); Even Hotels: AmyStorey, 2023-05-01 (FileImporter from en.wikipedia).

Why each file:

- **Food 4 Less**: Only Wikidata P154 value; the well-known black "Food" / yellow "4" / black "LESS" wordmark, still in use (Commons Category:Food 4 Less includes this file next to current storefront photos). Reads clearly at 80 px.
- **Family Fare**: Only Wikidata P154 value, described as the 2022 logo. The older Commons file Family fare.png (2015, "FAMILY FARE SUPERMARKETS" with a heart over the I, source familyfare.spartanstores.com) is the pre-rebrand mark and is not used. The 249x110 JPEG is small but matches the current official stacked wordmark and is readable at list size.
- **Lunds and Byerlys**: Current horizontal lockup (green L&B circle + wordmark), confirmed against the live site SVG. Prefer the SVG over Lunds and Byerlys logo.jpg (stacked version of the same mark, also PD-logo). At marker size the circle monogram is the distinctive part; the wide wordmark is better in lists.
- **Graduate by Hilton**: Current post-acquisition lockup ("Graduate" script + "BY HILTON"), sourced from the live Hilton brand page. Readable at 80 px. There is no separate Commons file of a pre-Hilton Graduate wordmark that we needed to avoid.
- **Waldorf Astoria**: Current stacked brand mark, in Category:Hilton Worldwide logos. File:Waldorf-Astoria-Logo.svg is the same design at a 35x41 default size (from a Travel+Leisure PDF, German Wikipedia); it is a real SVG and would scale, but WaldorfLogo.svg is the better, larger file from hilton.com. Per-hotel wordmarks (Waldorf Astoria NY / Miami / Atlanta Buckhead / Washington DC) are different entities and were not used. The monogram is usable in a round marker; the full stacked lockup is fine in lists and profiles.
- **Even Hotels**: Current four-bar + EVEN identity (Lippincott, 2014; still the mark after the 2023 prototype refresh). The Commons file is the official-looking "tm-endorsed" / "evergreen" lockup with "AN IHG HOTEL". A 2025 "EVEN Hotels by IHG logo.svg" exists only as a fair-use local file on en.wikipedia, not on Commons, and was not used. {{PD-logo}} is the same template used for ShopRite in batch 1.

## Held in this pass (27, nothing written)

Screened the proposed 15, plus Family Fare, Lunds and Byerlys, Graduate by Hilton and Waldorf Astoria, and continued down the 2-or-more-points list through Martin's and Mariano's (about 33 brands in all) until 6 loadable logos were found.

No Commons logo file (or only a parent-company / wrong-entity / Wikipedia-local fair-use file). Nobody was contacted; official site SVGs without a Commons free-license page or explicit reuse terms were not used.

- **Ascend Hotel Collection** (wikidata:Q113152464, nid 85, 248 points): No P154/P8972. Category:Choice Hotels logos has no Ascend file.
- **Tribute Portfolio** (wikidata:Q92021343, nid 34, 219 points): No P154/P8972. Category:Marriott International logos has no Tribute file.
- **City Express** (wikidata:Q109329542, nid 8, 181 points): No P154/P8972 and no City Express hotel-brand logo on Commons (search hits are transit "City Express" marks).
- **CVS Pharmacy y más** (wikidata:Q136695801, nid 4, 170 points): A distinct Spanish-language banner (cvs.com/content/ymas; Commons has only storefront photos). CVS Pharmacy / CVS Health logos (CVS Logo 2016.svg, CVS Pharmacy Alt Logo.svg, etc.) belong to a different entity and were not used.
- **Food City** (wikidata:Q16981107, nid 160, 153 points): The K-VA-T chain. en.wikipedia has File:Food City logo.svg, which is not on Commons (local fair-use). Category:Food City (K-VA-T) is 16 store photos and no logo. Not to be confused with Food City of Arizona (Q130253202, nid 174, 45 points), which also has no Commons logo.
- **Garner Hotels** (wikidata:Q136125302, nid 72, 147 points): No P154/P8972 and no Commons file. IHG's site has garner-grey-logo.png; that is not on Commons and was not used.
- **JW Marriott Hotels** (wikidata:Q1067636, nid 21, 143 points): No P154/P8972 and no JW brand logo in Category:Marriott International logos.
- **The Luxury Collection** (wikidata:Q2412604, nid 31, 143 points): No P154/P8972 and no Luxury Collection file on Commons.
- **MainStay Suites** (wikidata:Q113152432, nid 95, 140 points): No P154/P8972. Category:Choice Hotels logos has no MainStay file.
- **Ritz-Carlton** (wikidata:Q782200, nid 32, 128 points): No brand-level P154. Commons has only per-hotel marks (The-Ritz-Carlton-Berlin-Logo.svg, Hotel de la Paix Geneva) and unrelated Ritz marks (cigarettes, crackers, colleges). Same class of mistake as the Comfort Inn Czech-hotel file; not used.
- **Suburban Studios** (wikidata:Q113152401, nid 96, 115 points): No P154/P8972. Category:Choice Hotels logos has no Suburban Studios file. File:Suburban-Logo.jpg is a different, unidentified CC0 mark.
- **Brookshire Grocery Company** (wikidata:Q4975085, nid 167, 106 points): en.wikipedia has File:Brookshire Grocery Co logo.svg, not on Commons. File:Brookshirebrothers.png is Brookshire Brothers, a different company.
- **Avid Hotels** (wikidata:Q60749907, nid 67, 93 points): No P154/P8972. Commons "Avid" logos are Avid Technology (video software), the wrong entity. IHG's avid.svg is not on Commons and was not used.
- **Marriott Vacation Club International** (wikidata:Q6772996, nid 24, 89 points): en.wikipedia has File:MarriottVacationClub.svg, not on Commons. Category:Marriott Vacation Club is property photos only.
- **Roundy's Supermarkets, Inc. (Milwaukee)** (wikidata:Q7371288, nid 106, 78 points): No P154/P8972 and no Roundy's logo on Commons.
- **WoodSpring Suites** (wikidata:Q30672853, nid 93, 71 points): No P154/P8972 and no Commons logo.
- **Protea Hotels** (wikidata:Q17092570, nid 26, 66 points): No P154/P8972. File:Logo Protea-02.png is a French training organization ("PROTEA Professionnels & Techniciens de l'Avenir"), Category:Unidentified logos, and is the wrong entity. Category:Protea Hotels by Marriott is hotel photos only.
- **Holiday Inn Resort** (wikidata:Q111485210, nid 81, 60 points): No P154/P8972 and no Resort-specific logo. Holiday Inn / Holiday Inn Express / Garden Court files are different brands and were not used.
- **QFC** (wikidata:Q7265425, nid 104, 59 points): File:QFC Logo.png is the Qatar Financial Centre (wrong entity; CC BY-SA 4.0 self-upload). en.wikipedia has File:QFC logo.svg and File:Quality Food Centers (logo).svg, not on Commons (local fair-use).
- **Buc-ee's** (wikidata:Q4982335, nid 47, 57 points): No P154/P8972. Category:Buc-ee's is store and mascot photos, no logo file.
- **Marriott Executive Apartments** (wikidata:Q72636824, nid 23, 56 points): Wikidata P154 is Marriott hotels logo14.svg, the parent Marriott Hotels & Resorts mark (wrong entity, same class of mistake as attaching a parent IHG or Marriott logo). Not used. Category:Marriott Executive Apartments is building photos only.
- **United Supermarkets** (wikidata:Q17108901, nid 123, 53 points): en.wikipedia has File:United Supermarkets logo.svg, not on Commons. File:United Super Markets Holdings Logo.png is a Japanese company, the wrong entity.
- **Yesway** (wikidata:Q75851666, nid 196706, 52 points): No P154/P8972 and no Commons logo.
- **Vignette Collection** (wikidata:Q135527452, nid 71, 51 points): No P154/P8972 and no Commons logo. IHG's vignette.svg is not on Commons and was not used.
- **Food City** (wikidata:Q130253202, nid 174, 45 points): Arizona ethnic/specialty chain (mifoodcity.com), a different entity from the K-VA-T Food City above. No Commons logo.
- **Mariano's** (wikidata:Q55622168, nid 110, 39 points): No P154/P8972 and no Mariano's supermarket logo on Commons (search hits are unrelated people and sports clubs).
- **Martin's** (wikidata:Q123028492, nid 137, 34 points): File:Martin's logo.svg is a pre-2020 3-D red MARTIN'S wordmark (source a martinsfoods.com store PDF, author Giant-Carlisle, correct entity). In February 2020 The GIANT Company refreshed every banner so that a leaf forms part of the "A" (Ahold Delhaize newsroom, 2020-02-26). The Commons file does not have the leaf, so it is historical and was not loaded.

Still held from earlier batches (unchanged): Wawa, Quality Inn, Comfort Inn, Comfort Suites, DoubleTree by Hilton, Sleep Inn, Econo Lodge, Candlewood Suites, InterContinental, Hannaford. Nobody was contacted.

## Test

`tools/verify/brand_logos_batch3_test.sh` uses the same shared schema as the batch-1 and batch-2 verifiers,
`tools/verify/local_schema.sql`. Fixtures are in the shared file
`tools/verify/brand_logos_fixtures.sql` (minimal synthetic rows, not copies of production rows;
also used by the batch-2 verifier). The test applies
0023 then 0024 then 0025, checks the exporter's thumb join, re-runs all three (no-ops), applies 0025 alone and then 0024
and 0023, skips a brand that already has a thumb, and checks that a wrong database fails closed.

# Brand logos, batch 4 (migration 0026)

Written 2026-11-28 (America/New_York). This change covers two screenings: the 17 remaining brands that have
2 or more map points (all held; folded in from the earlier docs-only screening), and the 255 brands with
exactly one store point and no thumb, screened in the order Pennsylvania, then the rest of the Northeast
(NY, NJ, DE, MD, CT, RI, MA, VT, NH, ME), then the other 19 US 1-point brands, then the 231 non-US brands
(prioritising those with a Wikidata QID and a Commons category). Citations and hold reasons are in this
section only (no per-batch TSV). Brands that still have locations and no logo or thumb:
`tools/sql/logoless_brands.sql`.

Licenses and file pages were read from the Commons API (extmetadata and wikitext) on 2026-11-28, not from a
Wikidata P154 claim alone. Official sites were used only to check whether a candidate mark is current, not as
a database source. The state of a US 1-point brand's point is `left(dex.org_location.county_geoid, 2)` (state
FIPS) on a read-only production SELECT. Nobody was contacted.

## 1-point brands: screening scope

255 brands have exactly one point and no thumb or logo image (production, 2026-11-28): 1 in Pennsylvania,
4 in the rest of the Northeast, 19 elsewhere in the US (including Puerto Rico), and 231 whose point is
outside the US or has no US county (Park Plaza Hotels & Resorts is a US org with no location row). All 255
were screened. Wikidata P154/P8972 is present for only a handful (Virgin Plus, current; Telekom Romania
Mobile, ended; Dhiraagu; One NZ still pointing at the old Vodafone mark; One Solutions / Invitech).

### Loaded (10): migration 0026

| Brand | License | Attribution | Source |
|---|---|---|---|
| Comcast Business | pd (PD-textlogo, Trademarked) | Comcast | [File:Comcast Business.png](https://commons.wikimedia.org/wiki/File:Comcast_Business.png) |
| Juno Online Services | pd (PD-textlogo, tm) | Juno Online Services | [File:Juno Online Services logo.svg](https://commons.wikimedia.org/wiki/File:Juno_Online_Services_logo.svg) |
| Page Plus Cellular | pd (PD-textlogo, Trademarked) | Page Plus Cellular | [File:Page Plus Cellular logo.png](https://commons.wikimedia.org/wiki/File:Page_Plus_Cellular_logo.png) |
| Virgin Plus | pd (PD-textlogo, Trademarked) | Virgin Plus | [File:Virgin Plus logo.svg](https://commons.wikimedia.org/wiki/File:Virgin_Plus_logo.svg) |
| Chatr | pd (PD-textlogo, Trademarked) | Chatr Mobile / Rogers Communications | [File:Chatr Mobile logo.svg](https://commons.wikimedia.org/wiki/File:Chatr_Mobile_logo.svg) |
| Public Mobile | pd (PD-textlogo) | Public Mobile | [File:Public-mobile-logo.png](https://commons.wikimedia.org/wiki/File:Public-mobile-logo.png) |
| giffgaff | pd (PD-textlogo) | giffgaff | [File:Giffgaff logo.svg](https://commons.wikimedia.org/wiki/File:Giffgaff_logo.svg) |
| Telkom Indonesia | pd (PD-textlogo, Trademarked) | Telkom Indonesia | [File:Telkom Indonesia logo.png](https://commons.wikimedia.org/wiki/File:Telkom_Indonesia_logo.png) |
| One NZ | pd (PD-textlogo, Trademarked) | One NZ | [File:One NZ wordmark.svg](https://commons.wikimedia.org/wiki/File:One_NZ_wordmark.svg) |
| Park Plaza Hotels & Resorts | pd (PD-textlogo, Trademarked) | Park Plaza Hotels & Resorts | [File:Park Plaza logo.svg](https://commons.wikimedia.org/wiki/File:Park_Plaza_logo.svg) |

### Held (1-point): nothing written

**Pennsylvania:** none held (the one PA brand was loaded).

**Rest of the Northeast (4):**

- **Alcatel-Lucent USA** (wikidata:Q28975931, nid 194293, New Providence NJ): No P154/P8972. The Commons Alcatel-Lucent files are the group's brand mark; this entity is the US subsidiary, so the group mark is a parent-company mark (wrong entity). The brand also ended with the Nokia acquisition (2016).
- **New Jersey Bell Telephone** (wikidata:Q85634526, nid 194471, New Jersey): `File:New Jersey Bell - 1969 Logo.svg` is `{{PD-textlogo}}` but is a user redrawing (author "Drawn by The Navigators") of a company that ended in 1984. Redrawn and historical.
- **American Telegraph & Cable Company** (wikidata:Q117858656, nid 194299, New York City): No P154/P8972 and no Commons logo. A 19th-century company.
- **Time Warner Cable** (wikidata:Q1885099, nid 194569, New York City): `File:Time Warner Cable Spectrum.png` is the 2014–2016 "Time Warner Cable \| Spectrum" lockup, not the TWC mark alone; `File:Comcast-Time Warner Cable Logo.jpg` is a joint Comcast/TWC image. The brand was retired into Spectrum in 2016.

**Other US (17 held of 19):** two loaded above (Juno, Page Plus). The other 17:

- **AT&T Alascom, Allied Wireless, Leap Wireless, Lively, MobileX, Redback Networks, Knology, Silicon Prairie Communications, iWireless, Sunflower Broadband, Suddenlink Communications, Defined Technologies, OneLink Communications:** no Commons logo of the right entity (hits were building photos, unrelated names, or empty). Several are dissolved or rebranded (Redback 2010, iWireless 2018, Leap into Cricket, Suddenlink into Optimum, Lively from GreatCall).
- **Simple Mobile** (wikidata:Q7520717, nid 194534, Irvine CA): `File:Simple Mobile logo.png` (`{{PD-textlogo\|simple}}`, 2019, the boxed "SIMPLE \| Mobile" lockup) is superseded. The live simplemobile.com mark (2026-11-28) is a title-case "Simple Mobile" wordmark; the same media URL now serves that new file.
- **TracFone WirelessICR** (wikidata:Q9089355, nid 194576, Miami FL): the current official mark is `TF_2026_RBG.svg` (title-case "Tracfone", bright navy `#000f9f` and lime `#58ff53`). Commons `TracFone logo (2018).svg` is an earlier, muted colourway; `TracFone.svg` (2022) is the "TRACFONE wireless, inc." corporate lockup; `Tracfone Logo.jpg` is all-caps. The 2026 mark is not on Commons. Official site assets were not used as a database source.
- **SBC Long Distance** (wikidata:Q7388937, nid 195087, San Antonio TX): no entity-specific logo; SBC group marks would be the parent (wrong entity).
- **Southwestern Bell** (wikidata:Q3301294, nid 195118, Dallas TX): only `File:Southwestern Bell - 1969 Logo.svg`, a user redrawing of the 1969 Bell System logo (same author and issue as New Jersey Bell). Historical and redrawn.

**Non-US (224 held of 231):** seven loaded above. The rest were searched by Wikidata (P154/P8972, Commons sitelink, P373) and by Commons prefix and title search for a logo file. Typical hold reasons, with notable examples:

- No Commons logo of the right entity (the large majority), including Tesco Mobile, Asda Mobile, iD Mobile, Utility Warehouse, Thuraya, Jawwal, DTAC, China Unicom, iiNet, TPG Telecom, Pelephone, Airtel India, Claro Brasil, PCCW, Safaricom (the only Commons file is a SeekLogo scrape tagged CC0, not used).
- Wrong entity: Cablevision (Quebec) vs Argentine Cablevisión / US Cablevision; Avantel (Colombia) vs Russian Avantel (`Avantel.svg`); Nordnet (French ISP) vs the Swedish broker (`Nordnet logo 2018.svg`, source nordnetab.com); MTS Serbia vs Russian MTS / Bell MTS; Cellcom Israel vs US Cellcom; CTM Macau vs the Mexican union; Alcatel-Lucent national subsidiaries (parent mark); WIN, Prima, SET, One, XL, Unitel, Beeline and similar short names that hit other companies.
- Historical, redrawn, or superseded: T-Mobile Austria (t-mobile.at now redirects to magenta.at; the brand is Magenta Telekom); Unitymedia (dissolved 2020; the Commons SVG is a user vectorisation); SoftBank Mobile and EMOBILE (rebranded); Numericable, Demon Internet, Beeline Ukraine, Italian SET/STIPEL/TELVE/TETI (ended); Sky México 2016 (live sky.com.mx uses the later colourful Sky wordmark, not the solid-blue 2016 file); Route Mobile (live 2026 official SVG is a new mark with a "Proximus Global" endorsement; the 2020 Commons PNG is the old lockup); Robi Axiata (Commons SVG is the Bengali-only lockup; the current English site uses the Latin "robi" wordmark, which is not on Commons); Telekom Romania Mobile (P154 ended / parent Deutsche Telekom 2022 mark, and the entity has a 2026 dissolution date); One NZ's P154 Vodafone 2017 mark (old name; the One NZ wordmark was loaded instead).
- License or provenance issues: ATM Mobilis (`ATM Mobilis.svg` carries both `{{self\|cc-by-sa-3.0}}` and `{{PD-textlogo}}`); many "own work" CC BY-SA logo uploads (user redrawings), including Cdtlogo.png, Logo Mobilis 2021.png, Yes 4G, Stc Bahrain, Mobitel New Logo, Ikusi; Wikipedia-only files were not used.
- Cellcom Israel (`Cellcom logo English 2022.png`, `{{PD-textlogo}}`, from the investor site) and Smart Axiata (`Smart Axiata.svg`, dated 2013) were not loaded because the current official mark could not be confirmed on the live site (Cellcom is a scripted app shell; Smart's homepage did not expose a comparable logo asset).

## 2+ point brands: 17 held, nothing written

This finishes the list of 74 brands with 2 or more points. After batches 1 to 3, 20 of those 74 have a loadable Commons logo (pending production apply of 0023 to 0025). The other 54 are held, including these 17. Wikidata was queried for P154 and P8972 on all 17 QIDs; only Carrs-Safeway has a P154 value. Official site or press-kit SVGs without a Commons free-license page or explicit reuse terms were not used.



Still held from earlier batches (unchanged): Wawa, Quality Inn, Comfort Inn, Comfort Suites, DoubleTree by Hilton, Sleep Inn, Econo Lodge, Candlewood Suites, InterContinental, Hannaford, and the 27 brands held in batch 3. Nobody was contacted.

## Test

`tools/verify/brand_logos_test.sh` is a shared harness for this batch, using `tools/verify/local_schema.sql` and the shared synthetic fixtures `tools/verify/brand_logos_fixtures.sql` (extended with the ten loaded orgs and a few held ones; no production rows). A fourth near-copy of `brand_logos_batch3_test.sh` was not added. The test applies 0023, 0024, 0025 then 0026, checks the exporter's thumb join, re-runs all four (no-ops), applies 0026 alone and then 0025, 0024 and 0023, skips a brand that already has a thumb, and checks that a wrong database fails closed. The batch-1, batch-2 and batch-3 verifiers stay as they are on main and still pass.

# Brand logos, batch 5: fair-use marks (migration 0029)

Written 2026-12-02 (America/New_York). Migration `migrations/0029_brand_logos_fair_use.sql`; files
`app/public/img/logos/` (separate files-only patch, apply and deploy first); test: the 0029 block of
`tools/verify/brand_logos_test.sh`. Citations are only in the table below.

## What changed

Policy (George, relayed by Ultredex, 2026-12-02; see `handoff/12-fair-use.md`): a brand's current logo, shown to identify
the brand, is fair use. The license holds on Wawa, the Choice, IHG and Hilton brands, Hannaford and the rest are lifted;
no company is contacted. Wrong-entity and historical-only marks are still held. Sourcing covered the top 20 held brands
by store points (plus Suburban Studios, the 21st).

Eleven are loaded. Each is a `dex.image` row with `license_id fair-use`, `is_trademark`, `public`, `url` = the
absolute live-origin URL `https://ultredex.ultredex.workers.dev/img/logos/<brand>-logo.<sha8>.<svg|webp>` (the dex185
static-asset pattern, no R2, no hotlinking), `sha256` of the stored file, and `source_url` = the page it came from; then
`dex.org.thumb_image_id`. DoubleTree, InterContinental and Garner Hotels are the brands' own current files (hilton.com,
digital.ihg.com), over the SVG cap or a small PNG, so they are stored as WebP at most 240 px wide (DoubleTree rendered
from the 97 KB official SVG, InterContinental from the 1.5 MB official SVG, Garner the 160 px PNG kept at its size). The
other eight are the current mark from the English Wikipedia infobox or Commons file page whose description cites the
official source: SVGs with comments, metadata and non-rendering elements removed (pixel-identical render, at most 30 KB).
Nothing redrawn, traced or generated. wawa.com, choicehotels.com and the Marriott pages refuse automated fetches (HTTP
403); the Wawa mark was compared on 2026-12-02 with a screenshot of the live wawa.com header (red script wordmark with the
goose, no disc), and the other seven wiki-sourced marks were not checked against the live sites.

Depends on: (a) `migrations/0028_fair_use_logo_public.sql` (PR #177), which relaxes `image_check1` (public fair-use only
for `is_trademark`, role `logo`, https) and keeps fair-use out of `dex_api.v1_image`; 0029 refuses to run unless
`image_check1` is exactly 0028's definition and the view has the exclusion, and probes with a rolled-back insert; (b) the
files patch deployed; (c) the exporter condition at `app/tools/export_snapshot.py` line 717 allowing fair-use own-origin
trademark logos.

## Loaded (11): migration 0029

| Brand | License | Attribution | Source |
|---|---|---|---|
| Wawa | fair-use (en.wikipedia {{Non-free logo}}) | © Wawa, Inc.; trademark of Wawa, Inc. | [File:Wawa logo.svg](https://en.wikipedia.org/wiki/File:Wawa_logo.svg) |
| DoubleTree by Hilton | fair-use (the brand's own current file) | © Hilton Worldwide Holdings Inc.; trademark of Hilton Worldwide Holdings Inc. | [hilton.com/en/brands/doubletree](https://www.hilton.com/en/brands/doubletree/) (file: `https://www.hilton.com/modules/assets/svgs/logos/DT.svg`) |
| Quality Inn | fair-use (en.wikipedia {{Non-free logo}}) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [File:Quality Inn logo.svg](https://en.wikipedia.org/wiki/File:Quality_Inn_logo.svg) |
| Econo Lodge | fair-use (en.wikipedia {{Non-free logo}}) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [File:Econo Lodge Logo (2007-present).svg](https://en.wikipedia.org/wiki/File:Econo_Lodge_Logo_(2007-present).svg) |
| Candlewood Suites | fair-use (en.wikipedia {{Non-free logo}}) | © InterContinental Hotels Group PLC; trademark of InterContinental Hotels Group PLC | [File:Candlewood Suites by IHG logo.svg](https://en.wikipedia.org/wiki/File:Candlewood_Suites_by_IHG_logo.svg) |
| Sleep Inn | fair-use (file tagged PD-textlogo and Trademarked on Commons) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [File:Sleep in 2019.svg](https://commons.wikimedia.org/wiki/File:Sleep_in_2019.svg) |
| InterContinental | fair-use (the brand's own current file) | © InterContinental Hotels Group PLC; trademark of InterContinental Hotels Group PLC | [ihg.com/intercontinental](https://www.ihg.com/intercontinental/hotels/us/en/reservation) (file: `https://digital.ihg.com/is/content/ihg/ic-logo-updated?fmt=png-alpha`) |
| Garner Hotels | fair-use (the brand's own current file) | © InterContinental Hotels Group PLC; trademark of InterContinental Hotels Group PLC | [garnerhotels.com](https://www.garnerhotels.com/) (file: `https://digital.ihg.com/is/image/ihg/Garner-logo?fmt=png-alpha`) |
| Food City (K-VA-T) | fair-use (file tagged PD-textlogo on en.wikipedia) | © K-VA-T Food Stores, Inc.; trademark of K-VA-T Food Stores, Inc. | [File:Food City logo.svg](https://en.wikipedia.org/wiki/File:Food_City_logo.svg) |
| JW Marriott Hotels | fair-use (en.wikipedia {{Non-free logo}}) | © Marriott International, Inc.; trademark of Marriott International, Inc. | [File:JWMarriott.svg](https://en.wikipedia.org/wiki/File:JWMarriott.svg) |
| Ritz-Carlton | fair-use (en.wikipedia {{Non-free logo}}) | © Marriott International, Inc.; trademark of Marriott International, Inc. | [File:RitzCarlton.svg](https://en.wikipedia.org/wiki/File:RitzCarlton.svg) |

Official page and note from the file manifest (source, owner, date retrieved and asset URL are already in the table; DoubleTree, InterContinental and Garner already link their official page in Source):

- **Wawa** (official page https://www.wawa.com/): enwiki non-free file, infobox of Wawa (company); uploaded 2018-04-04 from a Wawa promotions PDF; 246x108; compared on 2026-12-02 with a screenshot of the live wawa.com header: same red script wordmark with the goose, no yellow disc
- **Quality Inn** (official page https://www.choicehotels.com/quality-inn): enwiki non-free file, infobox of Quality Inn; uploaded/resized 2025-05-31 from the choicehotels.com Quality Inn page; the 1990 file is historical and not used
- **DoubleTree by Hilton**: official SVG from hilton.com (96,554 B, over the 30 KB cap), stored as a 240 px WebP rendered from it
- **Econo Lodge** (official page https://www.choicehotels.com/econo-lodge): enwiki non-free file, infobox of Econo Lodge; re-uploaded 2025-03-14 from the choicehotels.com asset econo-lodge-LO-R.svg (current mark; older Commons files are the pre-2007 mark)
- **Candlewood Suites** (official page https://www.ihg.com/candlewood): enwiki non-free file, infobox of Candlewood Suites; uploaded 2025-03-28 from the ihg.com Candlewood page
- **Sleep Inn** (official page https://www.choicehotels.com/sleep-inn): Commons file {{PD-textlogo}}+{{Trademarked}} (uploader sourced it from "Logos fandom", a third-party wiki, so provenance is weak); matches the 2019 Choice relaunch; stripped a foreignObject from the SVG
- **InterContinental**: official current mark from digital.ihg.com (an SVG, 1.5 MB), gold emblem over a black wordmark with no HOTELS & RESORTS line; stored as a 240 px WebP rendered from it
- **Garner Hotels**: official PNG from digital.ihg.com (160x79, 2,604 B), stored unscaled as lossless WebP; dex entity checked on Wikidata: Garner Hotels, budget hotel chain run by IHG (P749 Q1424962)
- **Food City (K-VA-T)** (official page https://www.foodcity.com): enwiki file (tagged PD-textlogo by the uploader; source "Food City web"), infobox of Food City (K-VA-T), not the Arizona Food City (Q130253202); 2018 upload
- **JW Marriott Hotels** (official page https://www.marriott.com/): enwiki non-free file, infobox of JW Marriott Hotels; "New logo" version 2019-04-30
- **Ritz-Carlton** (official page https://www.ritzcarlton.com/): enwiki non-free file, infobox of The Ritz-Carlton Hotel Company; updated 2026-01-08 (crest and wordmark); the brand mark, not a per-hotel mark

## Not loaded: nothing written

- **Hannaford Bros. Co.** (189 points): held. hannaford.com is behind a bot wall (DataDome), so the current mark cannot be
  verified; the Wikipedia file is not enough.
- **Comfort Inn** (1,254 points), **Comfort Suites** (532), **Ascend Hotel Collection** (248), **MainStay Suites** (140)
  and **Suburban Studios** (115): the current official files are the hero logos on each choicehotels.com brand page, but
  `curl` gets HTTP 403 for them, so they were not in this batch; they are loaded in batch 6 (migration 0030) from files
  saved through a browser.
- **Tribute Portfolio** (219) and **The Luxury Collection** (143): en.wikipedia redirects both to Marriott International
  (a parent mark, wrong entity); no brand file on Commons; marriott.com brand pages were not fetchable.
- **City Express** (181): no en.wikipedia article or file, and the dex entity carries country `ni`, which does not fit
  the Mexican hotel chain; the entity needs checking before any logo is attached.
- **CVS Pharmacy y más** (170): a Spanish-language banner of CVS with no distinct mark of its own; the CVS Pharmacy and CVS
  Health logos belong to a different entity.

## Test

The shared harness `tools/verify/brand_logos_test.sh` gained a 0029 block (no new script), and
`tools/verify/local_schema.sql` now matches production before 0028 (constraint `image_check1` with the strict predicate,
`dex_api.v1_image`, a `sha256` column). The block checks that 0029 refuses on that schema and writes nothing (strict
`image_check1`; a wrong relaxed predicate; no `image_check1`; 0028's constraint with the old view); then applies
`migrations/0028_fair_use_logo_public.sql` itself and checks that `image_check1` is exactly 0028's `new_def`, that a
fair-use photo, a non-trademark logo, an http url and a NULL url are rejected, that a public fair-use logo is accepted but
absent from `dex_api.v1_image`, and that 0028 reruns as a no-op. Then 0029 loads 11 brands after 0023 to 0026 (42 thumbs,
82 change rows), leaves every other org byte-identical and the held ones empty; the line-717 condition as it is today
drops all 11 and the proposed one passes all 11; a rerun and a wrong database are safe; 0029 alone (after 0028) and an
already-thumbed brand work. The batch 1 to 3 verifiers, `college_logos_test.sh` and `subdivision_org_source_test.sh`
still pass on the changed shared schema and fixtures. Nobody was contacted.

# Brand logos, batch 6: the five Choice brands (migration 0030)

Written 2026-12-02 (America/New_York). Migration `migrations/0030_brand_logos_fair_use_choice.sql`; files
`app/public/img/logos/` (separate files-only patch, apply and deploy first); test: the 0030 block of
`tools/verify/brand_logos_test.sh`. Citations are only in the table below.

## What changed

Same policy, format and hosting as batch 5 (fair use for identification, `dex.image` url
`https://ultredex.ultredex.workers.dev/img/logos/<brand>-logo.<sha8>.svg`, `sha256` stored, no R2, no hotlinking). These are
the five brands batch 5 held only because `curl` gets HTTP 403 from choicehotels.com. Each file is the logo in the hero of
the brand's own page, saved through a browser, and `source_url` is that brand page. Each SVG is the original with the XML
declaration and whitespace removed: no script, `foreignObject`, comment or external reference, 6.9 to 17 KB, and a render at
600 px with 0 differing pixels from the original. Nothing redrawn, traced or generated. The dex entities are the Choice
brands (Wikidata: owned by Choice Hotels International); Comfort Suites' Wikidata image is a Czech hotel's logo, which is
not used.

Depends on `migrations/0028_fair_use_logo_public.sql` (checked by the migration, as in 0029), the files patch deployed, and
the exporter condition at `app/tools/export_snapshot.py` line 717. Independent of 0029: either order works.

## Loaded (5): migration 0030

| Brand | License | Attribution | Source |
|---|---|---|---|
| Comfort Inn | fair-use (the brand's own current file) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [choicehotels.com/comfort-inn](https://www.choicehotels.com/comfort-inn) |
| Comfort Suites | fair-use (the brand's own current file) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [choicehotels.com/comfort-suites](https://www.choicehotels.com/comfort-suites) |
| Ascend Hotel Collection | fair-use (the brand's own current file) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [choicehotels.com/ascend](https://www.choicehotels.com/ascend) |
| MainStay Suites | fair-use (the brand's own current file) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [choicehotels.com/mainstay](https://www.choicehotels.com/mainstay) |
| Suburban Studios | fair-use (the brand's own current file) | © Choice Hotels International, Inc.; trademark of Choice Hotels International, Inc. | [choicehotels.com/suburban](https://www.choicehotels.com/suburban) |

## Test

The 0030 block of the shared harness checks that 0030 refuses on the pre-0028 schema and writes nothing; that after 0028
and 0023 to 0029 it loads 5 brands (47 thumbs, 92 change rows), leaves every other org byte-identical and keeps the
brands out of `dex_api.v1_image`; that the line-717 condition as it is today drops all 5 and the proposed one passes all 5;
that a rerun is a no-op, 0030 alone and then 0029 give one shared source row and 16 fair-use images, an already-thumbed
Comfort Inn is left alone, and a wrong database fails closed. Nobody was contacted.
