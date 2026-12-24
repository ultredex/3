/* Copied unchanged from v3 packages/core/src/geo-entity.ts (box copy /workspace/v3-checkout/v3 @38d1c97) for udx.001. */
/** Geo-filter boundaries and the government that governs them share one id.
 *  District layers (US House, legislatures, schools) are not geo-filter boundaries. */

const GEO_TYPES = new Set(["state", "county", "place", "cousub"]);

export type BoundaryRef = {
  unit_type: string;
  geoid: string;
};

/** Government entity id for a geo-filter boundary. Null for district layers. */
export function governmentEntityId(unit: { unit_type: string; geoid: string | null }): string | null {
  const geoid = (unit.geoid ?? "").trim();
  if (!geoid || !GEO_TYPES.has(unit.unit_type)) return null;
  if (unit.unit_type === "state") return `state:${geoid}`;
  if (unit.unit_type === "county") return `county:${geoid}`;
  return `muni:${unit.unit_type}:${geoid}`;
}

/** Boundary unit for a government entity id. Null when the id is not a geo boundary. */
export function boundaryFromEntity(entityId: string): BoundaryRef | null {
  const state = /^state:(\d+)$/.exec(entityId);
  if (state) return { unit_type: "state", geoid: state[1] };
  const county = /^county:(\d+)$/.exec(entityId);
  if (county) return { unit_type: "county", geoid: county[1] };
  const town = /^muni:(place|cousub):(\d+)$/.exec(entityId);
  if (town) return { unit_type: town[1], geoid: town[2] };
  return null;
}

export function roundTripBoundary(unit: { unit_type: string; geoid: string | null }): boolean {
  const id = governmentEntityId(unit);
  if (!id) return false;
  const back = boundaryFromEntity(id);
  return back?.unit_type === unit.unit_type && back.geoid === unit.geoid;
}
