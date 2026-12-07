import earcut from "earcut";
import { beltLengthExact, circlePoints, signedArea, solveCenterDistance } from "@/lib/cad-math/belt";
import { beltLoopProfile } from "@/lib/cad-math/belt-loop";
import { extrudeSolid, mergeMeshes } from "@/lib/cad-math/mesh";
import { boreOutline, toothOutline } from "@/lib/cad-math/profile";
import { standardById } from "@/lib/cad-math/standards";
import type { BoreId, MeshData, Vec2 } from "@/lib/cad-math/types";
import { formatMm } from "@/lib/utils";

const ALPHA = (20 * Math.PI) / 180;
const INV_ALPHA = Math.tan(ALPHA) - ALPHA;

export interface PartField {
  id: string;
  label: string;
  kind: "number" | "choice" | "check";
  min?: number;
  max?: number;
  step?: number;
  options?: Array<{ value: string; label: string }>;
  note?: string;
}

export interface GeneratorDef {
  id: string;
  no: number;
  name: string;
  kind: string;
  fields: PartField[];
  defaults: Record<string, string>;
}

export interface StatLine {
  label: string;
  value: string;
  unit?: string;
}

export interface Station {
  z: number;
  outer: Vec2[];
  hole: Vec2[] | null;
}

export interface PartBody {
  stations: Station[];
}

export interface PartModel {
  bodies: PartBody[];
  lines: StatLine[];
  name: string;
  belt?: { z1: number; z2: number; center: number; teeth: number; width: number };
}

const HANDS = [
  { value: "right", label: "Right" },
  { value: "left", label: "Left" },
];

const CHAINS = ["25", "35", "40", "50", "60", "80", "100", "120"].map((id) => ({
  value: id,
  label: `No.${id}`,
}));

export const SPROCKET_CHAIN: Record<string, { pitch: number; roller: number; inner: number }> = {
  "25": { pitch: 6.35, roller: 3.3, inner: 3.18 },
  "35": { pitch: 9.525, roller: 5.08, inner: 4.68 },
  "40": { pitch: 12.7, roller: 7.95, inner: 7.85 },
  "50": { pitch: 15.875, roller: 10.16, inner: 9.4 },
  "60": { pitch: 19.05, roller: 11.91, inner: 12.7 },
  "80": { pitch: 25.4, roller: 15.88, inner: 15.88 },
  "100": { pitch: 31.75, roller: 19.05, inner: 19.05 },
  "120": { pitch: 38.1, roller: 22.23, inner: 25.4 },
};

