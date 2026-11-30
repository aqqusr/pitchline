import { boreById } from "./standards";
import type {
  BeltMatch,
  BeltPreset,
  BoreId,
  DriveAnalysis,
  DriveWarning,
  PitchStandard,
  PulleyGeometry,
  Vec2,
} from "./types";

const CENTER_TOLERANCE_MM = 1e-8;
const MATCH_BAND_MM = 0.15;

export function pitchDiameter(teeth: number, pitchMm: number): number {
  return (teeth * pitchMm) / Math.PI;
}

export function pulleyGeometry(teeth: number, standard: PitchStandard): PulleyGeometry {
  const pitchDiameterMm = pitchDiameter(teeth, standard.pitchMm);
  const pitchRadiusMm = pitchDiameterMm / 2;
  const outsideRadiusMm = pitchRadiusMm - standard.pldMm;
  const rootRadiusMm = outsideRadiusMm - standard.grooveDepthMm;
  return {
    teeth,
    pitchMm: standard.pitchMm,
    pitchDiameterMm,
    pitchRadiusMm,
    outsideDiameterMm: outsideRadiusMm * 2,
    outsideRadiusMm,
    rootDiameterMm: rootRadiusMm * 2,
    rootRadiusMm,
    pldMm: standard.pldMm,
    grooveDepthMm: standard.grooveDepthMm,
  };
}

/**
 * Exact open-belt pitch length.
 *
 * sin α = (R2 − R1) / C
 * L = 2 C cos α + R1 (π − 2α) + R2 (π + 2α)
 *
 * R1 and R2 are pitch radii. α is signed, so the larger pulley receives the
 * longer wrap. ∂L/∂C = 2 cos α, which is the Newton step used to invert this.
 */
export function beltLengthExact(centerMm: number, r1: number, r2: number): number {
  const ratio = (r2 - r1) / centerMm;
  if (!Number.isFinite(centerMm) || centerMm <= Math.abs(r2 - r1)) return Number.NaN;
  if (Math.abs(ratio) > 1) return Number.NaN;
  const alpha = Math.asin(ratio);
  return (
    2 * centerMm * Math.cos(alpha) +
    r1 * (Math.PI - 2 * alpha) +
    r2 * (Math.PI + 2 * alpha)
  );
}

/**
 * Small-angle (quadratic) center distance:
 * 2C² + (π/2 (D1 + D2) − L) C + (D2 − D1)² / 4 = 0
 * The physical root is the larger positive one. It is exact when D1 = D2.
 */
export function quadraticCenter(lengthMm: number, r1: number, r2: number): number {
  const d1 = r1 * 2;
  const d2 = r2 * 2;
  const arc = (Math.PI / 2) * (d1 + d2);
  const separation = ((d2 - d1) * (d2 - d1)) / 4;
  const discriminant = (arc - lengthMm) * (arc - lengthMm) - 8 * separation;
  if (discriminant < 0 || lengthMm <= arc) {
    return Math.max((lengthMm - arc) / 2, Math.abs(r2 - r1) + 1);
  }
  return (lengthMm - arc + Math.sqrt(discriminant)) / 4;
}

export function solveCenterDistance(lengthMm: number, r1: number, r2: number): number {
  const floor = Math.abs(r2 - r1);
  // As C approaches |R2 − R1|, L approaches the larger pitch circumference.
  if (!(lengthMm > Math.PI * 2 * Math.max(r1, r2) + 1e-6)) return Number.NaN;

  let center = Math.max(quadraticCenter(lengthMm, r1, r2), floor + 1e-3);
  for (let iteration = 0; iteration < 40; iteration += 1) {
    const length = beltLengthExact(center, r1, r2);
    const error = length - lengthMm;
    if (!Number.isFinite(error)) return Number.NaN;
    if (Math.abs(error) < CENTER_TOLERANCE_MM) break;
    const alpha = Math.asin((r2 - r1) / center);
    const slope = 2 * Math.cos(alpha);
    if (Math.abs(slope) < 1e-12) break;
    center -= error / slope;
    if (center <= floor) center = floor + 1e-3;
  }
  return center;
}

export function gcd(a: number, b: number): number {
  let x = Math.abs(Math.round(a));
  let y = Math.abs(Math.round(b));
  while (y !== 0) {
    const next = x % y;
    x = y;
    y = next;
  }
  return x || 1;
}

export function ratioLabel(z1: number, z2: number): string {
  const divisor = gcd(z1, z2);
  return `${z1 / divisor}:${z2 / divisor}`;
}

function wallCheck(rootRadius: number, boreRadius: number): number {
  return rootRadius - boreRadius;
}

/** Largest radius of the bore profile, including print clearance. */
export function boreReachMm(boreId: BoreId, clearanceMm: number): number {
  const bore = boreById(boreId);
  const grown = bore.sizeMm + clearanceMm * 2;
  if (bore.kind === "round") return grown / 2;
  const acrossCorners = grown / Math.sqrt(3);
  if (bore.kind === "hex" || bore.clipDiameterMm === undefined) return acrossCorners;
  const clip = (bore.clipDiameterMm + clearanceMm * 2) / 2;
  return Math.min(acrossCorners, clip);
}

