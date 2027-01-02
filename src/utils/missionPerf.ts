/**
 * Preliminary jet Breguet range, endurance, fuel mass, and CO2 mission performance calculator.
 * Clearly tagged as conceptual Class-I estimates assuming constant cruise L/D, altitude, and TSFC.
 */

export interface FuelPreset {
  id: 'jet-a1' | 'lng' | 'lh2' | 'saf-50';
  label: string;
  densityKgM3: number;
  lhvMjKg: number;
  co2KgPerKgFuel: number;
  defaultTsfcKgPerNh: number; // kg / (N·hr) ~ g/(kN·s) * 0.0036
}

export const FUEL_PRESETS: readonly FuelPreset[] = [
  {
    id: 'jet-a1',
    label: 'Jet-A1',
    densityKgM3: 804,
    lhvMjKg: 43.1,
    co2KgPerKgFuel: 3.16,
    defaultTsfcKgPerNh: 0.061,
  },
  {
    id: 'lng',
    label: 'LNG (Cryo Methane)',
    densityKgM3: 422,
    lhvMjKg: 50.0,
    co2KgPerKgFuel: 2.75,
    defaultTsfcKgPerNh: 0.053,
  },
  {
    id: 'saf-50',
    label: 'SAF Blend (50/50)',
    densityKgM3: 790,
    lhvMjKg: 43.6,
    co2KgPerKgFuel: 1.58, // lifecycle net approximation
    defaultTsfcKgPerNh: 0.060,
  },
  {
    id: 'lh2',
    label: 'LH₂ (Liquid Hydrogen)',
    densityKgM3: 70.8,
    lhvMjKg: 120.0,
    co2KgPerKgFuel: 0.0, // direct tank-to-wake
    defaultTsfcKgPerNh: 0.022,
  },
];

export interface MissionInputs {
  fuelPresetId: FuelPreset['id'];
  fuelVolumeM3: number;
  dryMassTonnes: number; // OEW + Payload
  cruiseLod: number;
  cruiseVelocityMS: number;
  tsfcKgPerNh: number;
}

export interface MissionResult {
  fuelPreset: FuelPreset;
  fuelMassTonnes: number;
  initialMassTonnes: number;
  finalMassTonnes: number;
  fuelFraction: number;
  rangeKm: number;
  rangeNm: number;
  enduranceHr: number;
  totalCo2Tonnes: number;
  co2PerTonneKm: number;
}

const G0 = 9.80665;

export function getFuelPreset(id: FuelPreset['id']): FuelPreset {
  return FUEL_PRESETS.find((f) => f.id === id) ?? FUEL_PRESETS[0];
}

export function computeBreguetMission(inputs: MissionInputs): MissionResult {
  const fuelPreset = getFuelPreset(inputs.fuelPresetId);
  const fuelVol = Math.max(0, inputs.fuelVolumeM3);
  const dryMassKg = Math.max(100, inputs.dryMassTonnes * 1000);
  const fuelMassKg = fuelVol * fuelPreset.densityKgM3;
  const wInit = dryMassKg + fuelMassKg;
  const wFinal = dryMassKg;
  const lod = Math.max(0.5, inputs.cruiseLod);
  const vMS = Math.max(1, inputs.cruiseVelocityMS);
  // Convert TSFC from kg/(N·hr) to 1/s * (1/g0) => c_t (1/s) = (tsfc / 3600) * g0
  const ctPerSec = (Math.max(0.005, inputs.tsfcKgPerNh) / 3600) * G0;
  const lnRatio = wInit > wFinal ? Math.log(wInit / wFinal) : 0;

  const enduranceSec = (lod / ctPerSec) * lnRatio;
  const rangeM = vMS * enduranceSec;
  const rangeKm = rangeM / 1000;
  const rangeNm = rangeKm / 1.852;
  const enduranceHr = enduranceSec / 3600;
  const totalCo2Tonnes = (fuelMassKg * fuelPreset.co2KgPerKgFuel) / 1000;
  const avgMassTonnes = (wInit + wFinal) * 0.5 / 1000;
  const co2PerTonneKm = rangeKm > 1 && avgMassTonnes > 0 ? (totalCo2Tonnes * 1e6) / (avgMassTonnes * rangeKm) : 0;

  return {
    fuelPreset,
    fuelMassTonnes: fuelMassKg / 1000,
    initialMassTonnes: wInit / 1000,
    finalMassTonnes: wFinal / 1000,
    fuelFraction: wInit > 0 ? fuelMassKg / wInit : 0,
    rangeKm,
    rangeNm,
    enduranceHr,
    totalCo2Tonnes,
    co2PerTonneKm,
  };
}

