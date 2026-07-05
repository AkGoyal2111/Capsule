import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import { dirname, resolve } from "node:path";
import { LANGUAGES } from "../config/languages.js";
import { logger } from "../utils/logger.js";

/**
 * Build all language runner images from `docker/runners/*.Dockerfile`, tagging
 * each with the image name declared in the language registry.
 */
const here = dirname(fileURLToPath(import.meta.url));
const runnersDir = resolve(here, "../../../docker/runners");

const dockerfiles: Record<string, string> = {
  python: "python.Dockerfile",
  javascript: "node.Dockerfile",
  cpp: "cpp.Dockerfile",
  java: "java.Dockerfile",
};

let failed = false;
for (const lang of Object.values(LANGUAGES)) {
  const dockerfile = dockerfiles[lang.id];
  logger.info("Building runner image", { image: lang.image, dockerfile });
  const result = spawnSync(
    "docker",
    ["build", "-f", resolve(runnersDir, dockerfile), "-t", lang.image, runnersDir],
    { stdio: "inherit" }
  );
  if (result.status !== 0) {
    failed = true;
    logger.error("Failed to build runner image", { image: lang.image });
  }
}

process.exit(failed ? 1 : 0);
