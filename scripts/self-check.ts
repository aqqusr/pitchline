import {
  analyzeDrive,
  beltLengthExact,
  generateBeltFromCenter,
  generateBeltFromLength,
  matchBelts,
  pulleyGeometry,
  signedArea,
  solveCenterDistance,
} from "../src/lib/cad-math/belt";
import { beltLoopProfile } from "../src/lib/cad-math/belt-loop";
import { buildBeltMesh, buildPulleyMesh } from "../src/lib/cad-math/mesh";
import { clippedHexPoints, toothOutline } from "../src/lib/cad-math/profile";
import { beltsFor, standardById } from "../src/lib/cad-math/standards";
import { plateDxf } from "../src/lib/exporters/dxf";
import { pulleyToStep } from "../src/lib/exporters/step";
import { meshToStl } from "../src/lib/exporters/stl";

function assert(condition: boolean, message: string) {
  if (!condition) throw new Error(message);
}

const gt2 = standardById("gt2-3mm");
const gt2mm = standardById("gt2-2mm");
const htd = standardById("htd-5m");

const equal = analyzeDrive(gt2, 30, 30, 120, "rev-hex-5", "rev-hex-5", 0, 9);
assert(Math.abs(equal.centerMm - 135) < 1e-6, `equal pulleys C=${equal.centerMm}`);
assert(Math.abs(equal.quadraticCenterMm - 135) < 1e-6, "quadratic should be exact when diameters match");
assert(Math.abs(equal.alphaRad) < 1e-9, "alpha should be 0");
assert(Math.abs(equal.wrap1Rad - Math.PI) < 1e-9, "wrap should be 180 deg");

for (const standard of [gt2, gt2mm, htd]) {
  const fromCenter = generateBeltFromCenter(standard, 24, 48, 180);
  const fromLength = generateBeltFromLength(standard, 24, 48, fromCenter.lengthMm);
  assert(fromCenter.teeth >= 20, `${standard.id} belt teeth`);
  assert(Math.abs(fromCenter.lengthMm - fromCenter.teeth * standard.pitchMm) < 1e-9, `${standard.id} pitch length`);
  assert(Math.abs(fromLength.centerMm - fromCenter.centerMm) < 1e-6, `${standard.id} inverse`);
}
const gt2EqualBelt = generateBeltFromCenter(gt2, 30, 30, 135);
assert(gt2EqualBelt.teeth === 120 && Math.abs(gt2EqualBelt.lengthMm - 360) < 1e-6, "30/30 at 135 mm is a 120T belt");

const roundTripCenters = [40, 75, 120, 180, 260];
for (const center of roundTripCenters) {
  const length = beltLengthExact(center, 18, 27);
  const solved = solveCenterDistance(length, 18, 27);
  assert(Math.abs(solved - center) < 1e-6, `round trip ${center} -> ${solved}`);
}

const htd24 = analyzeDrive(htd, 24, 36, 100, "hex-half", "hex-half", 0, 15);
assert(Math.abs(htd24.pulley1.pitchDiameterMm - 38.197186) < 1e-3, "HTD 24T PD");
assert(Math.abs(htd24.pulley1.outsideDiameterMm - 37.054) < 0.01, "HTD 24T OD");
assert(Math.abs(htd24.pulley1.rootDiameterMm - (htd24.pulley1.outsideDiameterMm - 4.12)) < 0.01, "HTD 24T root");

const gt248 = analyzeDrive(gt2, 48, 48, 210, "round-8", "round-8", 0, 9);
assert(Math.abs(gt248.pulley1.outsideDiameterMm - 45.075) < 0.02, "GT2 48T OD");

for (const teeth of [18, 22, 24, 27, 30, 50, 60]) {
  const outline = toothOutline(teeth, gt2, 20);
  const pitchDiameter = (teeth * 3) / Math.PI;
  const outsideRadius = pitchDiameter / 2 - 0.381;
  let minRadius = Infinity;
  let maxRadiusProfile = 0;
  for (const point of outline) {
    const radius = Math.hypot(point.x, point.y);
    minRadius = Math.min(minRadius, radius);
    maxRadiusProfile = Math.max(maxRadiusProfile, radius);
  }
  assert(Math.abs(maxRadiusProfile - outsideRadius) < 0.02, `${teeth}T OD radius ${maxRadiusProfile}`);
  assert(Math.abs(outsideRadius - minRadius - 1.14) < 0.03, `${teeth}T groove depth ${outsideRadius - minRadius}`);
  const flangeDiameter = outsideRadius * 2 + gt2.flangeExtensionMm * 2;
  assert(Math.abs(flangeDiameter - (pitchDiameter + 4)) < 0.01, `${teeth}T flange OD ${flangeDiameter}`);
}

function radii(points: { x: number; y: number }[]) {
  let minRadius = Infinity;
  let maxRadius = 0;
  for (const point of points) {
    const radius = Math.hypot(point.x, point.y);
    minRadius = Math.min(minRadius, radius);
    maxRadius = Math.max(maxRadius, radius);
  }
  return { minRadius, maxRadius };
}

