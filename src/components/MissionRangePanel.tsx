import { useMemo, useState } from 'react';
import type { ParsedVsp3Model } from '../types/vsp3';
import { formatMetric } from '../utils/aeroMath';
import {
  buildPayloadRangeEnvelope,
  computeBreguetMission,
  FUEL_PRESETS,
  type FuelPreset,
  getFuelPreset,
} from '../utils/missionPerf';
import {
  type AirfoilTechClass,
  estimateTransonicFromModel,
} from '../utils/transonicAero';

interface MissionRangePanelProps {
  defaultLod: number;
  defaultVelocityMS: number;
  defaultFuelVolM3: number;
  defaultDryMassTonnes: number;
  defaultFuelPreset?: FuelPreset['id'];
  pairedBaseline?: {
    label: string;
    lod: number;
    fuelVolM3: number;
    fuelPresetId: FuelPreset['id'];
  } | null;
  model?: ParsedVsp3Model | null;
  cruiseMach?: number;
  cruiseCl?: number;
}

/**
 * Interactive preliminary Breguet Range, Endurance, CO2, Payload-Range Envelope,
 * paired Clean vs. LNG delta, and Korn Transonic M_dd screening estimator.
 */
export function MissionRangePanel({
  defaultLod,
  defaultVelocityMS,
  defaultFuelVolM3,
  defaultDryMassTonnes,
  defaultFuelPreset = 'lng',
  pairedBaseline = null,
  model = null,
  cruiseMach = 0.8,
  cruiseCl = 0.48,
}: MissionRangePanelProps) {
  const [fuelId, setFuelId] = useState<FuelPreset['id']>(defaultFuelPreset);
  const [fuelVolM3, setFuelVolM3] = useState<number>(Math.max(0.5, Number(defaultFuelVolM3.toFixed(1))));
  const [dryMassT, setDryMassT] = useState<number>(Math.max(1, Math.round(defaultDryMassTonnes)));
  const [tsfc, setTsfc] = useState<number>(getFuelPreset(defaultFuelPreset).defaultTsfcKgPerNh);
  const [techClass, setTechClass] = useState<AirfoilTechClass>('supercritical');

  const result = useMemo(
    () =>
      computeBreguetMission({
        fuelPresetId: fuelId,
        fuelVolumeM3: fuelVolM3,
        dryMassTonnes: dryMassT,
        cruiseLod: defaultLod,
        cruiseVelocityMS: defaultVelocityMS,
        tsfcKgPerNh: tsfc,
      }),
    [fuelId, fuelVolM3, dryMassT, defaultLod, defaultVelocityMS, tsfc]
  );

  const pairedResult = useMemo(() => {
    if (!pairedBaseline) return null;
    return computeBreguetMission({
      fuelPresetId: pairedBaseline.fuelPresetId,
      fuelVolumeM3: pairedBaseline.fuelVolM3,
      dryMassTonnes: dryMassT,
      cruiseLod: pairedBaseline.lod,
      cruiseVelocityMS: defaultVelocityMS,
      tsfcKgPerNh: getFuelPreset(pairedBaseline.fuelPresetId).defaultTsfcKgPerNh,
    });
  }, [pairedBaseline, dryMassT, defaultVelocityMS]);

  const envelope = useMemo(() => {
    const oewT = Math.max(1, dryMassT * 0.68);
    const maxPayT = Math.max(0.5, dryMassT * 0.32);
    const mtowT = dryMassT + result.fuelMassTonnes * 0.92;
    return buildPayloadRangeEnvelope({
      fuelPresetId: fuelId,
      oewTonnes: oewT,
      maxPayloadTonnes: maxPayT,
      maxFuelVolM3: fuelVolM3,
      mtowTonnes: mtowT,
      cruiseLod: defaultLod,
      cruiseVelocityMS: defaultVelocityMS,
      tsfcKgPerNh: tsfc,
    });
  }, [fuelId, dryMassT, fuelVolM3, result.fuelMassTonnes, defaultLod, defaultVelocityMS, tsfc]);

  const transonic = useMemo(
    () => (model ? estimateTransonicFromModel(model, cruiseMach, cruiseCl, techClass) : null),
    [model, cruiseMach, cruiseCl, techClass]
  );

  // Payload-Range SVG dimensions
  const W = 620;
  const H = 195;
  const padL = 54;
  const padR = 24;
  const padT = 18;
  const padB = 34;
  const plotW = W - padL - padR;
  const plotH = H - padT - padB;
  const maxR = Math.max(100, envelope.ferryRangeNm * 1.12);
  const maxP = Math.max(1, envelope.maxPayloadTonnes * 1.18);
  const sx = (r: number) => padL + (r / maxR) * plotW;
  const sy = (p: number) => padT + plotH - (p / maxP) * plotH;
  const envPath = envelope.points
    .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${sx(pt.rangeNm).toFixed(1)} ${sy(pt.payloadTonnes).toFixed(1)}`)
    .join(' ');
  const envFill = `${envPath} L ${sx(envelope.ferryRangeNm).toFixed(1)} ${sy(0).toFixed(1)} L ${sx(0).toFixed(1)} ${sy(0).toFixed(1)} Z`;

  return (
    <div className="space-y-5">
      <div className="grid grid-cols-1 gap-4 rounded-lg border border-slate-100 bg-slate-50/60 p-4 sm:grid-cols-2 lg:grid-cols-4 text-xs">
        <label className="space-y-1">
          <span className="font-medium text-slate-600">Fuel</span>
          <select
            value={fuelId}
            onChange={(e) => {
              const id = e.target.value as FuelPreset['id'];
              setFuelId(id);
              setTsfc(getFuelPreset(id).defaultTsfcKgPerNh);
            }}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 text-xs text-slate-900"
          >
            {FUEL_PRESETS.map((f) => (
              <option key={f.id} value={f.id}>
                {f.label}
              </option>
            ))}
          </select>
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-600">Usable Fuel Vol (m³)</span>
          <input
            type="number"
            min={0.1}
            step={1}
            value={fuelVolM3}
            onChange={(e) => setFuelVolM3(Math.max(0.1, Number(e.target.value) || 0.1))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-600">OEW + Payload (t)</span>
          <input
            type="number"
            min={1}
            step={1}
            value={dryMassT}
            onChange={(e) => setDryMassT(Math.max(1, Number(e.target.value) || 1))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
          />
        </label>

        <label className="space-y-1">
          <span className="font-medium text-slate-600">TSFC (kg/N·hr)</span>
          <input
            type="number"
            min={0.01}
            max={0.2}
            step={0.002}
            value={tsfc}
            onChange={(e) => setTsfc(Math.max(0.01, Number(e.target.value) || 0.05))}
            className="w-full rounded-md border border-slate-200 bg-white px-2.5 py-1.5 font-mono text-xs text-slate-900"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-medium text-slate-500">Est. Cruise Range</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-blue-700">
            {formatMetric(result.rangeNm, 0)} <span className="text-xs font-normal text-slate-500">nm</span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500">{formatMetric(result.rangeKm, 0)} km</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-medium text-slate-500">Endurance</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatMetric(result.enduranceHr, 1)} <span className="text-xs font-normal text-slate-500">hr</span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500">L/D {defaultLod.toFixed(1)} · V {defaultVelocityMS.toFixed(0)} m/s</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-medium text-slate-500">Fuel Mass</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatMetric(result.fuelMassTonnes, 1)} <span className="text-xs font-normal text-slate-500">t</span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500">{(result.fuelFraction * 100).toFixed(1)}% of MTOW</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-4">
          <div className="text-[11px] font-medium text-slate-500">Direct CO₂ / Trip</div>
          <div className="mt-1 font-mono text-xl font-semibold tabular-nums text-slate-900">
            {formatMetric(result.totalCo2Tonnes, 1)} <span className="text-xs font-normal text-slate-500">t</span>
          </div>
          <div className="mt-0.5 font-mono text-[11px] text-slate-500">{result.co2PerTonneKm.toFixed(0)} g / t·km</div>
        </div>
      </div>

      {/* Paired Clean vs LNG Comparison Delta */}
      {pairedBaseline && pairedResult && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg border border-slate-200 bg-slate-50/70 px-4 py-2.5 text-xs">
          <span className="font-medium text-slate-700">
            vs. {pairedBaseline.label} ({getFuelPreset(pairedBaseline.fuelPresetId).label})
          </span>
          <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums text-[11px]">
            <span>
              Range:{' '}
              <strong className={result.rangeNm >= pairedResult.rangeNm ? 'text-emerald-700' : 'text-amber-700'}>
                {result.rangeNm - pairedResult.rangeNm >= 0 ? '+' : ''}
                {formatMetric(result.rangeNm - pairedResult.rangeNm, 0)} nm
              </strong>
            </span>
            <span>
              CO₂ / t·km:{' '}
              <strong className={result.co2PerTonneKm <= pairedResult.co2PerTonneKm ? 'text-emerald-700' : 'text-amber-700'}>
                {result.co2PerTonneKm - pairedResult.co2PerTonneKm >= 0 ? '+' : ''}
                {(result.co2PerTonneKm - pairedResult.co2PerTonneKm).toFixed(0)} g
              </strong>
            </span>
          </div>
        </div>
      )}

      {/* Payload-Range Envelope Diagram */}
      <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-2">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-900">Payload-Range Envelope ({envelope.fuelLabel})</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            Harmonic {formatMetric(envelope.harmonicRangeNm, 0)} nm · Ferry {formatMetric(envelope.ferryRangeNm, 0)} nm
          </span>
        </div>
        <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto select-none">
          {[0, 0.25, 0.5, 0.75, 1].map((f) => (
            <g key={f}>
              <line
                x1={padL + f * plotW}
                y1={padT}
                x2={padL + f * plotW}
                y2={padT + plotH}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <line
                x1={padL}
                y1={padT + f * plotH}
                x2={padL + plotW}
                y2={padT + f * plotH}
                stroke="#e2e8f0"
                strokeDasharray="3 3"
              />
              <text
                x={padL + f * plotW}
                y={H - 18}
                textAnchor="middle"
                className="fill-slate-400 font-mono text-[10px]"
              >
                {(f * maxR).toFixed(0)}
              </text>
              <text
                x={padL - 8}
                y={padT + f * plotH + 3}
                textAnchor="end"
                className="fill-slate-400 font-mono text-[10px]"
              >
                {((1 - f) * maxP).toFixed(0)}
              </text>
            </g>
          ))}
          <path d={envFill} fill="#2563eb" fillOpacity={0.09} />
          <path d={envPath} fill="none" stroke="#2563eb" strokeWidth={2.2} />
          {envelope.points.map((pt) => (
            <g key={pt.label}>
              <circle cx={sx(pt.rangeNm)} cy={sy(pt.payloadTonnes)} r={4} fill="#2563eb" stroke="#fff" strokeWidth={1.5} />
              <text
                x={Math.min(W - 58, sx(pt.rangeNm) + 6)}
                y={Math.max(12, sy(pt.payloadTonnes) - 6)}
                className="fill-slate-700 text-[9.5px] font-medium"
              >
                {pt.label}
              </text>
            </g>
          ))}
          <text x={padL + plotW / 2} y={H - 3} textAnchor="middle" className="fill-slate-500 text-[10px]">
            Range (nm)
          </text>
          <text
            x={14}
            y={padT + plotH / 2}
            textAnchor="middle"
            transform={`rotate(-90 14 ${padT + plotH / 2})`}
            className="fill-slate-500 text-[10px]"
          >
            Payload (t)
          </text>
        </svg>
      </div>

      {/* Korn Transonic Drag-Divergence (M_dd) Check */}
      {transonic && transonic.hasWing && (
        <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="font-semibold text-slate-900">
              Transonic Drag-Divergence Check (Korn Equation)
            </div>
            <select
              aria-label="Airfoil technology factor"
              value={techClass}
              onChange={(e) => setTechClass(e.target.value as AirfoilTechClass)}
              className="rounded border border-slate-200 bg-white px-2 py-0.5 text-[11px] text-slate-700"
            >
              <option value="supercritical">Supercritical (κA = 0.95)</option>
              <option value="modern">Modern Transport (κA = 0.90)</option>
              <option value="conventional">Conventional NACA (κA = 0.87)</option>
            </select>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 font-mono tabular-nums">
            <div>
              <div className="font-sans text-[10px] text-slate-500">Est. M_dd</div>
              <div className="text-sm font-semibold text-slate-900">{transonic.mDd.toFixed(3)}</div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-slate-500">Cruise Margin</div>
              <div
                className={`text-sm font-semibold ${
                  transonic.status === 'subcritical'
                    ? 'text-emerald-700'
                    : transonic.status === 'near_onset'
                      ? 'text-amber-700'
                      : 'text-red-700'
                }`}
              >
                {transonic.marginToMdd >= 0 ? '+' : ''}
                {transonic.marginToMdd.toFixed(3)}
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-slate-500">Est. Wave Drag</div>
              <div className="text-sm font-semibold text-slate-900">
                {transonic.estWaveDragCounts.toFixed(1)} cts
              </div>
            </div>
            <div>
              <div className="font-sans text-[10px] text-slate-500">Wing Sweep / t/c</div>
              <div className="text-sm font-semibold text-slate-900">
                {transonic.sweepC4Deg.toFixed(1)}° / {(transonic.avgThicknessRatio * 100).toFixed(1)}%
              </div>
            </div>
          </div>
          <p className="text-[11px] text-slate-600">{transonic.summary}</p>
        </div>
      )}

      <p className="text-[11px] text-slate-500">
        Preliminary Breguet jet-range estimate assuming constant cruise L/D, true airspeed, and TSFC (no reserve, climb, or descent allowances).
      </p>
    </div>
  );
}
