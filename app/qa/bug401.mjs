// Bug #401: Directory #dq stays visible after blur and embed visible restore.
import { spawnSync } from "node:child_process";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const run = spawnSync(process.execPath, [join(here, "../tools/test_bug401_dq_blur_visible.mjs")], {
  stdio: "inherit",
  cwd: join(here, ".."),
});
process.exit(run.status ?? 1);
