import { createApp } from "./app.js";

// Cloudflare Worker entry (not deployed; deploy needs G's OK). Static assets would be served by the assets binding.
const app = createApp();
export default app;