export const GENERATORS: GeneratorDef[] = [
  {
    id: "spur",
    no: 1,
    name: "Spur gear",
    kind: "Spur gear",
    defaults: { module: "2", teeth: "20", bore: "3", face: "5" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.1, max: 6, step: 0.1 },
      { id: "teeth", label: "Teeth", kind: "number", min: 17, max: 120, step: 1 },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
      { id: "face", label: "Face width", kind: "number", min: 1, max: 50, step: 0.1 },
    ],
  },
  {
    id: "internal",
    no: 2,
    name: "Internal gear",
    kind: "Internal spur gear",
    defaults: { module: "2", teeth: "40", outside: "100", face: "10" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.1, max: 6, step: 0.1 },
      { id: "teeth", label: "Teeth", kind: "number", min: 34, max: 120, step: 1 },
      { id: "outside", label: "Outer diameter", kind: "number", min: 5, max: 800, step: 0.1 },
      { id: "face", label: "Face width", kind: "number", min: 1, max: 50, step: 0.1 },
    ],
  },
  {
    id: "helical",
    no: 3,
    name: "Helical gear",
    kind: "Helical gear",
    defaults: { module: "2", teeth: "20", helix: "15", bore: "8", face: "10", hand: "right" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.1, max: 6, step: 0.1 },
      { id: "teeth", label: "Teeth", kind: "number", min: 17, max: 120, step: 1 },
      { id: "helix", label: "Helix angle", kind: "number", min: 5, max: 45, step: 1 },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
      { id: "face", label: "Face width", kind: "number", min: 1, max: 50, step: 0.1 },
      { id: "hand", label: "Hand", kind: "choice", options: HANDS },
    ],
  },
  {
    id: "herringbone",
    no: 4,
    name: "Double helical gear",
    kind: "Double helical gear",
    defaults: { module: "2", teeth: "20", helix: "15", bore: "8", face: "15" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.1, max: 6, step: 0.1 },
      { id: "teeth", label: "Teeth", kind: "number", min: 17, max: 120, step: 1 },
      { id: "helix", label: "Helix angle", kind: "number", min: 5, max: 45, step: 1 },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
      { id: "face", label: "Face width", kind: "number", min: 1, max: 50, step: 0.1 },
    ],
  },
  {
    id: "rack",
    no: 5,
    name: "Rack gear",
    kind: "Rack gear",
    defaults: { module: "2", teeth: "20", height: "10", face: "5" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.1, max: 6, step: 0.1 },
      { id: "teeth", label: "Teeth", kind: "number", min: 3, max: 120, step: 1 },
      { id: "height", label: "Rack height", kind: "number", min: 2.5, max: 40, step: 0.1 },
      { id: "face", label: "Face width", kind: "number", min: 1, max: 50, step: 0.1 },
    ],
  },
  {
    id: "helical-rack",
    no: 6,
    name: "Helical rack gear",
    kind: "Helical rack gear",
    defaults: { module: "2", teeth: "20", height: "10", face: "5", helix: "15", hand: "right", square: "0" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.1, max: 6, step: 0.1 },
      { id: "teeth", label: "Teeth", kind: "number", min: 3, max: 120, step: 1 },
      { id: "height", label: "Rack height", kind: "number", min: 2.5, max: 40, step: 0.1 },
      { id: "face", label: "Face width", kind: "number", min: 1, max: 50, step: 0.1 },
      { id: "helix", label: "Helix angle", kind: "number", min: 5, max: 45, step: 1 },
      { id: "hand", label: "Hand", kind: "choice", options: HANDS },
      { id: "square", label: "Square ends", kind: "check", note: "Off: ends follow the tooth" },
    ],
  },
  {
    id: "bevel",
    no: 7,
    name: "Bevel gear",
    kind: "Bevel gear",
    defaults: { module: "2", large: "20", small: "20", face: "10", bore: "20", which: "large" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.5, max: 6, step: 0.1 },
      { id: "large", label: "Large gear teeth", kind: "number", min: 12, max: 30, step: 1 },
      { id: "small", label: "Small gear teeth", kind: "number", min: 12, max: 30, step: 1 },
      { id: "face", label: "Face width", kind: "number", min: 1, max: 50, step: 0.1 },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
      {
        id: "which",
        label: "Output gear",
        kind: "choice",
        options: [
          { value: "large", label: "Large" },
          { value: "small", label: "Small" },
        ],
      },
    ],
  },
  {
    id: "worm",
    no: 8,
    name: "Worm gear",
    kind: "Worm gear",
    defaults: { module: "2", starts: "1", shaft: "20", length: "40", bore: "5", hand: "right" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.5, max: 4, step: 0.1 },
      { id: "starts", label: "Starts", kind: "number", min: 1, max: 3, step: 1 },
      { id: "shaft", label: "Shaft diameter", kind: "number", min: 5, max: 100, step: 0.1 },
      { id: "length", label: "Length", kind: "number", min: 10, max: 100, step: 0.1 },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
      { id: "hand", label: "Helix", kind: "choice", options: HANDS },
    ],
  },
  {
    id: "worm-wheel",
    no: 9,
    name: "Worm wheel",
    kind: "Worm wheel",
    defaults: { module: "2", teeth: "20", shaft: "20", starts: "1", bore: "8", hand: "right" },
    fields: [
      { id: "module", label: "Module", kind: "number", min: 0.5, max: 4, step: 0.1 },
      { id: "teeth", label: "Teeth", kind: "number", min: 16, max: 40, step: 1 },
      { id: "shaft", label: "Worm shaft diameter", kind: "number", min: 5, max: 100, step: 0.1 },
      { id: "starts", label: "Worm starts", kind: "number", min: 1, max: 3, step: 1 },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
      { id: "hand", label: "Helix", kind: "choice", options: HANDS },
    ],
  },
  {
    id: "gt2-pulley",
    no: 10,
    name: "GT2 pulley",
    kind: "GT2 pulley",
    defaults: { teeth: "20", face: "7", bore: "5", flange: "1", boss: "16", bossWidth: "6" },
    fields: [
      { id: "teeth", label: "Teeth", kind: "number", min: 16, max: 120, step: 1 },
      { id: "face", label: "Face width", kind: "number", min: 3, max: 20, step: 0.1 },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
      { id: "flange", label: "Flange", kind: "check" },
      { id: "boss", label: "Boss diameter", kind: "number", min: 0, max: 80, step: 0.1 },
      { id: "bossWidth", label: "Boss width", kind: "number", min: 1, max: 50, step: 0.1 },
    ],
  },
  {
    id: "gt2-belt",
    no: 11,
    name: "GT2 timing belt",
    kind: "GT2 timing belt",
    defaults: { teeth1: "20", teeth2: "20", center: "80", width: "6" },
    fields: [
      { id: "teeth1", label: "Pulley 1 teeth", kind: "number", min: 16, max: 120, step: 1 },
      { id: "teeth2", label: "Pulley 2 teeth", kind: "number", min: 16, max: 120, step: 1 },
      { id: "center", label: "Center distance", kind: "number", min: 20, max: 800, step: 0.1 },
      { id: "width", label: "Belt width", kind: "number", min: 3, max: 20, step: 0.1 },
    ],
  },
  {
    id: "sprocket",
    no: 12,
    name: "Sprocket",
    kind: "Sprocket",
    defaults: { chain: "40", teeth: "12", type: "A", bore: "14" },
    fields: [
      { id: "chain", label: "Chain", kind: "choice", options: CHAINS },
      { id: "teeth", label: "Teeth", kind: "number", min: 9, max: 40, step: 1 },
      {
        id: "type",
        label: "Type",
        kind: "choice",
        options: [
          { value: "A", label: "A · plate" },
          { value: "B", label: "B · one hub" },
          { value: "C", label: "C · two hubs" },
        ],
      },
      { id: "bore", label: "Bore", kind: "number", min: 0, max: 100, step: 0.1 },
    ],
  },
];

export function generatorById(id: string): GeneratorDef | undefined {
  return GENERATORS.find((item) => item.id === id);
}

function clamp(value: number, min: number, max: number) {
  return Math.min(max, Math.max(min, value));
}

function readNumber(values: Record<string, string>, id: string, fallback: number, min = -Infinity, max = Infinity) {
  const parsed = Number(values[id]);
  return clamp(Number.isFinite(parsed) ? parsed : fallback, min, max);
}

function rotate(points: Vec2[], angle: number): Vec2[] {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return points.map((point) => ({ x: point.x * cos - point.y * sin, y: point.x * sin + point.y * cos }));
}

function translate(points: Vec2[], x: number, y = 0): Vec2[] {
  return points.map((point) => ({ x: point.x + x, y: point.y + y }));
}

function dedupe(points: Vec2[]): Vec2[] {
  const next: Vec2[] = [];
  for (const point of points) {
    const last = next[next.length - 1];
    if (!last || Math.hypot(point.x - last.x, point.y - last.y) > 1e-5) next.push(point);
  }
  if (next.length > 2) {
    const first = next[0];
    const last = next[next.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-5) next.pop();
  }
  return next;
}

function ccw(points: Vec2[]): Vec2[] {
  return signedArea(points) >= 0 ? points : [...points].reverse();
}

function holeOf(radius: number, limit: number, segments: number): Vec2[] | null {
  if (!(radius > 0.2) || radius >= limit - 0.4) return null;
  return circlePoints(radius, segments);
}

function involutePoint(base: number, t: number): Vec2 {
  return {
    x: base * (Math.cos(t) + t * Math.sin(t)),
    y: base * (Math.sin(t) - t * Math.cos(t)),
  };
}

export type ToothOptions = {
  pressureDeg?: number;
  tipRadiusMm?: number;
};

function pressureRad(options?: ToothOptions) {
  const deg = options?.pressureDeg ?? 20;
  return (Math.min(30, Math.max(10, Number.isFinite(deg) ? deg : 20)) * Math.PI) / 180;
}

function spurSizes(moduleMm: number, teeth: number, pressure = ALPHA) {
  const pitch = (moduleMm * teeth) / 2;
  const base = pitch * Math.cos(pressure);
  const tip = pitch + moduleMm;
  const root = Math.max(moduleMm * 0.35, pitch - 1.25 * moduleMm);
  return { pitch, base, tip, root };
}

