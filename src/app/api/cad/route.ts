import { buildBeltCadExport, buildCadExport, buildPartExport, type CadExport } from "@/lib/exporters/occt-solid";
import { buildPart } from "@/lib/cad-math/generators";
import { standardById } from "@/lib/cad-math/standards";
import type { PitchStandardId, PulleyConfig } from "@/lib/cad-math/types";

function finite(value: unknown, fallback: number): number {
  return typeof value === "number" && Number.isFinite(value) ? value : fallback;
}

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      format?: string;
      name?: string;
      part?: string;
      standardId?: PitchStandardId;
      config?: Partial<PulleyConfig>;
      belt?: { z1?: number; z2?: number; teeth?: number; widthMm?: number };
      herringbone?: { module?: number; teeth?: number; helix?: number; bore?: number; face?: number };
      gear?: {
        module?: number;
        teeth?: number;
        helix?: number;
        bore?: number;
        face?: number;
        pressure?: number;
        tip?: number;
        boreId?: string;
        clearance?: number;
        outside?: number;
        hand?: string;
      };
    };
    const standardId =
      body.standardId === "htd-5m" || body.standardId === "gt2-2mm" || body.standardId === "gt2-3mm"
        ? body.standardId
        : "gt2-3mm";
    const standard = standardById(standardId);
    const name = (body.name ?? "pulley").replace(/[^A-Za-z0-9._-]+/g, "-").slice(0, 48);
    let cad: CadExport;
    if (body.part === "herringbone" || body.part === "spur" || body.part === "internal") {
      const raw = (body.gear ?? body.herringbone ?? {}) as NonNullable<typeof body.gear>;
      const fields: Record<string, string> = {
        module: String(finite(raw.module, 2)),
        teeth: String(Math.round(finite(raw.teeth, 20))),
        face: String(finite(raw.face, body.part === "herringbone" ? 15 : 8)),
        bore: String(finite(raw.bore, 0)),
        pressure: String(finite(raw.pressure, 20)),
        tip: String(finite(raw.tip, 0)),
        clearance: String(finite(raw.clearance, 0.1)),
      };
      if (body.part !== "spur") fields.helix = String(finite(raw.helix, 15));
      if (raw.outside) fields.outside = String(finite(raw.outside, 80));
      if (raw.boreId) fields.boreId = String(raw.boreId);
      if (raw.hand === "left" || raw.hand === "right") fields.hand = raw.hand;
      const model = buildPart(body.part, fields, "export");
      if (!model) throw new Error("Gear export failed");
      cad = await buildPartExport(model, name);
    } else if (body.part === "belt") {
      const belt = body.belt ?? {};
      const round = (value: unknown, min: number, max: number, fallback: number) => {
        const number = Math.round(finite(value, fallback));
        return Math.min(max, Math.max(min, number));
      };
      cad = await buildBeltCadExport(
        standard,
        round(belt.z1, 8, 120, 20),
        round(belt.z2, 8, 120, 20),
        round(belt.teeth, 20, 500, 60),
        Math.min(30, Math.max(3, finite(belt.widthMm, standard.beltWidthMm))),
        name,
      );
    } else {
      const raw = body.config ?? {};
      const config: PulleyConfig = {
        teeth: Math.round(finite(raw.teeth, 24)),
        boreId: raw.boreId ?? "rev-hex-5",
        clearanceMm: finite(raw.clearanceMm, 0.1),
        flange: raw.flange === "single" || raw.flange === "double" ? raw.flange : "none",
        flangeThicknessMm: finite(raw.flangeThicknessMm, 1.5),
        flangeExtensionMm: finite(raw.flangeExtensionMm, standard.flangeExtensionMm),
        faceWidthMm: finite(raw.faceWidthMm, standard.defaultFaceWidthMm),
      };
      cad = await buildCadExport(config, standard, name);
    }
    const wantStep = body.format !== "stl";
    const bytes = wantStep && cad.step ? cad.step : cad.stl;
    const fallback = wantStep && !cad.step;
    const extension = fallback || !wantStep ? "stl" : "step";
    const mime = extension === "step" ? "application/step" : "application/sla";
    return new Response(Buffer.from(bytes), {
      headers: {
        "Content-Type": mime,
        "Content-Disposition": `attachment; filename="${name}.${extension}"`,
        "X-Pitchline-Volume": cad.volumeMm3.toFixed(3),
        "X-Pitchline-Solids": String(cad.solids),
        "X-Pitchline-Fallback": fallback ? "stl" : "",
      },
    });
  } catch (error) {
    const message = error instanceof Error ? error.message : "CAD export failed";
    console.error("[pitchline]", message);
    return new Response(message, { status: 500, headers: { "Content-Type": "text/plain" } });
  }
}
