/**
 * Global SI <-> Imperial unit conversion and formatting helpers.
 * Calculations remain strictly in SI internally; only display values convert.
 */

export type UnitSystem = 'si' | 'imperial';

const M_TO_FT = 3.280839895;
const M2_TO_FT2 = 10.763910417;
const M3_TO_FT3 = 35.314666721;
const KG_TO_LB = 2.204622622;
const MS_TO_KTAS = 1.943844492;
const KM_TO_NM = 0.539956803;
const KM_TO_MI = 0.621371192;

export function convLength(m: number, units: UnitSystem): number {
  return units === 'imperial' ? m * M_TO_FT : m;
}
export function unitLength(units: UnitSystem): string {
  return units === 'imperial' ? 'ft' : 'm';
}
export function fmtLength(m: number, units: UnitSystem, decimals = 2): string {
  return `${convLength(m, units).toFixed(decimals)} ${unitLength(units)}`;
}

export function convArea(m2: number, units: UnitSystem): number {
  return units === 'imperial' ? m2 * M2_TO_FT2 : m2;
}
export function unitArea(units: UnitSystem): string {
  return units === 'imperial' ? 'ft²' : 'm²';
}
export function fmtArea(m2: number, units: UnitSystem, decimals = 1): string {
  return `${convArea(m2, units).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ${unitArea(units)}`;
}

export function convVol(m3: number, units: UnitSystem): number {
  return units === 'imperial' ? m3 * M3_TO_FT3 : m3;
}
export function unitVol(units: UnitSystem): string {
  return units === 'imperial' ? 'ft³' : 'm³';
}
export function fmtVol(m3: number, units: UnitSystem, decimals = 1): string {
  return `${convVol(m3, units).toLocaleString(undefined, {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  })} ${unitVol(units)}`;
}

export function convMassKg(kg: number, units: UnitSystem): number {
  return units === 'imperial' ? kg * KG_TO_LB : kg;
}
export function convMassTonnes(t: number, units: UnitSystem): number {
  return units === 'imperial' ? t * 1000 * KG_TO_LB * 1e-3 : t; // klb vs tonnes
}
export function unitMassLarge(units: UnitSystem): string {
  return units === 'imperial' ? 'klb' : 't';
}
export function fmtMassTonnes(t: number, units: UnitSystem, decimals = 1): string {
  return `${convMassTonnes(t, units).toFixed(decimals)} ${unitMassLarge(units)}`;
}

export function convSpeedMS(ms: number, units: UnitSystem): number {
  return units === 'imperial' ? ms * MS_TO_KTAS : ms;
}
export function unitSpeed(units: UnitSystem): string {
  return units === 'imperial' ? 'ktas' : 'm/s';
}
export function fmtSpeed(ms: number, units: UnitSystem, decimals = 1): string {
  return `${convSpeedMS(ms, units).toFixed(decimals)} ${unitSpeed(units)}`;
}

export function fmtDistKm(km: number, units: UnitSystem, decimals = 0): string {
  if (units === 'imperial') {
    return `${(km * KM_TO_NM).toFixed(decimals)} nm`;
  }
  return `${km.toFixed(decimals)} km`;
}

export function fmtDistMi(km: number, units: UnitSystem, decimals = 0): string {
  if (units === 'imperial') {
    return `${(km * KM_TO_MI).toFixed(decimals)} mi`;
  }
  return `${km.toFixed(decimals)} km`;
}

export function fmtClimbRate(ms: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${(ms * M_TO_FT * 60).toFixed(0)} fpm`;
  }
  return `${ms.toFixed(1)} m/s`;
}

export function fmtTempC(c: number, units: UnitSystem): string {
  if (units === 'imperial') {
    return `${(c * 1.8 + 32).toFixed(0)} °F`;
  }
  return `${c.toFixed(0)} °C`;
}