function filletVertex(points: Vec2[], index: number, radius: number): Vec2[] | null {
  const prev = points[index - 1];
  const point = points[index];
  const next = points[index + 1];
  if (!prev || !next) return null;
  const abx = prev.x - point.x;
  const aby = prev.y - point.y;
  const cbx = next.x - point.x;
  const cby = next.y - point.y;
  const left = Math.hypot(abx, aby);
  const right = Math.hypot(cbx, cby);
  if (left < 1e-4 || right < 1e-4) return null;
  const uax = abx / left;
  const uay = aby / left;
  const ucx = cbx / right;
  const ucy = cby / right;
  const dot = Math.min(1, Math.max(-1, uax * ucx + uay * ucy));
  const turn = Math.acos(dot);
  if (turn < 0.25 || turn > Math.PI - 0.2) return null;
  const half = turn / 2;
  const tanLen = Math.min(radius / Math.tan(half), left * 0.45, right * 0.45);
  if (tanLen < 0.02) return null;
  const useR = tanLen * Math.tan(half);
  const start = { x: point.x + uax * tanLen, y: point.y + uay * tanLen };
  const end = { x: point.x + ucx * tanLen, y: point.y + ucy * tanLen };
  const bx = uax + ucx;
  const by = uay + ucy;
  const span = Math.hypot(bx, by) || 1;
  const center = {
    x: point.x + (bx / span) * (useR / Math.sin(half)),
    y: point.y + (by / span) * (useR / Math.sin(half)),
  };
  const a0 = Math.atan2(start.y - center.y, start.x - center.x);
  let sweep = Math.atan2(end.y - center.y, end.x - center.x) - a0;
  if (sweep > Math.PI) sweep -= Math.PI * 2;
  if (sweep < -Math.PI) sweep += Math.PI * 2;
  const steps = 5;
  const arc: Vec2[] = [];
  for (let step = 0; step <= steps; step += 1) {
    const angle = a0 + (sweep * step) / steps;
    arc.push({ x: center.x + useR * Math.cos(angle), y: center.y + useR * Math.sin(angle) });
  }
  return arc;
}

function filletExtreme(shape: Vec2[], radius: number, mode: "outer" | "inner"): Vec2[] {
  if (!(radius > 0.02) || shape.length < 4) return shape;
  const radii = shape.map((point) => Math.hypot(point.x, point.y));
  const extreme = mode === "outer" ? Math.max(...radii) : Math.min(...radii);
  const band = Math.max(0.04, radius * 0.35);
  const near = radii
    .map((value, index) => ({ value, index }))
    .filter((item) => item.index > 0 && item.index < shape.length - 1 && Math.abs(item.value - extreme) <= band)
    .map((item) => item.index);
  if (near.length === 0) return shape;
  const corners = [...new Set([near[0], near[near.length - 1]])].sort((a, b) => b - a);
  let next = shape;
  for (const index of corners) {
    const arc = filletVertex(next, index, radius);
    if (!arc) continue;
    next = [...next.slice(0, index), ...arc, ...next.slice(index + 1)];
  }
  return dedupe(next);
}

function toothOptions(values: Record<string, string>): ToothOptions {
  return {
    pressureDeg: readNumber(values, "pressure", 20, 10, 30),
    tipRadiusMm: readNumber(values, "tip", 0, 0, 4),
  };
}

function shaftHole(values: Record<string, string>, root: number, segments: number): Vec2[] | null {
  const id = values.boreId;
  if (id) {
    const outline = boreOutline(id as BoreId, readNumber(values, "clearance", 0.1, 0, 0.5), segments);
    const reach = outline.reduce((max, point) => Math.max(max, Math.hypot(point.x, point.y)), 0);
    if (reach > 0.2 && reach < root - 0.4) return outline;
    return null;
  }
  return holeOf(readNumber(values, "bore", 0, 0, 200) / 2, root, segments);
}

/** External involute. Tooth center lies on +X, wide at the root. */
export function externalToothProfile(
  moduleMm: number,
  teeth: number,
  samples: number,
  options?: ToothOptions,
): Vec2[] {
  const pressure = pressureRad(options);
  const { base, tip, root } = spurSizes(moduleMm, teeth, pressure);
  const tTip = Math.sqrt(Math.max(0, (tip / base) ** 2 - 1));
  const tRoot = root > base ? Math.sqrt((root / base) ** 2 - 1) : 0;
  const pitchPoint = involutePoint(base, Math.tan(pressure));
  const pitchAngle = Math.atan2(pitchPoint.y, pitchPoint.x);
  // Positive involute opens away from +X as radius grows. Park its pitch point on
  // the left flank so the tooth is wide at the root and narrow at the tip.
  const shift = -Math.PI / (2 * teeth) - pitchAngle;
  const flank: Vec2[] = [];
  for (let index = 0; index <= samples; index += 1) {
    const t = tRoot + ((tTip - tRoot) * index) / samples;
    const point = involutePoint(base, t);
    const radius = Math.hypot(point.x, point.y);
    const angle = Math.atan2(point.y, point.x) + shift;
    const used = Math.min(tip, Math.max(root, radius));
    flank.push({ x: used * Math.cos(angle), y: used * Math.sin(angle) });
  }
  if (root < base) {
    const start = flank[0];
    const angle = Math.atan2(start.y, start.x);
    flank.unshift({ x: root * Math.cos(angle), y: root * Math.sin(angle) });
  }
  const right = flank.map((point) => ({ x: point.x, y: -point.y })).reverse();
  const toothShape = filletExtreme(dedupe([...flank, ...right]), options?.tipRadiusMm ?? 0, "outer");
  const points: Vec2[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const turned = rotate(toothShape, tooth * step);
    points.push(...turned);
    const current = turned[turned.length - 1];
    const next = rotate(toothShape, (tooth + 1) * step)[0];
    const a0 = Math.atan2(current.y, current.x);
    let a1 = Math.atan2(next.y, next.x);
    if (a1 <= a0) a1 += Math.PI * 2;
    const arc = Math.max(2, Math.ceil((a1 - a0) * root * 2));
    for (let index = 1; index < arc; index += 1) {
      const angle = a0 + ((a1 - a0) * index) / arc;
      points.push({ x: root * Math.cos(angle), y: root * Math.sin(angle) });
    }
  }
  return ccw(dedupe(points));
}

