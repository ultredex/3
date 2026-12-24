export function scriptPath(html: string): string | null;
export function buildId(js: string): string | null;
export function datasetVersion(currentText: string): string | null;
export function healthBody(
  js: string,
  currentText: string,
): { ok: true; static: true; build: string; dv: string; db: null } | null;
export function healthResponse(env: { ASSETS: { fetch(request: Request): Promise<Response> } }, requestUrl: string): Promise<Response>;
