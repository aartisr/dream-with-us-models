import { useMemo, useState } from 'react';
import { useUnits } from '../context/UnitContext';
import { computeCryoThermalBudget, type CryoFuelKind } from '../utils/cryoThermal';
import { fmtArea, fmtTempC, fmtVol, convMassKg } from '../utils/units';

interface CryoThermalPanelProps {
  defaultTankVolM3: number;
}

export function CryoThermalPanel({ defaultTankVolM3 }: CryoThermalPanelProps) {
  const { units } = useUnits();
  const [fuelKind, setFuelKind] = useState<CryoFuelKind>('lng');
  const [tankVolM3, setTankVolM3] = useState(Math.max(10, Math.round(defaultTankVolM3 || 85)));
  const [mliMm, setMliMm] = useState(58);
  const [ambientC, setAmbientC] = useState(25);

  const res = useMemo(
    () =>
      computeCryoThermalBudget({
        fuelKind,
        tankVolumeM3: tankVolM3,
        mliThicknessMm: mliMm,
        ambientTempC: ambientC,
      }),
    [fuelKind, tankVolM3, mliMm, ambientC]
  );

  const massUnit = units === 'imperial' ? 'lb' : 'kg';

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <div className="text-xs font-semibold text-slate-900">Cryogenic Tank Boil-Off &amp; Thermal Budget</div>
          <div className="text-[11px] text-slate-500">
            Estimates heat leak, daily boil-off rate (BOR), lock-up hold time, and MLI insulation mass.
          </div>
        </div>
        <div className="inline-flex rounded-md border border-slate-200 bg-slate-50 p-0.5 text-[11px] font-medium">
          <button
            type="button"
            onClick={() => setFuelKind('lng')}
            className={`rounded px-2.5 py-1 ${
              fuelKind === 'lng' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            LNG (−162 °C)
          </button>
          <button
            type="button"
            onClick={() => setFuelKind('lh2')}
            className={`rounded px-2.5 py-1 ${
              fuelKind === 'lh2' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
            }`}
          >
            LH₂ (−253 °C)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-3 rounded-md border border-slate-200 bg-slate-50 p-3 text-xs">
        <label className="space-y-1">
          <div className="flex justify-between text-slate-600">
            <span>Tank Volume</span>
            <span className="font-mono text-slate-900">{fmtVol(tankVolM3, units, 0)}</span>
          </div>
          <input
            type="range"
            min={10}
            max={250}
            value={tankVolM3}
            onChange={(e) => setTankVolM3(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between text-slate-600">
            <span>MLI Thickness</span>
            <span className="font-mono text-slate-900">{mliMm} mm</span>
          </div>
          <input
            type="range"
            min={20}
            max={140}
            value={mliMm}
            onChange={(e) => setMliMm(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>
        <label className="space-y-1">
          <div className="flex justify-between text-slate-600">
            <span>Ambient Temp</span>
            <span className="font-mono text-slate-900">{fmtTempC(ambientC, units)}</span>
          </div>
          <input
            type="range"
            min={-55}
            max={48}
            value={ambientC}
            onChange={(e) => setAmbientC(Number(e.target.value))}
            className="w-full accent-blue-700"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 text-xs">
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">Boil-Off Rate (BOR)</div>
          <div className="font-mono text-base font-semibold text-slate-900 mt-0.5">
            {res.borPctPerDay.toFixed(2)}% / day
          </div>
          <div className="text-[10.5px] text-slate-500 mt-0.5">
            {convMassKg(res.boilOffKgPerDay, units).toFixed(1)} {massUnit}/day
          </div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">Hold Time to Vent</div>
          <div className="font-mono text-base font-semibold text-slate-900 mt-0.5">
            {res.holdTimeDaysToVent.toFixed(1)} days
          </div>
          <div className="text-[10.5px] text-slate-500 mt-0.5">At +3.5 bar pressure margin</div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">Heat Leak</div>
          <div className="font-mono text-base font-semibold text-slate-900 mt-0.5">
            {res.heatLeakW.toFixed(0)} W
          </div>
          <div className="text-[10.5px] text-slate-500 mt-0.5">Surface {fmtArea(res.surfaceAreaM2, units, 0)}</div>
        </div>
        <div className="rounded-md border border-slate-200 bg-white p-3">
          <div className="text-[11px] text-slate-500">Insulation Mass</div>
          <div className="font-mono text-base font-semibold text-slate-900 mt-0.5">
            {convMassKg(res.insulationMassKg, units).toFixed(0)} {massUnit}
          </div>
          <div className="text-[10.5px] text-slate-500 mt-0.5">
            Fuel {convMassKg(res.fuelMassKg, units).toFixed(0)} {massUnit}
          </div>
        </div>
      </div>

      <p className="text-[11px] text-slate-500">
        Conceptual thermal screening estimate assuming flight-grade MLI/foam composite around a cylindrical tank (L/D = 8, 90% fill). Replace with detailed finite-element thermal &amp; ullage modeling for certification.
      </p>
    </div>
  );
}
