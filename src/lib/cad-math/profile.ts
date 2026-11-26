import { circlePoints, signedArea } from "./belt";
import { boreById } from "./standards";
import type { BoreId, PitchStandard, Vec2 } from "./types";

function ensureWinding(points: Vec2[], counterclockwise: boolean): Vec2[] {
  const positive = signedArea(points) > 0;
  if (positive === counterclockwise) return points;
  return [...points].reverse();
}

function clampUnit(value: number): number {
  return Math.min(1, Math.max(-1, value));
}

function wrapAngle(angle: number): number {
  const turn = Math.PI * 2;
  let wrapped = angle % turn;
  if (wrapped < 0) wrapped += turn;
  return wrapped;
}

/**
 * Sweep from `start` to `end` that passes through `via`. Positive is CCW.
 */
function sweepThrough(start: number, end: number, via: number): number {
  const turn = Math.PI * 2;
  const from = wrapAngle(start);
  const to = wrapAngle(end);
  const through = wrapAngle(via);
  const forward = (to - from + turn) % turn;
  const viaForward = (through - from + turn) % turn;
  if (viaForward <= forward + 1e-8) return forward || turn;
  return forward - turn;
}

function dedupeClosed(points: Vec2[]): Vec2[] {
  const cleaned: Vec2[] = [];
  for (const point of points) {
    const previous = cleaned[cleaned.length - 1];
    if (previous && Math.hypot(point.x - previous.x, point.y - previous.y) < 1e-4) continue;
    cleaned.push(point);
  }
  const first = cleaned[0];
  const last = cleaned[cleaned.length - 1];
  if (first && last && Math.hypot(first.x - last.x, first.y - last.y) < 1e-4) cleaned.pop();
  return cleaned;
}

function circleIntersections(
  ax: number,
  ay: number,
  ar: number,
  bx: number,
  by: number,
  br: number,
): Vec2[] {
  const dx = bx - ax;
  const dy = by - ay;
  const distance = Math.hypot(dx, dy);
  if (distance < 1e-9 || distance > ar + br || distance < Math.abs(ar - br) - 1e-8) return [];
  const along = (ar * ar - br * br + distance * distance) / (2 * distance);
  const height = Math.sqrt(Math.max(0, ar * ar - along * along));
  const ux = dx / distance;
  const uy = dy / distance;
  const px = ax + ux * along;
  const py = ay + uy * along;
  if (height < 1e-8) return [{ x: px, y: py }];
  return [
    { x: px - uy * height, y: py + ux * height },
    { x: px + uy * height, y: py - ux * height },
  ];
}

function sideOf(theta: number, point: Vec2): number {
  return Math.cos(theta) * point.y - Math.sin(theta) * point.x;
}

/**
 * GT2 pulley outline. The body is the outside cylinder OD = Z·p/π − 2U.
 * Each belt tooth is a circular pocket of `grooveRadiusMm` cut `grooveDepthMm`
 * into that cylinder. `tipFilletMm` rounds the pulley tooth, the Fusion PTR.
 */
