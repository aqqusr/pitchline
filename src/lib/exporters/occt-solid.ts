import { circlePoints, pulleyGeometry, signedArea, solveCenterDistance } from "@/lib/cad-math/belt";
import { beltLoopProfile } from "@/lib/cad-math/belt-loop";
import { boreOutline, toothOutline } from "@/lib/cad-math/profile";
import type { PitchStandard, PulleyConfig, Vec2 } from "@/lib/cad-math/types";
import type { OpenCascadeInstance, TopoDS_Shape } from "opencascade.js";

export interface CadExport {
  step: Uint8Array | null;
  stl: Uint8Array;
  volumeMm3: number;
  solids: number;
  stepError: string | null;
}

let kernelPromise: Promise<OpenCascadeInstance> | null = null;

function kernel(): Promise<OpenCascadeInstance> {
  kernelPromise ??= import("opencascade.js/dist/node.js").then((mod) =>
    (mod.default as () => Promise<OpenCascadeInstance>)(),
  );
  return kernelPromise;
}

function ccw(points: Vec2[]): Vec2[] {
  return signedArea(points) >= 0 ? points : [...points].reverse();
}

function cw(points: Vec2[]): Vec2[] {
  return signedArea(points) <= 0 ? points : [...points].reverse();
}

function wire(oc: OpenCascadeInstance, points: Vec2[], z: number) {
  const maker = new oc.BRepBuilderAPI_MakePolygon_1();
  for (const point of points) {
    const vertex = new oc.gp_Pnt_3(point.x, point.y, z);
    maker.Add_1(vertex);
    vertex.delete();
  }
  maker.Close();
  if (!maker.IsDone()) {
    maker.delete();
    throw new Error("OpenCASCADE could not close a profile wire");
  }
  const result = maker.Wire();
  maker.delete();
  return result;
}

function extrude(
  oc: OpenCascadeInstance,
  outer: Vec2[],
  hole: Vec2[] | null,
  z: number,
  height: number,
): TopoDS_Shape {
  const profile = wire(oc, ccw(outer), z);
  const face = new oc.BRepBuilderAPI_MakeFace_15(profile, true);
  if (hole && hole.length >= 3) {
    face.Add(wire(oc, cw(hole), z));
  }
  if (!face.IsDone()) {
    face.delete();
    throw new Error("OpenCASCADE could not build a planar face");
  }
  const vector = new oc.gp_Vec_4(0, 0, height);
  const prism = new oc.BRepPrimAPI_MakePrism_1(face.Face(), vector, false, true);
  vector.delete();
  const shape = prism.Shape();
  prism.delete();
  face.delete();
  return shape;
}

function fuse(oc: OpenCascadeInstance, shapes: TopoDS_Shape[]): TopoDS_Shape {
  let solid = shapes[0];
  for (let index = 1; index < shapes.length; index += 1) {
    const progress = new oc.Message_ProgressRange_1();
    const operation = new oc.BRepAlgoAPI_Fuse_3(solid, shapes[index], progress);
    if (!operation.IsDone()) {
      operation.delete();
      progress.delete();
      throw new Error("OpenCASCADE boolean fuse failed");
    }
    solid = operation.Shape();
    operation.delete();
    progress.delete();
  }
  return solid;
}

function volumeOf(oc: OpenCascadeInstance, shape: TopoDS_Shape): number {
  const props = new oc.GProp_GProps_1();
  oc.BRepGProp.VolumeProperties_1(shape, props, false, false, false);
  const volume = props.Mass();
  props.delete();
  return volume;
}

function solidCount(oc: OpenCascadeInstance, shape: TopoDS_Shape): number {
  let count = 0;
  const explorer = new oc.TopExp_Explorer_2(
    shape,
    oc.TopAbs_ShapeEnum.TopAbs_SOLID as never,
    oc.TopAbs_ShapeEnum.TopAbs_SHAPE as never,
  );
  while (explorer.More()) {
    count += 1;
    explorer.Next();
  }
  explorer.delete();
  return count;
}

