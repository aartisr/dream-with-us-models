import { useCallback, useMemo, useRef, useState } from 'react';
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate, useSearch } from '@tanstack/react-router';
import {
  ChevronDown,
  ChevronUp,
  Eye,
  Grid3x3,
  Layers,
  RotateCcw,
  RotateCw,
  Upload,
  X,
} from 'lucide-react';
import { InfoExplainer } from '../components/InfoExplainer';
import { type CameraRequest, Vsp3ViewerCanvas } from '../components/Vsp3ViewerCanvas';
import { aeroBundleQueryOptions, vsp3ModelQueryOptions } from '../queries/aeroQueries';
import type { CameraPreset, DisplayMode, SelectedPartInfo } from '../three/vsp3Scene';
import type { ParsedVsp3Model } from '../types/vsp3';
import { formatMetric } from '../utils/aeroMath';
import { parseVsp3Xml } from '../utils/vsp3Parser';

/**
 * Dedicated full-viewport 3D OpenVSP (.vsp3) inspection route.
 * Keeps center viewport 100% unobstructed with a minimal top-left title and collapsible bottom dock.
 */
export function Vsp3ViewerPage() {
  const { data: bundle } = useSuspenseQuery(aeroBundleQueryOptions());
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    airframe?: string;
    variant?: 'lng' | 'clean';
  };

  const airframeEntries = useMemo(
    () =>
      Object.entries(bundle.airframes).map(([id, record]) => ({
        id,
        label: record.name,
      })),
    [bundle]
  );

  const selectedId =
    search.airframe && bundle.airframes[search.airframe]
      ? search.airframe
      : airframeEntries[0]?.id ?? '';
  const variantView: 'lng' | 'clean' = search.variant === 'clean' ? 'clean' : 'lng';

  const selectedAirframe = bundle.airframes[selectedId] ?? bundle.airframes[airframeEntries[0].id];
  const activeVariant = variantView === 'lng' ? selectedAirframe.lng : selectedAirframe.clean;

  const [customModel, setCustomModel] = useState<ParsedVsp3Model | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [displayMode, setDisplayMode] = useState<DisplayMode>('shaded');
  const [hardwareDetail, setHardwareDetail] = useState<boolean>(true);
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [selectedPart, setSelectedPart] = useState<SelectedPartInfo | null>(null);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest>({ preset: 'iso', seq: 0 });
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const vspQuery = useQuery(vsp3ModelQueryOptions(activeVariant.prefix));
  const activeModel = customModel ?? vspQuery.data ?? null;

  const updateRouteSearch = useCallback(
    (nextAirframe: string, nextVariant: 'lng' | 'clean') => {
      setCustomModel(null);
      setUploadError(null);
      setSelectedPart(null);
      void navigate({
        to: '/viewer',
        search: { airframe: nextAirframe, variant: nextVariant },
        replace: true,
      });
    },
    [navigate]
  );

  const triggerCamera = useCallback((preset: CameraPreset) => {
    setCameraRequest((prev) => ({ preset, seq: prev.seq + 1 }));
  }, []);

  const handleFileSelected = async (file: File | null) => {
    if (!file) return;
    setUploadError(null);
    try {
      const text = await file.text();
      const parsed = parseVsp3Xml(text, file.name);
      setCustomModel(parsed);
      setSelectedPart(null);
    } catch (err) {
      setUploadError(err instanceof Error ? err.message : 'Unable to parse .vsp3 XML file.');
    }
  };

  // Match clicked 3D Geom component name to CompGeom & ParasiteBuildUp data from aero_bundle.json
  const selectedPartMetrics = useMemo(() => {
    if (!selectedPart || customModel) return null;
    const compGeom = activeVariant.comp_geom.components.find(
      (c) => c.name === selectedPart.name
    );
    const parasite = activeVariant.parasite_drag.components.find(
      (c) => c.name === selectedPart.name
    );
    return { compGeom, parasite };
  }, [selectedPart, customModel, activeVariant]);

  const hasCryoTank = useMemo(
    () => activeModel?.geoms.some((g) => g.role === 'cryo_tank') ?? false,
    [activeModel]
  );

  return (
    <div
      className="relative flex w-full flex-col bg-[#eef2f7] lg:block lg:h-[calc(100dvh-4rem)] lg:min-h-[480px] lg:overflow-hidden"
      onDragOver={(e) => {
        e.preventDefault();
      }}
      onDrop={(e) => {
        e.preventDefault();
        const file = e.dataTransfer.files?.[0] ?? null;
        void handleFileSelected(file);
      }}
    >
      <div className="relative h-[min(52dvh,420px)] min-h-64 w-full shrink-0 lg:absolute lg:inset-0 lg:h-full">
        <Vsp3ViewerCanvas
          model={activeModel}
          displayMode={displayMode}
          hardwareDetail={hardwareDetail}
          explodeFactor={explodeFactor}
          showGrid={showGrid}
          autoRotate={autoRotate}
          cameraRequest={cameraRequest}
          onSelectPart={setSelectedPart}
        />

        {/* Top-Left Minimal Model Telemetry Readout (pointer-events-none, no card clutter) */}
        <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 max-w-md space-y-1 lg:left-6 lg:right-auto">
          <div className="break-all font-mono text-[11px] font-medium text-slate-600 sm:text-xs">
            {activeModel ? activeModel.fileName : `${activeVariant.prefix}.vsp3`}
          </div>
          <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
            {customModel ? customModel.vehicleName : selectedAirframe.name}
          </h1>
          {activeModel && (
            <div className="flex flex-wrap gap-x-1 font-mono text-[11px] tabular-nums text-slate-600 sm:text-xs">
              L {formatMetric(activeModel.bbox.xLen, 2)} m
              <span className="mx-1.5 text-slate-400">×</span>
              Span {formatMetric(activeModel.bbox.yLen, 2)} m
              <span className="mx-1.5 text-slate-400">×</span>
              H {formatMetric(activeModel.bbox.zLen, 2)} m
              <span className="mx-1.5 text-slate-400">·</span>
              {activeModel.geoms.length} Geoms
            </div>
          )}
        </div>

        {/* Loading / Error State Overlay (never a blank void) */}
        {!customModel && vspQuery.isPending && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#eef2f7]/80">
            <div className="rounded-lg border border-slate-200 bg-white px-5 py-3 text-xs font-medium text-slate-700 shadow-sm">
              Loading {activeVariant.prefix}.vsp3 geometry...
            </div>
          </div>
        )}

        {((!customModel && vspQuery.isError) || uploadError) && (
          <div className="absolute left-4 right-4 top-24 z-30 max-w-md space-y-2 rounded-lg border border-red-200 bg-white p-4 shadow-md lg:left-6 lg:right-auto lg:top-20">
            <div className="text-xs font-semibold text-red-700">Failed to load .vsp3 model</div>
            <p className="text-xs text-slate-600">
              {uploadError ??
                (vspQuery.error instanceof Error ? vspQuery.error.message : 'Unknown XML error')}
            </p>
            <div className="flex items-center gap-2">
              {!customModel && vspQuery.isError && (
                <button
                  type="button"
                  onClick={() => void vspQuery.refetch()}
                  className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
                >
                  Retry Fetch
                </button>
              )}
              {uploadError && (
                <button
                  type="button"
                  onClick={() => setUploadError(null)}
                  className="rounded-md border border-slate-200 px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50"
                >
                  Dismiss
                </button>
              )}
            </div>
          </div>
        )}

      </div>

      {/* Controls flow below the viewport on phones and overlay it on larger screens. */}
      <div className="relative z-20 flex flex-col items-center gap-2 px-3 py-3 lg:pointer-events-none lg:absolute lg:inset-x-0 lg:bottom-4 lg:px-4 lg:py-0">
        {selectedPart && (
          <div className="pointer-events-auto flex w-full max-w-5xl flex-wrap items-center gap-3 rounded-lg border border-slate-200 bg-white px-3 py-2 text-xs shadow-md sm:gap-4 sm:px-4">
            <div className="flex items-center gap-2">
              <span className="break-all font-mono font-semibold text-slate-900">{selectedPart.name}</span>
              <span className="text-slate-400">·</span>
              <span className="text-slate-600">
                {selectedPart.typeName}
                {selectedPart.symPlanarXZ ? ' (XZ Symmetric)' : ''}
              </span>
            </div>

            <div className="font-mono tabular-nums text-slate-600">
              {formatMetric(selectedPart.bbox.xLen, 2)} × {formatMetric(selectedPart.bbox.yLen, 2)} ×{' '}
              {formatMetric(selectedPart.bbox.zLen, 2)} m
            </div>

            {selectedPartMetrics?.compGeom && (
              <div className="flex items-center gap-2 font-mono tabular-nums text-blue-700">
                <InfoExplainer
                  metricId="compgeom_wet_area"
                  label={`Swet ${formatMetric(selectedPartMetrics.compGeom.wet_area_m2, 1)} m²`}
                  airframeId={selectedId}
                  compact
                />
                <span className="text-slate-300">|</span>
                <InfoExplainer
                  metricId="compgeom_wet_vol"
                  label={`Vol ${formatMetric(selectedPartMetrics.compGeom.wet_vol_m3, 1)} m³`}
                  airframeId={selectedId}
                  compact
                />
              </div>
            )}

            {selectedPartMetrics?.parasite && (
              <div className="flex items-center gap-1 font-mono tabular-nums text-slate-700">
                <InfoExplainer
                  metricId="cd0_form"
                  label={`CD0 ${selectedPartMetrics.parasite.cd0.toFixed(5)} (${selectedPartMetrics.parasite.pct_total.toFixed(1)}%)`}
                  airframeId={selectedId}
                  align="right"
                  compact
                />
              </div>
            )}

            <button
              type="button"
              onClick={() => setSelectedPart(null)}
              aria-label="Clear selected component"
              className="ml-1 rounded p-0.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" />
            </button>
          </div>
        )}

        <div className="pointer-events-auto w-full max-w-5xl rounded-lg border border-slate-200 bg-white shadow-lg">
          {/* Dock Header / Collapse Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              {/* Airframe selector */}
              <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-0.5">
                {airframeEntries.map((item) => {
                  const active = !customModel && item.id === selectedId;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => updateRouteSearch(item.id, variantView)}
                      className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        active
                          ? 'bg-slate-900 text-white'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </div>

              {/* Clean vs LNG Variant */}
              <div className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => updateRouteSearch(selectedId, 'lng')}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    !customModel && variantView === 'lng'
                      ? 'bg-blue-600 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  PCSSII-LNG
                </button>
                <button
                  type="button"
                  onClick={() => updateRouteSearch(selectedId, 'clean')}
                  className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    !customModel && variantView === 'clean'
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  Clean
                </button>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <input
                ref={fileInputRef}
                type="file"
                accept=".vsp3,.xml"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0] ?? null;
                  void handleFileSelected(file);
                  e.target.value = '';
                }}
              />
              <InfoExplainer
                metricId="vsp3_cad"
                label="What am I seeing?"
                airframeId={selectedId}
                align="right"
                compact
                className="text-xs font-medium text-slate-600 whitespace-nowrap shrink-0 mr-1"
              />
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Load .vsp3
              </button>

              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                aria-expanded={!dockCollapsed}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
              >
                {dockCollapsed ? (
                  <>
                    <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
                    Controls
                  </>
                ) : (
                  <>
                    <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
                    Hide
                  </>
                )}
              </button>
            </div>
          </div>

          {!dockCollapsed && (
            <div className="flex flex-wrap items-center justify-between gap-4 border-t border-slate-100 px-3 py-2.5">
              {/* Camera Views */}
              <div className="flex flex-wrap items-center gap-1.5">
                <span className="text-[11px] font-medium text-slate-500 mr-1">View</span>
                {(
                  [
                    ['iso', 'Iso'],
                    ['top', 'Top'],
                    ['side', 'Side'],
                    ['front', 'Nose'],
                  ] as const
                ).map(([preset, label]) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => triggerCamera(preset)}
                    className="rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    {label}
                  </button>
                ))}
                {hasCryoTank && (
                  <button
                    type="button"
                    onClick={() => {
                      if (displayMode === 'shaded') setDisplayMode('cutaway');
                      triggerCamera('cryo');
                    }}
                    className="rounded border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 transition-colors whitespace-nowrap shrink-0"
                  >
                    Cryo Tank
                  </button>
                )}
              </div>

              {/* Display Mode */}
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-wrap items-center gap-1 rounded-md bg-slate-100 p-0.5">
                  {(
                    [
                      ['shaded', 'Shaded', Eye],
                      ['cutaway', 'Cutaway', Layers],
                      ['wireframe', 'Wireframe', Grid3x3],
                    ] as const
                  ).map(([modeKey, label, Icon]) => (
                    <button
                      key={modeKey}
                      type="button"
                      onClick={() => setDisplayMode(modeKey)}
                      className={`inline-flex items-center gap-1.5 rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                        displayMode === modeKey
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      <Icon className="h-3 w-3" aria-hidden="true" />
                      {label}
                    </button>
                  ))}
                </div>

                {/* Hardware Detail vs Raw CAD Pods */}
                <div
                  className="flex items-center gap-1 rounded-md bg-slate-100 p-0.5"
                  role="group"
                  aria-label="Geometry detail"
                >
                  <button
                    type="button"
                    onClick={() => {
                      setHardwareDetail(true);
                      if (displayMode === 'wireframe') setDisplayMode('shaded');
                    }}
                    title="Overlay open-inlet turbofans, pylons, cockpit glass, and cryo tank internals onto exact .vsp3 geometry"
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      hardwareDetail && displayMode !== 'wireframe'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Hardware
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setHardwareDetail(false);
                      if (displayMode === 'wireframe') setDisplayMode('shaded');
                    }}
                    title="Render strictly unmodified OpenVSP .vsp3 Sears-Haack pods and bare fuselage surfaces"
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                      !hardwareDetail && displayMode !== 'wireframe'
                        ? 'bg-white text-slate-900 shadow-xs'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Raw CAD
                  </button>
                </div>
              </div>

              {/* Explode + Utilities */}
              <div className="flex flex-wrap items-center gap-3">
                <label className="flex items-center gap-2 text-xs text-slate-600">
                  <span className="font-medium whitespace-nowrap">Explode</span>
                  <input
                    type="range"
                    min={0}
                    max={1}
                    step={0.01}
                    value={explodeFactor}
                    onChange={(e) => setExplodeFactor(Number(e.target.value))}
                    className="h-1.5 w-24 cursor-pointer accent-blue-600"
                  />
                  <span className="w-8 text-right font-mono text-[11px] tabular-nums text-slate-700">
                    {Math.round(explodeFactor * 100)}%
                  </span>
                </label>

                <button
                  type="button"
                  onClick={() => setShowGrid((g) => !g)}
                  className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    showGrid
                      ? 'border-slate-300 bg-slate-100 text-slate-900'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  Grid
                </button>

                <button
                  type="button"
                  onClick={() => setAutoRotate((r) => !r)}
                  className={`inline-flex items-center gap-1 rounded border px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    autoRotate
                      ? 'border-blue-300 bg-blue-50 text-blue-700'
                      : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                  }`}
                >
                  <RotateCw className="h-3 w-3" aria-hidden="true" />
                  Orbit
                </button>

                <button
                  type="button"
                  onClick={() => {
                    setExplodeFactor(0);
                    setDisplayMode('shaded');
                    setHardwareDetail(true);
                    setAutoRotate(false);
                    setSelectedPart(null);
                    triggerCamera('iso');
                  }}
                  title="Reset view and assembly"
                  className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
                >
                  <RotateCcw className="h-3 w-3" aria-hidden="true" />
                  Reset
                </button>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
