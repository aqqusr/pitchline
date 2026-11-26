import { circlePoints, signedArea } from "@/lib/cad-math/belt";
import type { PulleyBuild } from "@/lib/cad-math/mesh";
import type { PitchStandard, PulleyConfig, Vec2 } from "@/lib/cad-math/types";

export interface StepSolid {
  text: string;
  volumeMm3: number;
  faceCount: number;
}

/**
 * AP214 manifold solid in millimetres. Fusion 360 does not put an AP242
 * tessellated STEP into the solid body tree, so the pulley is a closed shell
 * of planar faces: the tooth profile and bore extruded, with flanges.
 */
export function pulleyToStep(
  config: PulleyConfig,
  standard: PitchStandard,
  build: PulleyBuild,
  name: string,
): StepSolid {
  const outer = ccw(dedupe(build.outer));
  const bore = build.bored && build.bore.length >= 3 ? cw(dedupe(build.bore)) : null;
  const pitchRadius = (config.teeth * standard.pitchMm) / (2 * Math.PI);
  const outsideRadius = pitchRadius - standard.pldMm;
  const flange =
    config.flange === "none"
      ? null
      : ccw(circlePoints(outsideRadius + config.flangeExtensionMm, 96));

  if (flange) {
    const flangeRadius = outsideRadius + config.flangeExtensionMm;
    for (const point of outer) {
      if (Math.hypot(point.x, point.y) > flangeRadius - 0.05) {
        throw new Error("Flange lip does not clear the tooth outline");
      }
    }
  }

  const face = config.faceWidthMm;
  const thickness = config.flangeThicknessMm;
  const top = config.flange === "single" || config.flange === "double";
  const bottom = config.flange === "double";
  const z0 = 0;
  const z1 = face;
  const zTop = face + thickness;
  const zBot = -thickness;

  const file = new StepFile();
  const tooth0 = file.ring(outer, z0);
  const tooth1 = file.ring(outer, z1);
  const bore0 = bore ? file.ring(bore, bottom ? zBot : z0) : null;
  const bore1 = bore ? file.ring(bore, top ? zTop : z1) : null;
  const lower0 = flange && bottom ? file.ring(flange, zBot) : null;
  const lower1 = flange && bottom ? file.ring(flange, z0) : null;
  const upper0 = flange && top ? file.ring(flange, z1) : null;
  const upper1 = flange && top ? file.ring(flange, zTop) : null;

  if (lower0) file.cap(lower0, bore0, -1);
  else file.cap(tooth0, bore0, -1);

  file.wall(tooth0, tooth1, true);
  if (lower0 && lower1) file.wall(lower0, lower1, true);
  if (lower1) file.ledge(lower1, tooth0, 1);
  if (upper0) file.ledge(upper0, tooth1, -1);
  if (upper0 && upper1) file.wall(upper0, upper1, true);

  if (upper1) file.cap(upper1, bore1, 1);
  else file.cap(tooth1, bore1, 1);

  if (bore0 && bore1) file.wall(bore0, bore1, true);

  return file.finish(name, expectedVolume(outer, bore, flange, face, thickness, top, bottom));
}

function expectedVolume(
  outer: Vec2[],
  bore: Vec2[] | null,
  flange: Vec2[] | null,
  face: number,
  thickness: number,
  top: boolean,
  bottom: boolean,
): number {
  const tooth = Math.abs(signedArea(outer));
  const hole = bore ? Math.abs(signedArea(bore)) : 0;
  const flanges = (top ? 1 : 0) + (bottom ? 1 : 0);
  const disk = flange ? Math.abs(signedArea(flange)) : 0;
  return (tooth - hole) * face + (disk - hole) * thickness * flanges;
}

function dedupe(points: Vec2[]): Vec2[] {
  const cleaned: Vec2[] = [];
  for (const point of points) {
    const previous = cleaned[cleaned.length - 1];
    if (previous && Math.hypot(previous.x - point.x, previous.y - point.y) < 1e-5) continue;
    cleaned.push(point);
  }
  if (cleaned.length > 2) {
    const first = cleaned[0];
    const last = cleaned[cleaned.length - 1];
    if (Math.hypot(first.x - last.x, first.y - last.y) < 1e-5) cleaned.pop();
  }
  return cleaned;
}

function ccw(points: Vec2[]): Vec2[] {
  return signedArea(points) > 0 ? points : [...points].reverse();
}

function cw(points: Vec2[]): Vec2[] {
  return signedArea(points) < 0 ? points : [...points].reverse();
}

interface Xyz {
  x: number;
  y: number;
  z: number;
}

