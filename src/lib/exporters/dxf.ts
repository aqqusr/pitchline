import type { DriveAnalysis, Vec2 } from "@/lib/cad-math/types";

function pair(value: number): string {
  return value.toFixed(4);
}

class Dxf {
  private entities: string[] = [];

  add(entity: string) {
    this.entities.push(entity);
  }

  toString(): string {
    return [
      "0",
      "SECTION",
      "2",
      "HEADER",
      "9",
      "$ACADVER",
      "1",
      "AC1015",
      "9",
      "$INSUNITS",
      "70",
      "4",
      "0",
      "ENDSEC",
      "0",
      "SECTION",
      "2",
      "ENTITIES",
      ...this.entities,
      "0",
      "ENDSEC",
      "0",
      "EOF",
      "",
    ].join("\n");
  }
}

function polyline(layer: string, points: Vec2[], closed: boolean): string {
  const body = [
    "0",
    "LWPOLYLINE",
    "8",
    layer,
    "90",
    String(points.length),
    "70",
    closed ? "1" : "0",
  ];
  for (const point of points) {
    body.push("10", pair(point.x), "20", pair(point.y));
  }
  return body.join("\n");
}

function circle(layer: string, x: number, y: number, radius: number): string {
  return ["0", "CIRCLE", "8", layer, "10", pair(x), "20", pair(y), "40", pair(radius)].join("\n");
}

function line(layer: string, x1: number, y1: number, x2: number, y2: number): string {
  return [
    "0",
    "LINE",
    "8",
    layer,
    "10",
    pair(x1),
    "20",
    pair(y1),
    "11",
    pair(x2),
    "21",
    pair(y2),
  ].join("\n");
}

function text(layer: string, x: number, y: number, height: number, value: string): string {
  return [
    "0",
    "TEXT",
    "8",
    layer,
    "10",
    pair(x),
    "20",
    pair(y),
    "40",
    pair(height),
    "1",
    value,
  ].join("\n");
}

function roundedRect(width: number, height: number, radius: number): Vec2[] {
  const r = Math.min(radius, width / 3, height / 3);
  const steps = 6;
  const corners: Array<[number, number, number]> = [
    [width - r, height - r, 0],
    [r, height - r, Math.PI / 2],
    [r, r, Math.PI],
    [width - r, r, (Math.PI * 3) / 2],
  ];
  const points: Vec2[] = [];
  for (const [cx, cy, start] of corners) {
    for (let step = 0; step <= steps; step += 1) {
      const angle = start + (Math.PI / 2) * (step / steps);
      points.push({ x: cx + r * Math.cos(angle), y: cy + r * Math.sin(angle) });
    }
  }
  return points;
}

export function loopsDxf(loops: Vec2[][]): string {
  const dxf = new Dxf();
  for (const loop of loops) {
    if (loop.length > 2) dxf.add(polyline("CUT", loop, true));
  }
  return dxf.toString();
}

export function plateDxf(drive: DriveAnalysis, holeDiameterMm: number, label: string): string {
  const margin = 16;
  const holeR = holeDiameterMm / 2;
  const width = drive.centerMm + holeDiameterMm + margin * 2;
  const height = Math.max(holeDiameterMm + 28, 40);
  const y = height / 2;
  const x1 = margin + holeR;
  const x2 = x1 + drive.centerMm;
  const dxf = new Dxf();
  dxf.add(polyline("CUT", roundedRect(width, height, 4), true));
  dxf.add(circle("CUT", x1, y, holeR));
  dxf.add(circle("CUT", x2, y, holeR));
  dxf.add(line("SCRIBE", x1, y - holeR - 3, x2, y - holeR - 3));
  dxf.add(line("SCRIBE", x1, y - 2.5, x1, y + 2.5));
  dxf.add(line("SCRIBE", x2, y - 2.5, x2, y + 2.5));
  dxf.add(
    text(
      "NOTES",
      4,
      height - 6,
      2.4,
      `${label}  C=${drive.centerMm.toFixed(3)} mm  holes ${holeDiameterMm.toFixed(3)} mm`,
    ),
  );
  dxf.add(
    text(
      "NOTES",
      4,
      3.5,
      2.2,
      `Z1=${drive.pulley1.teeth}  Z2=${drive.pulley2.teeth}  belt ${drive.beltTeeth}T / ${drive.beltLengthMm.toFixed(1)} mm`,
    ),
  );
  return dxf.toString();
}

export function profileDxf(outer: Vec2[], bore: Vec2[], label: string): string {
  const dxf = new Dxf();
  dxf.add(polyline("CUT", outer, true));
  if (bore.length > 2) dxf.add(polyline("CUT", bore, true));
  dxf.add(line("SCRIBE", -2, 0, 2, 0));
  dxf.add(line("SCRIBE", 0, -2, 0, 2));
  dxf.add(text("NOTES", 0, 0, 1.6, label));
  return dxf.toString();
}
