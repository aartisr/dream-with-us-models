/**
 * Conceptual cryogenic tank thermal & boil-off rate (BOR) screening calculator
 * for LNG (-162 °C) and LH2 (-253 °C) aircraft storage vessels.
 *
 * Uses cylindrical surface-area heat leak approximation through MLI/vacuum insulation.
 */

export type CryoFuelKind = 'lng' | 'lh2';

export interface CryoThermalResult {
  fuelKind: CryoFuelKind;
  fuelLabel: string;
  saturationTempC: number;
  surfaceAreaM2: number;
  heatLeakW: number;
  boilOffKgPerDay: number;
  borPctPerDay: number;
  holdTimeDaysToVent: number;
  insulationMassKg: number;
  fuelMassKg: number;
}

const CRYO_PROPS = {
  lng: {
    label: 'LNG (Cryo Methane)',
    satTempC: -162,
    densityKgM3: 422,
    latentHeatJKg: 510000,
    mliDensityKgM3: 65,
    kEffWmK: 0.0012, // flight-grade MLI + foam composite effective k
  },
  lh2: {
    label: 'LH₂ (Liquid Hydrogen)',
    satTempC: -253,
    densityKgM3: 70.8,
    latentHeatJKg: 446000,
    mliDensityKgM3: 55,
    kEffWmK: 0.0008, // high-vacuum MLI effective k
  },
} as const;

export function computeCryoThermalBudget(params: {
  fuelKind: CryoFuelKind;
  tankVolumeM3: number;
  lengthToDiameter?: number;
  mliThicknessMm: number;
  ambientTempC: number;
  fillFraction?: number;
  pressureMarginBar?: number;
}): CryoThermalResult {
  const props = CRYO_PROPS[params.fuelKind];
  const vol = Math.max(1, params.tankVolumeM3);
  const ld = Math.max(2, params.lengthToDiameter ?? 8);
  const fill = Math.min(0.98, Math.max(0.1, params.fillFraction ?? 0.9));
  const thicknessM = Math.max(0.01, params.mliThicknessMm / 1000);
  const dT = Math.max(10, params.ambientTempC - props.satTempC);

  // Cylinder approximation: V = pi/4 * D^2 * L, L = ld * D
  const D = Math.pow((4 * vol) / (Math.PI * ld), 1 / 3);
  const L = ld * D;
  const surfaceAreaM2 = Math.PI * D * L + 0.5 * Math.PI * D * D;

  const heatLeakW = (props.kEffWmK * surfaceAreaM2 * dT) / thicknessM;
  const boilOffKgPerDay = (heatLeakW * 86400) / props.latentHeatJKg;
  const fuelMassKg = vol * fill * props.densityKgM3;
  const borPctPerDay = fuelMassKg > 0 ? (boilOffKgPerDay / fuelMassKg) * 100 : 0;

  // Approximate lock-up hold time (days) before pressure margin reached
  const pressureMargin = Math.max(0.5, params.pressureMarginBar ?? 3.5);
  const holdTimeDaysToVent =
    borPctPerDay > 1e-4 ? Math.min(60, (pressureMargin * 0.42) / borPctPerDay) : 60;

  const insulationMassKg = surfaceAreaM2 * thicknessM * props.mliDensityKgM3;

  return {
    fuelKind: params.fuelKind,
    fuelLabel: props.label,
    saturationTempC: props.satTempC,
    surfaceAreaM2,
    heatLeakW,
    boilOffKgPerDay,
    borPctPerDay,
    holdTimeDaysToVent,
    insulationMassKg,
    fuelMassKg,
  };
}
