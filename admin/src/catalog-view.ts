import { detailPath, editPath } from "./org-detail";
import { esc } from "./html";
import {
  PAGE_SIZES,
  catalogHref,
  cursorFor,
  familyGroups,
  type CatalogPage,
  type CatalogParams,
  type CountryFacet,
  type KindFacet,
} from "./catalog";

const SORT_LABEL: Record<CatalogParams["sort"], string> = {
  name: "name",
  entity_id: "entity_id",
  kind: "kind",
  country: "country",
  admin1: "admin1",
  label: "label",
  status: "status",
};

export function renderCatalog(
  p: CatalogParams,
  page: CatalogPage,
  facets: { kinds: KindFacet[]; countries: CountryFacet[]; admin1s: string[]; denominations: string[] },
  opts?: { filtersOpen?: boolean },
): string {
  const from = page.rows.length ? p.pos : 0;
  const to = page.rows.length ? p.pos + page.rows.length - 1 : 0;
  const matched = page.matched.toLocaleString("en-US");
  const total = page.total.toLocaleString("en-US");
  const count =
    page.matched === page.total
      ? `<strong>${total}</strong> orgs`
      : `<strong>${matched}</strong> match · ${total} orgs`;
  const range = page.rows.length ? `${from.toLocaleString("en-US")}–${to.toLocaleString("en-US")} of ${matched}` : `0 of ${matched}`;

  const prev =
    page.hasPrev && page.rows[0]
      ? catalogHref(p, {
          cursor: cursorFor(page.rows[0], p.sort, p.dir),
          side: "before",
          pos: Math.max(1, p.pos - p.size),
        })
      : "";
  const next =
    page.hasNext && page.rows.length
      ? catalogHref(p, {
          cursor: cursorFor(page.rows[page.rows.length - 1], p.sort, p.dir),
          side: "after",
          pos: p.pos + page.rows.length,
        })
      : "";

  const head = (Object.keys(SORT_LABEL) as CatalogParams["sort"][])
    .map((key) => {
      const active = p.sort === key;
      const nextDir = active && p.dir === "asc" ? "desc" : "asc";
      const arrow = active ? (p.dir === "asc" ? " ▲" : " ▼") : "";
      const href = catalogHref(p, { sort: key, dir: nextDir, cursor: null, side: "after", pos: 1 });
      return `<th><a href="${esc(href)}">${esc(SORT_LABEL[key])}${arrow}</a></th>`;
    })
    .join("");

  const body = page.rows.length
    ? page.rows
        .map((r) => {
          const detail = detailPath(r.entity_id, catalogHref(p));
          const edit = editPath(r.entity_id);
          const status = r.status === "retired" ? `<span class="retired">Retired</span>` : `<span class="active">Active</span>`;
          return `<tr>
            <td><a href="${esc(detail)}">${esc(r.name)}</a></td>
            <td class="mono"><a href="${esc(edit)}">${esc(r.entity_id)}</a></td>
            <td>${esc(r.kind_label)}</td>
            <td class="mono">${esc(r.country)}</td>
            <td class="mono">${esc(r.admin1 ?? "")}</td>
            <td class="mono">${esc(r.label ?? "")}</td>
            <td>${status}</td>
          </tr>`;
        })
        .join("")
    : `<tr><td colspan="7" class="muted">No orgs match these filters.</td></tr>`;

  const sizes = PAGE_SIZES.map((n) => {
    const href = catalogHref(p, { size: n, cursor: null, side: "after", pos: 1 });
    return n === p.size ? `<strong>${n}</strong>` : `<a href="${esc(href)}">${n}</a>`;
  }).join(" · ");

  return `
    <div class="countbar">
      <div>${count}<span class="muted"> · sort ${esc(p.sort)} ${esc(p.dir)} · ${sizes} per page</span></div>
      <div class="muted">${range}</div>
    </div>
    <input type="checkbox" id="flt" class="flt-toggle"${opts?.filtersOpen ? " checked" : ""}>
    <label for="flt" class="flt-btn">Filters</label>
    <div class="catalog-layout">
      <aside class="filters">${filterForm(p, facets)}</aside>
      <div class="table-scroll">
        <table class="catalog">
          <thead><tr>${head}</tr></thead>
          <tbody>${body}</tbody>
        </table>
      </div>
    </div>
    <p class="row">
      ${prev ? `<a class="btn secondary" href="${esc(prev)}">Previous</a>` : ""}
      ${next ? `<a class="btn secondary" href="${esc(next)}">Next</a>` : ""}
    </p>`;
}

