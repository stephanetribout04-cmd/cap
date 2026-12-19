import { rm } from "node:fs/promises";
import { build } from "esbuild";

await rm("dist-worker", { recursive: true, force: true });

const result = await build({
  entryPoints: ["worker/index.ts"],
  outfile: "dist-worker/index.js",
  bundle: true,
  format: "esm",
  target: "es2022",
  platform: "browser",
  conditions: ["workerd", "worker", "browser", "import", "default"],
  mainFields: ["browser", "module", "main"],
  external: ["node:*"],
  banner: {
    js: "// Cap — Worker public (API sans état + fichiers statiques). Généré par scripts/build-worker.mjs.",
  },
  legalComments: "none",
  logLevel: "warning",
});

if (result.errors.length > 0) {
  console.error(result.errors);
  process.exit(1);
}
console.log("Worker construit : dist-worker/index.js");
