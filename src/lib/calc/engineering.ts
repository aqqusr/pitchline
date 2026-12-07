import { beltLengthExact, solveCenterDistance } from "@/lib/cad-math/belt";

export const CHAIN_PITCH_MM: Record<string, number> = {
  "25": 6.35,
  "35": 9.525,
  "40": 12.7,
  "50": 15.875,
  "60": 19.05,
  "80": 25.4,
  "100": 31.75,
  "120": 38.1,
};

const IT_FACTOR: Record<number, number> = {
  5: 7,
  6: 10,
  7: 16,
  8: 25,
  9: 40,
  10: 64,
  11: 100,
  12: 160,
  13: 250,
  14: 400,
  15: 640,
  16: 1000,
  17: 1600,
  18: 2500,
};

const SIZE_STEPS = [3, 6, 10, 18, 30, 50, 80, 120, 180, 250, 315, 400, 500, 630, 800, 1000, 1250, 1600, 2000, 2500, 3150];

export const E24 = [1, 1.1, 1.2, 1.3, 1.5, 1.6, 1.8, 2, 2.2, 2.4, 2.7, 3, 3.3, 3.6, 3.9, 4.3, 4.7, 5.1, 5.6, 6.2, 6.8, 7.5, 8.2, 9.1];

export const V_BELT_ADD_IN = { A: 1.3, B: 1.8, C: 2.9, D: 3.3, E: 4.5 } as const;

function sizeRange(nominalMm: number): [number, number] {
  let lower = 0;
  for (const upper of SIZE_STEPS) {
    if (nominalMm <= upper) return [lower, upper];
    lower = upper;
  }
  return [2500, 3150];
}

function geometricMean(nominalMm: number): number {
  const [lower, upper] = sizeRange(nominalMm);
  return Math.sqrt(Math.max(lower, 1) * upper);
}

function roundMicrons(value: number): number {
  const sign = value < 0 ? -1 : 1;
  const abs = Math.abs(value);
  const step = abs > 1000 ? 100 : abs > 100 ? 10 : 1;
  return sign * Math.round(abs / step) * step;
}

export function standardToleranceUm(nominalMm: number, grade: number): number {
  const factor = IT_FACTOR[grade];
  if (!factor) return Number.NaN;
  const diameter = geometricMean(nominalMm);
  const unit = 0.45 * Math.cbrt(diameter) + 0.001 * diameter;
  return roundMicrons(unit * factor);
}

function shaftFundamentalUm(letter: string, nominalMm: number, grade: number): { es: number; ei: number } | null {
  const diameter = geometricMean(nominalMm);
  const it = standardToleranceUm(nominalMm, grade);
  if (!Number.isFinite(it)) return null;
  const power = (exp: number) => diameter ** exp;
  const upperFormulas: Record<string, number> = {
    a: diameter <= 120 ? -(265 + 1.3 * diameter) : -(3.5 * diameter),
    b: diameter <= 160 ? -(140 + 0.85 * diameter) : -(1.8 * diameter),
    c: diameter <= 40 ? -52 * power(0.2) : -(95 + 0.8 * diameter),
    d: -16 * power(0.44),
    e: -11 * power(0.41),
    f: -5.5 * power(0.41),
    g: -2.5 * power(0.34),
    h: 0,
  };
  if (letter in upperFormulas) {
    const es = roundMicrons(upperFormulas[letter]);
    return { es, ei: es - it };
  }
  if (letter === "js") {
    const half = roundMicrons(it / 2);
    return { es: half, ei: -half };
  }
  const lowerFormulas: Record<string, number> = {
    k: grade <= 7 ? 0.6 * Math.cbrt(diameter) : 0,
    m: 2.8 * Math.cbrt(diameter),
    n: 5 * power(0.34),
  };
  if (letter in lowerFormulas) {
    const ei = roundMicrons(lowerFormulas[letter]);
    return { ei, es: ei + it };
  }
  if (letter === "p") {
    const it7 = standardToleranceUm(nominalMm, 7);
    const extra = diameter <= 18 ? 0 : diameter <= 50 ? 1 : diameter <= 120 ? 2 : 3;
    const ei = it7 + extra;
    return { ei, es: ei + it };
  }
  return null;
}

