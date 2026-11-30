export type PitchStandardId = "gt2-2mm" | "gt2-3mm" | "htd-5m";

/** gt2-pocket: circular belt-tooth cut. htd-groove: flat flanks into a root fillet. */
export type ToothProfileKind = "gt2-pocket" | "htd-groove";

export type FlangeMode = "none" | "single" | "double";

export type BoreId =
  | "round-5"
  | "round-6"
  | "round-8"
  | "round-half"
  | "rev-hex-5"
  | "hex-half"
  | "maxhex-half"
  | "rex-8";

export type BoreKind = "round" | "hex" | "clipped-hex";

/** from-center solves the belt. from-length solves the center. They are inverses. */
export type CalculatorMode = "from-center" | "from-length";

export type WarningLevel = "info" | "warn" | "danger";

export interface PitchStandard {
  id: PitchStandardId;
  name: string;
  pitchMm: number;
  /**
   * Pitch-line differential U. The belt cord rides on the pitch diameter
   * while the belt tooth root contacts the pulley outside diameter:
   * OD = PD − 2U.
   */
  pldMm: number;
  /** Radial groove depth from the outside radius down to the root. */
  grooveDepthMm: number;
  toothProfile: ToothProfileKind;
  /**
   * GT2 belt-tooth radius. The pulley pocket is this circle.
   * Zero for the HTD flank profile.
   */
  grooveRadiusMm: number;
  /** HTD groove opening measured as a chord on the outside diameter. */
  grooveWidthMm: number;
  /** HTD root fillet radius, ToothRootDia / 2. Zero for a GT2 pocket. */
  rootFilletMm: number;
  /** GT2 pulley-tooth tip radius. Zero leaves a sharp land corner. */
  tipFilletMm: number;
  /** Nominal catalog belt width this standard is built around. */
  beltWidthMm: number;
  defaultFaceWidthMm: number;
  /** Belt backing thickness standing proud of the pulley outside diameter. */
  backingMm: number;
  /** Radial flange lip past the outside radius, enough to retain the belt. */
  flangeExtensionMm: number;
  ecosystem: string;
}

export interface BeltPreset {
  teeth: number;
  lengthMm: number;
  standardId: PitchStandardId;
  source: string;
  sku?: string;
}

export interface PulleyStock {
  teeth: number;
  standardId: PitchStandardId;
  source: string;
  sku?: string;
}

export interface BoreProfile {
  id: BoreId;
  name: string;
  detail: string;
  kind: BoreKind;
  /** Round diameter, or hex/REX across-flats, before print clearance. */
  sizeMm: number;
  /** Corner-clip diameter for ThunderHex / REX. The tips lie on this circle. */
  clipDiameterMm?: number;
}

export interface PulleyConfig {
  teeth: number;
  boreId: BoreId;
  /** Radial material added to the bore. 0 for CNC or a broached hex. */
  clearanceMm: number;
  flange: FlangeMode;
  flangeThicknessMm: number;
  flangeExtensionMm: number;
  faceWidthMm: number;
}

export interface Vec2 {
  x: number;
  y: number;
}

export interface MeshData {
  positions: Float32Array;
  indices: Uint32Array;
}

export interface PulleyGeometry {
  teeth: number;
  pitchMm: number;
  pitchDiameterMm: number;
  pitchRadiusMm: number;
  outsideDiameterMm: number;
  outsideRadiusMm: number;
  rootDiameterMm: number;
  rootRadiusMm: number;
  pldMm: number;
  grooveDepthMm: number;
}

export interface DriveWarning {
  level: WarningLevel;
  message: string;
}

export interface DriveAnalysis {
  valid: boolean;
  centerMm: number;
  /** Center distance from the small-angle quadratic, before Newton refinement. */
  quadraticCenterMm: number;
  beltLengthMm: number;
  beltTeeth: number;
  /** Signed belt angle. sin(α) = (R2 − R1) / C, pitch radii. */
  alphaRad: number;
  wrap1Rad: number;
  wrap2Rad: number;
  teethInMesh1: number;
  teethInMesh2: number;
  /** ω2 / ω1 = Z1 / Z2 */
  speedRatio: number;
  /** τ2 / τ1 = Z2 / Z1 */
  torqueRatio: number;
  ratioLabel: string;
  pulley1: PulleyGeometry;
  pulley2: PulleyGeometry;
  boreRadius1Mm: number;
  boreRadius2Mm: number;
  wall1Mm: number;
  wall2Mm: number;
  warnings: DriveWarning[];
}

export interface BeltMatch {
  teeth: number;
  lengthMm: number;
  centerMm: number;
  /** C(belt) − C(target). Positive means the belt is long (slack at the target). */
  deltaMm: number;
  condition: "slack" | "tension" | "match";
  source: string | null;
  sku?: string;
  catalog: boolean;
}

export interface PlateHolePreset {
  id: string;
  name: string;
  diameterMm: number;
}