class StepFile {
  private nextId = 16;
  private records: string[] = [];
  private pointIds = new Map<string, number>();
  private coords = new Map<number, Xyz>();
  private vertices = new Map<number, number>();
  private directions = new Map<string, number>();
  private edges = new Map<string, { id: number; from: number; to: number }>();
  private faces: number[] = [];
  private loops: number[][] = [];
  private volume = 0;

  ring(points: Vec2[], z: number): number[] {
    return points.map((point) => this.point(point.x, point.y, z));
  }

  /** Vertical quads. `outward` is true when the ring is CCW and the wall faces away from the origin. */
  wall(bottom: number[], top: number[], outward: boolean) {
    if (bottom.length !== top.length) throw new Error("Wall rings differ");
    for (let index = 0; index < bottom.length; index += 1) {
      const next = (index + 1) % bottom.length;
      const loop = outward
        ? [bottom[index], bottom[next], top[next], top[index]]
        : [bottom[index], top[index], top[next], bottom[next]];
      this.face(loop, []);
    }
  }

  cap(outer: number[], hole: number[] | null, zSign: 1 | -1) {
    const normal = { x: 0, y: 0, z: zSign };
    const aligned = alignLoop(outer, this.coords, normal);
    const holes = hole ? [alignLoop(hole, this.coords, { x: 0, y: 0, z: -zSign })] : [];
    this.face(aligned, holes);
  }

  /** Horizontal ring between an outer circle and the tooth profile. */
  ledge(outer: number[], inner: number[], zSign: 1 | -1) {
    const aligned = alignLoop(outer, this.coords, { x: 0, y: 0, z: zSign });
    const hole = alignLoop(inner, this.coords, { x: 0, y: 0, z: -zSign });
    this.face(aligned, [hole]);
  }

  finish(name: string, expected: number): StepSolid {
    if (this.faces.length < 4) throw new Error("STEP solid has no faces");
    this.assertClosed();
    const volume = this.volume;
    if (!(volume > 0) || Math.abs(volume - expected) / Math.max(expected, 1) > 1e-3) {
      throw new Error(
        `STEP volume ${volume.toFixed(3)} mm^3 does not match the extruded profile ${expected.toFixed(3)} mm^3`,
      );
    }

    const shell = this.allocate();
    this.record(shell, `CLOSED_SHELL('',(${this.faces.map((face) => `#${face}`).join(",")}))`);
    const solid = this.allocate();
    const safe = name.replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 64) || "pulley";
    this.record(solid, `MANIFOLD_SOLID_BREP('${safe}',#${shell})`);

    const header = headerRecords(safe);
    const shape = `#10=ADVANCED_BREP_SHAPE_REPRESENTATION('',(#${solid}),#15);`;
    const lines = [...header, shape, ...this.records.map((record) => `#${record}`)];
    // records were stored without the leading #id= — see record()
    const text = wrapStep(lines.join("\n"));
    console.info(
      `[pitchline] STEP ${safe}: volume ${volume.toFixed(3)} mm^3, ${this.faces.length} faces, manifold solid`,
    );
    return { text, volumeMm3: volume, faceCount: this.faces.length };
  }

  private face(outer: number[], holes: number[][]) {
    if (outer.length < 3) throw new Error("Face needs at least 3 vertices");
    const normal = newell(outer, this.coords);
    const length = Math.hypot(normal.x, normal.y, normal.z);
    if (length < 1e-8) return;
    const unit = { x: normal.x / length, y: normal.y / length, z: normal.z / length };
    const plane = this.plane(outer[0], unit);
    const bounds = [this.bound(outer, true)];
    for (const hole of holes) bounds.push(this.bound(hole, false));
    const face = this.allocate();
    this.record(face, `ADVANCED_FACE('',(${bounds.join(",")}),#${plane},.T.)`);
    this.faces.push(face);
    this.loops.push(outer, ...holes);
    this.volume += fanVolume(outer, this.coords);
    for (const hole of holes) this.volume += fanVolume(hole, this.coords);
  }

  private bound(loop: number[], outer: boolean): number {
    const edges: string[] = [];
    for (let index = 0; index < loop.length; index += 1) {
      const from = loop[index];
      const to = loop[(index + 1) % loop.length];
      if (from === to) throw new Error("Face loop has a zero-length edge");
      const oriented = this.orientedEdge(from, to);
      edges.push(`#${oriented}`);
    }
    const edgeLoop = this.allocate();
    this.record(edgeLoop, `EDGE_LOOP('',(${edges.join(",")}))`);
    const bound = this.allocate();
    const entity = outer ? "FACE_OUTER_BOUND" : "FACE_BOUND";
    this.record(bound, `${entity}('',#${edgeLoop},.T.)`);
    return bound;
  }