const HOLE_DELTA_LETTERS = new Set(["k", "m", "n", "p"]);

export function fitTolerance(nominalMm: number, holeClass: string, shaftClass: string) {
  const hole = parseClass(holeClass);
  const shaft = parseClass(shaftClass);
  if (!hole || !shaft || hole.kind !== "hole" || shaft.kind !== "shaft") return null;
  const holeAsShaft = shaftFundamentalUm(hole.letter, nominalMm, hole.grade);
  const shaftDev = shaftFundamentalUm(shaft.letter, nominalMm, shaft.grade);
  const holeIt = standardToleranceUm(nominalMm, hole.grade);
  if (!holeAsShaft || !shaftDev || !Number.isFinite(holeIt)) return null;

  const upperLetters = new Set(["a", "b", "c", "d", "e", "f", "g", "h", "js"]);
  let es: number;
  let ei: number;
  if (upperLetters.has(hole.letter)) {
    ei = -holeAsShaft.es;
    es = ei + holeIt;
  } else {
    const previous = standardToleranceUm(nominalMm, hole.grade - 1);
    const delta =
      HOLE_DELTA_LETTERS.has(hole.letter) &&
      hole.grade <= (hole.letter === "p" ? 7 : 8) &&
      Number.isFinite(previous)
        ? holeIt - previous
        : 0;
    es = -holeAsShaft.ei + delta;
    ei = es - holeIt;
  }

  const maxClearanceUm = es - shaftDev.ei;
  const minClearanceUm = ei - shaftDev.es;
  const kind =
    minClearanceUm > 0 ? "Clearance" : maxClearanceUm < 0 ? "Interference" : "Transition";
  return {
    kind,
    holeEsMm: es / 1000,
    holeEiMm: ei / 1000,
    shaftEsMm: shaftDev.es / 1000,
    shaftEiMm: shaftDev.ei / 1000,
    maxClearanceMm: maxClearanceUm / 1000,
    minClearanceMm: minClearanceUm / 1000,
  };
}

function parseClass(value: string): { letter: string; grade: number; kind: "hole" | "shaft" } | null {
  const match = value.trim().match(/^([A-Za-z]{1,2})(\d{1,2})$/);
  if (!match) return null;
  const raw = match[1];
  const grade = Number(match[2]);
  if (grade < 5 || grade > 18) return null;
  const letter = raw.toLowerCase();
  const allowed = new Set(["a", "b", "c", "d", "e", "f", "g", "h", "js", "k", "m", "n", "p"]);
  if (!allowed.has(letter)) return null;
  return { letter, grade, kind: raw === raw.toUpperCase() ? "hole" : "shaft" };
}

export function gearRatioLabel(ratio: number): string {
  if (!Number.isFinite(ratio) || ratio === 0) return "—";
  const abs = Math.abs(ratio);
  const sign = ratio < 0 ? "−" : "";
  const trim = (value: number) => {
    const rounded = Math.round(value * 1000) / 1000;
    if (Math.abs(rounded - Math.round(rounded)) < 1e-6) return String(Math.round(rounded));
    return rounded.toFixed(3).replace(/0+$/, "").replace(/\.$/, "");
  };
  if (abs >= 1) return `${sign}1:${trim(abs)}`;
  return `${sign}${trim(1 / abs)}:1`;
}

/** World spin of a planet so its tooth seats in the sun space. phi is the carrier angle. */
export function planetRotation(phi: number, sunTeeth: number, planetTeeth: number) {
  return Math.PI - Math.PI / planetTeeth + phi * (1 + sunTeeth / planetTeeth);
}

/** Ring space faces the planet tooth. Odd planet counts need a half-tooth turn. */
export function ringRotation(planetTeeth: number, ringTeeth: number) {
  return planetTeeth % 2 === 1 ? Math.PI / ringTeeth : 0;
}