function gt2PocketOutline(
  teeth: number,
  standard: PitchStandard,
  samplesPerTooth: number,
): Vec2[] {
  const pitchRadius = (teeth * standard.pitchMm) / (2 * Math.PI);
  const outsideRadius = pitchRadius - standard.pldMm;
  const depth = standard.grooveDepthMm;
  const pitch = (Math.PI * 2) / teeth;
  const maxHalfAngle = pitch * 0.46;

  const halfAngleFor = (radius: number) => {
    const center = outsideRadius - depth + radius;
    const cosine =
      (center * center + outsideRadius * outsideRadius - radius * radius) /
      (2 * center * outsideRadius);
    return Math.acos(clampUnit(cosine));
  };

  let grooveRadius = standard.grooveRadiusMm;
  if (halfAngleFor(grooveRadius) > maxHalfAngle) {
    let low = Math.min(0.15, grooveRadius);
    let high = grooveRadius;
    for (let step = 0; step < 24; step += 1) {
      const mid = (low + high) / 2;
      if (halfAngleFor(mid) > maxHalfAngle) high = mid;
      else low = mid;
    }
    grooveRadius = low;
  }

  const centerRadius = outsideRadius - depth + grooveRadius;
  const half = halfAngleFor(grooveRadius);
  let tipRadius = standard.tipFilletMm;
  const filletFits = (radius: number) => {
    if (radius < 0.02) return true;
    const centers = circleIntersections(0, 0, outsideRadius - radius, centerRadius, 0, grooveRadius + radius);
    if (centers.length < 2) return false;
    const angle = Math.atan2(Math.abs(centers[0].y), centers[0].x);
    return angle < pitch * 0.48 && angle > half * 0.5;
  };
  if (!filletFits(tipRadius)) {
    let low = 0;
    let high = tipRadius;
    for (let step = 0; step < 16; step += 1) {
      const mid = (low + high) / 2;
      if (filletFits(mid)) low = mid;
      else high = mid;
    }
    tipRadius = low;
  }

  const arcSamples = Math.max(10, Math.round(samplesPerTooth * 0.7));
  const landSamples = Math.max(2, Math.round(samplesPerTooth * 0.2));
  const filletSamples = tipRadius > 0.02 ? Math.max(4, Math.round(samplesPerTooth * 0.25)) : 0;
  const points: Vec2[] = [];

  const pushArc = (cx: number, cy: number, radius: number, start: number, sweep: number, steps: number) => {
    for (let step = 0; step <= steps; step += 1) {
      const angle = start + (sweep * step) / steps;
      points.push({ x: cx + radius * Math.cos(angle), y: cy + radius * Math.sin(angle) });
    }
  };

  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const theta = tooth * pitch;
    const centerX = centerRadius * Math.cos(theta);
    const centerY = centerRadius * Math.sin(theta);
    const inward = theta + Math.PI;

    let landEnd = theta - half;
    let grooveStart = Math.atan2(
      outsideRadius * Math.sin(theta - half) - centerY,
      outsideRadius * Math.cos(theta - half) - centerX,
    );
    let grooveEnd = Math.atan2(
      outsideRadius * Math.sin(theta + half) - centerY,
      outsideRadius * Math.cos(theta + half) - centerX,
    );

    const fillets: Array<{ center: Vec2; from: number; sweep: number; landAngle: number }> = [];
    if (tipRadius > 0.02) {
      const centers = circleIntersections(
        0,
        0,
        outsideRadius - tipRadius,
        centerX,
        centerY,
        grooveRadius + tipRadius,
      );
      for (const center of centers) {
        const landPoint = {
          x: (center.x / Math.hypot(center.x, center.y)) * outsideRadius,
          y: (center.y / Math.hypot(center.x, center.y)) * outsideRadius,
        };
        const towardGroove = {
          x: centerX - center.x,
          y: centerY - center.y,
        };
        const groovePoint = {
          x: centerX - (towardGroove.x / Math.hypot(towardGroove.x, towardGroove.y)) * grooveRadius,
          y: centerY - (towardGroove.y / Math.hypot(towardGroove.x, towardGroove.y)) * grooveRadius,
        };
        const from = Math.atan2(landPoint.y - center.y, landPoint.x - center.x);
        let sweep = wrapAngle(Math.atan2(groovePoint.y - center.y, groovePoint.x - center.x)) - wrapAngle(from);
        if (sweep > Math.PI) sweep -= Math.PI * 2;
        if (sweep < -Math.PI) sweep += Math.PI * 2;
        const mid = {
          x: center.x + tipRadius * Math.cos(from + sweep / 2),
          y: center.y + tipRadius * Math.sin(from + sweep / 2),
        };
        if (Math.hypot(mid.x, mid.y) > outsideRadius + 1e-3) sweep -= Math.sign(sweep) * Math.PI * 2;
        fillets.push({
          center,
          from,
          sweep,
          landAngle: Math.atan2(landPoint.y, landPoint.x),
        });
      }
      const left = flangesSide(fillets, theta, -1);
      const right = flangesSide(fillets, theta, 1);
      if (left && right) {
        landEnd = left.landAngle;
        const leftGroove = {
          x: left.center.x + tipRadius * Math.cos(left.from + left.sweep),
          y: left.center.y + tipRadius * Math.sin(left.from + left.sweep),
        };
        const rightGroove = {
          x: right.center.x + tipRadius * Math.cos(right.from + right.sweep),
          y: right.center.y + tipRadius * Math.sin(right.from + right.sweep),
        };
        grooveStart = Math.atan2(leftGroove.y - centerY, leftGroove.x - centerX);
        grooveEnd = Math.atan2(rightGroove.y - centerY, rightGroove.x - centerX);
      }
    }

    const rightDelta = tipRadius > 0.02 ? anglePast(fillets, theta) : 0;
    const landStart = theta - pitch + (rightDelta > 0.001 ? rightDelta : half);
    let landStop = landEnd;
    while (landStop < landStart) landStop += Math.PI * 2;
    for (let step = 0; step < landSamples; step += 1) {
      const angle = landStart + ((landStop - landStart) * step) / landSamples;
      points.push({
        x: outsideRadius * Math.cos(angle),
        y: outsideRadius * Math.sin(angle),
      });
    }

    const leftFillet = tipRadius > 0.02 ? flangesSide(fillets, theta, -1) : undefined;
    if (leftFillet) pushArc(leftFillet.center.x, leftFillet.center.y, tipRadius, leftFillet.from, leftFillet.sweep, filletSamples);

    pushArc(centerX, centerY, grooveRadius, grooveStart, sweepThrough(grooveStart, grooveEnd, inward), arcSamples);

    const rightFillet = tipRadius > 0.02 ? flangesSide(fillets, theta, 1) : undefined;
    if (rightFillet) {
      const arrive = rightFillet.from + rightFillet.sweep;
      pushArc(rightFillet.center.x, rightFillet.center.y, tipRadius, arrive, -rightFillet.sweep, filletSamples);
    }
  }

  return ensureWinding(dedupeClosed(points), true);
}

