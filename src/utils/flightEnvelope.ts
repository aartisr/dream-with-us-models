/**
 * Conceptual FAR Part 25 V-n flight envelope and climb/service ceiling estimator.
 * Uses ISA standard atmosphere and user-editable weight / wing area / CL_max inputs.
 * Clearly labeled as a preliminary conceptual screening diagram.
 */

export interface VnPoint {
  vEasMS: number;
  nPos: number;
  nNeg: number;
}

export interface VnDiagramResult {
  vStall1gMS: number;
  vAMs: number;
  vCMs: number;
  vDMs: number;
  nMaxPos: number;
  nMaxNeg: number;
  wingLoadingKgM2: number;
  gustPosAtVC: number;
  gustNegAtVC: number;
  gustPosAtVD: number;
  gustNegAtVD: number;
  estServiceCeilingM: number;
  estInitialClimbMS: number;
  curve: VnPoint[];
}

const RHO_SL = 1.225;
const G0 = 9.80665;

export function buildVnEnvelope(params: {
  massTonnes: number;
  wingAreaM2: number;
  clMaxPos?: number;
  clMaxNeg?: number;
  nMaxPos?: number;
  nMaxNeg?: number;
  cruiseMach: number;
  cruiseAltitudeM: number;
  cruiseLod: number;
  thrustToWeight?: number;
}): VnDiagramResult {
  const massKg = Math.max(100, params.massTonnes * 1000);
  const weightN = massKg * G0;
  const s = Math.max(0.5, params.wingAreaM2);
  const clMaxPos = Math.max(0.8, params.clMaxPos ?? 1.55); // clean maneuver CLmax
  const clMaxNeg = Math.max(0.4, Math.abs(params.clMaxNeg ?? 1.0));
  const nMaxPos = Math.max(2.1, Math.min(9.0, params.nMaxPos ?? 2.5));
  const nMaxNeg = -Math.max(0.5, Math.min(4.0, Math.abs(params.nMaxNeg ?? 1.0)));

  // Convert cruise TAS at altitude to EAS (approx rho ratio)
  const rhoAlt = RHO_SL * Math.pow(Math.max(0.1, 1 - 2.25577e-5 * params.cruiseAltitudeM), 4.25588);
  const tAlt = Math.max(216.65, 288.15 - 0.0065 * params.cruiseAltitudeM);
  const aAlt = Math.sqrt(1.4 * 287.05 * tAlt);
  const vCruiseTas = params.cruiseMach * aAlt;
  const vCMs = Math.max(30, vCruiseTas * Math.sqrt(rhoAlt / RHO_SL));
  const vDMs = vCMs * 1.18;

  const vStall1gMS = Math.sqrt((2 * weightN) / (RHO_SL * s * clMaxPos));
  const vAMs = vStall1gMS * Math.sqrt(nMaxPos);

  // Pratt gust formula (U_de = 15.2 m/s @ VC, 7.6 m/s @ VD)
  const wingLoadingNM2 = weightN / s;
  const clAlpha = 4.9;
  const kG = 0.72; // representative subsonic transport gust alleviation
  const gustDelta = (uDe: number, vEas: number) =>
    (RHO_SL * vEas * clAlpha * kG * uDe) / (2 * Math.max(50, wingLoadingNM2));

  const dNC = gustDelta(15.24, vCMs);
  const dND = gustDelta(7.62, vDMs);

  // Preliminary climb & ceiling screening
  const tw = Math.max(0.08, params.thrustToWeight ?? 0.28);
  const bestLod = Math.max(4, params.cruiseLod);
  const estInitialClimbMS = Math.max(1, vStall1gMS * 1.3 * (tw - 1 / bestLod));
  const estServiceCeilingM = Math.min(15500, Math.max(4000, params.cruiseAltitudeM + 2600 * (tw - 0.22) * 10 + 1800));

  const curve: VnPoint[] = [];
  const steps = 40;
  for (let i = 0; i <= steps; i += 1) {
    const v = (i / steps) * vDMs;
    const nStallPos = (0.5 * RHO_SL * v * v * s * clMaxPos) / weightN;
    const nStallNeg = -(0.5 * RHO_SL * v * v * s * clMaxNeg) / weightN;
    const nPos = Math.min(nMaxPos, nStallPos);
    const nNeg = Math.max(nMaxNeg, nStallNeg);
    curve.push({ vEasMS: v, nPos, nNeg });
  }

  return {
    vStall1gMS,
    vAMs,
    vCMs,
    vDMs,
    nMaxPos,
    nMaxNeg,
    wingLoadingKgM2: massKg / s,
    gustPosAtVC: 1 + dNC,
    gustNegAtVC: 1 - dNC,
    gustPosAtVD: 1 + dND,
    gustNegAtVD: 1 - dND,
    estServiceCeilingM,
    estInitialClimbMS,
    curve,
  };
}
