/**
 * Conceptual CG Travel Envelope ("Potato Chart") generator across standard loading sequences:
 * OEW -> +Payload (fwd/aft extremes) -> +Fuel -> Burn-off -> Landing/Reserve.
 */

import type { StabilityResult } from './stabilityAnalyzer';

export interface CgLoopPoint {
  label: string;
  massTonnes: number;
  cgPctMac: number;
  staticMarginPct: number;
  phase: 'empty' | 'payload_fwd' | 'payload_aft' | 'loaded' | 'mid_cruise' | 'reserve';
}

export interface CgEnvelopeResult {
  points: CgLoopPoint[];
  fwdLimitPctMac: number;
  aftLimitPctMac: number;
  npPctMac: number;
  minCgPctMac: number;
  maxCgPctMac: number;
  exceedsFwd: boolean;
  exceedsAft: boolean;
}

export function buildCgEnvelope(stab: StabilityResult): CgEnvelopeResult | null {
  if (!stab.wing || stab.neutralPointM === null || stab.wing.macM <= 0.05) {
    return null;
  }
  const xLe = stab.wing.xMacLeM;
  const mac = stab.wing.macM;
  const npPctMac = ((stab.neutralPointM - xLe) / mac) * 100;

  // Typical transport allowable envelope: 20% SM fwd limit -> 5% SM aft limit
  const fwdLimitPctMac = npPctMac - 22;
  const aftLimitPctMac = npPctMac - 5;

  const toPctMac = (x: number) => ((x - xLe) / mac) * 100;
  const toSm = (x: number) => ((stab.neutralPointM! - x) / mac) * 100;

  const oew = stab.oewKg;
  const pay = stab.payloadKg;
  const fuelFull = Math.max(stab.fuelMassKg, stab.fuelCapacityKg * 0.9);
  const fuelReserve = fuelFull * 0.12;
  const fuelMid = fuelFull * 0.5;

  const xPayFwd = stab.fuselageXMinM + stab.fuselageLengthM * 0.30;
  const xPayAft = stab.fuselageXMinM + stab.fuselageLengthM * 0.66;
  const xPayNom = stab.payloadCgM;

  const calcCg = (mPay: number, xPay: number, mFuel: number) =>
    (oew * stab.emptyCgM + mPay * xPay + mFuel * stab.fuelCgM) /
    Math.max(1, oew + mPay + mFuel);

  const makePt = (
    label: string,
    massKg: number,
    xCg: number,
    phase: CgLoopPoint['phase']
  ): CgLoopPoint => ({
    label,
    massTonnes: massKg / 1000,
    cgPctMac: toPctMac(xCg),
    staticMarginPct: toSm(xCg),
    phase,
  });

  const points: CgLoopPoint[] = [
    makePt('OEW', oew, stab.emptyCgM, 'empty'),
    makePt('Fwd Payload', oew + pay, calcCg(pay, xPayFwd, 0), 'payload_fwd'),
    makePt('Fwd + Fuel', oew + pay + fuelFull, calcCg(pay, xPayFwd, fuelFull), 'loaded'),
    makePt('Takeoff (Nominal)', oew + pay + stab.fuelMassKg, stab.loadedCgM, 'loaded'),
    makePt('Aft + Fuel', oew + pay + fuelFull, calcCg(pay, xPayAft, fuelFull), 'payload_aft'),
    makePt('Aft Payload', oew + pay, calcCg(pay, xPayAft, 0), 'payload_aft'),
    makePt('Mid-Cruise', oew + pay + fuelMid, calcCg(pay, xPayNom, fuelMid), 'mid_cruise'),
    makePt('Reserve', oew + pay + fuelReserve, calcCg(pay, xPayNom, fuelReserve), 'reserve'),
  ];

  const minCgPctMac = Math.min(...points.map((p) => p.cgPctMac));
  const maxCgPctMac = Math.max(...points.map((p) => p.cgPctMac));

  return {
    points,
    fwdLimitPctMac,
    aftLimitPctMac,
    npPctMac,
    minCgPctMac,
    maxCgPctMac,
    exceedsFwd: minCgPctMac < fwdLimitPctMac,
    exceedsAft: maxCgPctMac > aftLimitPctMac,
  };
}
