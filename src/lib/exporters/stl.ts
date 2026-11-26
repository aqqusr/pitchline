import type { MeshData } from "@/lib/cad-math/types";

function faceNormal(
  positions: Float32Array,
  a: number,
  b: number,
  c: number,
): [number, number, number] {
  const ax = positions[a * 3];
  const ay = positions[a * 3 + 1];
  const az = positions[a * 3 + 2];
  const bx = positions[b * 3] - ax;
  const by = positions[b * 3 + 1] - ay;
  const bz = positions[b * 3 + 2] - az;
  const cx = positions[c * 3] - ax;
  const cy = positions[c * 3 + 1] - ay;
  const cz = positions[c * 3 + 2] - az;
  let nx = by * cz - bz * cy;
  let ny = bz * cx - bx * cz;
  let nz = bx * cy - by * cx;
  const length = Math.hypot(nx, ny, nz) || 1;
  nx /= length;
  ny /= length;
  nz /= length;
  return [nx, ny, nz];
}

export function meshToStl(mesh: MeshData, name: string): ArrayBuffer {
  const triangles = mesh.indices.length / 3;
  if (triangles < 4 || mesh.positions.length < 9) {
    throw new Error("STL mesh is empty");
  }
  for (let index = 0; index < mesh.positions.length; index += 1) {
    if (!Number.isFinite(mesh.positions[index])) throw new Error("STL vertex is not finite");
  }
  const buffer = new ArrayBuffer(84 + triangles * 50);
  const view = new DataView(buffer);
  const header = new TextEncoder().encode(`Pitchline ${name}`.slice(0, 79));
  new Uint8Array(buffer, 0, 80).set(header);
  view.setUint32(80, triangles, true);
  let offset = 84;
  for (let index = 0; index < triangles; index += 1) {
    const a = mesh.indices[index * 3];
    const b = mesh.indices[index * 3 + 1];
    const c = mesh.indices[index * 3 + 2];
    const [nx, ny, nz] = faceNormal(mesh.positions, a, b, c);
    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);
    offset += 12;
    for (const vertex of [a, b, c]) {
      view.setFloat32(offset, mesh.positions[vertex * 3], true);
      view.setFloat32(offset + 4, mesh.positions[vertex * 3 + 1], true);
      view.setFloat32(offset + 8, mesh.positions[vertex * 3 + 2], true);
      offset += 12;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return buffer;
}
