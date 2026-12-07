import { readFileSync, writeFileSync, readdirSync, statSync } from "node:fs";
import { resolve, relative, sep } from "node:path";
import { createHash } from "node:crypto";
import { inflateRawSync } from "node:zlib";

export function inspectVsix(file, manifest) {
  const root = resolve(".");
  const path = resolve(file);
  if (!path.startsWith(root + sep))
    throw new Error("Archive must be inside this repository");
  const buffer = readFileSync(path);
  let end = buffer.length - 22;
  while (
    end >= Math.max(0, buffer.length - 65557) &&
    buffer.readUInt32LE(end) !== 0x06054b50
  )
    end--;
  if (end < 0 || buffer.readUInt32LE(end) !== 0x06054b50)
    throw new Error("ZIP end record missing");
  const count = buffer.readUInt16LE(end + 10);
  let cursor = buffer.readUInt32LE(end + 16);
  const entries = new Map();
  for (let i = 0; i < count; i++) {
    if (buffer.readUInt32LE(cursor) !== 0x02014b50)
      throw new Error("Invalid central directory");
    const method = buffer.readUInt16LE(cursor + 10),
      size = buffer.readUInt32LE(cursor + 20);
    const nameSize = buffer.readUInt16LE(cursor + 28),
      extra = buffer.readUInt16LE(cursor + 30),
      comment = buffer.readUInt16LE(cursor + 32);
    const offset = buffer.readUInt32LE(cursor + 42),
      name = buffer.toString("utf8", cursor + 46, cursor + 46 + nameSize);
    if (
      name.includes("..") ||
      name.includes("\\") ||
      name.startsWith("/") ||
      entries.has(name)
    )
      throw new Error("Invalid archive path: " + name);
    const start =
      offset +
      30 +
      buffer.readUInt16LE(offset + 26) +
      buffer.readUInt16LE(offset + 28);
    const bytes = buffer.subarray(start, start + size);
    const data =
      method === 0 ? bytes : method === 8 ? inflateRawSync(bytes) : null;
    if (!data) throw new Error("Unsupported ZIP compression");
    entries.set(name, data);
    cursor += 46 + nameSize + extra + comment;
  }
  const expected = new Map();
  const visit = (file) => {
    if (statSync(file).isDirectory())
      for (const child of readdirSync(file)) visit(resolve(file, child));
    else
      expected.set(
        relative(root, file).split(sep).join("/"),
        readFileSync(file),
      );
  };
  for (const file of manifest.files) visit(resolve(file.path));
  const metadata = new Set([
    "[Content_Types].xml",
    "extension.vsomanifest",
    "extension.vsixmanifest",
  ]);
  for (const [name, data] of entries) {
    if (name.endsWith("/")) continue;
    if (/\.svg$/i.test(name))
      throw new Error("SVG listing assets are not permitted");
    if (!expected.has(name) && !metadata.has(name))
      throw new Error("Unexpected packaged file: " + name);
    if (expected.has(name) && !data.equals(expected.get(name)))
      throw new Error("Packaged file differs: " + name);
  }
  for (const name of [...expected.keys(), ...metadata])
    if (!entries.has(name)) throw new Error("Missing packaged file: " + name);
  const xml = entries.get("extension.vsixmanifest").toString("utf8");
  for (const value of [
    `Id="${manifest.id}"`,
    `Version="${manifest.version}"`,
    `Publisher="${manifest.publisher}"`,
  ])
    if (!xml.includes(value))
      throw new Error("VSIX identity mismatch: " + value);
  const report = {
    file: relative(root, path).split(sep).join("/"),
    publisher: manifest.publisher,
    version: manifest.version,
    public: manifest.public,
    sha256: createHash("sha256").update(buffer).digest("hex"),
    bytes: buffer.length,
    files: [...entries.keys()].filter((name) => !name.endsWith("/")).sort(),
  };
  writeFileSync(
    "artifacts/release-inspection.json",
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(
    `Verified ${report.files.length} packaged files; SHA-256 ${report.sha256}`,
  );
  return report;
}
