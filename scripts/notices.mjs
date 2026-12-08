import { readFileSync, writeFileSync, existsSync } from "node:fs";
const names = [
  "azure-devops-extension-api",
  "azure-devops-extension-sdk",
  "whatwg-fetch",
];
let text = "Third-party notices for Sprint Team Pulse\n\n";
for (const name of names) {
  const root = `node_modules/${name}`;
  const pkg = JSON.parse(readFileSync(`${root}/package.json`, "utf8"));
  const license = ["LICENSE", "LICENSE.txt", "LICENSE.md"]
    .map((file) => `${root}/${file}`)
    .find(existsSync);
  if (!license) throw new Error(`License file missing: ${name}`);
  text += `${name} ${pkg.version} (${pkg.license})\n${"=".repeat(64)}\n${readFileSync(license, "utf8")}\n\n`;
}
text +=
  "Host-bootstrap and dashboard integration patterns reference azdo-sprint-timeline\nCopyright (c) 2026 mm-lab — MIT License (see LICENSE).\n\n";
text +=
  "The Vite-generated module-preload helper is distributed under the MIT License.\nCopyright (c) 2019-present, Yuxi (Evan) You and Vite contributors.\nThe MIT license terms above also apply to that helper.\n";
text +=
  "\nUnicode CLDR 48 Windows-to-IANA timezone mapping (territory 001)\nhttps://github.com/unicode-org/cldr/tree/release-48\n" +
  readFileSync("docs/licenses/UNICODE-3.0.txt", "utf8") +
  "\n";
writeFileSync("THIRD_PARTY_NOTICES.txt", text.trimEnd() + "\n");