function flangesSide(
  fillets: Array<{ center: Vec2; from: number; sweep: number; landAngle: number }>,
  theta: number,
  sign: number,
) {
  return fillets.find((fillet) => Math.sign(sideOf(theta, fillet.center)) === sign);
}

function anglePast(
  fillets: Array<{ center: Vec2; landAngle: number }>,
  theta: number,
): number {
  const right = fillets.find((fillet) => sideOf(theta, fillet.center) > 0);
  if (!right) return 0;
  let delta = right.landAngle - theta;
  if (delta < 0) delta += Math.PI * 2;
  if (delta > Math.PI) delta -= Math.PI * 2;
  return delta;
}

/**
 * HTD 5M groove from the Fusion parameters. Opening chord is ToothWidth,
 * radial depth is ToothDia, and the bottom is a ToothRootDia circle tangent
 * to the minor diameter. Flanks are the tangents from the opening to that circle.
 */
function htdGrooveOutline(
  teeth: number,
  standard: PitchStandard,
  samplesPerTooth: number,
): Vec2[] {
  const pitchRadius = (teeth * standard.pitchMm) / (2 * Math.PI);
  const outsideRadius = pitchRadius - standard.pldMm;
  const pitch = (Math.PI * 2) / teeth;
  const rootRadius = standard.rootFilletMm;
  const centerRadius = outsideRadius - standard.grooveDepthMm + rootRadius;
  const opening = standard.grooveWidthMm;
  let half = Math.asin(clampUnit(opening / (2 * outsideRadius)));
  if (half > pitch * 0.46) half = pitch * 0.46;

  const arcSamples = Math.max(8, Math.round(samplesPerTooth * 0.55));
  const landSamples = Math.max(2, Math.round(samplesPerTooth * 0.25));
  const points: Vec2[] = [];

  const tangentToward = (px: number, py: number, cx: number, cy: number, radius: number, theta: number, sign: number) => {
    const dx = px - cx;
    const dy = py - cy;
    const distanceSq = dx * dx + dy * dy;
    if (distanceSq <= radius * radius + 1e-8) return { x: px, y: py };
    const base = radius * radius / distanceSq;
    const offset = (radius * Math.sqrt(distanceSq - radius * radius)) / distanceSq;
    const candidates = [
      { x: cx + base * dx - offset * dy, y: cy + base * dy + offset * dx },
      { x: cx + base * dx + offset * dy, y: cy + base * dy - offset * dx },
    ];
    const sameSide = candidates.filter((point) => Math.sign(sideOf(theta, point)) === sign);
    const pool = sameSide.length > 0 ? sameSide : candidates;
    return pool.reduce((best, point) =>
      Math.hypot(point.x - px, point.y - py) < Math.hypot(best.x - px, best.y - py) ? point : best,
    );
  };

  for (let tooth = 0; tooth < teeth; tooth += 1) {
    const theta = tooth * pitch;
    const centerX = centerRadius * Math.cos(theta);
    const centerY = centerRadius * Math.sin(theta);
    const landStart = theta - pitch + half;
    const landEnd = theta - half;
    for (let step = 0; step < landSamples; step += 1) {
      const angle = landStart + ((landEnd - landStart) * step) / landSamples;
      points.push({
        x: outsideRadius * Math.cos(angle),
        y: outsideRadius * Math.sin(angle),
      });
    }

    const left = {
      x: outsideRadius * Math.cos(theta - half),
      y: outsideRadius * Math.sin(theta - half),
    };
    const right = {
      x: outsideRadius * Math.cos(theta + half),
      y: outsideRadius * Math.sin(theta + half),
    };
    const leftTouch = tangentToward(left.x, left.y, centerX, centerY, rootRadius, theta, -1);
    const rightTouch = tangentToward(right.x, right.y, centerX, centerY, rootRadius, theta, 1);
    points.push(left, leftTouch);

    const entry = Math.atan2(leftTouch.y - centerY, leftTouch.x - centerX);
    const exit = Math.atan2(rightTouch.y - centerY, rightTouch.x - centerX);
    const sweep = sweepThrough(entry, exit, theta + Math.PI);
    for (let step = 1; step < arcSamples; step += 1) {
      const angle = entry + (sweep * step) / arcSamples;
      points.push({
        x: centerX + rootRadius * Math.cos(angle),
        y: centerY + rootRadius * Math.sin(angle),
      });
    }
    points.push(rightTouch, right);
  }

  return ensureWinding(dedupeClosed(points), true);
}

