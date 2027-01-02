import { useMemo, useState } from 'react';
import { Bookmark, Download, Redo2, RotateCcw, Save, Undo2, X } from 'lucide-react';
import type { ParsedVsp3Model } from '../types/vsp3';
import type { CertificationRulePack } from '../utils/certificationRules';
import { evaluateRulePack } from '../utils/certificationRules';
import { analyzeVsp3Model, type FlightCondition } from '../utils/vsp3Analyzer';
import {
  DEFAULT_WHAT_IF_PARAMS,
  isWhatIfModified,
  type WhatIfParams,
} from '../utils/vsp3Mutator';

interface WhatIfDrawerProps {
  open: boolean;
  onClose: () => void;
  baseModel: ParsedVsp3Model;
  workingModel: ParsedVsp3Model;
  params: WhatIfParams;
  onChangeParams: (next: WhatIfParams) => void;
  flightCondition: FlightCondition;
  rulePack: CertificationRulePack;
  onSaveVariant: () => void;
  onDownloadXml: () => void;
  canExportXml: boolean;
}

export function WhatIfDrawer({
  open,
  onClose,
  baseModel,
  workingModel,
  params,
  onChangeParams,
  flightCondition,
  rulePack,
  onSaveVariant,
  onDownloadXml,
  canExportXml,
}: WhatIfDrawerProps) {
  const modified = isWhatIfModified(params);
  const [past, setPast] = useState<WhatIfParams[]>([]);
  const [future, setFuture] = useState<WhatIfParams[]>([]);
  const [snapshots, setSnapshots] = useState<
    Array<{ id: string; label: string; params: WhatIfParams; dF: number; dSwet: number }>
  >([]);

  const hasWing = baseModel.geoms.some((g) => g.role === 'wing');
  const hasFuse = baseModel.geoms.some((g) => g.role === 'fuselage');
  const hasFairing = baseModel.geoms.some((g) => g.role === 'fairing' || g.role === 'cryo_tank');
  const hasPod = baseModel.geoms.some((g) => g.role === 'nacelle');

  const baseEval = useMemo(
    () => analyzeVsp3Model(baseModel, flightCondition),
    [baseModel, flightCondition]
  );
  const workEval = useMemo(
    () => analyzeVsp3Model(workingModel, flightCondition),
    [workingModel, flightCondition]
  );

  const gateEval = useMemo(
    () =>
      evaluateRulePack(rulePack, {
        spanM: workingModel.bbox.yLen,
        heightM: workingModel.bbox.zLen,
        lengthM: workingModel.bbox.xLen,
      }),
    [rulePack, workingModel]
  );

  if (!open) return null;

  const commitParams = (next: WhatIfParams) => {
    setPast((prev) => [...prev.slice(-24), params]);
    setFuture([]);
    onChangeParams(next);
  };

  const handleUndo = () => {
    if (past.length === 0) return;
    const prev = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [params, ...f.slice(0, 24)]);
    onChangeParams(prev);
  };

  const handleRedo = () => {
    if (future.length === 0) return;
    const next = future[0];
    setFuture((f) => f.slice(1));
    setPast((p) => [...p.slice(-24), params]);
    onChangeParams(next);
  };

  const update = <K extends keyof WhatIfParams>(key: K, val: WhatIfParams[K]) =>
    commitParams({ ...params, [key]: val });

  const dSwet = workEval.variant.comp_geom.totals.wet_area_m2 - baseEval.variant.comp_geom.totals.wet_area_m2;
  const dF = workEval.variant.parasite_drag.totals.f_m2 - baseEval.variant.parasite_drag.totals.f_m2;
  const dLod =
    workEval.peakLod && baseEval.peakLod ? workEval.peakLod.lod - baseEval.peakLod.lod : null;

  const fmtDelta = (val: number, dec = 2) => `${val >= 0 ? '+' : ''}${val.toFixed(dec)}`;

  return (
    <aside
      aria-label="What-If Geometry Studio"
      className="pointer-events-auto absolute right-4 top-4 bottom-24 z-30 flex w-80 max-w-[calc(100vw-2rem)] flex-col overflow-hidden rounded-xl border border-slate-200 bg-white shadow-xl"
    >
      <div className="flex items-center justify-between border-b border-slate-200 px-4 py-3">
        <div>
          <h2 className="text-xs font-semibold text-slate-900">What-If Geometry Studio</h2>
          <p className="text-[11px] text-slate-500">Live parametric preview &amp; .vsp3 export</p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close What-If drawer"
          className="rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
        >
          <X className="h-4 w-4" aria-hidden="true" />
        </button>
      </div>

      {/* Live Delta Readout */}
      <div className="grid grid-cols-3 gap-2 border-b border-slate-100 bg-slate-50/80 px-4 py-2.5 text-[11px]">
        <div>
          <div className="text-slate-400">Δ Swet</div>
          <div className="font-mono font-semibold tabular-nums text-slate-800">
            {fmtDelta(dSwet, 1)} m²
          </div>
        </div>
        <div>
          <div className="text-slate-400">Δ Drag f</div>
          <div
            className={`font-mono font-semibold tabular-nums ${
              dF < -0.005 ? 'text-emerald-700' : dF > 0.005 ? 'text-amber-700' : 'text-slate-800'
            }`}
          >
            {fmtDelta(dF, 3)}
          </div>
        </div>
        <div>
          <div className="text-slate-400">Δ Peak L/D</div>
          <div
            className={`font-mono font-semibold tabular-nums ${
              dLod !== null && dLod > 0.05
                ? 'text-emerald-700'
                : dLod !== null && dLod < -0.05
                  ? 'text-amber-700'
                  : 'text-slate-800'
            }`}
          >
            {dLod !== null ? fmtDelta(dLod, 2) : '—'}
          </div>
        </div>
      </div>

      <div className="flex items-center justify-between border-b border-slate-100 px-4 py-2 text-[11px]">
        <span className="text-slate-500">
          Span {workingModel.bbox.yLen.toFixed(2)} m · {rulePack.shortLabel}
        </span>
        <span className={`font-mono font-semibold ${gateEval.allPass ? 'text-emerald-700' : 'text-red-700'}`}>
          {gateEval.allPass ? 'PASS' : 'OVER'}
        </span>
      </div>

      {/* Sliders */}
      <div className="flex-1 overflow-y-auto px-4 py-3 space-y-4 text-xs">
        {hasWing && (
          <div className="space-y-3">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Main Wing
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-700">Span Scale</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {(params.wingSpanScale * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.8}
                max={1.2}
                step={0.01}
                value={params.wingSpanScale}
                onChange={(e) => update('wingSpanScale', Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-700">Sweep Delta</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {params.wingSweepDeltaDeg >= 0 ? '+' : ''}
                  {params.wingSweepDeltaDeg.toFixed(1)}°
                </span>
              </div>
              <input
                type="range"
                min={-12}
                max={12}
                step={0.5}
                value={params.wingSweepDeltaDeg}
                onChange={(e) => update('wingSweepDeltaDeg', Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-700">Thickness (t/c)</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {(params.wingThicknessScale * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.7}
                max={1.3}
                step={0.02}
                value={params.wingThicknessScale}
                onChange={(e) => update('wingThicknessScale', Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-700">Tip Chord / Taper</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {(params.wingTaperScale * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.75}
                max={1.25}
                step={0.02}
                value={params.wingTaperScale}
                onChange={(e) => update('wingTaperScale', Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
          </div>
        )}

        {hasFuse && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Fuselage
            </div>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-700">Length Scale</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {(params.fuselageLengthScale * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.15}
                step={0.01}
                value={params.fuselageLengthScale}
                onChange={(e) => update('fuselageLengthScale', Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
            <label className="block space-y-1">
              <div className="flex justify-between">
                <span className="text-slate-700">Diameter / Width</span>
                <span className="font-mono tabular-nums text-slate-900">
                  {(params.fuselageWidthScale * 100).toFixed(0)}%
                </span>
              </div>
              <input
                type="range"
                min={0.85}
                max={1.15}
                step={0.01}
                value={params.fuselageWidthScale}
                onChange={(e) => update('fuselageWidthScale', Number(e.target.value))}
                className="w-full accent-blue-600"
              />
            </label>
          </div>
        )}

        {(hasFairing || hasPod) && (
          <div className="space-y-3 pt-2 border-t border-slate-100">
            <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-400">
              Fairings &amp; Pods
            </div>
            {hasFairing && (
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-700">Fairing / Tank Size</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {(params.fairingScale * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.25}
                  step={0.02}
                  value={params.fairingScale}
                  onChange={(e) => update('fairingScale', Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            )}
            {hasPod && (
              <label className="block space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-700">Nacelle / Pod Length</span>
                  <span className="font-mono tabular-nums text-slate-900">
                    {(params.podScale * 100).toFixed(0)}%
                  </span>
                </div>
                <input
                  type="range"
                  min={0.75}
                  max={1.25}
                  step={0.02}
                  value={params.podScale}
                  onChange={(e) => update('podScale', Number(e.target.value))}
                  className="w-full accent-blue-600"
                />
              </label>
            )}
          </div>
        )}
      </div>

      {/* Pinned Snapshots */}
      {snapshots.length > 0 && (
        <div className="border-t border-slate-100 bg-white px-4 py-2 space-y-1.5 max-h-24 overflow-y-auto">
          <div className="text-[10.5px] font-medium text-slate-400">Pinned Checkpoints</div>
          <div className="flex flex-wrap gap-1.5">
            {snapshots.map((snap) => (
              <button
                key={snap.id}
                type="button"
                onClick={() => commitParams(snap.params)}
                className="inline-flex items-center gap-1 rounded border border-slate-200 bg-slate-50 px-2 py-0.5 text-[10.5px] font-mono text-slate-700 hover:border-blue-400 hover:bg-blue-50 hover:text-blue-800"
                title={`Restore ${snap.label} (Δf ${fmtDelta(snap.dF, 3)} m², ΔSwet ${fmtDelta(snap.dSwet, 1)} m²)`}
              >
                <span>{snap.label}</span>
                <span className={snap.dF <= 0 ? 'text-emerald-700' : 'text-amber-700'}>
                  {fmtDelta(snap.dF, 2)}
                </span>
              </button>
            ))}
          </div>
        </div>
      )}

      {/* Actions */}
      <div className="border-t border-slate-200 bg-slate-50 px-4 py-3 space-y-2">
        <div className="flex gap-1.5">
          <button
            type="button"
            disabled={past.length === 0}
            onClick={handleUndo}
            title="Undo"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
          >
            <Undo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            disabled={future.length === 0}
            onClick={handleRedo}
            title="Redo"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-slate-600 hover:bg-slate-100 disabled:opacity-35"
          >
            <Redo2 className="h-3.5 w-3.5" aria-hidden="true" />
          </button>
          <button
            type="button"
            onClick={() =>
              setSnapshots((prev) => [
                ...prev.slice(-5),
                {
                  id: `${Date.now()}`,
                  label: `v${prev.length + 1}`,
                  params: { ...params },
                  dF,
                  dSwet,
                },
              ])
            }
            title="Pin checkpoint snapshot"
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-[11px] font-medium text-slate-700 hover:bg-slate-100"
          >
            <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
            Pin
          </button>
          <button
            type="button"
            disabled={!modified}
            onClick={() => commitParams(DEFAULT_WHAT_IF_PARAMS)}
            className="inline-flex flex-1 items-center justify-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-100 disabled:opacity-40"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Reset
          </button>
        </div>
        <div className="flex gap-2">
          <button
            type="button"
            disabled={!modified || !canExportXml}
            onClick={onSaveVariant}
            className="inline-flex flex-1 items-center justify-center gap-1.5 rounded-lg bg-slate-900 px-2.5 py-1.5 text-xs font-medium text-white hover:bg-slate-800 disabled:opacity-40"
          >
            <Save className="h-3.5 w-3.5" aria-hidden="true" />
            Save Variant
          </button>
        </div>
        <button
          type="button"
          disabled={!canExportXml}
          onClick={onDownloadXml}
          className="inline-flex w-full items-center justify-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3 py-1.5 text-xs font-medium text-blue-700 hover:bg-blue-100 disabled:opacity-40"
        >
          <Download className="h-3.5 w-3.5" aria-hidden="true" />
          Download Modified .vsp3
        </button>
      </div>
    </aside>
  );
}
