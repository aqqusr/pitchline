import { beltLengthExact, pulleyGeometry } from "./belt";
import type { PitchStandard, Vec2 } from "./types";

/**
 * Closed timing-belt loop in the pulley plane.
 *
 * The pitch line is the open-belt curve: wrap arc on pulley 1, lower tangent,
 * wrap arc on pulley 2, upper tangent. Tooth spacing is one pitch along that
 * line. Lands sit on the outside diameter (one U inside the pitch line) and
 * the backing stands proud of the lands. GT2 teeth are the circular cap of the
 * standard pocket. HTD teeth are the groove inverted: straight flanks into the
 * root fillet.
 *
 * Shaft axis is Z, matching the pulley meshes. `outer` is CCW. `inner` is the
 * toothed hole, also traced CCW; the extruder flips it.
 *
 * Called from `buildBeltMesh` in mesh.ts (viewport) and `buildBeltCadExport`
 * in occt-solid.ts (STEP/STL). belt.ts only solves length and center.
 */
export interface BeltLoopProfile {
  outer: Vec2[];
  inner: Vec2[];
  /** Arc length of the pitch line. Equals belt teeth × pitch when the center was solved for that belt. */
  pitchLengthMm: number;
  teeth: number;
}

interface ProfilePoint {
  /** Arc length relative to the tooth center, along the pitch line. */
  u: number;
  /** Extra inward offset from the land. 0 on the land, groove depth at the tip. */
  h: number;
}

interface Frame {
  point: Vec2;
  inward: Vec2;
  /** Pitch radius on a wrap, infinity on a tangent. */
  curvature: number;
}

interface Segment {
  length: number;
  frame: (distance: number) => Frame;
}

function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  let wrapped = angle % turn;
  if (wrapped < 0) wrapped += turn;
  return wrapped;
}

/** Signed sweep from `start` to `end` that passes through `via`. Positive is CCW. */
function sweepThrough(start: number, end: number, via: number): number {
  const turn = Math.PI * 2;
  const from = wrapAngle(start);
  const to = wrapAngle(end);
  const through = wrapAngle(via);
  const forward = (to - from + turn) % turn;
  const viaForward = (through - from + turn) % turn;
  if (viaForward <= forward + 1e-6) return forward || turn;
  return forward - turn;
}

function sweepParameter(target: number, start: number, sweep: number): number {
  if (Math.abs(sweep) < 1e-9) return 0;
  const turn = Math.PI * 2;
  let delta = (target - start) % turn;
  if (sweep > 0) {
    if (delta < 0) delta += turn;
  } else if (delta > 0) {
    delta -= turn;
  }
  return delta / sweep;
}

function dedupe(points: Vec2[], epsilon = 2e-4): Vec2[] {
  const cleaned: Vec2[] = [];
  for (const point of points) {
    if (!Number.isFinite(point.x) || !Number.isFinite(point.y)) continue;
    const previous = cleaned[cleaned.length - 1];
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < epsilon) continue;
    cleaned.push(point);
  }
  if (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < epsilon) cleaned.pop();
  }
  return cleaned;
}

function arcFrame(cx: number, cy: number, radius: number, angle: number): Frame {
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  return {
    point: { x: cx + radius * cos, y: cy + radius * sin },
    inward: { x: -cos, y: -sin },
    curvature: radius,
  };
}

function straightFrame(ax: number, ay: number, bx: number, by: number, distance: number, length: number): Frame {
  const tx = (bx - ax) / length;
  const ty = (by - ay) / length;
  const t = Math.max(0, Math.min(length, distance));
  return {
    point: { x: ax + tx * t, y: ay + ty * t },
    inward: { x: -ty, y: tx },
    curvature: Number.POSITIVE_INFINITY,
  };
}

function pitchSegments(r1: number, r2: number, centerMm: number): Segment[] | null {
  if (!(centerMm > Math.abs(r2 - r1) + 1e-4)) return null;
  const alpha = Math.asin((r2 - r1) / centerMm);
  if (!Number.isFinite(alpha)) return null;
  const upper = Math.PI / 2 + alpha;
  const lower = -Math.PI / 2 - alpha;
  const c1 = -centerMm / 2;
  const c2 = centerMm / 2;
  const leftSweep = Math.PI - 2 * alpha;
  const rightSweep = Math.PI + 2 * alpha;

  const segments: Segment[] = [];
  const pushArc = (cx: number, radius: number, start: number, sweep: number) => {
    const length = Math.abs(radius * sweep);
    if (length < 1e-6) return;
    segments.push({
      length,
      frame: (distance) => arcFrame(cx, 0, radius, start + sweep * (distance / length)),
    });
  };
  const pushLine = (ax: number, ay: number, bx: number, by: number) => {
    const length = Math.hypot(bx - ax, by - ay);
    if (length < 1e-6) return;
    segments.push({
      length,
      frame: (distance) => straightFrame(ax, ay, bx, by, distance, length),
    });
  };

  pushArc(c1, r1, upper, leftSweep);
  const leftEnd = upper + leftSweep;
  pushLine(
    c1 + r1 * Math.cos(leftEnd),
    r1 * Math.sin(leftEnd),
    c2 + r2 * Math.cos(lower),
    r2 * Math.sin(lower),
  );
  pushArc(c2, r2, lower, rightSweep);
  pushLine(
    c2 + r2 * Math.cos(upper),
    r2 * Math.sin(upper),
    c1 + r1 * Math.cos(upper),
    r1 * Math.sin(upper),
  );
  return segments.length > 0 ? segments : null;
}