function filterForm(
  p: CatalogParams,
  facets: { kinds: KindFacet[]; countries: CountryFacet[]; admin1s: string[]; denominations: string[] },
): string {
  const groups = familyGroups(facets.kinds)
    .map((g) => {
      const opts = g.kinds
        .map((k) => `<option value="${esc(k.kind)}"${k.kind === p.kind ? " selected" : ""}>${esc(k.label)}</option>`)
        .join("");
      return `<optgroup label="${esc(g.family)}">${opts}</optgroup>`;
    })
    .join("");
  const countries = facets.countries
    .map((c) => `<option value="${esc(c.iso2)}"${c.iso2 === p.country ? " selected" : ""}>${esc(c.name)} (${esc(c.iso2)})</option>`)
    .join("");
  const admin1 = facets.admin1s.length
    ? `<select name="admin1"><option value="">Any region</option>${facets.admin1s
        .map((a) => `<option value="${esc(a)}"${a === p.admin1 ? " selected" : ""}>${esc(a)}</option>`)
        .join("")}${
        p.admin1 && !facets.admin1s.includes(p.admin1)
          ? `<option value="${esc(p.admin1)}" selected>${esc(p.admin1)}</option>`
          : ""
      }</select>`
    : `<input name="admin1" value="${esc(p.admin1)}" placeholder="us-ny" maxlength="12" autocomplete="off">
       <p class="muted">ISO 3166-2, lowercase. Choose a country to list its regions.</p>`;
  const hidden = `<input type="hidden" name="sort" value="${esc(p.sort)}"><input type="hidden" name="dir" value="${esc(p.dir)}"><input type="hidden" name="size" value="${esc(p.size)}">`;
  return `<form method="get" action="/">
    ${hidden}
    <label>Search</label>
    <input name="q" value="${esc(p.q)}" placeholder="Name or entity_id" autocomplete="off">
    <label>Kind</label>
    <select name="kind"><option value="">All kinds</option>${groups}</select>
    <label>Denomination</label>
    <select name="denomination">
      <option value="">Any denomination</option>
      ${facets.denominations
        .map((d) => `<option value="${esc(d)}"${d === p.denomination ? " selected" : ""}>${esc(d)}</option>`)
        .join("")}
      ${
        p.denomination && !facets.denominations.includes(p.denomination)
          ? `<option value="${esc(p.denomination)}" selected>${esc(p.denomination)}</option>`
          : ""
      }
    </select>
    <label>Country</label>
    <select name="country"><option value="">All countries</option>${countries}</select>
    <label>admin1</label>
    ${admin1}
    <label>Status</label>
    <select name="status">
      <option value="">Any</option>
      <option value="active"${p.status === "active" ? " selected" : ""}>Active (no valid_to)</option>
      <option value="retired"${p.status === "retired" ? " selected" : ""}>Retired (valid_to set)</option>
    </select>
    <label>Label</label>
    <select name="label">
      <option value="">Any</option>
      <option value="incorporated"${p.label === "incorporated" ? " selected" : ""}>incorporated</option>
      <option value="sovereign"${p.label === "sovereign" ? " selected" : ""}>sovereign</option>
      <option value="unincorporated"${p.label === "unincorporated" ? " selected" : ""}>unincorporated</option>
    </select>
    <label>Website</label>
    <select name="website">
      <option value="">Any</option>
      <option value="yes"${p.website === "yes" ? " selected" : ""}>Has website</option>
      <option value="no"${p.website === "no" ? " selected" : ""}>No website</option>
    </select>
    <label>Wikidata</label>
    <select name="wikidata">
      <option value="">Any</option>
      <option value="yes"${p.wikidata === "yes" ? " selected" : ""}>Has wikidata_q</option>
      <option value="no"${p.wikidata === "no" ? " selected" : ""}>No wikidata_q</option>
    </select>
    <p><button type="submit">Apply</button> <a class="btn secondary" href="/">Clear</a></p>
  </form>`;
}