function readFile(oc: OpenCascadeInstance, path: string): Uint8Array {
  const data = oc.FS.readFile(path) as Uint8Array;
  return data.slice();
}

function writeStep(oc: OpenCascadeInstance, shape: TopoDS_Shape, path: string): Uint8Array {
  oc.Interface_Static.SetCVal("write.step.schema", "AP214IS");
  oc.Interface_Static.SetCVal("write.step.unit", "MM");
  const writer = new oc.STEPControl_Writer_1();
  const progress = new oc.Message_ProgressRange_1();
  const transferred = writer.Transfer(
    shape,
    oc.STEPControl_StepModelType.STEPControl_AsIs as never,
    true,
    progress,
  );
  progress.delete();
  if (transferred !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
    writer.delete();
    throw new Error(`STEP transfer failed (${String(transferred)})`);
  }
  const written = writer.Write(path);
  writer.delete();
  if (written !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
    throw new Error(`STEP write failed (${String(written)})`);
  }
  const bytes = readFile(oc, path);
  oc.FS.unlink(path);
  return bytes;
}

function readStep(oc: OpenCascadeInstance, bytes: Uint8Array, path: string): TopoDS_Shape {
  oc.FS.writeFile(path, bytes);
  const reader = new oc.STEPControl_Reader_1();
  const opened = reader.ReadFile(path);
  if (opened !== oc.IFSelect_ReturnStatus.IFSelect_RetDone) {
    reader.delete();
    oc.FS.unlink(path);
    throw new Error(`STEP read-back failed (${String(opened)})`);
  }
  const progress = new oc.Message_ProgressRange_1();
  reader.TransferRoots(progress);
  progress.delete();
  const shape = reader.OneShape();
  reader.delete();
  oc.FS.unlink(path);
  return shape;
}

function writeStl(
  oc: OpenCascadeInstance,
  shape: TopoDS_Shape,
  path: string,
  deflection = 0.08,
): Uint8Array {
  const mesher = new oc.BRepMesh_IncrementalMesh_2(shape, deflection, false, 0.4, false);
  mesher.delete();
  const writer = new oc.StlAPI_Writer();
  const progress = new oc.Message_ProgressRange_1();
  const wrote = writer.Write(shape, path, progress);
  progress.delete();
  writer.delete();
  if (!wrote) throw new Error("STL write failed");
  const bytes = readFile(oc, path);
  oc.FS.unlink(path);
  if (bytes.byteLength >= 5 && bytes[0] === 115 && bytes[1] === 111 && bytes[2] === 108) {
    return asciiStlToBinary(new TextDecoder().decode(bytes));
  }
  return bytes;
}