export function internalToothProfile(
  moduleMm: number,
  teeth: number,
  samples: number,
  options?: ToothOptions,
): Vec2[] {
  const pressure = pressureRad(options);
  const pitch = (moduleMm * teeth) / 2;
  const tip = pitch - moduleMm;
  const root = pitch + 1.25 * moduleMm;
  const base = pitch * Math.cos(pressure);
  const tTip = tip > base ? Math.sqrt((tip / base) ** 2 - 1) : 0;
  const tRoot = Math.sqrt(Math.max(0, (root / base) ** 2 - 1));
  const pitchPoint = involutePoint(base, Math.tan(pressure));
  const pitchAngle = Math.atan2(pitchPoint.y, pitchPoint.x);
  const shift = Math.PI / (2 * teeth) - pitchAngle;
  const flank: Vec2[] = [];
  for (let index = 0; index <= samples; index += 1) {
    const t = tRoot + ((tTip - tRoot) * index) / samples;
    const point = involutePoint(base, t);
    const angle = Math.atan2(point.y, point.x) + shift;
    const radius = Math.min(root, Math.max(tip, Math.hypot(point.x, point.y)));
    flank.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  }
  const left = flank.map((point) => ({ x: point.x, y: -point.y }));
  const right = [...flank].reverse();
  const toothShape = filletExtreme(dedupe([...left, ...right]), options?.tipRadiusMm ?? 0, "inner");
  const points: Vec2[] = [];
  const step = (Math.PI * 2) / teeth;
  for (let index = 0; index < teeth; index += 1) {
    const turned = rotate(toothShape, index * step);
    points.push(...turned);
    const current = turned[turned.length - 1];
    const next = rotate(toothShape, (index + 1) * step)[0];
    const a0 = Math.atan2(current.y, current.x);
    let a1 = Math.atan2(next.y, next.x);
    if (a1 <= a0) a1 += Math.PI * 2;
    const arc = Math.max(2, Math.ceil((a1 - a0) * root * 1.5));
    for (let stepIndex = 1; stepIndex < arc; stepIndex += 1) {
      const angle = a0 + ((a1 - a0) * stepIndex) / arc;
      points.push({ x: root * Math.cos(angle), y: root * Math.sin(angle) });
    }
  }
  return ccw(dedupe(points));
}

function rackProfile(moduleMm: number, teeth: number, height: number): Vec2[] {
  const pitch = Math.PI * moduleMm;
  const addendum = moduleMm;
  const dedendum = 1.25 * moduleMm;
  const usable = Math.max(height, addendum + dedendum + 0.4);
  const tipY = usable;
  const rootY = usable - addendum - dedendum;
  const halfTip = Math.max(0.15, pitch / 4 - addendum * Math.tan(ALPHA));
  const halfRoot = pitch / 4 + dedendum * Math.tan(ALPHA);
  const points: Vec2[] = [{ x: 0, y: 0 }, { x: 0, y: rootY }];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const mid = (tooth + 0.5) * pitch;
    points.push(
      { x: mid - halfRoot, y: rootY },
      { x: mid - halfTip, y: tipY },
      { x: mid + halfTip, y: tipY },
      { x: mid + halfRoot, y: rootY },
    );
  }
  const length = teeth * pitch;
  points.push({ x: length, y: rootY }, { x: length, y: 0 });
  return ccw(dedupe(points));
}

function clipSlab(points: Vec2[], min: number, max: number): Vec2[] {
  const clip = (poly: Vec2[], keep: (point: Vec2) => boolean, at: (a: Vec2, b: Vec2) => number) => {
    if (poly.length < 3) return [];
    const next: Vec2[] = [];
    for (let index = 0; index < poly.length; index += 1) {
      const start = poly[index];
      const end = poly[(index + 1) % poly.length];
      const startIn = keep(start);
      const endIn = keep(end);
      if (startIn && endIn) next.push(end);
      else if (startIn !== endIn) {
        const t = at(start, end);
        const hit = { x: start.x + (end.x - start.x) * t, y: start.y + (end.y - start.y) * t };
        next.push(hit);
        if (endIn) next.push(end);
      }
    }
    return next;
  };
  const right = clip(points, (point) => point.x >= min - 1e-8, (a, b) => (min - a.x) / (b.x - a.x || 1e-9));
  return clip(right, (point) => point.x <= max + 1e-8, (a, b) => (max - a.x) / (b.x - a.x || 1e-9));
}

function sprocketProfile(teeth: number, pitch: number, roller: number): Vec2[] {
  const pitchRadius = pitch / (2 * Math.sin(Math.PI / teeth));
  const rollerRadius = roller / 2;
  const tip = pitchRadius + rollerRadius;
  const half = Math.PI / teeth;
  const seat = Math.min(1.05, half * 0.86);
  const points: Vec2[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const gullet = (tooth / teeth) * Math.PI * 2;
    const cx = pitchRadius * Math.cos(gullet);
    const cy = pitchRadius * Math.sin(gullet);
    for (let index = 0; index <= 8; index += 1) {
      const angle = gullet + Math.PI - seat + ((2 * seat) * index) / 8;
      points.push({ x: cx + rollerRadius * Math.cos(angle), y: cy + rollerRadius * Math.sin(angle) });
    }
    const crown = gullet + half;
    const spread = half * 0.22;
    points.push(
      { x: tip * Math.cos(crown - spread), y: tip * Math.sin(crown - spread) },
      { x: tip * Math.cos(crown + spread), y: tip * Math.sin(crown + spread) },
    );
  }
  return ccw(dedupe(points));
}

