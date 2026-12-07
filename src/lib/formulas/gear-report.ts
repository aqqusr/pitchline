function n(value: number, digits = 3) {
  return value.toFixed(digits);
}

export function spurSheet(input: {
  module: number;
  stages: Array<{ driver: number; driven: number }>;
  pressure: number;
  tip: number;
  face: number;
  rpm: number | null;
}) {
  const m = input.module;
  const rows = input.stages.map((stage, index) => {
    const center = (m * (stage.driver + stage.driven)) / 2;
    const ratio = stage.driven / stage.driver;
    return [
      `Stage ${index + 1}`,
      `  Gear 1 has z1 = ${stage.driver} teeth. Gear 2 has z2 = ${stage.driven} teeth.`,
      `  Pitch diameter  d = m · z`,
      `    d1 = ${n(m)} · ${stage.driver} = ${n(m * stage.driver)} mm`,
      `    d2 = ${n(m)} · ${stage.driven} = ${n(m * stage.driven)} mm`,
      `  Tip diameter  da = m · (z + 2)`,
      `    da1 = ${n(m)} · ${stage.driver + 2} = ${n(m * (stage.driver + 2))} mm`,
      `    da2 = ${n(m)} · ${stage.driven + 2} = ${n(m * (stage.driven + 2))} mm`,
      `  Root diameter  df = m · (z − 2.5)`,
      `    df1 = ${n(m)} · ${n(stage.driver - 2.5, 1)} = ${n(m * (stage.driver - 2.5))} mm`,
      `    df2 = ${n(m)} · ${n(stage.driven - 2.5, 1)} = ${n(m * (stage.driven - 2.5))} mm`,
      `  Center distance  a = m / 2 · (z1 + z2)`,
      `    a = ${n(m)} / 2 · (${stage.driver} + ${stage.driven}) = ${n(center)} mm`,
      `    The two pitch circles touch. That is the shaft spacing.`,
      `  Stage ratio  i = z2 / z1 = ${stage.driven} / ${stage.driver} = ${n(ratio)}`,
      "",
    ].join("\n");
  });
  const total = input.stages.reduce((product, stage) => product * (stage.driven / stage.driver), 1);
  const rpm =
    input.rpm && input.rpm > 0
      ? `At ${n(input.rpm, 1)} rpm in, the output is ${n(input.rpm, 1)} / ${n(total)} = ${n(input.rpm / total, 2)} rpm.`
      : "Enter an input speed in the panel to fill n_out.";
  return [
    "Pitchline — spur gear sheet",
    "All lengths in this file are millimetres.",
    "",
    "What this is",
    "  An external gear pair. Gear 1 drives gear 2. They share one module, so the teeth are the same size and can mesh.",
    "",
    `Module  m = ${n(m)} mm`,
    "  Module is pitch diameter divided by tooth count. It sets the tooth size.",
    `Pressure angle  α = ${n(input.pressure, 1)}°`,
    "  The tooth pushes the mate at this angle off the tangent. 20° is the usual value. A larger angle leaves a wider root.",
    `Tip round  ρ = ${n(input.tip)} mm`,
    "  Each sharp tip corner is replaced by an arc of this radius. The tip diameter does not change.",
    `Face width  b = ${n(input.face)} mm`,
    "  Thickness of the blank.",
    `Circular pitch  p = π · m = 3.1416 · ${n(m)} = ${n(Math.PI * m)} mm`,
    "  Distance from one tooth to the next, measured on the pitch circle.",
    "",
    rows.join("\n"),
    `Total ratio  i = ${input.stages.map((stage) => `${stage.driven}/${stage.driver}`).join(" · ")} = ${n(total)}`,
    "  Multiply the stage ratios. A ratio above 1 means the output turns slower than the input.",
    `  ${rpm}`,
    `Efficiency  η = 0.98 ^ ${input.stages.length} = ${n(0.98 ** input.stages.length)}`,
    "  About 2% is lost in each mesh.",
    "",
  ].join("\n");
}

