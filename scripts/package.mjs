import { mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { inspectVsix } from "./inspect-vsix.mjs";
import "./notices.mjs";

const manifest = JSON.parse(readFileSync("vss-extension.json", "utf8"));
const pkg = JSON.parse(readFileSync("package.json", "utf8"));
if (manifest.version !== pkg.version || manifest.id !== pkg.name)
  throw new Error("Package/manifest identity mismatch");
const original = manifest.publisher;
const publisher = process.env.AZDO_PUBLISHER || original;
if (!/^[a-zA-Z0-9][a-zA-Z0-9-]*$/.test(publisher))
  throw new Error("Invalid publisher ID");
manifest.publisher = publisher;
for (const contribution of manifest.contributions) {
  contribution.targets = contribution.targets.map((target) =>
    target.startsWith(`${original}.${manifest.id}.`)
      ? target.replace(`${original}.`, `${publisher}.`)
      : target,
  );
}
for (const dir of ["artifacts", ".cache/tmp"])
  mkdirSync(dir, { recursive: true });
// tfx resolves packaged file paths relative to the manifest's directory.
const generated = resolve(".package-manifest.json");
writeFileSync(generated, JSON.stringify(manifest, null, 2));
const result = spawnSync(
  process.execPath,
  [
    "node_modules/tfx-cli/_build/tfx-cli.js",
    "extension",
    "create",
    "--manifest-globs",
    generated,
    "--root",
    resolve("."),
    "--output-path",
    resolve("artifacts"),
    "--no-prompt",
  ],
  {
    stdio: "inherit",
    env: {
      ...process.env,
      TEMP: resolve(".cache/tmp"),
      TMP: resolve(".cache/tmp"),
      TF_BUILD: "True",
    },
  },
);
if (result.error) console.error(result.error.message);
process.exitCode = result.status ?? 1;
if (result.status === 0)
  inspectVsix(
    resolve(
      "artifacts",
      `${publisher}.${manifest.id}-${manifest.version}.vsix`,
    ),
    manifest,
  );