  private orientedEdge(from: number, to: number): number {
    const key = from < to ? `${from}|${to}` : `${to}|${from}`;
    let edge = this.edges.get(key);
    if (!edge) {
      edge = { id: this.curve(from, to), from, to };
      this.edges.set(key, edge);
    }
    const forward = edge.from === from && edge.to === to;
    const oriented = this.allocate();
    this.record(oriented, `ORIENTED_EDGE('',*,*,#${edge.id},${forward ? ".T." : ".F."})`);
    return oriented;
  }

  private curve(from: number, to: number): number {
    const a = this.coords.get(from);
    const b = this.coords.get(to);
    if (!a || !b) throw new Error("Missing vertex");
    const dx = b.x - a.x;
    const dy = b.y - a.y;
    const dz = b.z - a.z;
    const span = Math.hypot(dx, dy, dz);
    if (span < 1e-8) throw new Error("Zero-length edge");
    const direction = this.direction(dx / span, dy / span, dz / span);
    const vector = this.allocate();
    this.record(vector, `VECTOR('',#${direction},1.)`);
    const origin = this.point(a.x, a.y, a.z);
    const line = this.allocate();
    this.record(line, `LINE('',#${origin},#${vector})`);
    const edge = this.allocate();
    this.record(
      edge,
      `EDGE_CURVE('',#${this.vertex(from)},#${this.vertex(to)},#${line},.T.)`,
    );
    return edge;
  }

  private plane(originId: number, normal: Xyz): number {
    const axis = this.direction(normal.x, normal.y, normal.z);
    const ref = perpendicular(normal);
    const refId = this.direction(ref.x, ref.y, ref.z);
    const placement = this.allocate();
    this.record(placement, `AXIS2_PLACEMENT_3D('',#${originId},#${axis},#${refId})`);
    const plane = this.allocate();
    this.record(plane, `PLANE('',#${placement})`);
    return plane;
  }

  private vertex(pointId: number): number {
    const existing = this.vertices.get(pointId);
    if (existing) return existing;
    const vertex = this.allocate();
    this.vertices.set(pointId, vertex);
    this.record(vertex, `VERTEX_POINT('',#${pointId})`);
    return vertex;
  }

  private point(x: number, y: number, z: number): number {
    const key = `${x.toFixed(5)},${y.toFixed(5)},${z.toFixed(5)}`;
    const existing = this.pointIds.get(key);
    if (existing) return existing;
    const id = this.allocate();
    this.pointIds.set(key, id);
    this.coords.set(id, { x, y, z });
    this.record(id, `CARTESIAN_POINT('',(${num(x)},${num(y)},${num(z)}))`);
    return id;
  }

  private direction(x: number, y: number, z: number): number {
    const key = `${x.toFixed(6)},${y.toFixed(6)},${z.toFixed(6)}`;
    const existing = this.directions.get(key);
    if (existing) return existing;
    const id = this.allocate();
    this.directions.set(key, id);
    this.record(id, `DIRECTION('',(${num(x)},${num(y)},${num(z)}))`);
    return id;
  }

  private assertClosed() {
    const uses = new Map<string, number>();
    for (const loop of this.loops) {
      for (let index = 0; index < loop.length; index += 1) {
        const from = loop[index];
        const to = loop[(index + 1) % loop.length];
        const key = `${from}>${to}`;
        uses.set(key, (uses.get(key) ?? 0) + 1);
      }
    }
    for (const [key, count] of uses) {
      if (count !== 1) throw new Error(`STEP edge ${key} is used ${count} times`);
      const [from, to] = key.split(">");
      const reverse = uses.get(`${to}>${from}`);
      if (reverse !== 1) throw new Error(`STEP edge ${key} is not paired`);
    }
  }

  private allocate(): number {
    const id = this.nextId;
    this.nextId += 1;
    return id;
  }

  private record(id: number, body: string) {
    this.records.push(`${id}=${body};`);
  }
}

