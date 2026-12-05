import { readFile, realpath, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../public", import.meta.url));
const manifest = JSON.parse(await readFile(new URL("../models.json", import.meta.url), "utf8"));
const maxBytes = 3_000_000;
const wheels = ["wheel-front-left", "wheel-front-right", "wheel-back-left", "wheel-back-right"];
const licenses = new Set(["CC0-1.0", "CC-BY-1.0", "CC-BY-2.0", "CC-BY-2.5", "CC-BY-3.0", "CC-BY-4.0"]);

function assert(condition, message) {
  if (!condition) throw new Error(message);
}

function readGlb(bytes) {
  assert(bytes.length >= 20 && bytes.toString("ascii", 0, 4) === "glTF" &&
    bytes.readUInt32LE(4) === 2 && bytes.readUInt32LE(8) === bytes.length, "invalid GLB 2.0 header");
  const end = bytes.readUInt32LE(12) + 20;
  assert(end <= bytes.length && bytes.readUInt32LE(16) === 0x4e4f534a, "invalid first GLB chunk");
  return JSON.parse(bytes.toString("utf8", 20, end));
}

function checkWheels(model) {
  const nodes = model.nodes ?? [];
  const reachable = new Set();
  function visit(index) {
    if (reachable.has(index) || !nodes[index]) return;
    reachable.add(index);
    for (const child of nodes[index].children ?? []) visit(child);
  }
  for (const index of model.scenes?.[model.scene ?? 0]?.nodes ?? []) visit(index);
  for (const name of wheels) {
    const matching = nodes.filter(node => node.name === name);
    const node = matching[0];
    assert(matching.length === 1 && reachable.has(nodes.indexOf(node)) &&
      model.meshes?.[node.mesh]?.primitives.length === 1 &&
      node.skin == null && !node.children?.length && !node.extensions?.EXT_mesh_gpu_instancing,
    "expected one separable single-primitive mesh node named " + name + " in the default scene");
  }
}

assert(manifest && typeof manifest === "object" && !Array.isArray(manifest) && Object.keys(manifest).length, "models.json must contain model entries");
for (const [car, entry] of Object.entries(manifest)) {
  try {
    assert(typeof entry?.author === "string" && entry.author.trim(), "missing author");
    assert(typeof entry?.source === "string" && URL.canParse(entry.source) &&
      ["https:", "http:"].includes(new URL(entry.source).protocol), "missing or invalid source URL");
    assert(licenses.has(entry?.license), "license must be CC0 or a supported CC-BY SPDX identifier");
    assert(typeof entry.file === "string" && /^\/models\/(?:[\w.-]+\/)*[\w.-]+\.glb$/i.test(entry.file) &&
      !entry.file.split("/").some(segment => segment === "." || segment === ".."), "expected a local /models/ GLB URL");
    const asset = await realpath(path.join(root, entry.file));
    const relative = path.relative(await realpath(path.join(root, "models")), asset);
    assert(relative && relative !== ".." && !relative.startsWith(".." + path.sep) && !path.isAbsolute(relative), "asset resolves outside public/models");
    const info = await stat(asset);
    assert(info.isFile() && info.size <= maxBytes, "model must be a file no larger than 3 MB");
    const model = readGlb(await readFile(asset));
    checkWheels(model);
    console.log(car + " " + info.size + " bytes");
  } catch (error) {
    console.error(car + " — " + error.message);
    process.exitCode = 1;
  }
}