function wormSection(moduleMm: number, starts: number, shaft: number, length: number, z: number, hand: number, segments: number): Vec2[] {
  const beta = Math.asin(Math.min(0.85, (starts * moduleMm) / shaft));
  const lead = Math.PI * shaft * Math.tan(beta);
  const axial = lead / starts;
  const pitch = shaft / 2;
  const root = Math.max(moduleMm, pitch - 1.25 * moduleMm);
  const tip = pitch + moduleMm;
  const shoulder = z < moduleMm * 2 || z > length - moduleMm * 2;
  const points: Vec2[] = [];
  for (let index = 0; index < segments; index += 1) {
    const theta = (index / segments) * Math.PI * 2;
    let radius = shoulder ? pitch : root;
    if (!shoulder) {
      for (let start = 0; start < starts; start += 1) {
        const ridge = ((theta * hand + (start * 2 * Math.PI) / starts) / (2 * Math.PI)) * lead;
        let delta = z - ridge;
        delta -= Math.round(delta / axial) * axial;
        const flank = pitch + (axial / 4 - Math.abs(delta)) / Math.tan(ALPHA);
        radius = Math.max(radius, Math.min(tip, flank));
      }
    }
    points.push({ x: radius * Math.cos(theta), y: radius * Math.sin(theta) });
  }
  return points;
}

function stack(
  profile: Vec2[],
  zs: number[],
  hole: Vec2[] | null,
  place: (points: Vec2[], z: number) => Vec2[] = (points) => points,
): Station[] {
  return zs.map((z) => ({ z, outer: place(profile, z), hole }));
}

function helixAngle(z: number, helixDeg: number, pitchRadius: number, hand: number) {
  return (hand * z * Math.tan((helixDeg * Math.PI) / 180)) / pitchRadius;
}

/** Normal module, 20° normal pressure angle, central V. Matches the published double-helical sample. */
export function doubleHelicalSpec(raw: {
  module: number;
  teeth: number;
  helix: number;
  bore: number;
  face: number;
  pressure?: number;
  tip?: number;
}) {
  const moduleMm = Math.min(6, Math.max(0.1, raw.module));
  const teeth = Math.min(120, Math.max(17, Math.round(raw.teeth)));
  const helix = Math.min(45, Math.max(5, raw.helix));
  const face = Math.min(50, Math.max(1, raw.face));
  const beta = (helix * Math.PI) / 180;
  const transverse = moduleMm / Math.cos(beta);
  const pitchD = teeth * transverse;
  const tipD = pitchD + 2 * moduleMm;
  const rootD = pitchD - 2.5 * moduleMm;
  const wall = Math.max(1.6, moduleMm * 1.2);
  const maxBore = Math.max(0, rootD - wall);
  const asked = Math.max(0, raw.bore);
  const bore = asked <= 0.2 ? 0 : Math.min(asked, maxBore);
  const pressureDeg = Math.min(30, Math.max(10, raw.pressure ?? 20));
  const tipRadiusMm = Math.min(moduleMm * 0.45, Math.max(0, raw.tip ?? 0));
  return {
    moduleMm,
    teeth,
    helix,
    face,
    bore,
    boreLimited: asked > bore + 1e-6,
    transverse,
    pitchD,
    tipD,
    rootD,
    lead: (Math.PI * pitchD) / Math.tan(beta),
    axialPitch: (Math.PI * moduleMm) / Math.sin(beta),
    virtualTeeth: teeth / Math.cos(beta) ** 3,
    pressureDeg,
    tipRadiusMm,
  };
}