function headerRecords(name: string): string[] {
  const stamp = new Date().toISOString().replace(/\.\d{3}Z$/, "");
  return [
    "ISO-10303-21;",
    "HEADER;",
    "FILE_DESCRIPTION(('Pitchline timing pulley'),'2;1');",
    `FILE_NAME('${name}.step','${stamp}',('Pitchline'),('FTC FRC'),'Pitchline STEP writer','Pitchline','');`,
    "FILE_SCHEMA(('AUTOMOTIVE_DESIGN'));",
    "ENDSEC;",
    "DATA;",
    "#1=APPLICATION_PROTOCOL_DEFINITION('international standard','automotive_design',1994,#2);",
    "#2=APPLICATION_CONTEXT('core data for automotive mechanical design processes');",
    "#3=PRODUCT_CONTEXT('',#2,'mechanical');",
    `#4=PRODUCT('${name}','${name}','Timing pulley, millimetres, shaft axis Z',(#3));`,
    "#5=PRODUCT_DEFINITION_FORMATION('', '',#4);",
    "#6=PRODUCT_DEFINITION_CONTEXT('part definition',#2,'design');",
    "#7=PRODUCT_DEFINITION('design','',#5,#6);",
    "#8=PRODUCT_DEFINITION_SHAPE('', '',#7);",
    "#9=SHAPE_DEFINITION_REPRESENTATION(#8,#10);",
    "#11=(LENGTH_UNIT()NAMED_UNIT(*)SI_UNIT(.MILLI.,.METRE.));",
    "#12=(NAMED_UNIT(*)PLANE_ANGLE_UNIT()SI_UNIT($,.RADIAN.));",
    "#13=(NAMED_UNIT(*)SI_UNIT($,.STERADIAN.)SOLID_ANGLE_UNIT());",
    "#14=UNCERTAINTY_MEASURE_WITH_UNIT(LENGTH_MEASURE(1.E-4),#11,'distance_accuracy_value','confusion accuracy');",
    "#15=(GEOMETRIC_REPRESENTATION_CONTEXT(3)",
    "GLOBAL_UNCERTAINTY_ASSIGNED_CONTEXT((#14))",
    "GLOBAL_UNIT_ASSIGNED_CONTEXT((#11,#12,#13))",
    "REPRESENTATION_CONTEXT('Context3D','3D'));",
  ];
}

function alignLoop(loop: number[], coords: Map<number, Xyz>, normal: Xyz): number[] {
  const current = newell(loop, coords);
  const dot = current.x * normal.x + current.y * normal.y + current.z * normal.z;
  return dot >= 0 ? loop : [...loop].reverse();
}

function newell(loop: number[], coords: Map<number, Xyz>): Xyz {
  let x = 0;
  let y = 0;
  let z = 0;
  for (let index = 0; index < loop.length; index += 1) {
    const a = coords.get(loop[index]);
    const b = coords.get(loop[(index + 1) % loop.length]);
    if (!a || !b) throw new Error("Missing face vertex");
    x += (a.y - b.y) * (a.z + b.z);
    y += (a.z - b.z) * (a.x + b.x);
    z += (a.x - b.x) * (a.y + b.y);
  }
  return { x, y, z };
}

function fanVolume(loop: number[], coords: Map<number, Xyz>): number {
  const origin = coords.get(loop[0]);
  if (!origin) return 0;
  let volume = 0;
  for (let index = 1; index < loop.length - 1; index += 1) {
    const a = coords.get(loop[index]);
    const b = coords.get(loop[index + 1]);
    if (!a || !b) continue;
    volume +=
      origin.x * (a.y * b.z - a.z * b.y) +
      origin.y * (a.z * b.x - a.x * b.z) +
      origin.z * (a.x * b.y - a.y * b.x);
  }
  return volume / 6;
}

function perpendicular(normal: Xyz): Xyz {
  const ax = Math.abs(normal.x) < 0.9 ? 1 : 0;
  const ay = Math.abs(normal.x) < 0.9 ? 0 : 1;
  const rx = normal.y * 0 - normal.z * ay;
  const ry = normal.z * ax - normal.x * 0;
  const rz = normal.x * ay - normal.y * ax;
  const length = Math.hypot(rx, ry, rz) || 1;
  return { x: rx / length, y: ry / length, z: rz / length };
}

function num(value: number): string {
  const text = Object.is(value, -0) ? "0.000000" : value.toFixed(6);
  return text === "-0.000000" ? "0.000000" : text;
}

function wrapStep(body: string): string {
  const wrapped: string[] = [];
  for (const record of body.split("\n")) {
    let rest = record;
    while (rest.length > 72) {
      const comma = rest.lastIndexOf(",", 71);
      const cut = comma >= 8 ? comma + 1 : 72;
      wrapped.push(rest.slice(0, cut));
      rest = rest.slice(cut);
    }
    wrapped.push(rest);
  }
  wrapped.push("ENDSEC;", "END-ISO-10303-21;", "");
  return wrapped.join("\n");
}
