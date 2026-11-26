import type {
  BeltPreset,
  BoreId,
  BoreProfile,
  PitchStandard,
  PitchStandardId,
  PlateHolePreset,
  PulleyStock,
} from "./types";

/**
 * U (pitch-line differential) is the SDP-SI / Gates "U" dimension:
 * 3 mm GT = 0.015 in = 0.381 mm, so OD = PD − 0.762 mm.
 * HTD 5M = 0.0225 in = 0.5715 mm, so OD = PD − 1.143 mm.
 * A 24T HTD 5M pulley is PD 38.197 mm / OD 37.054 mm (Pfeifer chart: 37.05 mm).
 * A 48T GT2 3 mm pulley is PD 45.837 mm / OD 45.075 mm (York catalog rounds to 45.09 mm).
 * REV flange OD is PD + 4 mm (24T → 26.9 mm). The lip past the GT2 outside radius is
 * 2 mm + U = 2.381 mm.
 *
 * Groove depth is the pulley tooth-space depth.
 * GT2 3 mm pockets are circular, 1.17 mm radius, 1.14 mm deep.
 * GT2 2 mm uses the Fusion user parameters: U 0.254 mm, belt tooth diameter
 * 1.11 mm, groove depth 0.75 mm, pulley tooth roundness 0.30 mm, face 7 mm.
 * HTD 5M uses ToothDia 2.06 mm as the radial depth, a 3.05 mm opening, and a
 * 0.86 mm root diameter (0.43 mm fillet). MinorDia = OD − 2 × 2.06 mm.
 */
export const PITCH_STANDARDS: Record<PitchStandardId, PitchStandard> = {
  "gt2-2mm": {
    id: "gt2-2mm",
    name: "GT2 2 mm",
    pitchMm: 2,
    pldMm: 0.254,
    grooveDepthMm: 0.75,
    toothProfile: "gt2-pocket",
    grooveRadiusMm: 0.555,
    grooveWidthMm: 0,
    rootFilletMm: 0,
    tipFilletMm: 0.3,
    beltWidthMm: 6,
    defaultFaceWidthMm: 7,
    backingMm: 0.76,
    flangeExtensionMm: 1.5,
    ecosystem: "GT2 2 mm",
  },
  "gt2-3mm": {
    id: "gt2-3mm",
    name: "GT2 3 mm",
    pitchMm: 3,
    pldMm: 0.381,
    grooveDepthMm: 1.14,
    toothProfile: "gt2-pocket",
    grooveRadiusMm: 1.17,
    grooveWidthMm: 0,
    rootFilletMm: 0,
    tipFilletMm: 0,
    beltWidthMm: 9,
    defaultFaceWidthMm: 9,
    backingMm: 1.27,
    flangeExtensionMm: 2.381,
    ecosystem: "REV ION / REV DUO",
  },
  "htd-5m": {
    id: "htd-5m",
    name: "HTD 5M",
    pitchMm: 5,
    pldMm: 0.5715,
    grooveDepthMm: 2.06,
    toothProfile: "htd-groove",
    grooveRadiusMm: 0,
    grooveWidthMm: 3.05,
    rootFilletMm: 0.43,
    tipFilletMm: 0,
    beltWidthMm: 15,
    defaultFaceWidthMm: 15,
    backingMm: 1.72,
    flangeExtensionMm: 3.4,
    ecosystem: "FRC / FTC",
  },
};

/** Closed-loop GT2 2 mm lengths in common use. Length = teeth × 2 mm. */
const GT2_2MM_TEETH = [60, 80, 100, 120, 140, 160, 180, 200, 220, 250, 280, 300];

const REV_GT2_BELTS: Array<{ teeth: number; sku: string }> = [
  { teeth: 55, sku: "REV-41-1797" },
  { teeth: 85, sku: "REV-41-1798" },
  { teeth: 105, sku: "REV-41-1799" },
  { teeth: 120, sku: "REV-41-1800" },
  { teeth: 145, sku: "REV-41-1801" },
  { teeth: 184, sku: "REV-41-1804" },
  { teeth: 210, sku: "REV-41-1802" },
  { teeth: 270, sku: "REV-41-1803" },
];

/** Tooth counts commonly stocked as 5 mm HTD belts for FRC (typically 15 mm wide) and FTC. */
const HTD_5M_TEETH = [
  45, 50, 55, 60, 65, 70, 75, 80, 85, 90, 95, 100, 105, 110, 115, 120, 125, 130,
  140, 150, 160, 170, 180, 190, 200, 220, 225, 240, 250, 255, 280, 300, 330, 340,
  375, 400,
];

