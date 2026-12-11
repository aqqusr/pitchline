import earcut from "earcut";
import { circlePoints, signedArea } from "./belt";
import { beltLoopProfile } from "./belt-loop";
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

export function extrudeSolid(outerIn: Vec2[], holeIn: Vec2[] | null, z0: number, z1: number): MeshData {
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

const EMPTY_MESH: MeshData = { positions: new Float32Array(), indices: new Uint32Array() };

/**
 * Closed toothed belt at the solved center. Lands follow the outside diameters,
 * teeth point at the pulleys, and the backing is the outer face. Preview lifts
 * the loop a few hundredths of a millimetre so it does not z-fight the pulleys.
 */
export function buildBeltMesh(
  standard: PitchStandard,
  z1: number,
  z2: number,
  centerMm: number,
  teeth: number,
  z0: number,
  width: number,
  quality: "preview" | "export",
  travelMm = 0,
): MeshData {
  if (!(width > 0) || !Number.isFinite(centerMm)) return EMPTY_MESH;
  const loop = beltLoopProfile(
    standard,
    z1,
    z2,
    centerMm,
    teeth,
    quality,
    quality === "preview" ? 0.06 : 0,
    travelMm,
  );
  if (!loop) return EMPTY_MESH;
  return extrudeSolid(loop.outer, loop.inner, z0, z0 + width);
}