function frameAt(segments: Segment[], total: number, s: number): Frame {
  let distance = s % total;
  if (distance < 0) distance += total;
  if (distance >= total - 1e-8) distance = 0;
  for (let index = 0; index < segments.length; index += 1) {
    const segment = segments[index];
    if (distance <= segment.length + 1e-8 || index === segments.length - 1) {
      return segment.frame(Math.max(0, Math.min(segment.length, distance)));
    }
    distance -= segment.length;
  }
  return segments[0].frame(0);
}

function arcPoints(
  left: number,
  sweep: number,
  steps: number,
  radius: number,
  centerV: number,
): ProfilePoint[] {
  const marks = [0, 1];
  const count = Math.max(4, steps);
  for (let step = 1; step < count; step += 1) marks.push(step / count);
  const tip = sweepParameter(Math.PI / 2, left, sweep);
  if (tip > 0.02 && tip < 0.98) marks.push(tip);
  marks.sort((a, b) => a - b);
  const points: ProfilePoint[] = [];
  let previous = -1;
  for (const mark of marks) {
    if (mark - previous < 1e-4) continue;
    previous = mark;
    const angle = left + sweep * mark;
    points.push({
      u: radius * Math.cos(angle),
      h: Math.max(0, centerV + radius * Math.sin(angle)),
    });
  }
  return points;
}

/** Circular GT2 tooth. The cap is the same circle the pulley pocket is cut from. */
function gt2Profile(pitch: number, radius: number, depth: number, steps: number): ProfilePoint[] {
  const centerV = depth - radius;
  const under = radius * radius - centerV * centerV;
  if (!(under > 1e-8) || !(depth > 0) || !(radius > 0)) {
    return [{ u: -pitch / 2, h: 0 }];
  }
  const half = Math.sqrt(under);
  const left = Math.atan2(-centerV, -half);
  const right = Math.atan2(-centerV, half);
  const sweep = sweepThrough(left, right, Math.PI / 2);
  return [{ u: -pitch / 2, h: 0 }, ...arcPoints(left, sweep, steps, radius, centerV)];
}

function tangentPoint(
  px: number,
  py: number,
  cx: number,
  cy: number,
  radius: number,
  side: number,
): ProfilePoint | null {
  const dx = px - cx;
  const dy = py - cy;
  const distanceSq = dx * dx + dy * dy;
  if (distanceSq <= radius * radius + 1e-8) return null;
  const base = (radius * radius) / distanceSq;
  const offset = (radius * Math.sqrt(distanceSq - radius * radius)) / distanceSq;
  const candidates = [
    { u: cx + base * dx - offset * dy, h: cy + base * dy + offset * dx },
    { u: cx + base * dx + offset * dy, h: cy + base * dy - offset * dx },
  ];
  const sided = candidates.filter((point) => Math.sign(point.u - cx) === side);
  const pool = sided.length > 0 ? sided : candidates;
  return pool.reduce((best, point) => {
    const bestDistance = (best.u - px) ** 2 + (best.h - py) ** 2;
    const nextDistance = (point.u - px) ** 2 + (point.h - py) ** 2;
    return nextDistance < bestDistance ? point : best;
  });
}

/** HTD tooth: opening at the land, flanks tangent to the tip fillet. */
function htdProfile(
  pitch: number,
  opening: number,
  depth: number,
  fillet: number,
  steps: number,
): ProfilePoint[] {
  const halfBase = Math.min(opening / 2, pitch * 0.46);
  const radius = Math.max(0.05, fillet);
  const centerV = depth - radius;
  const left = tangentPoint(-halfBase, 0, 0, centerV, radius, -1);
  const right = tangentPoint(halfBase, 0, 0, centerV, radius, 1);
  if (!left || !right || left.h < -1e-3 || right.h < -1e-3 || !(centerV > 0)) {
    return gt2Profile(pitch, Math.max(0.2, depth * 0.55), depth, steps);
  }
  const leftAngle = Math.atan2(left.h - centerV, left.u);
  const rightAngle = Math.atan2(right.h - centerV, right.u);
  const sweep = sweepThrough(leftAngle, rightAngle, Math.PI / 2);
  return [
    { u: -pitch / 2, h: 0 },
    { u: -halfBase, h: 0 },
    ...arcPoints(leftAngle, sweep, steps, radius, centerV),
    { u: halfBase, h: 0 },
  ];
}