function asciiStlToBinary(text: string): Uint8Array {
  const facets: Array<{ normal: number[]; vertices: number[][] }> = [];
  let current: { normal: number[]; vertices: number[][] } | null = null;
  for (const line of text.split(/\r?\n/)) {
    const trimmed = line.trim();
    if (trimmed.startsWith("facet normal")) {
      const parts = trimmed.split(/\s+/);
      current = {
        normal: [Number(parts[2]), Number(parts[3]), Number(parts[4])],
        vertices: [],
      };
      facets.push(current);
    } else if (trimmed.startsWith("vertex") && current) {
      const parts = trimmed.split(/\s+/);
      current.vertices.push([Number(parts[1]), Number(parts[2]), Number(parts[3])]);
    }
  }
  const triangles = facets.filter((facet) => facet.vertices.length === 3);
  if (triangles.length < 4) throw new Error("ASCII STL had no triangles");
  const buffer = new ArrayBuffer(84 + triangles.length * 50);
  const view = new DataView(buffer);
  new Uint8Array(buffer, 0, 80).set(new TextEncoder().encode("Pitchline binary STL"));
  view.setUint32(80, triangles.length, true);
  let offset = 84;
  for (const facet of triangles) {
    const [a, b, c] = facet.vertices;
    let [nx, ny, nz] = facet.normal;
    if (!Number.isFinite(nx) || Math.hypot(nx, ny, nz) < 1e-8) {
      const ux = b[0] - a[0];
      const uy = b[1] - a[1];
      const uz = b[2] - a[2];
      const vx = c[0] - a[0];
      const vy = c[1] - a[1];
      const vz = c[2] - a[2];
      nx = uy * vz - uz * vy;
      ny = uz * vx - ux * vz;
      nz = ux * vy - uy * vx;
      const length = Math.hypot(nx, ny, nz) || 1;
      nx /= length;
      ny /= length;
      nz /= length;
    }
    view.setFloat32(offset, nx, true);
    view.setFloat32(offset + 4, ny, true);
    view.setFloat32(offset + 8, nz, true);
    offset += 12;
    for (const vertex of [a, b, c]) {
      view.setFloat32(offset, vertex[0], true);
      view.setFloat32(offset + 4, vertex[1], true);
      view.setFloat32(offset + 8, vertex[2], true);
      offset += 12;
    }
    view.setUint16(offset, 0, true);
    offset += 2;
  }
  return new Uint8Array(buffer);
}

export async function buildCadExport(
  config: PulleyConfig,
  standard: PitchStandard,
  name: string,
): Promise<CadExport> {
  const oc = await kernel();
  const safe = name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 48) || "pulley";
  const outer = ccw(toothOutline(config.teeth, standard, 28));
  const pitchRadius = (config.teeth * standard.pitchMm) / (2 * Math.PI);
  const outsideRadius = pitchRadius - standard.pldMm;
  const rootRadius = outsideRadius - standard.grooveDepthMm;
  const borePoints = boreOutline(config.boreId, config.clearanceMm, 48);
  let boreReach = 0;
  for (const point of borePoints) boreReach = Math.max(boreReach, Math.hypot(point.x, point.y));
  const hole = boreReach < rootRadius - 0.4 ? cw(borePoints) : null;

  const shapes: TopoDS_Shape[] = [
    extrude(oc, outer, hole, 0, config.faceWidthMm),
  ];
  const overlap = 0.05;
  if (config.flange === "single" || config.flange === "double") {
    const disk = circlePoints(outsideRadius + config.flangeExtensionMm, 72);
    shapes.push(
      extrude(
        oc,
        disk,
        hole,
        config.faceWidthMm - overlap,
        config.flangeThicknessMm + overlap,
      ),
    );
  }
  if (config.flange === "double") {
    const disk = circlePoints(outsideRadius + config.flangeExtensionMm, 72);
    shapes.push(extrude(oc, disk, hole, -config.flangeThicknessMm, config.flangeThicknessMm + overlap));
  }

  const solid = fuse(oc, shapes);
  const volume = volumeOf(oc, solid);
  const solids = solidCount(oc, solid);
  if (!(volume > 0) || solids < 1) {
    throw new Error(`OpenCASCADE solid is empty (volume ${volume}, solids ${solids})`);
  }

  let step: Uint8Array | null = null;
  let stepError: string | null = null;
  let importedVolume = volume;
  let importedSolids = solids;
  try {
    const written = writeStep(oc, solid, `/${safe}.step`);
    const stepText = new TextDecoder().decode(written);
    if (!stepText.includes("MANIFOLD_SOLID_BREP") || !stepText.includes("SI_UNIT(.MILLI.,.METRE.)")) {
      throw new Error("STEP file is missing a millimetre manifold solid");
    }
    const imported = readStep(oc, written, `/${safe}-check.step`);
    importedVolume = volumeOf(oc, imported);
    importedSolids = solidCount(oc, imported);
    if (!(importedVolume > 0) || importedSolids < 1) {
      throw new Error(
        `STEP read-back has no solid (volume ${importedVolume}, solids ${importedSolids})`,
      );
    }
    step = written;
  } catch (error) {
    stepError = error instanceof Error ? error.message : "STEP export failed";
    console.error("[pitchline] STEP failed, STL remains available", stepError);
  }

  const stl = writeStl(oc, solid, `/${safe}.stl`);
  const triangleCount = new DataView(stl.buffer, stl.byteOffset, stl.byteLength).getUint32(80, true);
  if (stl.byteLength !== 84 + triangleCount * 50 || triangleCount < 4) {
    throw new Error("Binary STL is empty or truncated");
  }

  console.info(
    `[pitchline] OCCT ${safe}: ${importedSolids} solid, volume ${importedVolume.toFixed(3)} mm^3, STEP ${step?.byteLength ?? 0} bytes, STL ${triangleCount} triangles`,
  );
  return { step, stl, volumeMm3: importedVolume, solids: importedSolids, stepError };
}