export function buildPart(id: string, raw: Record<string, string>, quality: "preview" | "export" = "preview"): PartModel | null {
  const spec = generatorById(id);
  if (!spec) return null;
  const values = { ...spec.defaults, ...raw };
  const samples = quality === "preview" ? 10 : 14;
  const circleN = quality === "preview" ? 64 : 96;
  const slices = quality === "preview" ? 14 : 22;
  const options = toothOptions(values);

  if (id === "spur") {
    const moduleMm = readNumber(values, "module", 2, 0.1, 6);
    const teeth = Math.round(readNumber(values, "teeth", 20, 12, 120));
    const face = readNumber(values, "face", 5, 1, 50);
    const pressure = pressureRad(options);
    const size = spurSizes(moduleMm, teeth, pressure);
    const profile = externalToothProfile(moduleMm, teeth, samples, options);
    return {
      name: `spur-m${moduleMm}-z${teeth}`,
      lines: [
        { label: "Pitch diameter", value: formatMm(size.pitch * 2, 2), unit: "mm" },
        { label: "Tip diameter", value: formatMm(size.tip * 2, 2), unit: "mm" },
        { label: "Root diameter", value: formatMm(size.root * 2, 2), unit: "mm" },
        { label: "Pitch", value: formatMm(Math.PI * moduleMm, 3), unit: "mm" },
      ],
      bodies: [{ stations: stack(profile, [0, face], shaftHole(values, size.root, circleN)) }],
    };
  }

  if (id === "internal") {
    const moduleMm = readNumber(values, "module", 2, 0.1, 6);
    const teeth = Math.round(readNumber(values, "teeth", 40, 34, 120));
    const face = readNumber(values, "face", 10, 1, 50);
    const pitch = moduleMm * teeth;
    const tip = pitch - 2 * moduleMm;
    const root = pitch + 2.5 * moduleMm;
    const outside = Math.max(readNumber(values, "outside", 100, 5, 800), root + 1);
    const profile = internalToothProfile(moduleMm, teeth, samples, options);
    return {
      name: `internal-m${moduleMm}-z${teeth}`,
      lines: [
        { label: "Pitch diameter", value: formatMm(pitch, 2), unit: "mm" },
        { label: "Tip diameter", value: formatMm(tip, 2), unit: "mm" },
        { label: "Root diameter", value: formatMm(root, 2), unit: "mm" },
        { label: "Rim", value: formatMm((outside - root) / 2, 2), unit: "mm" },
      ],
      bodies: [
        {
          stations: stack(circlePoints(outside / 2, circleN), [0, face], profile),
        },
      ],
    };
  }

  if (id === "helical" || id === "herringbone") {
    const moduleMm = readNumber(values, "module", 2, 0.1, 6);
    const teeth = Math.round(readNumber(values, "teeth", 20, 17, 120));
    const helix = readNumber(values, "helix", 15, 5, 45);
    const face = readNumber(values, "face", id === "herringbone" ? 15 : 10, 1, 50);
    const hand = values.hand === "left" ? -1 : 1;
    const transverse = moduleMm / Math.cos((helix * Math.PI) / 180);
    const pitch = (transverse * teeth) / 2;
    const tip = pitch + moduleMm;
    const root = Math.max(moduleMm * 0.35, pitch - 1.25 * moduleMm);
    const profile = externalToothProfile(transverse, teeth, samples, options);
    const hole = shaftHole(values, root, circleN);
    const lead = (Math.PI * pitch * 2) / Math.tan((helix * Math.PI) / 180);
    const stationsFor = (z0: number, z1: number, direction: number): Station[] => {
      const rows: Station[] = [];
      for (let index = 0; index <= slices; index += 1) {
        const z = z0 + ((z1 - z0) * index) / slices;
        rows.push({
          z,
          outer: rotate(profile, helixAngle(z, helix, pitch, direction)),
          hole,
        });
      }
      return rows;
    };
    const herringboneStations = (): Station[] => {
      const rows: Station[] = [];
      const steps = quality === "export" ? 16 : 28;
      const push = (z: number, direction: number) => {
        rows.push({
          z,
          outer: rotate(profile, helixAngle(z, helix, pitch, direction)),
          hole,
        });
      };
      for (let index = 0; index <= steps; index += 1) {
        push(-face / 2 + ((face / 2) * index) / steps, hand);
      }
      for (let index = 1; index <= steps; index += 1) {
        push(((face / 2) * index) / steps, -hand);
      }
      return rows;
    };
    const bodies =
      id === "herringbone"
        ? [{ stations: herringboneStations() }]
        : [{ stations: stationsFor(0, face, hand) }];
    return {
      name: `${id}-m${moduleMm}-z${teeth}`,
      lines: [
        { label: "Pitch diameter", value: formatMm(pitch * 2, 2), unit: "mm" },
        { label: "Tip diameter", value: formatMm(tip * 2, 2), unit: "mm" },
        { label: "Root diameter", value: formatMm(root * 2, 2), unit: "mm" },
        { label: "Lead", value: formatMm(lead, 1), unit: "mm" },
      ],
      bodies,
    };
  }

  if (id === "rack" || id === "helical-rack") {
    const moduleMm = readNumber(values, "module", 2, 0.1, 6);
    const teeth = Math.round(readNumber(values, "teeth", 20, 3, 120));
    const height = readNumber(values, "height", 10, 2.5, 40);
    const face = readNumber(values, "face", 5, 1, 50);
    const profile = rackProfile(moduleMm, teeth, height);
    if (id === "rack") {
      return {
        name: `rack-m${moduleMm}-z${teeth}`,
        lines: [
          { label: "Pitch", value: formatMm(Math.PI * moduleMm, 2), unit: "mm" },
          { label: "Length", value: formatMm(teeth * Math.PI * moduleMm, 2), unit: "mm" },
          { label: "Tip height", value: formatMm(moduleMm, 2), unit: "mm" },
        ],
        bodies: [{ stations: stack(profile, [0, face], null) }],
      };
    }
    const helix = readNumber(values, "helix", 15, 5, 45);
    const hand = values.hand === "left" ? -1 : 1;
    const transverse = moduleMm / Math.cos((helix * Math.PI) / 180);
    const pitch = Math.PI * transverse;
    const offset = face * Math.tan((helix * Math.PI) / 180);
    const helical = rackProfile(transverse, teeth, height);
    const square = values.square === "1";
    const length = teeth * pitch + (square ? 0 : offset);
    const stations: Station[] = [];
    for (let index = 0; index <= slices; index += 1) {
      const z = (face * index) / slices;
      const shift = hand * z * Math.tan((helix * Math.PI) / 180);
      const moved = translate(helical, shift);
      const outer = square ? ccw(clipSlab(moved, 0, teeth * pitch)) : moved;
      if (outer.length >= 3) stations.push({ z, outer, hole: null });
    }
    return {
      name: `helical-rack-m${moduleMm}-z${teeth}`,
      lines: [
        { label: "Transverse module", value: formatMm(transverse, 2), unit: "mm" },
        { label: "Pitch", value: formatMm(pitch, 2), unit: "mm" },
        { label: "Length", value: formatMm(length, 2), unit: "mm" },
        { label: "Trace offset", value: formatMm(offset, 2), unit: "mm" },
      ],
      bodies: [{ stations }],
    };
  }

  if (id === "bevel") {
    let large = Math.round(readNumber(values, "large", 20, 12, 30));
    let small = Math.round(readNumber(values, "small", 20, 12, 30));
    if (small > large) [large, small] = [small, large];
    const moduleMm = readNumber(values, "module", 2, 0.5, 6);
    const which = values.which === "small" ? small : large;
    const mate = which === large ? small : large;
    const gamma = Math.atan2(which, mate);
    const pitch = (moduleMm * which) / 2;
    const cone = pitch / Math.sin(gamma);
    const face = Math.min(readNumber(values, "face", 10, 1, 50), cone * 0.7);
    const bore = readNumber(values, "bore", 8, 0, 100) / 2;
    const heelZ = cone * Math.cos(gamma);
    const toeZ = (cone - face) * Math.cos(gamma);
    const profile = externalToothProfile(moduleMm, which, samples, options);
    const holeLimit = (pitch - 1.25 * moduleMm) * (toeZ / heelZ);
    const hole = holeOf(bore, holeLimit, circleN);
    const stations: Station[] = [];
    for (let index = 0; index <= slices; index += 1) {
      const z = toeZ + ((heelZ - toeZ) * index) / slices;
      const scale = z / heelZ;
      stations.push({
        z,
        outer: profile.map((point) => ({ x: point.x * scale, y: point.y * scale })),
        hole,
      });
    }
    const otherGamma = Math.atan2(mate, which);
    return {
      name: `bevel-m${moduleMm}-z${which}`,
      lines: [
        { label: "Cone distance", value: formatMm(cone, 2), unit: "mm" },
        { label: "Pitch angle", value: formatMm((gamma * 180) / Math.PI, 2), unit: "deg" },
        { label: "Mate angle", value: formatMm((otherGamma * 180) / Math.PI, 2), unit: "deg" },
        { label: "Pitch diameter", value: formatMm(pitch * 2, 2), unit: "mm" },
        { label: "Mate pitch diameter", value: formatMm(moduleMm * mate, 2), unit: "mm" },
      ],
      bodies: [{ stations }],
    };
  }

  if (id === "worm") {
    const moduleMm = readNumber(values, "module", 2, 0.5, 4);
    const starts = Math.round(readNumber(values, "starts", 1, 1, 3));
    const shaft = readNumber(values, "shaft", 20, 5, 100);
    const length = Math.max(readNumber(values, "length", 40, 10, 100), moduleMm * 6);
    const bore = readNumber(values, "bore", 5, 0, 100) / 2;
    const hand = values.hand === "left" ? -1 : 1;
    const beta = Math.asin(Math.min(0.85, (starts * moduleMm) / shaft));
    const lead = Math.PI * shaft * Math.tan(beta);
    const root = shaft / 2 - 1.25 * moduleMm;
    const hole = holeOf(bore, Math.max(1, root), circleN);
    const count = quality === "preview" ? 48 : 72;
    const stations: Station[] = [];
    const rings = quality === "preview" ? 40 : 64;
    for (let index = 0; index <= rings; index += 1) {
      const z = (length * index) / rings;
      stations.push({ z, outer: wormSection(moduleMm, starts, shaft, length, z, hand, count), hole });
    }
    return {
      name: `worm-m${moduleMm}-n${starts}`,
      lines: [
        { label: "Helix angle", value: formatMm((beta * 180) / Math.PI, 2), unit: "deg" },
        { label: "Lead", value: formatMm(lead, 2), unit: "mm" },
        { label: "Pitch diameter", value: formatMm(shaft, 2), unit: "mm" },
        { label: "Tip diameter", value: formatMm(shaft + 2 * moduleMm, 2), unit: "mm" },
        { label: "Root diameter", value: formatMm(shaft - 2.5 * moduleMm, 2), unit: "mm" },
      ],
      bodies: [{ stations }],
    };
  }

  if (id === "worm-wheel") {
    const moduleMm = readNumber(values, "module", 2, 0.5, 4);
    const teeth = Math.round(readNumber(values, "teeth", 20, 16, 40));
    const shaft = readNumber(values, "shaft", 20, 5, 100);
    const starts = Math.round(readNumber(values, "starts", 1, 1, 3));
    const bore = readNumber(values, "bore", 8, 0, 100) / 2;
    const beta = Math.asin(Math.min(0.85, (starts * moduleMm) / shaft));
    const transverse = moduleMm / Math.cos(beta);
    const pitch = (transverse * teeth) / 2;
    const tip = pitch + moduleMm;
    const root = Math.max(moduleMm, pitch - 1.25 * transverse);
    const wormTip = shaft / 2 + moduleMm;
    const sagLimit = Math.max(0.4, tip - root - 0.4);
    const yMax = Math.sqrt(Math.max(0, wormTip ** 2 - (wormTip - sagLimit) ** 2));
    const face = Math.max(moduleMm * 3, Math.min(shaft * 0.9, yMax * 2));
    const profile = externalToothProfile(transverse, teeth, samples, options);
    const hole = holeOf(bore, root, circleN);
    const stations: Station[] = [];
    for (let index = 0; index <= slices; index += 1) {
      const y = -face / 2 + (face * index) / slices;
      const sag = wormTip - Math.sqrt(Math.max(0, wormTip ** 2 - y ** 2));
      const crown = Math.max(root + 0.3, tip - sag);
      stations.push({
        z: y + face / 2,
        outer: profile.map((point) => {
          const radius = Math.hypot(point.x, point.y);
          const angle = Math.atan2(point.y, point.x);
          const blend = (radius - root) / Math.max(1e-6, tip - root);
          const next = root + blend * (crown - root);
          return { x: next * Math.cos(angle), y: next * Math.sin(angle) };
        }),
        hole,
      });
    }
    return {
      name: `worm-wheel-m${moduleMm}-z${teeth}`,
      lines: [
        { label: "Helix angle", value: formatMm((beta * 180) / Math.PI, 2), unit: "deg" },
        { label: "Transverse module", value: formatMm(transverse, 2), unit: "mm" },
        { label: "Pitch diameter", value: formatMm(pitch * 2, 2), unit: "mm" },
        { label: "Disk diameter", value: formatMm(tip * 2, 2), unit: "mm" },
        { label: "Root diameter", value: formatMm(root * 2, 2), unit: "mm" },
      ],
      bodies: [{ stations }],
    };
  }

  if (id === "gt2-pulley") {
    const standard = standardById("gt2-2mm");
    const teeth = Math.round(readNumber(values, "teeth", 20, 16, 120));
    const face = readNumber(values, "face", 7, 3, 20);
    const bore = readNumber(values, "bore", 5, 0, 100) / 2;
    const bossWidth = readNumber(values, "bossWidth", 6, 1, 50);
    const pitch = (teeth * standard.pitchMm) / (2 * Math.PI);
    const outside = pitch - standard.pldMm;
    const root = outside - standard.grooveDepthMm;
    const boss = Math.max(readNumber(values, "boss", outside * 2, 0, 80) / 2, bore + 1.2);
    const profile = toothOutline(teeth, standard, quality === "preview" ? 16 : 28);
    const hole = holeOf(bore, root, circleN);
    const bodies: PartBody[] = [{ stations: stack(profile, [0, face], hole) }];
    if (values.flange !== "0") {
      const flange = circlePoints(outside + 2, circleN);
      bodies.push({ stations: stack(flange, [face - 0.05, face + 1.5], hole) });
      bodies.push({ stations: stack(flange, [-1.5, 0.05], hole) });
    }
    bodies.push({ stations: stack(circlePoints(boss, circleN), [face, face + bossWidth], holeOf(bore, boss, circleN)) });
    return {
      name: `gt2-pulley-z${teeth}`,
      lines: [
        { label: "Pitch diameter", value: formatMm(pitch * 2, 2), unit: "mm" },
        { label: "Outside diameter", value: formatMm(outside * 2, 2), unit: "mm" },
        { label: "Flange diameter", value: formatMm((outside + 2) * 2, 2), unit: "mm" },
      ],
      bodies,
    };
  }

  if (id === "gt2-belt") {
    const teeth1 = Math.round(readNumber(values, "teeth1", 20, 16, 120));
    const teeth2 = Math.round(readNumber(values, "teeth2", 20, 16, 120));
    const center = readNumber(values, "center", 80, 20, 800);
    const width = readNumber(values, "width", 6, 3, 20);
    const standard = standardById("gt2-2mm");
    const r1 = (teeth1 * standard.pitchMm) / (2 * Math.PI);
    const r2 = (teeth2 * standard.pitchMm) / (2 * Math.PI);
    const ideal = beltLengthExact(center, r1, r2);
    const teeth = Math.max(20, Math.round(ideal / standard.pitchMm));
    const length = teeth * standard.pitchMm;
    const solved = solveCenterDistance(length, r1, r2);
    return {
      name: `gt2-belt-${teeth}t`,
      lines: [
        { label: "Belt teeth", value: String(teeth) },
        { label: "Belt length", value: formatMm(length, 2), unit: "mm" },
        { label: "Center", value: formatMm(solved, 2), unit: "mm" },
        { label: "Width", value: formatMm(width, 1), unit: "mm" },
      ],
      bodies: [],
      ...beltMeta(teeth1, teeth2, solved, teeth, width),
    };
  }

  if (id === "sprocket") {
    const chain = SPROCKET_CHAIN[values.chain] ?? SPROCKET_CHAIN["40"];
    const teeth = Math.round(readNumber(values, "teeth", 12, 9, 40));
    const bore = readNumber(values, "bore", 14, 0, 100) / 2;
    const pitchDiameter = chain.pitch / Math.sin(Math.PI / teeth);
    const root = pitchDiameter - chain.roller;
    const tip = pitchDiameter + chain.roller;
    const profile = sprocketProfile(teeth, chain.pitch, chain.roller);
    const hole = holeOf(bore, root / 2 - 0.5, circleN);
    const plate = chain.inner;
    const bodies: PartBody[] = [{ stations: stack(profile, [0, plate], hole) }];
    if (values.type === "B" || values.type === "C") {
      const hub = Math.min(root / 2 - 0.8, Math.max(bore + 3, root * 0.28));
      const hubLoop = circlePoints(Math.max(hub, bore + 1.2), circleN);
      bodies.push({ stations: stack(hubLoop, [plate - 0.05, plate + plate], hole) });
      if (values.type === "C") bodies.push({ stations: stack(hubLoop, [-plate, 0.05], hole) });
    }
    return {
      name: `sprocket-${values.chain}-z${teeth}`,
      lines: [
        { label: "Pitch diameter", value: formatMm(pitchDiameter, 2), unit: "mm" },
        { label: "Root diameter", value: formatMm(root, 2), unit: "mm" },
        { label: "Tip diameter", value: formatMm(tip, 2), unit: "mm" },
      ],
      bodies,
    };
  }

  return null;
}