export function gearTrain(stages: Array<{ driver: number; driven: number }>, rpm?: number, torque?: number) {
  const live = stages.filter((stage) => stage.driver > 0 && stage.driven > 0);
  const ratio = live.reduce((product, stage) => product * (stage.driven / stage.driver), 1);
  const efficiency = 0.98 ** live.length;
  return {
    ratio,
    stages: live.map((stage) => stage.driven / stage.driver),
    outputRpm: rpm && rpm > 0 ? rpm / ratio : null,
    outputTorque: torque && torque > 0 ? torque * ratio * efficiency : null,
    efficiency,
  };
}

export function spurMesh(moduleMm: number, z1: number, z2: number) {
  const pitch = (teeth: number) => moduleMm * teeth;
  const tip = (teeth: number) => moduleMm * (teeth + 2);
  const root = (teeth: number) => moduleMm * (teeth - 2.5);
  return {
    centerMm: (moduleMm * (z1 + z2)) / 2,
    ratio: z2 / z1,
    pitch1: pitch(z1),
    pitch2: pitch(z2),
    tip1: tip(z1),
    tip2: tip(z2),
    root1: root(z1),
    root2: root(z2),
  };
}

export type PlanetMember = "ring" | "sun" | "carrier";

export function planetarySet(moduleMm: number, sun: number, planet: number, count: number, fixed: PlanetMember, rpm?: number) {
  const ring = sun + 2 * planet;
  const centerMm = (moduleMm * (sun + planet)) / 2;
  const coaxial = ring === sun + 2 * planet;
  const spacing = (sun + ring) % count === 0;
  const gapMm = 2 * centerMm * Math.sin(Math.PI / count) - moduleMm * (planet + 2);
  const adjacent = gapMm > 0 ? (gapMm < 0.5 * moduleMm ? "tight" : "ok") : "hit";
  const interference = internalInterference(planet, ring);
  const feasible = coaxial && spacing && adjacent !== "hit" && !interference;
  const ratio =
    fixed === "ring" ? (sun + ring) / sun : fixed === "sun" ? (sun + ring) / ring : ring / sun;
  const places = Array.from({ length: count }, (_, index) => {
    const phi = (360 * index) / count;
    const radians = (phi * Math.PI) / 180;
    const theta = (((-phi * sun) / planet) % 360 + 360) % 360;
    return {
      index: index + 1,
      phi,
      x: centerMm * Math.cos(radians),
      y: centerMm * Math.sin(radians),
      theta,
    };
  });
  return {
    ring,
    centerMm,
    carrierMm: centerMm * 2,
    coaxial,
    spacing,
    gapMm,
    adjacent,
    interference,
    feasible,
    ratio,
    signed: fixed === "carrier" ? -ratio : ratio,
    pitch: { sun: moduleMm * sun, planet: moduleMm * planet, ring: moduleMm * ring },
    tip: {
      sun: moduleMm * (sun + 2),
      planet: moduleMm * (planet + 2),
      ring: moduleMm * (ring - 2),
    },
    root: {
      sun: moduleMm * (sun - 2.5),
      planet: moduleMm * (planet - 2.5),
      ring: moduleMm * (ring + 2.5),
    },
    outsideMm: moduleMm * (ring + 7.5),
    outputRpm: rpm && rpm > 0 ? rpm / ratio : null,
    planetRpm: rpm && rpm > 0 ? (-rpm * sun) / planet : null,
    places,
    ringTheta: 0,
  };
}

function internalInterference(planet: number, ring: number): boolean {
  const alpha = (20 * Math.PI) / 180;
  const center = (ring - planet) / 2;
  const base = (teeth: number) => (teeth / 2) * Math.cos(alpha);
  const planetTip = Math.sqrt(Math.max(0, ((planet + 2) / 2) ** 2 - base(planet) ** 2));
  const ringTip = Math.sqrt(Math.max(0, ((ring - 2) / 2) ** 2 - base(ring) ** 2));
  return planetTip > ringTip + center * Math.sin(alpha);
}