export interface PayloadRangePoint {
  label: string;
  rangeNm: number;
  payloadTonnes: number;
  fuelTonnes: number;
}

export interface PayloadRangeEnvelope {
  fuelLabel: string;
  points: PayloadRangePoint[];
  maxPayloadTonnes: number;
  harmonicRangeNm: number;
  maxFuelRangeNm: number;
  ferryRangeNm: number;
}

/**
 * Generates a classic 4-point commercial Payload-Range envelope:
 *   A: Zero-range max payload
 *   B: Harmonic range (max payload + fuel up to MTOW)
 *   C: Max fuel range (full tank + reduced payload within MTOW)
 *   D: Ferry range (full tank + zero payload)
 */
export function buildPayloadRangeEnvelope(params: {
  fuelPresetId: FuelPreset['id'];
  oewTonnes: number;
  maxPayloadTonnes: number;
  maxFuelVolM3: number;
  mtowTonnes: number;
  cruiseLod: number;
  cruiseVelocityMS: number;
  tsfcKgPerNh: number;
}): PayloadRangeEnvelope {
  const fuel = getFuelPreset(params.fuelPresetId);
  const oew = Math.max(1, params.oewTonnes);
  const maxPay = Math.max(0, params.maxPayloadTonnes);
  const maxFuelT = (Math.max(0.1, params.maxFuelVolM3) * fuel.densityKgM3) / 1000;
  const mtow = Math.max(oew + maxPay + 0.5, params.mtowTonnes);

  const rangeFor = (payloadT: number, fuelT: number) =>
    computeBreguetMission({
      fuelPresetId: params.fuelPresetId,
      fuelVolumeM3: (fuelT * 1000) / Math.max(1, fuel.densityKgM3),
      dryMassTonnes: oew + payloadT,
      cruiseLod: params.cruiseLod,
      cruiseVelocityMS: params.cruiseVelocityMS,
      tsfcKgPerNh: params.tsfcKgPerNh,
    }).rangeNm;

  // Point B: Max payload, remaining weight margin filled with fuel (capped by tank capacity)
  const fuelAtB = Math.max(0, Math.min(maxFuelT, mtow - oew - maxPay));
  const rangeB = rangeFor(maxPay, fuelAtB);

  // Point C: Full tank, payload limited by MTOW
  const payloadAtC = Math.max(0, Math.min(maxPay, mtow - oew - maxFuelT));
  const rangeC = rangeFor(payloadAtC, maxFuelT);

  // Point D: Zero payload, full tank (ferry)
  const rangeD = rangeFor(0, maxFuelT);

  return {
    fuelLabel: fuel.label,
    points: [
      { label: 'Max Payload', rangeNm: 0, payloadTonnes: maxPay, fuelTonnes: 0 },
      { label: 'Harmonic', rangeNm: rangeB, payloadTonnes: maxPay, fuelTonnes: fuelAtB },
      { label: 'Max Fuel', rangeNm: rangeC, payloadTonnes: payloadAtC, fuelTonnes: maxFuelT },
      { label: 'Ferry', rangeNm: rangeD, payloadTonnes: 0, fuelTonnes: maxFuelT },
    ],
    maxPayloadTonnes: maxPay,
    harmonicRangeNm: rangeB,
    maxFuelRangeNm: rangeC,
    ferryRangeNm: rangeD,
  };
}

