import { useCallback, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import {
  Camera,
  ChevronDown,
  ChevronUp,
  Eye,
  Grid3x3,
  Layers,
  LineChart,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Upload,
  X,
} from 'lucide-react';
import {
  type CameraRequest,
  Vsp3ViewerCanvas,
  type Vsp3ViewerCanvasHandle,
} from '../components/Vsp3ViewerCanvas';
import { WhatIfDrawer } from '../components/WhatIfDrawer';
import { useModelLibrary } from '../context/ModelLibraryContext';
import { useUnits } from '../context/UnitContext';
import { vsp3ModelQueryOptions } from '../queries/aeroQueries';
import type {
  CameraPreset,
  ColorMode,
  CompareAlign,
  CompareMode,
  DisplayMode,
  PartColorMetric,
  SelectedPartInfo,
} from '../three/vsp3Scene';
import { formatMetric } from '../utils/aeroMath';
import { CERTIFICATION_RULE_PACKS, evaluateRulePack } from '../utils/certificationRules';
import { computeSpanwiseLiftDistribution } from '../utils/spanwiseAero';
import { fmtLength } from '../utils/units';
import {
  applyWhatIfToModel,
  DEFAULT_WHAT_IF_PARAMS,
  downloadVsp3Xml,
  isWhatIfModified,
  mutateVsp3Xml,
  type WhatIfParams,
} from '../utils/vsp3Mutator';

/**
 * Full-viewport 3D OpenVSP (.vsp3) inspection route with Ghost Diff overlay,
 * Airport Gate / Certification cage, real per-part metrics, and PNG snapshot capture.
 */
export function Vsp3ViewerPage() {
  const {
    bundle,
    uploadedModels,
    allModelOptions,
    rulePackId,
    setRulePackId,
    customGateDims,
    setCustomGateDims,
    activeRulePack,
    setLastViewerSnapshotUrl,
    flightCondition,
    openUpload,
    getAnalyzedUpload,
    resolveActiveId,
    saveVariantFromXml,
  } = useModelLibrary();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    airframe?: string;
    variant?: 'lng' | 'clean';
  };

  const selectedId = resolveActiveId(search.airframe);
  const builtin = bundle.airframes[selectedId];
  const uploaded = uploadedModels.find((u) => u.id === selectedId);
  const uploadedAnalysis = uploaded ? getAnalyzedUpload(uploaded.id) : undefined;
  const isUploaded = Boolean(uploaded && uploadedAnalysis);
  const variantView: 'lng' | 'clean' = search.variant === 'clean' ? 'clean' : 'lng';

  const { units } = useUnits();
  const [displayMode, setDisplayMode] = useState<DisplayMode>('shaded');
  const [colorMode, setColorMode] = useState<ColorMode>('role');
  const [hardwareDetail, setHardwareDetail] = useState<boolean>(true);
  const [explodeFactor, setExplodeFactor] = useState<number>(0);
  const [showGrid, setShowGrid] = useState<boolean>(true);
  const [showGate, setShowGate] = useState<boolean>(false);
  const [autoRotate, setAutoRotate] = useState<boolean>(false);
  const [dockCollapsed, setDockCollapsed] = useState<boolean>(false);
  const [selectedPart, setSelectedPart] = useState<SelectedPartInfo | null>(null);
  const [cameraRequest, setCameraRequest] = useState<CameraRequest>({ preset: 'iso', seq: 0 });
  const [compareTarget, setCompareTarget] = useState<string>('');
  const [compareAlign, setCompareAlign] = useState<CompareAlign>('nose');
  const [compareMode, setCompareMode] = useState<CompareMode>('ghost');
  const [clipFraction, setClipFraction] = useState<number>(0.5);
  const [whatIfOpen, setWhatIfOpen] = useState<boolean>(false);
  const [whatIfParams, setWhatIfParams] = useState<WhatIfParams>(DEFAULT_WHAT_IF_PARAMS);
  const canvasRef = useRef<Vsp3ViewerCanvasHandle | null>(null);

  const builtinPrefix =
    !isUploaded && builtin ? (variantView === 'lng' ? builtin.lng.prefix : builtin.clean.prefix) : '';
  const vspQuery = useQuery(vsp3ModelQueryOptions(builtinPrefix));
  const rawXmlQuery = useQuery({
    queryKey: ['vsp3-raw-xml', builtinPrefix],
    enabled: Boolean(whatIfOpen && !isUploaded && builtinPrefix),
    queryFn: async ({ signal }) => {
      const fileName = builtinPrefix.endsWith('.vsp3') ? builtinPrefix : `${builtinPrefix}.vsp3`;
      const res = await fetch(`/models/${encodeURIComponent(fileName)}`, { signal });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      return res.text();
    },
    staleTime: Infinity,
  });

  const baseModel = isUploaded ? uploaded!.parsed : vspQuery.data ?? null;
  const activeModel = useMemo(
    () => (baseModel && whatIfOpen ? applyWhatIfToModel(baseModel, whatIfParams) : baseModel),
    [baseModel, whatIfOpen, whatIfParams]
  );
  const sourceRawXml = isUploaded ? uploaded!.rawXml : rawXmlQuery.data ?? null;

  // Resolve compare Ghost Diff model (supports paired sibling "sibling" or any library model)
  const compareBuiltinPrefix = useMemo(() => {
    if (!compareTarget) return '';
    if (compareTarget === 'sibling' && !isUploaded && builtin) {
      return variantView === 'lng' ? builtin.clean.prefix : builtin.lng.prefix;
    }
    const cb = bundle.airframes[compareTarget];
    if (cb) return cb.clean.prefix;
    return '';
  }, [compareTarget, isUploaded, builtin, variantView, bundle]);

  const compareBuiltinQuery = useQuery(vsp3ModelQueryOptions(compareBuiltinPrefix));
  const compareUploadedModel = uploadedModels.find((u) => u.id === compareTarget)?.parsed ?? null;
  const compareModel = compareTarget
    ? compareUploadedModel ?? compareBuiltinQuery.data ?? null
    : null;

  const activeVariantData = isUploaded
    ? uploadedAnalysis!.variant
    : variantView === 'lng'
      ? builtin.lng
      : builtin.clean;

  const gateEval = useMemo(
    () =>
      activeModel
        ? evaluateRulePack(activeRulePack, {
            spanM: activeModel.bbox.yLen,
            heightM: activeModel.bbox.zLen,
            lengthM: activeModel.bbox.xLen,
          })
        : null,
    [activeModel, activeRulePack]
  );

  const switchModel = useCallback(
    (nextId: string, nextVariant?: 'lng' | 'clean') => {
      setSelectedPart(null);
      setCompareTarget('');
      setWhatIfParams(DEFAULT_WHAT_IF_PARAMS);
      const targetIsBuiltin = Boolean(bundle.airframes[nextId]);
      void navigate({
        to: '/viewer',
        search: {
          airframe: nextId,
          variant: targetIsBuiltin ? nextVariant ?? variantView : undefined,
        },
        replace: true,
      });
    },
    [bundle.airframes, navigate, variantView]
  );

  const triggerCamera = useCallback((preset: CameraPreset) => {
    setCameraRequest((prev) => ({ preset, seq: prev.seq + 1 }));
  }, []);

  const handleSnapshot = useCallback(() => {
    const dataUrl = canvasRef.current?.capturePng();
    if (!dataUrl) return;
    setLastViewerSnapshotUrl(dataUrl);
    const slug = (activeModel?.fileName ?? 'openvsp').replace(/\.vsp3$/i, '');
    const a = document.createElement('a');
    a.href = dataUrl;
    a.download = `${slug}_3d.png`;
    a.click();
  }, [activeModel, setLastViewerSnapshotUrl]);

  const handleSaveWhatIfVariant = useCallback(() => {
    if (!sourceRawXml || !baseModel || !isWhatIfModified(whatIfParams)) return;
    const mutatedXml = mutateVsp3Xml(sourceRawXml, whatIfParams);
    const baseName = isUploaded ? uploaded!.name : `${builtin.name} (${variantView.toUpperCase()})`;
    const variantName = `${baseName} Mod`;
    const variantFile = `${(baseModel.fileName || 'model').replace(/\.vsp3$/i, '')}_mod.vsp3`;
    const newId = saveVariantFromXml(variantName, variantFile, mutatedXml);
    setWhatIfParams(DEFAULT_WHAT_IF_PARAMS);
    setWhatIfOpen(false);
    void navigate({ to: '/viewer', search: { airframe: newId }, replace: true });
  }, [sourceRawXml, baseModel, whatIfParams, isUploaded, uploaded, builtin, variantView, saveVariantFromXml, navigate]);

  const handleDownloadWhatIfXml = useCallback(() => {
    if (!sourceRawXml || !baseModel) return;
    const mutatedXml = mutateVsp3Xml(sourceRawXml, whatIfParams);
    const baseSlug = (baseModel.fileName || 'model').replace(/\.vsp3$/i, '');
    downloadVsp3Xml(mutatedXml, isWhatIfModified(whatIfParams) ? `${baseSlug}_modified.vsp3` : `${baseSlug}.vsp3`);
  }, [sourceRawXml, baseModel, whatIfParams]);

  const selectedPartMetrics = useMemo(() => {
    if (!selectedPart) return null;
    const compGeom = activeVariantData.comp_geom.components.find((c) => c.name === selectedPart.name);
    const parasite = activeVariantData.parasite_drag.components.find((c) => c.name === selectedPart.name);
    return { compGeom, parasite };
  }, [selectedPart, activeVariantData]);

  const partColorMetrics = useMemo<Record<string, PartColorMetric>>(() => {
    const map: Record<string, PartColorMetric> = {};
    for (const c of activeVariantData.parasite_drag.components) {
      const prev = map[c.name];
      if (prev) {
        map[c.name] = {
          dragSharePct: prev.dragSharePct + c.pct_total,
          formFactor: Math.max(prev.formFactor, c.ff),
        };
      } else {
        map[c.name] = { dragSharePct: c.pct_total, formFactor: c.ff };
      }
    }
    return map;
  }, [activeVariantData]);

  const spanwiseSamples = useMemo(() => {
    if (!activeModel || colorMode !== 'spanwise_cl') return [];
    const mach = isUploaded ? flightCondition.mach : 0.8;
    const res = computeSpanwiseLiftDistribution(activeModel, 2.0, mach);
    return res ? res.stations.map((s) => ({ eta: s.eta, clLocal: s.clLocal })) : [];
  }, [activeModel, colorMode, isUploaded, flightCondition.mach]);

  const hasCryoTank = useMemo(
    () => activeModel?.geoms.some((g) => g.role === 'cryo_tank') ?? false,
    [activeModel]
  );

  const displayName = isUploaded ? uploaded!.name : builtin.name;
  const displayFile = activeModel ? activeModel.fileName : `${builtinPrefix}.vsp3`;

  const compareDeltaLabel = useMemo(() => {
    if (!activeModel || !compareModel) return null;
    const dSpan = activeModel.bbox.yLen - compareModel.bbox.yLen;
    const dLen = activeModel.bbox.xLen - compareModel.bbox.xLen;
    const dH = activeModel.bbox.zLen - compareModel.bbox.zLen;
    const fmt = (n: number) => `${n >= 0 ? '+' : ''}${n.toFixed(2)}`;
    return `ΔL ${fmt(dLen)} m · ΔSpan ${fmt(dSpan)} m · ΔH ${fmt(dH)} m vs ghost`;
  }, [activeModel, compareModel]);

  return (
    <div className="relative flex w-full flex-col bg-[#eef2f7] lg:block lg:h-[calc(100dvh-3.5rem)] lg:min-h-[480px] lg:overflow-hidden">
      <div className="relative h-[min(56dvh,460px)] min-h-64 w-full shrink-0 lg:absolute lg:inset-0 lg:h-full">
        <Vsp3ViewerCanvas
          ref={canvasRef}
          model={activeModel}
          compareModel={compareModel}
          compareAlign={compareAlign}
          compareMode={compareMode}
          clipFraction={clipFraction}
          gateRulePack={showGate ? activeRulePack : null}
          displayMode={displayMode}
          colorMode={colorMode}
          partColorMetrics={partColorMetrics}
          spanwiseSamples={spanwiseSamples}
          hardwareDetail={hardwareDetail}
          explodeFactor={explodeFactor}
          showGrid={showGrid}
          autoRotate={autoRotate}
          cameraRequest={cameraRequest}
          onSelectPart={setSelectedPart}
        />

        {/* Minimal Top-Left Readout (zero backdrop blur over WebGL) */}
        <div className="pointer-events-none absolute left-4 right-4 top-4 z-10 max-w-lg space-y-0.5 lg:left-6 lg:right-auto">
          <div className="truncate font-mono text-[11px] font-medium text-slate-600">
            {displayFile}
            {isUploaded ? ' · uploaded' : ''}
          </div>
          <h1 className="text-base font-semibold tracking-tight text-slate-900 sm:text-lg">
            {displayName}
          </h1>
          {activeModel && (
            <div className="flex flex-wrap gap-x-1 font-mono text-[11px] tabular-nums text-slate-600">
              L {fmtLength(activeModel.bbox.xLen, units, 2)}
              <span className="mx-1 text-slate-400">×</span>
              Span {fmtLength(activeModel.bbox.yLen, units, 2)}
              <span className="mx-1 text-slate-400">×</span>
              H {fmtLength(activeModel.bbox.zLen, units, 2)}
              <span className="mx-1 text-slate-400">·</span>
              {activeModel.geoms.length} geoms
            </div>
          )}
          {showGate && gateEval && (
            <div
              className={`font-mono text-[11px] font-medium ${
                gateEval.allPass ? 'text-emerald-700' : 'text-red-700'
              }`}
            >
              {activeRulePack.label}: {gateEval.allPass ? 'PASS' : 'EXCEEDS LIMIT'}
            </div>
          )}
          {compareDeltaLabel && (
            <div className="font-mono text-[11px] font-medium text-blue-700">
              {compareDeltaLabel}
            </div>
          )}
        </div>

        {!isUploaded && vspQuery.isPending && (
          <div className="pointer-events-none absolute inset-0 z-20 flex items-center justify-center bg-[#eef2f7]/80">
            <div className="rounded-lg border border-slate-200 bg-white px-5 py-3 text-xs font-medium text-slate-700 shadow-sm">
              Loading {builtinPrefix}.vsp3...
            </div>
          </div>
        )}

        {!isUploaded && vspQuery.isError && (
          <div className="absolute left-4 right-4 top-24 z-30 max-w-md space-y-2 rounded-lg border border-red-200 bg-white p-4 shadow-md lg:left-6">
            <div className="text-xs font-semibold text-red-700">Failed to load .vsp3 model</div>
            <p className="text-xs text-slate-600">
              {vspQuery.error instanceof Error ? vspQuery.error.message : 'Unable to fetch model file.'}
            </p>
            <button
              type="button"
              onClick={() => void vspQuery.refetch()}
              className="rounded-md bg-slate-900 px-3 py-1.5 text-xs font-medium text-white hover:bg-slate-800"
            >
              Retry
            </button>
          </div>
        )}

        {baseModel && activeModel && (
          <WhatIfDrawer
            open={whatIfOpen}
            onClose={() => setWhatIfOpen(false)}
            baseModel={baseModel}
            workingModel={activeModel}
            params={whatIfParams}
            onChangeParams={setWhatIfParams}
            flightCondition={flightCondition}
            rulePack={activeRulePack}
            onSaveVariant={handleSaveWhatIfVariant}
            onDownloadXml={handleDownloadWhatIfXml}
            canExportXml={Boolean(sourceRawXml)}
          />
        )}
      </div>

      {/* Bottom Dock */}
      <div className="relative z-20 flex flex-col items-center gap-2 px-3 py-3 lg:pointer-events-none lg:absolute lg:inset-x-0 lg:bottom-4 lg:px-4 lg:py-0">
        {selectedPart && (
          <div className="pointer-events-auto flex w-full max-w-5xl flex-wrap items-center gap-3 rounded-xl border border-slate-200 bg-white px-4 py-2.5 text-xs shadow-md">
            <div className="flex items-center gap-2">
              <span className="font-mono font-semibold text-slate-900 break-all">{selectedPart.name}</span>
              <span className="text-slate-300">·</span>
              <span className="text-slate-600">
                {selectedPart.typeName}
                {selectedPart.symPlanarXZ ? ' (XZ sym)' : ''}
              </span>
            </div>

            <div className="font-mono tabular-nums text-slate-600">
              {formatMetric(selectedPart.bbox.xLen, 2)} × {formatMetric(selectedPart.bbox.yLen, 2)} ×{' '}
              {formatMetric(selectedPart.bbox.zLen, 2)} m
            </div>

            {selectedPartMetrics?.compGeom && (
              <div className="flex items-center gap-2 font-mono tabular-nums text-blue-700">
                <span>Swet {formatMetric(selectedPartMetrics.compGeom.wet_area_m2, 1)} m²</span>
                <span className="text-slate-300">|</span>
                <span>Vol {formatMetric(selectedPartMetrics.compGeom.wet_vol_m3, 1)} m³</span>
              </div>
            )}

            {selectedPartMetrics?.parasite && (
              <div className="font-mono tabular-nums text-slate-700">
                CD0 {selectedPartMetrics.parasite.cd0.toFixed(5)} ({selectedPartMetrics.parasite.pct_total.toFixed(1)}%)
              </div>
            )}

            {isUploaded && <span className="text-[11px] text-slate-400">estimated</span>}

            <button
              type="button"
              onClick={() => setSelectedPart(null)}
              aria-label="Clear selected component"
              className="ml-auto rounded p-1 text-slate-400 hover:bg-slate-100 hover:text-slate-700"
            >
              <X className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </div>
        )}

        <div className="pointer-events-auto w-full max-w-5xl rounded-xl border border-slate-200 bg-white shadow-lg">
          <div className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
            <div className="flex min-w-0 flex-wrap items-center gap-2">
              <select
                aria-label="Select model"
                value={selectedId}
                onChange={(e) => switchModel(e.target.value)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1.5 text-xs font-medium text-slate-900 max-w-[200px]"
              >
                {allModelOptions.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.label}
                    {item.origin === 'uploaded' ? ' (.vsp3)' : ''}
                  </option>
                ))}
              </select>

              {!isUploaded && (
                <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => switchModel(selectedId, 'lng')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      variantView === 'lng' ? 'bg-blue-600 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    LNG
                  </button>
                  <button
                    type="button"
                    onClick={() => switchModel(selectedId, 'clean')}
                    className={`rounded px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      variantView === 'clean' ? 'bg-slate-900 text-white' : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    Clean
                  </button>
                </div>
              )}

              <Link
                to="/"
                search={{ airframe: selectedId }}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <LineChart className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
                Analyze
              </Link>
            </div>

            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setWhatIfOpen((v) => !v)}
                className={`inline-flex items-center gap-1 rounded-md border px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                  whatIfOpen
                    ? 'border-blue-300 bg-blue-50 text-blue-700'
                    : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                }`}
              >
                <SlidersHorizontal className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">What-If</span>
              </button>
              <button
                type="button"
                onClick={handleSnapshot}
                title="Download 3D PNG snapshot"
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Camera className="h-3.5 w-3.5" aria-hidden="true" />
                <span className="hidden sm:inline">PNG</span>
              </button>

              <button
                type="button"
                onClick={openUpload}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
              >
                <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                Upload
              </button>

              <button
                type="button"
                onClick={() => setDockCollapsed((c) => !c)}
                aria-expanded={!dockCollapsed}
                className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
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
            <div className="space-y-2 border-t border-slate-100 px-3 py-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex flex-wrap items-center gap-1">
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
                      className="rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-100 transition-colors"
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
                      className="rounded border border-emerald-200 bg-emerald-50 px-2 py-1 text-xs font-medium text-emerald-700 hover:bg-emerald-100 transition-colors"
                    >
                      Cryo
                    </button>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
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
                        className={`inline-flex items-center gap-1 rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                          displayMode === modeKey ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                        }`}
                      >
                        <Icon className="h-3 w-3" aria-hidden="true" />
                        {label}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
                    <button
                      type="button"
                      onClick={() => {
                        setHardwareDetail(true);
                        if (displayMode === 'wireframe') setDisplayMode('shaded');
                      }}
                      className={`rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        hardwareDetail && displayMode !== 'wireframe' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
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
                      className={`rounded px-2 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        !hardwareDetail && displayMode !== 'wireframe' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                      }`}
                    >
                      Raw CAD
                    </button>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-xs text-slate-600">
                    <span className="font-medium">Explode</span>
                    <input
                      type="range"
                      min={0}
                      max={1}
                      step={0.01}
                      value={explodeFactor}
                      onChange={(e) => setExplodeFactor(Number(e.target.value))}
                      className="h-1.5 w-16 cursor-pointer accent-blue-600"
                    />
                  </label>
                  <button
                    type="button"
                    onClick={() => setShowGrid((g) => !g)}
                    className={`rounded border px-2 py-1 text-xs font-medium transition-colors ${
                      showGrid ? 'border-slate-300 bg-slate-100 text-slate-900' : 'border-slate-200 bg-white text-slate-600'
                    }`}
                  >
                    Grid
                  </button>
                  <button
                    type="button"
                    onClick={() => setAutoRotate((r) => !r)}
                    className={`inline-flex items-center gap-1 rounded border px-2 py-1 text-xs font-medium transition-colors ${
                      autoRotate ? 'border-blue-300 bg-blue-50 text-blue-700' : 'border-slate-200 bg-white text-slate-600'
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
                      setCompareTarget('');
                      setShowGate(false);
                      triggerCamera('iso');
                    }}
                    aria-label="Reset view"
                    className="inline-flex items-center gap-1 rounded border border-slate-200 bg-white px-2 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
                  >
                    <RotateCcw className="h-3 w-3" aria-hidden="true" />
                    Reset
                  </button>
                </div>
              </div>

              {/* Physics Heatmap Surface Coloring Row */}
              <div className="flex flex-wrap items-center justify-between gap-2 border-t border-slate-100 pt-2 text-[11px]">
                <div className="flex flex-wrap items-center gap-1.5">
                  <span className="font-medium text-slate-500">Color:</span>
                  {(
                    [
                      ['role', 'Material'],
                      ['drag_share', 'Drag Share %'],
                      ['form_factor', 'Form Factor'],
                      ['spanwise_cl', 'Wing Cl(y)'],
                    ] as const
                  ).map(([ck, label]) => (
                    <button
                      key={ck}
                      type="button"
                      onClick={() => {
                        setColorMode(ck);
                        if (ck !== 'role' && displayMode === 'wireframe') setDisplayMode('shaded');
                      }}
                      className={`rounded border px-2 py-0.5 font-medium transition-colors ${
                        colorMode === ck
                          ? 'border-blue-600 bg-blue-50 text-blue-800'
                          : 'border-slate-200 bg-white text-slate-600 hover:bg-slate-50'
                      }`}
                    >
                      {label}
                    </button>
                  ))}
                </div>
                {colorMode !== 'role' && (
                  <div className="flex items-center gap-1.5 font-mono text-[10px] text-slate-500">
                    <span>Low</span>
                    <span
                      className="h-2 w-20 rounded-full"
                      style={{
                        background:
                          'linear-gradient(90deg, #2563eb 0%, #0d9488 35%, #f59e0b 70%, #dc2626 100%)',
                      }}
                    />
                    <span>High</span>
                  </div>
                )}
              </div>

              {/* Phase 2 Spatial Overlays Row: Airport Gate Cage + Ghost Diff */}
              <div className="flex flex-wrap items-center justify-between gap-2.5 border-t border-slate-100 pt-2 text-xs">
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => setShowGate((g) => !g)}
                    className={`rounded border px-2.5 py-1 text-xs font-medium transition-colors ${
                      showGate
                        ? gateEval?.allPass
                          ? 'border-emerald-300 bg-emerald-50 text-emerald-700'
                          : 'border-red-300 bg-red-50 text-red-700'
                        : 'border-slate-200 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    Gate Cage: {showGate ? activeRulePack.shortLabel : 'Off'}
                  </button>
                  <select
                    aria-label="Certification rule pack"
                    value={rulePackId}
                    onChange={(e) => {
                      setRulePackId(e.target.value);
                      if (!showGate) setShowGate(true);
                    }}
                    className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-700"
                  >
                    {CERTIFICATION_RULE_PACKS.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.label} {p.id === 'custom' ? '' : `(≤ ${p.maxSpanM} m)`}
                      </option>
                    ))}
                  </select>
                  {rulePackId === 'custom' && (
                    <div className="flex items-center gap-1 font-mono text-[11px] text-slate-600">
                      <input
                        type="number"
                        aria-label="Custom max span meters"
                        min={1}
                        step={1}
                        value={customGateDims.maxSpanM}
                        onChange={(e) =>
                          setCustomGateDims({ ...customGateDims, maxSpanM: Number(e.target.value) || 10 })
                        }
                        className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-center"
                        title="Max wingspan (m)"
                      />
                      <span>×</span>
                      <input
                        type="number"
                        aria-label="Custom max length meters"
                        min={1}
                        step={1}
                        value={customGateDims.maxLengthM ?? 65}
                        onChange={(e) =>
                          setCustomGateDims({ ...customGateDims, maxLengthM: Number(e.target.value) || 10 })
                        }
                        className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-center"
                        title="Max length (m)"
                      />
                      <span>×</span>
                      <input
                        type="number"
                        aria-label="Custom max height meters"
                        min={1}
                        step={1}
                        value={customGateDims.maxHeightM ?? 18}
                        onChange={(e) =>
                          setCustomGateDims({ ...customGateDims, maxHeightM: Number(e.target.value) || 5 })
                        }
                        className="w-14 rounded border border-slate-200 bg-white px-1.5 py-0.5 text-center"
                        title="Max height (m)"
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2">
                  <label className="flex items-center gap-1.5 text-slate-600">
                    <span className="font-medium">Compare</span>
                    <select
                      value={compareTarget}
                      onChange={(e) => setCompareTarget(e.target.value)}
                      className="rounded-md border border-slate-200 bg-slate-50 px-2 py-1 text-xs text-slate-800 max-w-[180px]"
                    >
                      <option value="">Off</option>
                      {!isUploaded && (
                        <option value="sibling">
                          {variantView === 'lng' ? 'Clean Baseline' : 'LNG Concept'}
                        </option>
                      )}
                      {allModelOptions
                        .filter((m) => m.id !== selectedId)
                        .map((m) => (
                          <option key={m.id} value={m.id}>
                            {m.label}
                          </option>
                        ))}
                    </select>
                  </label>
                  {compareTarget && (
                    <>
                      <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() => setCompareMode('ghost')}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            compareMode === 'ghost' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          Ghost
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompareMode('clip')}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            compareMode === 'clip' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          Wipe
                        </button>
                      </div>
                      {compareMode === 'clip' && (
                        <input
                          type="range"
                          aria-label="Longitudinal split wipe position"
                          min={0}
                          max={1}
                          step={0.01}
                          value={clipFraction}
                          onChange={(e) => setClipFraction(Number(e.target.value))}
                          className="h-1.5 w-20 cursor-pointer accent-blue-600"
                        />
                      )}
                      <div className="flex items-center gap-0.5 rounded-md bg-slate-100 p-0.5">
                        <button
                          type="button"
                          onClick={() => setCompareAlign('nose')}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            compareAlign === 'nose' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          Nose
                        </button>
                        <button
                          type="button"
                          onClick={() => setCompareAlign('center')}
                          className={`rounded px-2 py-0.5 text-[11px] font-medium ${
                            compareAlign === 'center' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                          }`}
                        >
                          Center
                        </button>
                      </div>
                    </>
                  )}
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