const gt2mm40 = toothOutline(40, gt2mm, 24);
const gt2mmPitch = (40 * 2) / Math.PI;
const gt2mmOutside = gt2mmPitch / 2 - 0.254;
const gt2mmRadii = radii(gt2mm40);
assert(Math.abs(gt2mmPitch - 25.465) < 0.002, `GT2 2mm 40T PD ${gt2mmPitch}`);
assert(Math.abs(gt2mmOutside * 2 - 24.957) < 0.002, `GT2 2mm 40T OD ${gt2mmOutside * 2}`);
assert(Math.abs(gt2mmRadii.maxRadius - gt2mmOutside) < 0.02, "GT2 2mm stays on OD");
assert(Math.abs(gt2mmOutside - gt2mmRadii.minRadius - 0.75) < 0.03, `GT2 2mm depth ${gt2mmOutside - gt2mmRadii.minRadius}`);

for (const teeth of [12, 24, 37, 60]) {
  const outline = toothOutline(teeth, htd, 20);
  const outside = (teeth * 5) / (2 * Math.PI) - 0.5715;
  const span = radii(outline);
  assert(Math.abs(span.maxRadius - outside) < 0.02, `HTD ${teeth}T OD ${span.maxRadius}`);
  assert(Math.abs(outside - span.minRadius - 2.06) < 0.03, `HTD ${teeth}T depth ${outside - span.minRadius}`);
}
const htd37 = toothOutline(37, htd, 28);
const htd37Outside = (37 * 5) / (2 * Math.PI) - 0.5715;
const odAngles = htd37
  .filter((point) => Math.abs(Math.hypot(point.x, point.y) - htd37Outside) < 0.04)
  .map((point) => Math.atan2(point.y, point.x))
  .sort((a, b) => a - b);
let widest = 0;
for (let index = 0; index < odAngles.length; index += 1) {
  let gap = odAngles[(index + 1) % odAngles.length] - odAngles[index];
  if (gap < 0) gap += Math.PI * 2;
  widest = Math.max(widest, gap);
}
const opening = 2 * htd37Outside * Math.sin(widest / 2);
assert(Math.abs(opening - 3.05) < 0.05, `HTD opening ${opening}`);

const rex = clippedHexPoints(7, 8, 5);
let maxRex = 0;
for (const point of rex) {
  maxRex = Math.max(maxRex, Math.hypot(point.x, point.y));
}
assert(maxRex < 4.001, `REX tip ${maxRex}`);
assert(rex.length > 12, "REX should replace corners with arcs");

const maxHex = clippedHexPoints(12.7, 13.75, 4);
const maxHexRadius = Math.max(...maxHex.map((point) => Math.hypot(point.x, point.y)));
assert(Math.abs(maxHexRadius - 6.875) < 1e-3, `MAXHex clip radius ${maxHexRadius}`);

const built = buildPulleyMesh(
  {
    teeth: 24,
    boreId: "rev-hex-5",
    clearanceMm: 0.1,
    flange: "double",
    flangeThicknessMm: 1.5,
    flangeExtensionMm: 2.6,
    faceWidthMm: 9,
  },
  gt2,
  "export",
);
assert(built.bored, "24T GT2 should clear a 5 mm hex");
assert(built.mesh.indices.length % 3 === 0, "triangles");
let maxRadius = 0;
for (let index = 0; index < built.mesh.positions.length; index += 3) {
  maxRadius = Math.max(
    maxRadius,
    Math.hypot(built.mesh.positions[index], built.mesh.positions[index + 1]),
  );
}
assert(maxRadius > gt2.pldMm && maxRadius < 20, `pulley radius ${maxRadius}`);
const stl = meshToStl(built.mesh, "test");
assert(stl.byteLength === 84 + (built.mesh.indices.length / 3) * 50, "stl size");
const step = pulleyToStep(
  {
    teeth: 24,
    boreId: "rev-hex-5",
    clearanceMm: 0.1,
    flange: "double",
    flangeThicknessMm: 1.5,
    flangeExtensionMm: 2.6,
    faceWidthMm: 9,
  },
  gt2,
  built,
  "GT2-24T",
);
assert(step.text.includes("MANIFOLD_SOLID_BREP"), "step solid");
assert(step.text.includes("CLOSED_SHELL"), "step shell");
assert(step.text.includes("ADVANCED_BREP_SHAPE_REPRESENTATION"), "step shape");
assert(step.text.includes("EDGE_CURVE"), "step edges");
assert(!step.text.includes("TESSELLATED"), "step is not a mesh");
assert(step.text.includes("SI_UNIT(.MILLI.,.METRE.)"), "step millimetres");
assert(step.volumeMm3 > 100, `step volume ${step.volumeMm3}`);
for (const line of step.text.split("\n")) {
  assert(line.length <= 72, `step line is ${line.length} characters`);
}
const plain = buildPulleyMesh(
  {
    teeth: 24,
    boreId: "rev-hex-5",
    clearanceMm: 0,
    flange: "none",
    flangeThicknessMm: 1.5,
    flangeExtensionMm: 2.6,
    faceWidthMm: 9,
  },
  gt2,
  "export",
);
const plainStep = pulleyToStep(
  {
    teeth: 24,
    boreId: "rev-hex-5",
    clearanceMm: 0,
    flange: "none",
    flangeThicknessMm: 1.5,
    flangeExtensionMm: 2.6,
    faceWidthMm: 9,
  },
  gt2,
  plain,
  "GT2-24T-plain",
);
assert(plainStep.volumeMm3 > 0, "plain pulley volume");
const single = buildPulleyMesh(
  {
    teeth: 16,
    boreId: "round-8",
    clearanceMm: 0.1,
    flange: "single",
    flangeThicknessMm: 1.5,
    flangeExtensionMm: 2.6,
    faceWidthMm: 9,
  },
  gt2,
  "export",
);
const singleStep = pulleyToStep(
  {
    teeth: 16,
    boreId: "round-8",
    clearanceMm: 0.1,
    flange: "single",
    flangeThicknessMm: 1.5,
    flangeExtensionMm: 2.6,
    faceWidthMm: 9,
  },
  gt2,
  single,
  "GT2-16T-single",
);
assert(singleStep.volumeMm3 > 0 && singleStep.text.includes("MANIFOLD_SOLID_BREP"), "single flange solid");

