import { buildCadExport } from "../src/lib/exporters/occt-solid";
import { standardById } from "../src/lib/cad-math/standards";

async function main() {
  const solid = await buildCadExport(
  {
    teeth: 24,
    boreId: "rev-hex-5",
    clearanceMm: 0.1,
    flange: "single",
    flangeThicknessMm: 1.5,
    flangeExtensionMm: 2.381,
    faceWidthMm: 9,
  },
  standardById("gt2-3mm"),
  "GT2-24T",
);

  const text = new TextDecoder().decode(solid.step ?? undefined);
if (!text.startsWith("ISO-10303-21")) throw new Error("STEP header missing");
if (!text.includes("MANIFOLD_SOLID_BREP")) throw new Error("no solid");
if (!text.includes("ADVANCED_FACE")) throw new Error("no faces");
  if (!solid.step || solid.step.byteLength < 1024) throw new Error("STEP too small");
  console.log("probe ok", solid.solids, solid.volumeMm3.toFixed(3), solid.step.byteLength, solid.stl.byteLength);
}

main();