export function analyzeDrive(
  standard: PitchStandard,
  z1: number,
  z2: number,
  beltTeeth: number,
  bore1: BoreId,
  bore2: BoreId,
  clearanceMm: number,
  faceWidthMm: number,
  beltWidthMm = standard.beltWidthMm,
): DriveAnalysis {
  const pulley1 = pulleyGeometry(z1, standard);
  const pulley2 = pulleyGeometry(z2, standard);
  const beltLengthMm = beltTeeth * standard.pitchMm;
  const quadraticCenterMm = quadraticCenter(
    beltLengthMm,
    pulley1.pitchRadiusMm,
    pulley2.pitchRadiusMm,
  );
  const centerMm = solveCenterDistance(
    beltLengthMm,
    pulley1.pitchRadiusMm,
    pulley2.pitchRadiusMm,
  );
  const valid = Number.isFinite(centerMm) && centerMm > 0;
  const alphaRad = valid ? Math.asin((pulley2.pitchRadiusMm - pulley1.pitchRadiusMm) / centerMm) : 0;
  const wrap1Rad = Math.PI - 2 * alphaRad;
  const wrap2Rad = Math.PI + 2 * alphaRad;
  const boreRadius1Mm = boreReachMm(bore1, clearanceMm);
  const boreRadius2Mm = boreReachMm(bore2, clearanceMm);
  const wall1Mm = wallCheck(pulley1.rootRadiusMm, boreRadius1Mm);
  const wall2Mm = wallCheck(pulley2.rootRadiusMm, boreRadius2Mm);
  const warnings: DriveWarning[] = [];

  if (!valid) {
    warnings.push({
      level: "danger",
      message: "That belt is shorter than the larger pitch circle, so it cannot wrap both pulleys.",
    });
  } else {
    const outsideGap = centerMm - pulley1.outsideRadiusMm - pulley2.outsideRadiusMm;
    if (outsideGap < 0) {
      warnings.push({
        level: "danger",
        message: `Outside diameters overlap by ${Math.abs(outsideGap).toFixed(2)} mm. Choose a longer belt or smaller pulleys.`,
      });
    } else if (outsideGap < 4) {
      warnings.push({
        level: "warn",
        message: `Only ${outsideGap.toFixed(2)} mm between the outside diameters. Leave room for the belt and a wrench.`,
      });
    }

    const mesh1 = (wrap1Rad / (Math.PI * 2)) * z1;
    const mesh2 = (wrap2Rad / (Math.PI * 2)) * z2;
    if (mesh1 < 6 || mesh2 < 6) {
      warnings.push({
        level: "warn",
        message: `Tooth engagement is ${mesh1.toFixed(1)} / ${mesh2.toFixed(1)}. Fewer than 6 teeth in mesh skips under load.`,
      });
    }
  }

  for (const [index, wall] of [
    [1, wall1Mm],
    [2, wall2Mm],
  ] as const) {
    if (wall < 0.4) {
      warnings.push({
        level: "danger",
        message: `Pulley ${index} bore breaks through the root. The export omits that hole.`,
      });
    } else if (wall < 1.5) {
      warnings.push({
        level: "warn",
        message: `Pulley ${index} has only ${wall.toFixed(2)} mm of wall under the root. A hex broach may split a printed pulley.`,
      });
    }
  }

  if (faceWidthMm + 0.05 < beltWidthMm) {
    warnings.push({
      level: "warn",
      message: `Face width ${faceWidthMm.toFixed(1)} mm is narrower than the ${beltWidthMm.toFixed(1)} mm ${standard.name} belt.`,
    });
  }

  return {
    valid,
    centerMm: valid ? centerMm : Number.NaN,
    quadraticCenterMm,
    beltLengthMm,
    beltTeeth,
    alphaRad,
    wrap1Rad,
    wrap2Rad,
    teethInMesh1: valid ? (wrap1Rad / (Math.PI * 2)) * z1 : 0,
    teethInMesh2: valid ? (wrap2Rad / (Math.PI * 2)) * z2 : 0,
    speedRatio: z1 / z2,
    torqueRatio: z2 / z1,
    ratioLabel: ratioLabel(z1, z2),
    pulley1,
    pulley2,
    boreRadius1Mm,
    boreRadius2Mm,
    wall1Mm,
    wall2Mm,
    warnings,
  };
}

export interface GeneratedBelt {
  teeth: number;
  /** Closed-loop pitch length, an integer number of pitches. */
  lengthMm: number;
  centerMm: number;
  /** Pitch length before snapping to a whole tooth count. */
  idealLengthMm: number;
}