export async function buildBeltCadExport(
  standard: PitchStandard,
  z1: number,
  z2: number,
  teeth: number,
  widthMm: number,
  name: string,
): Promise<CadExport> {
  const pulley1 = pulleyGeometry(z1, standard);
  const pulley2 = pulleyGeometry(z2, standard);
  const lengthMm = teeth * standard.pitchMm;
  const centerMm = solveCenterDistance(lengthMm, pulley1.pitchRadiusMm, pulley2.pitchRadiusMm);
  if (!Number.isFinite(centerMm)) throw new Error("That belt cannot wrap both pulleys");
  const loop = beltLoopProfile(standard, z1, z2, centerMm, teeth, "export", 0);
  if (!loop) throw new Error("Belt profile is empty");

  const oc = await kernel();
  const safe = name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 48) || "belt";
  const solid = extrude(oc, loop.outer, loop.inner, 0, widthMm);
  const volume = volumeOf(oc, solid);
  const solids = solidCount(oc, solid);
  if (!(volume > 0) || solids < 1) {
    throw new Error(`OpenCASCADE belt solid is empty (volume ${volume}, solids ${solids})`);
  }

  let step: Uint8Array | null = null;
  let stepError: string | null = null;
  let importedVolume = volume;
  let importedSolids = solids;
  try {
    const written = writeStep(oc, solid, `/${safe}.step`);
    const stepText = new TextDecoder().decode(written);
    if (!stepText.includes("MANIFOLD_SOLID_BREP") || !stepText.includes("SI_UNIT(.MILLI.,.METRE.)")) {
      throw new Error("STEP file is missing a millimetre manifold solid");
    }
    const imported = readStep(oc, written, `/${safe}-check.step`);
    importedVolume = volumeOf(oc, imported);
    importedSolids = solidCount(oc, imported);
    if (!(importedVolume > 0) || importedSolids < 1) {
      throw new Error(
        `STEP read-back has no solid (volume ${importedVolume}, solids ${importedSolids})`,
      );
    }
    step = written;
  } catch (error) {
    stepError = error instanceof Error ? error.message : "STEP export failed";
    console.error("[pitchline] belt STEP failed, STL remains available", stepError);
  }

  const stl = writeStl(oc, solid, `/${safe}.stl`, 0.05);
  const triangleCount = new DataView(stl.buffer, stl.byteOffset, stl.byteLength).getUint32(80, true);
  if (stl.byteLength !== 84 + triangleCount * 50 || triangleCount < 4) {
    throw new Error("Binary STL is empty or truncated");
  }
  console.info(
    `[pitchline] OCCT belt ${safe}: ${importedSolids} solid, volume ${importedVolume.toFixed(3)} mm^3, STEP ${step?.byteLength ?? 0} bytes, STL ${triangleCount} triangles`,
  );
  return { step, stl, volumeMm3: importedVolume, solids: importedSolids, stepError };
}
