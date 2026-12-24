import { neon } from "@neondatabase/serverless";

// HTTP driver: works in Node and Cloudflare Workers (no TCP/WebSocket needed).
export function sql(databaseUrl: string | undefined) {
  if (!databaseUrl) throw new Error("DATABASE_URL is not set");
  return neon(databaseUrl);
}
