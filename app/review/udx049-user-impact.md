# udx.049 (Lazy people index): what a user would see differently

Note only, written on fix15 from udx.047 (2060aac). udx.049 is not built; it waits for G's sign-off.

If the people file loaded after the list is ready, nothing changes on the opening screen: the Dex list, its counts, the Dex and Topic menus, the Geo filter, the map and every profile page (including a person's own profile, which comes from its own file) look and work exactly as they do now, because none of them use the people file. The only thing that would arrive later is the People tab's own content: the list of people, the "N people" count and heading above it, and the counts beside each choice in its office menu (All federal people, U.S. House, U.S. Senate, Members of Congress, Candidates). Typing a person's name in the Dex search box is not affected, because that box searches the Dex, not people. If someone taps People, or types a name in the People search box, in the first second or so after the list appears, the People tab would need a short "Loading people…" line in place of the list and count (a plain text line like the one profiles already show, not a spinner); without it they would briefly see "0 people" and "Nothing matches these filters", which would be wrong. Their search or office choice would then apply as soon as the file arrives, without retyping. The same holds for a link that opens straight onto the People tab: that page would wait for the people file just as it does today. On a throttled phone the wait would be ≈0.9 s after the list appears if the file starts loading right away (one ≈0.56 s round trip plus ≈0.3 s to download about 52 KB), or ≈1.5 s if it shares the line with the full Dex index that also loads then; anyone who opens People after that sees no difference at all. In exchange the Dex list would show up ≈0.3 s sooner for everyone.

## Code sites (src/web/main.ts at 2060aac)
- `:50` `let PEOPLE: Person[] = []`: the only store of the people index.
- `:1176-1179` `boot()`: `getJSON(M.files.people)` is one of the four files in the boot `Promise.all`; `PEOPLE = people`.
- `:243-246` `peopleResults()`: People list and People search (`searchFilter` on `PEOPLE` filtered by `matchPerson`).
- `:197-209` `matchPerson()`: state, county (`countySet("people", …)` from the members file, not people.json) and office filter.
- `:285-293` `renderDexMenu()` in People view: office menu counts (`PEOPLE.filter(...)` per option).
- `:582-618` `renderList()`: `listRows = peopleResults()`, `nRows()` (`:566`), `#listHead` heading and `#count` "N people", `moreText()` "Nothing matches these filters." (`:578`).
- `:507` `#tPeople` click → `S.view = "people"`; `:518-549` `renderBars()` (placeholder text, chip labels; no people data used).
- `:1183` `decodeState(location.hash)`: a deep link can open in People view at boot.
- `public/index.html:8` + `tools/preload_hints.mjs:24` (udx.047): people.json is in the boot preload list; it would come out of that list.
- Not using people.json: Dex search (`dexResults`, `src/web/core/search.ts`), Dex/Topic/Geo menu counts, profiles (`renderProfile` `:1051` loads each profile file; person profiles list from it), the map, `/api/health`.
- `tools/size_report.py:20`: counts people in boot bytes; would move to lazy.