function beltMeta(z1: number, z2: number, center: number, teeth: number, width: number) {
  return { belt: { z1, z2, center, teeth, width } };
}

export function partMesh(model: PartModel, quality: "preview" | "export"): MeshData {
  if (model.belt) {
    const standard = standardById("gt2-2mm");
    const loop = beltLoopProfile(
      standard,
      model.belt.z1,
      model.belt.z2,
      model.belt.center,
      model.belt.teeth,
      quality,
      0,
    );
    if (!loop) return { positions: new Float32Array(), indices: new Uint32Array() };
    return extrudeSolid(loop.outer, loop.inner, 0, model.belt.width);
  }
  return mergeMeshes(model.bodies.map((body) => loftStations(body.stations)));
}

function loftStations(stations: Station[]): MeshData {
  if (stations.length < 2) return { positions: new Float32Array(), indices: new Uint32Array() };
  const straight =
    stations.length === 2 &&
    stations[0].outer.length === stations[1].outer.length &&
    stations.every((station, index) => index === 0 || sameShape(stations[0].outer, station.outer));
  if (straight) return extrudeSolid(stations[0].outer, stations[0].hole, stations[0].z, stations[1].z);
  return loftMesh(stations);
}

function sameShape(a: Vec2[], b: Vec2[]) {
  if (a.length !== b.length) return false;
  for (let index = 0; index < a.length; index += 1) {
    if (Math.hypot(a[index].x - b[index].x, a[index].y - b[index].y) > 1e-6) return false;
  }
  return true;
}