export function planetarySheet(input: {
  module: number;
  sun: number;
  planet: number;
  count: number;
  fixed: string;
  pressure: number;
  tip: number;
  face: number;
  ratio: number;
  rpm: number | null;
}) {
  const m = input.module;
  const ring = input.sun + 2 * input.planet;
  const center = (m * (input.sun + input.planet)) / 2;
  const rpm =
    input.rpm && input.rpm > 0
      ? `At ${n(input.rpm, 1)} rpm in, the output is ${n(input.rpm, 1)} / ${n(input.ratio)} = ${n(input.rpm / input.ratio, 2)} rpm.`
      : "Enter an input speed in the panel to fill n_out.";
  return [
    "Pitchline — planetary gear sheet",
    "All lengths in this file are millimetres.",
    "",
    "What this is",
    "  A sun, planets on a carrier, and an internal ring. The planets mesh with the sun and with the ring at the same time.",
    "",
    `Module  m = ${n(m)} mm`,
    `Pressure angle  α = ${n(input.pressure, 1)}°`,
    `Tip round  ρ = ${n(input.tip)} mm`,
    `Face width  b = ${n(input.face)} mm`,
    "",
    `Sun teeth  zs = ${input.sun}`,
    `Planet teeth  zp = ${input.planet}`,
    `Planets  n = ${input.count}`,
    `Ring teeth  zr = zs + 2 · zp = ${input.sun} + 2 · ${input.planet} = ${ring}`,
    "  The ring must be the sun plus two planets so the pitch circles close.",
    "",
    `Sun pitch diameter  ds = m · zs = ${n(m)} · ${input.sun} = ${n(m * input.sun)} mm`,
    `Planet pitch diameter  dp = m · zp = ${n(m)} · ${input.planet} = ${n(m * input.planet)} mm`,
    `Ring pitch diameter  dr = m · zr = ${n(m)} · ${ring} = ${n(m * ring)} mm`,
    `Center distance  a = m / 2 · (zs + zp) = ${n(m)} / 2 · (${input.sun} + ${input.planet}) = ${n(center)} mm`,
    "  This is the distance from the sun shaft to a planet shaft.",
    "",
    "Ratios, with one member held fixed",
    `  Ring fixed    i = (zs + zr) / zs = (${input.sun} + ${ring}) / ${input.sun} = ${n((input.sun + ring) / input.sun)}`,
    `  Sun fixed     i = (zs + zr) / zr = (${input.sun} + ${ring}) / ${ring} = ${n((input.sun + ring) / ring)}`,
    `  Carrier fixed i = − zr / zs = − ${ring} / ${input.sun} = ${n(-ring / input.sun)}`,
    "  The minus sign means the output turns the other way.",
    `Fixed member on screen: ${input.fixed}`,
    `Shown ratio i = ${n(input.ratio)}`,
    `  ${rpm}`,
    "",
  ].join("\n");
}

export function helicalSheet(input: {
  module: number;
  teeth: number;
  mate: number;
  helix: number;
  pressure: number;
  tip: number;
  face: number;
  bore: number;
}) {
  const beta = (input.helix * Math.PI) / 180;
  const transverse = input.module / Math.cos(beta);
  const pitch = input.teeth * transverse;
  const matePitch = input.mate * transverse;
  const center = (pitch + matePitch) / 2;
  const ratio = input.mate / input.teeth;
  return [
    "Pitchline — double helical gear sheet",
    "All lengths in this file are millimetres.",
    "",
    "What this is",
    "  Two herringbone gears. Each half of a gear is a helix, and the other half leans the other way, so the axial thrust cancels.",
    "",
    `Normal module  mn = ${n(input.module)} mm`,
    "  This is the module measured perpendicular to the tooth.",
    `Helix angle  β = ${n(input.helix, 1)}°`,
    `Pressure angle  αn = ${n(input.pressure, 1)}°  (normal)`,
    `Tip round  ρ = ${n(input.tip)} mm`,
    `Face width  b = ${n(input.face)} mm`,
    `Bore  ${n(input.bore)} mm`,
    "",
    `Transverse module  mt = mn / cos β`,
    `  cos ${n(input.helix, 1)}° = ${n(Math.cos(beta), 4)}`,
    `  mt = ${n(input.module)} / ${n(Math.cos(beta), 4)} = ${n(transverse)} mm`,
    "",
    `Gear 1 teeth z1 = ${input.teeth}`,
    `Gear 2 teeth z2 = ${input.mate}`,
    `Pitch diameter  d = z · mn / cos β = z · mt`,
    `  d1 = ${input.teeth} · ${n(transverse)} = ${n(pitch)} mm`,
    `  d2 = ${input.mate} · ${n(transverse)} = ${n(matePitch)} mm`,
    `Tip diameter  da = d + 2 · mn`,
    `  da1 = ${n(pitch)} + 2 · ${n(input.module)} = ${n(pitch + 2 * input.module)} mm`,
    `  da2 = ${n(matePitch)} + 2 · ${n(input.module)} = ${n(matePitch + 2 * input.module)} mm`,
    `Root diameter  df = d − 2.5 · mn`,
    `  df1 = ${n(pitch)} − 2.5 · ${n(input.module)} = ${n(pitch - 2.5 * input.module)} mm`,
    `  df2 = ${n(matePitch)} − 2.5 · ${n(input.module)} = ${n(matePitch - 2.5 * input.module)} mm`,
    `Center distance  a = (d1 + d2) / 2 = (${n(pitch)} + ${n(matePitch)}) / 2 = ${n(center)} mm`,
    `Ratio  i = z2 / z1 = ${input.mate} / ${input.teeth} = ${n(ratio)}`,
    `Lead  L = π · d / tan β`,
    `  tan ${n(input.helix, 1)}° = ${n(Math.tan(beta), 4)}`,
    `  L1 = 3.1416 · ${n(pitch)} / ${n(Math.tan(beta), 4)} = ${n((Math.PI * pitch) / Math.tan(beta), 1)} mm`,
    "  Lead is how far the tooth advances along the axis in one turn.",
    "",
  ].join("\n");
}
