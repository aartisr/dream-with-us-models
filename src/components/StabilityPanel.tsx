import { useMemo, useState } from 'react';
import { CgEnvelopeChart } from './CgEnvelopeChart';
import { useUnits } from '../context/UnitContext';
import type { ParsedVsp3Model } from '../types/vsp3';
import { buildCgEnvelope } from '../utils/cgEnvelope';
import {
  type AircraftClassPresetId,
  analyzeStability,
  MASS_PRESETS,
} from '../utils/stabilityAnalyzer';
import { estimateTrimDrag } from '../utils/trimDrag';
import { convMassKg, fmtLength } from '../utils/units';

interface StabilityPanelProps {
  model: ParsedVsp3Model;
}

function fmtMass(kg: number): string {
  if (kg >= 1000) return `${(kg / 1000).toFixed(1)} t`;
  return `${kg.toFixed(0)} kg`;
}

export function StabilityPanel({ model }: StabilityPanelProps) {
  const { units } = useUnits();
  const fmtMass = (kg: number) => {
    const val = convMassKg(kg, units);
    if (units === 'imperial') return val >= 1000 ? `${(val / 1000).toFixed(1)} klb` : `${val.toFixed(0)} lb`;
    return val >= 1000 ? `${(val / 1000).toFixed(1)} t` : `${val.toFixed(0)} kg`;
  };
  const defaultPreset: AircraftClassPresetId =
    model.bbox.xLen < 12 ? 'uav-glider' : model.bbox.xLen < 35 ? 'regional-turboprop' : model.bbox.xLen < 45 ? 'narrowbody' : 'widebody-freighter';

  const [presetId, setPresetId] = useState<AircraftClassPresetId>(defaultPreset);
  const preset = useMemo(
    () => MASS_PRESETS.find((p) => p.id === presetId) ?? MASS_PRESETS[0],
    [presetId]
  );

  const [fuelFillPct, setFuelFillPct] = useState<number>(preset.defaultFuelFillPct);
  const [payloadTonnes, setPayloadTonnes] = useState<number>(preset.defaultPayloadTonnes);
  const [payloadLocPct, setPayloadLocPct] = useState<number>(preset.defaultPayloadLocPct);

  const handlePresetChange = (nextId: AircraftClassPresetId) => {
    setPresetId(nextId);
    const next = MASS_PRESETS.find((p) => p.id === nextId);
    if (next) {
      setFuelFillPct(next.defaultFuelFillPct);
      setPayloadTonnes(next.defaultPayloadTonnes);
      setPayloadLocPct(next.defaultPayloadLocPct);
    }
  };

  const result = useMemo(
    () =>
      analyzeStability(model, preset, {
        fuelFillPct,
        payloadTonnes,
        payloadLocPct,
      }),
    [model, preset, fuelFillPct, payloadTonnes, payloadLocPct]
  );

  const [cm0, setCm0] = useState(-0.08);
  const trimDrag = useMemo(
    () =>
      estimateTrimDrag({
        hasHstab: result.tails.hasHstab,
        sHM2: result.tails.sHM2,
        lHM: result.tails.lHM,
        vh: result.tails.vh,
        sWM2: result.wing?.areaM2 ?? 0,
        macM: result.wing?.macM ?? 1,
        xAcM: result.wing?.xAcM ?? 0,
        xCgM: result.loadedCgM,
        cruiseCl: 0.48,
        cm0,
      }),
    [result, cm0]
  );

  const cgEnvelope = useMemo(() => buildCgEnvelope(result), [result]);

  const statusTone =
    result.stabilityStatus === 'healthy'
      ? 'text-emerald-700'
      : result.stabilityStatus === 'unstable'
        ? 'text-red-700'
        : result.stabilityStatus === 'unavailable'
          ? 'text-slate-500'
          : 'text-amber-700';

  const xPct = (xM: number) =>
    Math.min(100, Math.max(0, ((xM - result.fuselageXMinM) / result.fuselageLengthM) * 100));

  const macStartPct = result.wing ? xPct(result.wing.xMacLeM) : 0;
  const macWidthPct = result.wing ? Math.max(2, (result.wing.macM / result.fuselageLengthM) * 100) : 0;
  const maxPayload = Math.max(1, preset.defaultPayloadTonnes * 1.8);

  return (
    <div className="space-y-6">
      {/* Header & Controls */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="text-xs text-slate-500">
          Conceptual Class-I mass &amp; balance estimate — replace with OEM weights for certification.
        </div>
        <label className="flex items-center gap-2 text-xs text-slate-600">
          <span className="font-medium">Class</span>
          <select
            value={presetId}
            onChange={(e) => handlePresetChange(e.target.value as AircraftClassPresetId)}
            className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
          >
            {MASS_PRESETS.map((p) => (
              <option key={p.id} value={p.id}>
                {p.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {/* Headline Balance Metrics */}
      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">Est. MTOW</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
            {fmtMass(result.mtowKg)}
          </div>
          <div className="text-[11px] text-slate-400">OEW {fmtMass(result.oewKg)}</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">Static Margin</div>
          <div className={`mt-1 font-mono text-lg font-semibold tabular-nums ${statusTone}`}>
            {result.staticMarginPct !== null ? `${result.staticMarginPct.toFixed(1)}%` : '—'}
          </div>
          <div className="text-[11px] text-slate-400 truncate" title={result.statusLabel}>
            {result.statusLabel}
          </div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">H-Tail Volume (Vh)</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
            {result.tails.hasHstab ? result.tails.vh.toFixed(2) : '—'}
          </div>
          <div className="text-[11px] text-slate-400">Band 0.50 – 1.00</div>
        </div>
        <div className="rounded-lg border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">V-Tail Volume (Vv)</div>
          <div className="mt-1 font-mono text-lg font-semibold tabular-nums text-slate-900">
            {result.tails.hasVstab ? result.tails.vv.toFixed(3) : '—'}
          </div>
          <div className="text-[11px] text-slate-400">Band 0.04 – 0.09</div>
        </div>
      </div>

      {/* Horizontal Fuselage Balance Bar */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
          <span className="font-semibold text-slate-900">Longitudinal Balance &amp; MAC Envelope</span>
          <span className="font-mono text-[11px] tabular-nums text-slate-500">
            CG {result.loadedCgM.toFixed(2)} m
            {result.neutralPointM !== null ? ` · NP ${result.neutralPointM.toFixed(2)} m` : ''}
            {result.wing ? ` · MAC ${result.wing.macM.toFixed(2)} m` : ''}
          </span>
        </div>

        <div className="relative pt-6 pb-8">
          {/* Fuselage datum rail */}
          <div className="relative h-3 w-full rounded-full bg-slate-200">
            {result.wing && (
              <div
                className="absolute top-0 bottom-0 rounded-full bg-blue-200/90 border border-blue-400/60"
                style={{ left: `${macStartPct}%`, width: `${macWidthPct}%` }}
                title={`MAC: ${result.wing.xMacLeM.toFixed(1)} – ${(result.wing.xMacLeM + result.wing.macM).toFixed(1)} m`}
              />
            )}
            {/* Empty CG */}
            <div
              className="absolute -top-1.5 h-6 w-0.5 bg-slate-500"
              style={{ left: `${xPct(result.emptyCgM)}%` }}
              title={`Empty CG: ${result.emptyCgM.toFixed(2)} m`}
            >
              <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] text-slate-600">
                OEW
              </span>
            </div>
            {/* Loaded CG */}
            <div
              className="absolute -top-2 h-7 w-1 rounded-full bg-blue-700"
              style={{ left: `${xPct(result.loadedCgM)}%` }}
              title={`Loaded CG: ${result.loadedCgM.toFixed(2)} m`}
            >
              <span className="absolute -bottom-5 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-semibold text-blue-700">
                CG {xPct(result.loadedCgM).toFixed(0)}%
              </span>
            </div>
            {/* Neutral Point */}
            {result.neutralPointM !== null && (
              <div
                className="absolute -top-2 h-7 w-1 rounded-full bg-emerald-600"
                style={{ left: `${xPct(result.neutralPointM)}%` }}
                title={`Neutral Point: ${result.neutralPointM.toFixed(2)} m`}
              >
                <span className="absolute -top-4 left-1/2 -translate-x-1/2 whitespace-nowrap font-mono text-[10px] font-semibold text-emerald-700">
                  NP
                </span>
              </div>
            )}
          </div>
          <div className="mt-6 flex items-center justify-between font-mono text-[10px] text-slate-400 tabular-nums">
            <span>Nose ({result.fuselageXMinM.toFixed(1)} m)</span>
            <span>Tail ({(result.fuselageXMinM + result.fuselageLengthM).toFixed(1)} m)</span>
          </div>
        </div>

        {/* Interactive Loading Sliders */}
        <div className="grid grid-cols-1 gap-4 pt-2 border-t border-slate-200/80 sm:grid-cols-3 text-xs">
          <label className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">Fuel Load</span>
              <span className="font-mono tabular-nums text-slate-900">
                {fuelFillPct}% ({fmtMass(result.fuelMassKg)})
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={fuelFillPct}
              onChange={(e) => setFuelFillPct(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">Payload</span>
              <span className="font-mono tabular-nums text-slate-900">
                {payloadTonnes.toFixed(preset.id === 'uav-glider' ? 2 : 1)} t
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={maxPayload}
              step={preset.id === 'uav-glider' ? 0.01 : 1}
              value={payloadTonnes}
              onChange={(e) => setPayloadTonnes(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>
          <label className="space-y-1.5">
            <div className="flex justify-between">
              <span className="text-slate-600">Payload Station</span>
              <span className="font-mono tabular-nums text-slate-900">{payloadLocPct}% L</span>
            </div>
            <input
              type="range"
              min={20}
              max={80}
              step={1}
              value={payloadLocPct}
              onChange={(e) => setPayloadLocPct(Number(e.target.value))}
              className="w-full accent-blue-600"
            />
          </label>
        </div>
        {/* Trim Drag Readout */}
        {trimDrag.hasTail && (
          <div className="flex flex-wrap items-center justify-between gap-3 pt-3 border-t border-slate-200/80 text-xs">
            <div>
              <span className="font-semibold text-slate-900">Cruise Trim Drag: </span>
              <span className="font-mono text-blue-700">{trimDrag.cdiTrimCounts.toFixed(1)} cts</span>
              <span className="text-slate-500"> · {trimDrag.summary}</span>
            </div>
            <label className="flex items-center gap-2 text-[11px] text-slate-600">
              <span>Cm₀</span>
              <input
                type="number"
                step="0.01"
                min="-0.25"
                max="0.1"
                value={cm0}
                onChange={(e) => setCm0(Number(e.target.value) || -0.08)}
                className="w-16 rounded border border-slate-200 bg-white px-1.5 py-0.5 font-mono text-slate-800"
              />
            </label>
          </div>
        )}
      </div>

      {/* CG Travel Envelope (Potato Chart) */}
      {cgEnvelope && <CgEnvelopeChart envelope={cgEnvelope} />}

      {/* Component Mass Breakdown */}
      <div className="overflow-x-auto rounded-lg border border-slate-200">
        <table className="w-full text-left text-xs">
          <thead className="bg-slate-50 text-[11px] font-medium text-slate-500">
            <tr>
              <th className="px-3 py-2">Component</th>
              <th className="px-3 py-2">Role</th>
              <th className="px-3 py-2 text-right">Size</th>
              <th className="px-3 py-2 text-right">Est. Mass</th>
              <th className="px-3 py-2 text-right">X-Centroid</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-slate-100 bg-white">
            {result.items.slice(0, 12).map((item, idx) => (
              <tr key={`${item.id}-${idx}`} className="hover:bg-slate-50/70">
                <td className="px-3 py-2 font-medium text-slate-800">{item.name}</td>
                <td className="px-3 py-2 text-slate-500">{item.role}</td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-500">
                  {item.areaOrVolLabel}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-900">
                  {fmtMass(item.massKg)}
                </td>
                <td className="px-3 py-2 text-right font-mono tabular-nums text-slate-600">
                  {fmtLength(item.xCgM, units, 2)}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </div>
  );
}