/**
 * Pulley outline at z = 0. GT2 pockets are the belt-tooth circle. HTD grooves
 * are a straight flank into the root fillet. Ro = Rp − U.
 */
export function toothOutline(
  teeth: number,
  standard: PitchStandard,
  samplesPerTooth: number,
): Vec2[] {
  if (standard.toothProfile === "htd-groove") return htdGrooveOutline(teeth, standard, samplesPerTooth);
  return gt2PocketOutline(teeth, standard, samplesPerTooth);
}

function hexVertices(acrossFlats: number): Vec2[] {
  const radius = acrossFlats / Math.sqrt(3);
  const points: Vec2[] = [];
  for (let index = 0; index < 6; index += 1) {
    const angle = Math.PI / 6 + (index * Math.PI) / 3;
    points.push({ x: radius * Math.cos(angle), y: radius * Math.sin(angle) });
  }
  return points;
}

/**
 * Hexagon with corners clipped by a circle. Used for 1/2 in rounded hex
 * (12.70 mm across flats, 13.75 mm clip) and goBILDA 8 mm REX
 * (7 mm across flats, 8 mm clip).
 */
export function clippedHexPoints(
  acrossFlats: number,
  clipDiameter: number,
  arcSegments = 5,
): Vec2[] {
  const vertexRadius = acrossFlats / Math.sqrt(3);
  const clipRadius = clipDiameter / 2;
  if (clipRadius >= vertexRadius - 1e-6) return hexVertices(acrossFlats);

  const flatDistance = acrossFlats / 2;
  const halfChord = Math.sqrt(clipRadius * clipRadius - flatDistance * flatDistance);
  const points: Vec2[] = [];

  for (let index = 0; index < 6; index += 1) {
    const normal = (index * Math.PI) / 3;
    const tangentX = -Math.sin(normal);
    const tangentY = Math.cos(normal);
    const originX = Math.cos(normal) * flatDistance;
    const originY = Math.sin(normal) * flatDistance;
    const start = {
      x: originX - tangentX * halfChord,
      y: originY - tangentY * halfChord,
    };
    const end = {
      x: originX + tangentX * halfChord,
      y: originY + tangentY * halfChord,
    };
    points.push(start, end);

    const nextNormal = ((index + 1) * Math.PI) / 3;
    const nextStart = {
      x: Math.cos(nextNormal) * flatDistance - -Math.sin(nextNormal) * halfChord,
      y: Math.sin(nextNormal) * flatDistance - Math.cos(nextNormal) * halfChord,
    };
    let sweep = Math.atan2(nextStart.y, nextStart.x) - Math.atan2(end.y, end.x);
    if (sweep <= 0) sweep += Math.PI * 2;
    if (sweep > Math.PI) sweep -= Math.PI * 2;
    const startAngle = Math.atan2(end.y, end.x);
    for (let step = 1; step < arcSegments; step += 1) {
      const angle = startAngle + (sweep * step) / arcSegments;
      points.push({
        x: clipRadius * Math.cos(angle),
        y: clipRadius * Math.sin(angle),
      });
    }
  }

  return points;
}

export function boreOutline(
  boreId: BoreId,
  clearanceMm: number,
  circleSegments = 72,
): Vec2[] {
  const bore = boreById(boreId);
  const clearance = Math.max(0, clearanceMm);
  if (bore.kind === "round") {
    return circlePoints((bore.sizeMm + clearance * 2) / 2, circleSegments);
  }
  const acrossFlats = bore.sizeMm + clearance * 2;
  if (bore.kind === "hex" || bore.clipDiameterMm === undefined) {
    return hexVertices(acrossFlats);
  }
  return clippedHexPoints(acrossFlats, bore.clipDiameterMm + clearance * 2, 5);
}
