import { useMemo, useState } from 'react';
import { computeBreguetMission, FUEL_PRESETS, type FuelPreset, getFuelPreset } from '../utils/missionPerf';
import { formatMetric } from '../utils/aeroMath';

interface MissionRangePanelProps {
  defaultLod: number;
  defaultVelocityMS: number;
  defaultFuelVolM3: number;
  defaultDryMassTonnes: number;
  defaultFuelPreset?: FuelPreset['id'];
}

/**
 * Interactive preliminary Breguet Range, Endurance, and CO2 estimator.
 */
export function MissionRangePanel({
  defaultLod,
  defaultVelocityMS,
  defaultFuelVolM3,
  defaultDryMassTonnes,
  defaultFuelPreset = 'lng',
}: MissionRangePanelProps) {
  const [fuelId, setFuelId] = useState<FuelPreset['id']>(defaultFuelPreset);
  const [fuelVolM3, setFuelVolM3] = useState<number>(Math.max(0.5, Number(defaultFuelVolM3.toFixed(1))));
  const [dryMassT, setDryMassT] = useState<number>(Math.max(1, Math.round(defaultDryMassTonnes)));
  const [tsfc, setTsfc] = useState<number>(getFuelPreset(defaultFuelPreset).defaultTsfcKgPerNh);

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

      <p className="text-[11px] text-slate-500">
        Preliminary Breguet jet-range estimate assuming constant cruise L/D, true airspeed, and TSFC (no reserve, climb, or descent allowances).
      </p>
    </div>
  );
}