const plate = plateDxf(equal, 11, "GT2");
assert(plate.includes("CIRCLE") && plate.includes("135.000"), "plate dxf");

const matches = matchBelts(150, gt2, 24, 48, beltsFor("gt2-3mm"));
assert(matches.length > 0, "matcher should return belts");
assert(matches.some((match) => match.catalog), "matcher should include catalog belts");

const beltExamples: Array<[typeof gt2mm, number, number, number]> = [
  [gt2mm, 100, 200, 80],
  [gt2, 73, 219, 79.5],
  [htd, 52, 260, 80],
];
for (const [standard, teeth, length, center] of beltExamples) {
  const belt = generateBeltFromCenter(standard, 20, 20, 80);
  const inverse = generateBeltFromLength(standard, 20, 20, belt.lengthMm);
  assert(belt.teeth === teeth && Math.abs(belt.lengthMm - length) < 1e-6, `${standard.id} 20/20 belt ${belt.teeth}T ${belt.lengthMm}`);
  assert(Math.abs(belt.lengthMm - belt.teeth * standard.pitchMm) < 1e-9, `${standard.id} integer pitch`);
  assert(Math.abs(belt.centerMm - center) < 1e-6, `${standard.id} solved center ${belt.centerMm}`);
  assert(Math.abs(inverse.centerMm - belt.centerMm) < 1e-6, `${standard.id} length inverse`);
  const loop = beltLoopProfile(standard, 20, 20, belt.centerMm, belt.teeth, "export", 0);
  assert(loop !== null && Math.abs(loop.pitchLengthMm - length) < 1e-4, `${standard.id} pitch loop`);
  if (!loop) continue;
  assert(signedArea(loop.outer) > signedArea(loop.inner) && signedArea(loop.inner) > 0, `${standard.id} winding`);
  const geometry = pulleyGeometry(20, standard);
  let land = 0;
  let tip = Infinity;
  for (const point of loop.inner) {
    const angle = Math.atan2(point.y, point.x + belt.centerMm / 2);
    if (angle < Math.PI / 2 + 0.25 || angle > Math.PI * 1.5 - 0.25) continue;
    const radius = Math.hypot(point.x + belt.centerMm / 2, point.y);
    land = Math.max(land, radius);
    tip = Math.min(tip, radius);
  }
  assert(Math.abs(land - geometry.outsideRadiusMm) < 0.02, `${standard.id} belt land ${land}`);
  assert(Math.abs(tip - geometry.rootRadiusMm) < 0.02, `${standard.id} belt tip ${tip}`);
  const mesh = buildBeltMesh(standard, 20, 20, belt.centerMm, belt.teeth, 0, standard.beltWidthMm, "preview");
  assert(mesh.indices.length > 300 && mesh.indices.length % 3 === 0, `${standard.id} belt mesh`);
}
const unequalBelt = generateBeltFromCenter(htd, 16, 40, 120);
const unequalLoop = beltLoopProfile(htd, 16, 40, unequalBelt.centerMm, unequalBelt.teeth, "preview", 0);
assert(
  unequalLoop !== null && Math.abs(unequalLoop.pitchLengthMm - unequalBelt.teeth * htd.pitchMm) < 1e-3,
  "unequal HTD belt",
);

console.log(
  `ok  equal C=${equal.centerMm.toFixed(6)}  htd24 OD=${htd24.pulley1.outsideDiameterMm.toFixed(3)}  tris=${built.mesh.indices.length / 3}  best belt=${matches[0].teeth}T Δ=${matches[0].deltaMm.toFixed(3)}`,
);
console.log(
  `belts 20T+20T @ 80 mm: GT2 2 mm ${beltExamples[0][1]}T ${beltExamples[0][2]} mm, GT2 3 mm ${beltExamples[1][1]}T ${beltExamples[1][2]} mm, HTD 5M ${beltExamples[2][1]}T ${beltExamples[2][2]} mm`,
);