export const BELT_PRESETS: BeltPreset[] = [
  ...GT2_2MM_TEETH.map((teeth) => ({
    teeth,
    lengthMm: teeth * 2,
    standardId: "gt2-2mm" as const,
    source: "GT2 2 mm",
  })),
  ...REV_GT2_BELTS.map((belt) => ({
    teeth: belt.teeth,
    lengthMm: belt.teeth * 3,
    standardId: "gt2-3mm" as const,
    source: "REV ION / DUO",
    sku: belt.sku,
  })),
  ...HTD_5M_TEETH.map((teeth) => ({
    teeth,
    lengthMm: teeth * 5,
    standardId: "htd-5m" as const,
    source: "Common FRC 5M",
  })),
];

const GT2_2MM_PULLEYS = [16, 20, 24, 30, 36, 40, 48, 60];

const REV_GT2_PULLEYS: Array<{ teeth: number; sku: string }> = [
  { teeth: 12, sku: "REV-41-1668" },
  { teeth: 24, sku: "REV-45-1823" },
  { teeth: 30, sku: "REV-45-1824" },
  { teeth: 36, sku: "REV-45-1825" },
  { teeth: 48, sku: "REV-45-1826" },
  { teeth: 60, sku: "REV-45-1827" },
];

const HTD_PULLEY_TEETH = [12, 14, 16, 18, 22, 24, 30, 36, 42, 48, 54, 60, 72, 84];

export const PULLEY_STOCK: PulleyStock[] = [
  ...GT2_2MM_PULLEYS.map((teeth) => ({
    teeth,
    standardId: "gt2-2mm" as const,
    source: "GT2 2 mm",
  })),
  ...REV_GT2_PULLEYS.map((pulley) => ({
    teeth: pulley.teeth,
    standardId: "gt2-3mm" as const,
    source: "REV",
    sku: pulley.sku,
  })),
  ...HTD_PULLEY_TEETH.map((teeth) => ({
    teeth,
    standardId: "htd-5m" as const,
    source: "FRC stock",
  })),
];

export const BORE_PROFILES: BoreProfile[] = [
  {
    id: "round-5",
    name: "Round 5 mm",
    kind: "round",
    sizeMm: 5,
    detail: "5 mm round pilot or shaft.",
  },
  {
    id: "round-6",
    name: "Round 6 mm",
    kind: "round",
    sizeMm: 6,
    detail: "6 mm round shaft.",
  },
  {
    id: "round-8",
    name: "Round 8 mm",
    kind: "round",
    sizeMm: 8,
    detail: "8 mm round shaft or bearing bore.",
  },
  {
    id: "round-half",
    name: 'Round 1/2"',
    kind: "round",
    sizeMm: 12.7,
    detail: "12.70 mm round, 1/2 in shaft.",
  },
  {
    id: "rev-hex-5",
    name: "REV Hex 5 mm",
    kind: "hex",
    sizeMm: 5,
    detail: "5.00 mm across flats. Ground hex used by REV ION and REV DUO.",
  },
  {
    id: "hex-half",
    name: '1/2" Hex',
    kind: "hex",
    sizeMm: 12.7,
    detail: "12.70 mm across flats. Standard FRC hex shaft.",
  },
  {
    id: "maxhex-half",
    name: 'MAXHex 1/2"',
    kind: "clipped-hex",
    sizeMm: 12.7,
    clipDiameterMm: 13.75,
    detail:
      "1/2 in hex with corners clipped to a 13.75 mm circle, the rounded-hex / ThunderHex profile.",
  },
  {
    id: "rex-8",
    name: "REX Shaft 8 mm",
    kind: "clipped-hex",
    sizeMm: 7,
    clipDiameterMm: 8,
    detail:
      "goBILDA 8 mm REX: 7 mm across flats, tips ground to an 8 mm circle so the shaft runs in an 8 mm bearing.",
  },
];

export const PLATE_HOLES: PlateHolePreset[] = [
  { id: "rev-5x11", name: "REV 5×11×4 bearing (11 mm)", diameterMm: 11 },
  { id: "bearing-8", name: "8 mm bearing", diameterMm: 8 },
  { id: "frc-875", name: 'FRC 7/8" bearing (22.225 mm)', diameterMm: 22.225 },
  { id: "frc-1125", name: 'FRC 1.125" bearing (28.575 mm)', diameterMm: 28.575 },
  { id: "half-round", name: '1/2" round clearance (13.2 mm)', diameterMm: 13.2 },
  { id: "hex-pass", name: '1/2" hex pass-through (14.8 mm)', diameterMm: 14.8 },
];

export function standardById(id: PitchStandardId): PitchStandard {
  return PITCH_STANDARDS[id];
}

export function beltsFor(id: PitchStandardId): BeltPreset[] {
  return BELT_PRESETS.filter((belt) => belt.standardId === id);
}

export function stockFor(id: PitchStandardId): PulleyStock[] {
  return PULLEY_STOCK.filter((pulley) => pulley.standardId === id);
}

export function boreById(id: BoreId): BoreProfile {
  const bore = BORE_PROFILES.find((item) => item.id === id);
  if (!bore) throw new Error(`Unknown bore ${id}`);
  return bore;
}
