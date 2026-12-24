import { esc } from "./html";

/**
 * Public profile identifier labels and links.
 * Copied from app/src/web/main.ts (ID_LABEL, idLabel, idLink).
 * The profile prints the scheme key unless it is in ID_LABEL, and links
 * wikidata / lei / bioguide / fec. ipeds and usd are shown as text.
 */
export const ID_LABEL: Record<string, string> = {
  cog_pid6: "Census of Governments ID",
  sec_ticker: "SEC ticker",
  fec_2: "FEC",
  fec_3: "FEC",
  genc_2: "GENC 2-letter code",
  genc_3: "GENC 3-letter code",
  iso3166_2: "ISO 3166-2",
};

const ID_URL: Record<string, (value: string) => string> = {
  wikidata: (v) => `https://www.wikidata.org/wiki/${v}`,
  bioguide: (v) => `https://bioguide.congress.gov/search/bio/${v}`,
  fec: (v) => `https://www.fec.gov/data/candidate/${v}/`,
  lei: (v) => `https://search.gleif.org/#/record/${v}`,
};

export function idLabel(scheme: string): string {
  return ID_LABEL[scheme] ?? scheme;
}

/** Href for a public-profile identifier, or null when the profile leaves it as text. */
export function idHref(scheme: string, value: string): string | null {
  const bare = scheme.replace(/_\d+$/, "");
  const build = ID_URL[scheme] ?? ID_URL[bare];
  return build ? build(value) : null;
}

export function idLinkHtml(scheme: string, value: string): string {
  const href = idHref(scheme, value);
  if (!href) return esc(value);
  return `<a href="${esc(href)}" target="_blank" rel="noopener">${esc(value)}</a>`;
}

const PREFIXES = ["wikidata:", "ipeds:", "lei:", "usd:"] as const;

export function entityPrefix(entityId: string): { scheme: string; value: string } | null {
  for (const prefix of PREFIXES) {
    if (!entityId.startsWith(prefix)) continue;
    const value = entityId.slice(prefix.length);
    if (!value) return null;
    return { scheme: prefix.slice(0, -1), value };
  }
  return null;
}

export type IdentInput = {
  entityId: string;
  wikidataQ: number | null;
  codeScheme: string | null;
  code: string | null;
  cogPid6: string | null;
  iso3166_2: string | null;
  idents: { scheme: string; value: string }[];
};

/**
 * Same identifier set the snapshot exporter publishes on a profile:
 * wikidata_q, lei from a lei: id (the lei column was dropped), code_scheme/code,
 * then org_ident (overwrites), then ipeds from the entity_id, cog_pid6, usd:.
 * iso_3166_2 uses the profile's iso3166_2 label when the column is set.
 */
export function profileIdentifiers(input: IdentInput): { scheme: string; value: string }[] {
  const ids = new Map<string, string>();
  const fill = (scheme: string, value: string | null | undefined) => {
    if (value == null || value === "") return;
    if (!ids.has(scheme)) ids.set(scheme, value);
  };
  if (input.wikidataQ != null) ids.set("wikidata", `Q${input.wikidataQ}`);
  const prefix = entityPrefix(input.entityId);
  if (prefix?.scheme === "lei") fill("lei", prefix.value);
  if (input.codeScheme && input.code) ids.set(input.codeScheme, input.code);
  for (const ident of input.idents) {
    if (ident.scheme && ident.value) ids.set(ident.scheme, ident.value);
  }
  if (prefix?.scheme === "ipeds") fill("ipeds", prefix.value);
  fill("cog_pid6", input.cogPid6);
  if (prefix?.scheme === "usd") fill("usd", prefix.value);
  if (prefix?.scheme === "wikidata") fill("wikidata", prefix.value);
  fill("iso3166_2", input.iso3166_2);
  return [...ids.entries()].map(([scheme, value]) => ({ scheme, value }));
}
