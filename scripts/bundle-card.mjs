import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";

// TypeScript emits the dependency graph in order as named AMD modules. Keep the
// synchronous loader private to this ES module; no global AMD runtime is needed.
const source = readFileSync(".build/card-modules.js", "utf8");
const template = `// BOM Alerts Card build __BOM_BUILD_ID__
const modules = new Map();
function define(name, dependencies, factory) {
  if (modules.has(name)) throw new Error("Duplicate card module: " + name);
  const exports = {};
  const args = dependencies.map((dependency) => {
    if (dependency === "exports") return exports;
    if (dependency === "require") return () => { throw new Error("Dynamic imports are unsupported"); };
    if (!modules.has(dependency)) throw new Error("Missing card module: " + dependency);
    return modules.get(dependency);
  });
  factory(...args);
  modules.set(name, exports);
}
${source}
export const BomAlertsCard = modules.get("bom-alerts-card").BomAlertsCard;
export const BUILD_ID = "__BOM_BUILD_ID__";
if (customElements.get("bom-alerts-card") === BomAlertsCard) {
  console.info("BOM Alerts Card build " + BUILD_ID);
} else {
  console.warn("BOM Alerts Card: another build is already registered; remove duplicate resources");
}
`;
const buildId = createHash("sha256").update(template).digest("hex").slice(0, 12);
const bundle = template.replaceAll("__BOM_BUILD_ID__", buildId);
// dist is generated exclusively by the card build. Remove obsolete sibling modules.
rmSync("dist", { recursive: true, force: true });
mkdirSync("dist");
writeFileSync("dist/bom-alerts-card.js", bundle);
console.log(`Built dist/bom-alerts-card.js (${buildId})`);