/** Longest loop the length field can describe: 2500 mm at a 2 mm pitch. */
const MAX_BELT_TEETH = 1250;

function wholeBeltTeeth(lengthMm: number, pitchMm: number): number {
  if (!Number.isFinite(lengthMm) || lengthMm <= 0) return 20;
  return Math.min(MAX_BELT_TEETH, Math.max(20, Math.round(lengthMm / pitchMm)));
}

/** Belt length in, center distance out. Length snaps to a whole number of pitches. */
export function generateBeltFromLength(
  standard: PitchStandard,
  z1: number,
  z2: number,
  lengthMm: number,
): GeneratedBelt {
  const pulley1 = pulleyGeometry(z1, standard);
  const pulley2 = pulleyGeometry(z2, standard);
  const teeth = wholeBeltTeeth(lengthMm, standard.pitchMm);
  const snapped = teeth * standard.pitchMm;
  return {
    teeth,
    lengthMm: snapped,
    centerMm: solveCenterDistance(snapped, pulley1.pitchRadiusMm, pulley2.pitchRadiusMm),
    idealLengthMm: lengthMm,
  };
}

/** Center distance in, belt out. The belt is the nearest whole tooth count. */
export function generateBeltFromCenter(
  standard: PitchStandard,
  z1: number,
  z2: number,
  centerMm: number,
): GeneratedBelt {
  const pulley1 = pulleyGeometry(z1, standard);
  const pulley2 = pulleyGeometry(z2, standard);
  const ideal = beltLengthExact(centerMm, pulley1.pitchRadiusMm, pulley2.pitchRadiusMm);
  const teeth = wholeBeltTeeth(ideal, standard.pitchMm);
  const lengthMm = teeth * standard.pitchMm;
  return {
    teeth,
    lengthMm,
    centerMm: solveCenterDistance(lengthMm, pulley1.pitchRadiusMm, pulley2.pitchRadiusMm),
    idealLengthMm: ideal,
  };
}

export function matchBelts(
  targetCenterMm: number,
  standard: PitchStandard,
  z1: number,
  z2: number,
  catalog: BeltPreset[],
): BeltMatch[] {
  const pulley1 = pulleyGeometry(z1, standard);
  const pulley2 = pulleyGeometry(z2, standard);
  const r1 = pulley1.pitchRadiusMm;
  const r2 = pulley2.pitchRadiusMm;
  if (!(targetCenterMm > Math.abs(r2 - r1) + 0.5)) return [];

  const idealLength = beltLengthExact(targetCenterMm, r1, r2);
  if (!Number.isFinite(idealLength)) return [];
  const idealTeeth = idealLength / standard.pitchMm;
  const catalogByTeeth = new Map(catalog.map((belt) => [belt.teeth, belt]));
  const teeth = new Set<number>();
  const nearest = Math.round(idealTeeth);
  for (let tooth = nearest - 15; tooth <= nearest + 15; tooth += 1) {
    if (tooth >= 20 && tooth <= MAX_BELT_TEETH) teeth.add(tooth);
  }
  for (const belt of catalog) teeth.add(belt.teeth);

  const matches: BeltMatch[] = [];
  for (const tooth of teeth) {
    const lengthMm = tooth * standard.pitchMm;
    const centerMm = solveCenterDistance(lengthMm, r1, r2);
    if (!Number.isFinite(centerMm)) continue;
    const deltaMm = centerMm - targetCenterMm;
    const preset = catalogByTeeth.get(tooth);
    matches.push({
      teeth: tooth,
      lengthMm,
      centerMm,
      deltaMm,
      condition: Math.abs(deltaMm) <= MATCH_BAND_MM ? "match" : deltaMm > 0 ? "slack" : "tension",
      source: preset?.source ?? null,
      sku: preset?.sku,
      catalog: Boolean(preset),
    });
  }

  matches.sort((a, b) => Math.abs(a.deltaMm) - Math.abs(b.deltaMm) || a.teeth - b.teeth);
  const nearestIntegers = matches.filter((match) => !match.catalog).slice(0, 2);
  const catalogMatches = matches.filter((match) => match.catalog).slice(0, 6);
  const merged = [...catalogMatches, ...nearestIntegers];
  const seen = new Set<number>();
  return merged
    .filter((match) => (seen.has(match.teeth) ? false : (seen.add(match.teeth), true)))
    .sort((a, b) => Math.abs(a.deltaMm) - Math.abs(b.deltaMm) || a.teeth - b.teeth);
}

export function circlePoints(radius: number, count: number): Vec2[] {
  const points: Vec2[] = [];
  for (let index = 0; index < count; index += 1) {
    const angle = (index / count) * Math.PI * 2;
    points.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  }
  return points;
}

export function signedArea(points: Vec2[]): number {
  let sum = 0;
  for (let index = 0; index < points.length; index += 1) {
    const next = points[(index + 1) % points.length];
    sum += points[index].x * next.y - next.x * points[index].y;
  }
  return sum / 2;
}