export function pulleyCenter(pitchMm: number, lengthMm: number, z1: number, z2: number) {
  const radius = (teeth: number) => (teeth * pitchMm) / (2 * Math.PI);
  const r1 = radius(z1);
  const r2 = radius(z2);
  const center = solveCenterDistance(lengthMm, r1, r2);
  if (!Number.isFinite(center)) return null;
  const alpha = Math.asin((r2 - r1) / center);
  return {
    centerMm: center,
    ratio: z2 / z1,
    wrap1Deg: ((Math.PI - 2 * alpha) * 180) / Math.PI,
    wrap2Deg: ((Math.PI + 2 * alpha) * 180) / Math.PI,
  };
}

export function vBelt(section: keyof typeof V_BELT_ADD_IN, d1: number, d2: number, centerMm: number, rpm?: number) {
  const length = beltLengthExact(centerMm, d1 / 2, d2 / 2);
  const add = V_BELT_ADD_IN[section] * 25.4;
  const nominalIn = Math.max(20, Math.round((length - add) / 25.4));
  const adopted = nominalIn * 25.4 + add;
  const center = solveCenterDistance(adopted, d1 / 2, d2 / 2);
  const small = Math.min(d1, d2);
  const alpha = Math.asin(Math.abs(d2 - d1) / 2 / center);
  const wrap = ((Math.PI - 2 * alpha) * 180) / Math.PI;
  return {
    designation: `${section}${nominalIn}`,
    lengthMm: adopted,
    centerMm: center,
    errorMm: center - centerMm,
    ratio: d2 / d1,
    wrapDeg: wrap,
    speedMs: rpm && rpm > 0 ? (Math.PI * small * rpm) / 60000 : null,
  };
}

export function rollerChain(chainNo: string, z1: number, z2: number, centerMm: number) {
  const pitch = CHAIN_PITCH_MM[chainNo];
  if (!pitch) return null;
  const radius = (teeth: number) => pitch / (2 * Math.sin(Math.PI / teeth));
  const span = ((z2 - z1) / (2 * Math.PI)) ** 2 * (pitch / centerMm);
  const linksExact = (2 * centerMm) / pitch + (z1 + z2) / 2 + span;
  const links = Math.max(4, Math.round(linksExact / 2) * 2);
  const straight = links - (z1 + z2) / 2;
  const bend = 2 * ((z2 - z1) / Math.PI) ** 2;
  const center = (pitch / 4) * (straight + Math.sqrt(Math.max(0, straight * straight - bend)));
  return {
    links,
    centerMm: center,
    errorMm: center - centerMm,
    pitch1: radius(z1) * 2,
    pitch2: radius(z2) * 2,
    ratio: z2 / z1,
  };
}

export function stepsPerMm(input: {
  drive: "screw" | "belt";
  stepDeg: number;
  micro: number;
  leadMm: number;
  teeth: number;
  pitchMm: number;
  pulses?: number;
}) {
  const stepsPerRev = (360 / input.stepDeg) * input.micro;
  const travel = input.drive === "screw" ? input.leadMm : input.teeth * input.pitchMm;
  const perMm = stepsPerRev / travel;
  return {
    perMm,
    microns: 1000 / perMm,
    travelMm: input.pulses && input.pulses > 0 ? input.pulses / perMm : null,
  };
}

export function ledResistor(vcc: number, vf: number, ma: number) {
  const amps = ma / 1000;
  const resistance = (vcc - vf) / amps;
  if (!(resistance > 0)) return null;
  const decade = 10 ** Math.floor(Math.log10(resistance));
  const mantissa = resistance / decade;
  const ceiling = E24.find((value) => value + 1e-9 >= mantissa) ?? 10;
  const e24 = (ceiling === 10 ? decade * 10 : ceiling * decade);
  return {
    ohms: resistance,
    e24,
    watts: amps * amps * e24,
  };
}