function loftMesh(stations: Station[]): MeshData {
  const positions: number[] = [];
  const indices: number[] = [];
  const add = (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) => {
    const index = positions.length / 3;
    positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
    indices.push(index, index + 1, index + 2);
  };
  const wall = (a: Vec2[], b: Vec2[], z0: number, z1: number, outward: boolean) => {
    const count = Math.min(a.length, b.length);
    for (let index = 0; index < count; index += 1) {
      const a0 = a[index];
      const a1 = a[(index + 1) % count];
      const b0 = b[index];
      const b1 = b[(index + 1) % count];
      if (outward) {
        add(a0.x, a0.y, z0, a1.x, a1.y, z0, b1.x, b1.y, z1);
        add(a0.x, a0.y, z0, b1.x, b1.y, z1, b0.x, b0.y, z1);
      } else {
        add(a0.x, a0.y, z0, b1.x, b1.y, z1, a1.x, a1.y, z0);
        add(a0.x, a0.y, z0, b0.x, b0.y, z1, b1.x, b1.y, z1);
      }
    }
  };
  for (let index = 0; index < stations.length - 1; index += 1) {
    const current = stations[index];
    const next = stations[index + 1];
    wall(current.outer, next.outer, current.z, next.z, true);
    if (current.hole && next.hole) wall(current.hole, next.hole, current.z, next.z, false);
  }
  cap(stations[0], false, add);
  cap(stations[stations.length - 1], true, add);
  return { positions: Float32Array.from(positions), indices: Uint32Array.from(indices) };
}

function cap(
  station: Station,
  top: boolean,
  add: (ax: number, ay: number, az: number, bx: number, by: number, bz: number, cx: number, cy: number, cz: number) => void,
) {
  const outer = signedArea(station.outer) >= 0 ? station.outer : [...station.outer].reverse();
  const hole = station.hole
    ? signedArea(station.hole) <= 0
      ? station.hole
      : [...station.hole].reverse()
    : null;
  const flat: number[] = [];
  outer.forEach((point) => flat.push(point.x, point.y));
  hole?.forEach((point) => flat.push(point.x, point.y));
  const triangles = earcut(flat, hole ? [outer.length] : undefined, 2);
  const vertices = hole ? [...outer, ...hole] : outer;
  for (let index = 0; index < triangles.length; index += 3) {
    const a = vertices[triangles[index]];
    const b = vertices[triangles[index + 1]];
    const c = vertices[triangles[index + 2]];
    const up = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x) >= 0;
    const order = top === up;
    if (order) add(a.x, a.y, station.z, b.x, b.y, station.z, c.x, c.y, station.z);
    else add(a.x, a.y, station.z, c.x, c.y, station.z, b.x, b.y, station.z);
  }
}