function toothProfile(standard: PitchStandard, steps: number): ProfilePoint[] {
  if (standard.toothProfile === "htd-groove") {
    return htdProfile(
      standard.pitchMm,
      standard.grooveWidthMm,
      standard.grooveDepthMm,
      standard.rootFilletMm,
      steps,
    );
  }
  return gt2Profile(standard.pitchMm, standard.grooveRadiusMm, standard.grooveDepthMm, steps);
}

function arcStepsFor(teeth: number, quality: "preview" | "export"): number {
  if (quality === "preview") return teeth > 220 ? 4 : 6;
  return teeth > 280 ? 5 : 8;
}

function place(frame: Frame, inset: number): Vec2 {
  let depth = inset;
  if (Number.isFinite(frame.curvature) && depth > frame.curvature * 0.92) {
    depth = frame.curvature * 0.92;
  }
  return {
    x: frame.point.x + frame.inward.x * depth,
    y: frame.point.y + frame.inward.y * depth,
  };
}

export function beltLoopProfile(
  standard: PitchStandard,
  z1: number,
  z2: number,
  centerMm: number,
  teeth: number,
  quality: "preview" | "export" = "preview",
  radialClearance = 0,
  travelMm = 0,
): BeltLoopProfile | null {
  if (!Number.isInteger(teeth) || teeth < 3) return null;
  const pitch = standard.pitchMm;
  const pulley1 = pulleyGeometry(z1, standard);
  const pulley2 = pulleyGeometry(z2, standard);
  const segments = pitchSegments(pulley1.pitchRadiusMm, pulley2.pitchRadiusMm, centerMm);
  if (!segments) return null;
  const total = segments.reduce((sum, segment) => sum + segment.length, 0);
  const exact = beltLengthExact(centerMm, pulley1.pitchRadiusMm, pulley2.pitchRadiusMm);
  if (!(total > pitch * 3) || !Number.isFinite(exact) || Math.abs(total - exact) > 1e-4) return null;

  const alpha = Math.asin((pulley2.pitchRadiusMm - pulley1.pitchRadiusMm) / centerMm);
  const upper = Math.PI / 2 + alpha;
  const wrap = Math.PI - 2 * alpha;
  const spacing = (Math.PI * 2) / z1;
  let groove = Math.round((upper + wrap / 2) / spacing) * spacing;
  if (groove < upper) groove += spacing;
  if (groove > upper + wrap) groove -= spacing;
  if (groove < upper || groove > upper + wrap) groove = upper + wrap / 2;
  const phase = (((pulley1.pitchRadiusMm * (groove - upper)) % pitch) + pitch) % pitch;

  const clearance = Math.max(0, radialClearance);
  const profile = toothProfile(standard, arcStepsFor(teeth, quality));
  const innerRaw: Vec2[] = [];
  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const centerS = phase + travelMm + tooth * pitch;
    for (const sample of profile) {
      const frame = frameAt(segments, total, centerS + sample.u);
      innerRaw.push(place(frame, standard.pldMm + sample.h - clearance));
    }
  }

  const outerStep = quality === "preview" ? 1.8 : 0.9;
  const outerS: number[] = [];
  let cursor = 0;
  for (const segment of segments) {
    outerS.push(cursor);
    cursor += segment.length;
  }
  for (let s = 0; s < total - 1e-4; s += outerStep) outerS.push(s);
  outerS.sort((a, b) => a - b);
  const outerRaw = outerS.map((s) =>
    place(frameAt(segments, total, s), standard.pldMm - standard.backingMm - clearance),
  );

  const inner = dedupe(innerRaw);
  const outer = dedupe(outerRaw);
  if (inner.length < teeth * 3 || outer.length < 8) return null;

  const limit = pitch * 1.35;
  const spans = (points: Vec2[]) => {
    for (let index = 0; index < points.length; index += 1) {
      const next = points[(index + 1) % points.length];
      if (Math.hypot(next.x - points[index].x, next.y - points[index].y) > limit) return false;
    }
    return true;
  };
  if (!spans(inner) || !spans(outer)) return null;

  return { outer, inner, pitchLengthMm: total, teeth };
}
