import earcut from "earcut";
import { circlePoints, signedArea } from "./belt";
import { boreOutline, toothOutline } from "./profile";
import type { MeshData, PitchStandard, PulleyConfig, Vec2 } from "./types";

interface TriScratch {
  positions: number[];
  indices: number[];
}

function addTriangle(
  target: TriScratch,
  ax: number,
  ay: number,
  az: number,
  bx: number,
  by: number,
  bz: number,
  cx: number,
  cy: number,
  cz: number,
) {
  const index = target.positions.length / 3;
  target.positions.push(ax, ay, az, bx, by, bz, cx, cy, cz);
  target.indices.push(index, index + 1, index + 2);
}

function normalZ(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
): number {
  return (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
}

function wallOutward(ax: number, ay: number, bx: number, by: number): boolean {
  const midX = (ax + bx) / 2;
  const midY = (ay + by) / 2;
  // Normal of (a@z0, b@z0, b@z1) in the XY plane is (dy, −dx).
  const nx = by - ay;
  const ny = ax - bx;
  return nx * midX + ny * midY > 0;
}

function extrudeSolid(outerIn: Vec2[], holeIn: Vec2[] | null, z0: number, z1: number): MeshData {
  const outer = signedArea(outerIn) > 0 ? outerIn : [...outerIn].reverse();
  const hole = holeIn
    ? signedArea(holeIn) < 0
      ? holeIn
      : [...holeIn].reverse()
    : null;
  const target: TriScratch = { positions: [], indices: [] };

  const addWall = (loop: Vec2[], wantOutward: boolean) => {
    for (let index = 0; index < loop.length; index += 1) {
      const current = loop[index];
      const next = loop[(index + 1) % loop.length];
        const outward = wallOutward(current.x, current.y, next.x, next.y);
      const flip = outward !== wantOutward;
      if (!flip) {
        addTriangle(
          target,
          current.x, current.y, z0,
          next.x, next.y, z0,
          next.x, next.y, z1,
        );
        addTriangle(
          target,
          current.x, current.y, z0,
          next.x, next.y, z1,
          current.x, current.y, z1,
        );
      } else {
        addTriangle(
          target,
          current.x, current.y, z0,
          next.x, next.y, z1,
          next.x, next.y, z0,
        );
        addTriangle(
          target,
          current.x, current.y, z0,
          current.x, current.y, z1,
          next.x, next.y, z1,
        );
      }
    }
  };

  addWall(outer, true);
  if (hole) addWall(hole, false);

  const vertices = hole ? [...outer, ...hole] : outer;
  const flat = new Float64Array(vertices.length * 2);
  vertices.forEach((point, index) => {
    flat[index * 2] = point.x;
    flat[index * 2 + 1] = point.y;
  });
  const triangles = earcut(flat, hole ? [outer.length] : undefined, 2);
  for (let index = 0; index < triangles.length; index += 3) {
    const a = vertices[triangles[index]];
    const b = vertices[triangles[index + 1]];
    const c = vertices[triangles[index + 2]];
    const facingUp = normalZ(a.x, a.y, b.x, b.y, c.x, c.y) >= 0;
    if (facingUp) {
      addTriangle(target, a.x, a.y, z1, b.x, b.y, z1, c.x, c.y, z1);
      addTriangle(target, a.x, a.y, z0, c.x, c.y, z0, b.x, b.y, z0);
    } else {
      addTriangle(target, a.x, a.y, z1, c.x, c.y, z1, b.x, b.y, z1);
      addTriangle(target, a.x, a.y, z0, b.x, b.y, z0, c.x, c.y, z0);
    }
  }

  return {
    positions: Float32Array.from(target.positions),
    indices: Uint32Array.from(target.indices),
  };
}

export function mergeMeshes(parts: MeshData[]): MeshData {
  let positionCount = 0;
  let indexCount = 0;
  for (const part of parts) {
    positionCount += part.positions.length;
    indexCount += part.indices.length;
  }
  const positions = new Float32Array(positionCount);
  const indices = new Uint32Array(indexCount);
  let positionOffset = 0;
  let indexOffset = 0;
  let vertexOffset = 0;
  for (const part of parts) {
    positions.set(part.positions, positionOffset);
    for (let index = 0; index < part.indices.length; index += 1) {
      indices[indexOffset + index] = part.indices[index] + vertexOffset;
    }
    positionOffset += part.positions.length;
    indexOffset += part.indices.length;
    vertexOffset += part.positions.length / 3;
  }
  return { positions, indices };
}

export interface PulleyBuild {
  mesh: MeshData;
  outer: Vec2[];
  bore: Vec2[];
  bored: boolean;
}

export function buildPulleyMesh(
  config: PulleyConfig,
  standard: PitchStandard,
  quality: "preview" | "export",
): PulleyBuild {
  const samples = quality === "preview" ? 24 : 36;
  const circleSegments = quality === "preview" ? 72 : 160;
  const outer = toothOutline(config.teeth, standard, samples);
  const pitchRadius = (config.teeth * standard.pitchMm) / (2 * Math.PI);
  const outsideRadius = pitchRadius - standard.pldMm;
  const rootRadius = outsideRadius - standard.grooveDepthMm;
  const bore = boreOutline(config.boreId, config.clearanceMm, circleSegments);
  let maxBore = 0;
  for (const point of bore) {
    maxBore = Math.max(maxBore, Math.hypot(point.x, point.y));
  }
  const bored = maxBore < rootRadius - 0.4;
  const hole = bored ? bore : null;
  const faceTop = config.faceWidthMm;
  const parts: MeshData[] = [extrudeSolid(outer, hole, 0, faceTop)];
  const overlap = 0.08;

  const addFlange = (zStart: number, zEnd: number) => {
    const flangeOuter = circlePoints(
      outsideRadius + config.flangeExtensionMm,
      circleSegments,
    );
    parts.push(extrudeSolid(flangeOuter, hole, zStart, zEnd));
  };

  if (config.flange === "single" || config.flange === "double") {
    addFlange(faceTop - overlap, faceTop + config.flangeThicknessMm);
  }
  if (config.flange === "double") {
    addFlange(-config.flangeThicknessMm, overlap);
  }

  return { mesh: mergeMeshes(parts), outer, bore: bored ? bore : [], bored };
}

export interface BeltRibbon {
  positions: Float32Array;
  indices: Uint32Array;
}

function sampleArc(
  centerX: number,
  radius: number,
  start: number,
  end: number,
  segments: number,
): Vec2[] {
  const points: Vec2[] = [];
  for (let index = 0; index <= segments; index += 1) {
    const angle = start + ((end - start) * index) / segments;
    points.push({
      x: centerX + radius * Math.cos(angle),
      y: radius * Math.sin(angle),
    });
  }
  return points;
}

/**
 * Closed belt band. The inner surface is tangent to both outside diameters;
 * the band thickness is the belt backing standing above that surface.
 * Shaft axis is Z, matching the pulley meshes.
 */
export function buildBeltRibbon(
  centerMm: number,
  outside1: number,
  outside2: number,
  thickness: number,
  z0: number,
  width: number,
): BeltRibbon {
  const span = centerMm;
  if (!(span > Math.abs(outside2 - outside1) + 0.2)) {
    return { positions: new Float32Array(), indices: new Uint32Array() };
  }
  const alpha = Math.asin((outside2 - outside1) / span);
  const upper = Math.PI / 2 + alpha;
  const lower = -Math.PI / 2 - alpha;
  const leftStart = upper;
  const leftEnd = lower + Math.PI * 2;
  const rightStart = lower < upper ? lower : lower - Math.PI * 2;
  const rightEnd = upper;
  const leftSegments = Math.max(24, Math.ceil((Math.abs(leftEnd - leftStart) * 180) / Math.PI / 4));
  const rightSegments = Math.max(24, Math.ceil((Math.abs(rightEnd - rightStart) * 180) / Math.PI / 4));
  const c1 = -span / 2;
  const c2 = span / 2;

  const inner = [
    ...sampleArc(c1, outside1, leftStart, leftEnd, leftSegments).slice(0, -1),
    ...sampleArc(c2, outside2, rightStart, rightEnd, rightSegments).slice(0, -1),
  ];
  const outer = [
    ...sampleArc(c1, outside1 + thickness, leftStart, leftEnd, leftSegments).slice(0, -1),
    ...sampleArc(c2, outside2 + thickness, rightStart, rightEnd, rightSegments).slice(0, -1),
  ];

  const count = inner.length;
  const positions = new Float32Array(count * 4 * 3);
  const indices: number[] = [];
  const z1 = z0 + width;

  for (let index = 0; index < count; index += 1) {
    const base = index * 12;
    const innerPoint = inner[index];
    const outerPoint = outer[index];
    positions.set(
      [
        innerPoint.x, innerPoint.y, z0,
        outerPoint.x, outerPoint.y, z0,
        outerPoint.x, outerPoint.y, z1,
        innerPoint.x, innerPoint.y, z1,
      ],
      base,
    );
  }

  const quad = (a: number, b: number, c: number, d: number) => {
    indices.push(a, b, c, a, c, d);
  };

  for (let index = 0; index < count; index += 1) {
    const next = (index + 1) % count;
    const a = index * 4;
    const b = next * 4;
    quad(a, b, b + 1, a + 1);
    quad(a + 1, b + 1, b + 2, a + 2);
    quad(a + 2, b + 2, b + 3, a + 3);
    quad(a + 3, b + 3, b, a);
  }

  return { positions, indices: Uint32Array.from(indices) };
}
