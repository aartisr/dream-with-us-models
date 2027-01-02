import { useEffect, useMemo, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { AlertTriangle, Box, CheckCircle2, FilePlus2, FileText, GitCompareArrows, Upload, X } from 'lucide-react';
import { BlueprintView } from '../components/BlueprintView';
import { CryoThermalPanel } from '../components/CryoThermalPanel';
import { DataTable, type TableColumn } from '../components/DataTable';
import { DesignReviewReport } from '../components/DesignReviewReport';
import { DragBucketChart } from '../components/DragBucketChart';
import { DragShareChart } from '../components/DragShareChart';
import { DragWaterfallChart } from '../components/DragWaterfallChart';
import { MetricCard } from '../components/MetricCard';
import { MissionRangePanel } from '../components/MissionRangePanel';
import { PolarChart, type PolarMetricKey } from '../components/PolarChart';
import { ResidualAuditTable } from '../components/ResidualAuditTable';
import { SensitivityTornadoChart } from '../components/SensitivityTornadoChart';
import { SpanwiseChart } from '../components/SpanwiseChart';
import { StabilityPanel } from '../components/StabilityPanel';
import { SweetSpotPanel } from '../components/SweetSpotPanel';
import { TradeStudyModal } from '../components/TradeStudyModal';
import { VnDiagramChart } from '../components/VnDiagramChart';
import { useModelLibrary } from '../context/ModelLibraryContext';
import { useUnits } from '../context/UnitContext';
import { vsp3ModelQueryOptions } from '../queries/aeroQueries';
import type { CompGeomEntry, ParasiteComponent, PolarPoint } from '../types/aero';
import {
  findPolarAtAoA,
  formatArchitectureLabel,
  formatDeltaPct,
  formatMetric,
} from '../utils/aeroMath';
import { CERTIFICATION_RULE_PACKS, evaluateRulePack } from '../utils/certificationRules';
import type { TradeStudyModelRow } from '../utils/paretoAnalyzer';
import { checkModelSolverSync } from '../utils/repoIntegrity';
import { computeSolverResiduals } from '../utils/solverResiduals';
import { convArea, convVol, fmtArea, fmtVol, unitArea, unitVol } from '../utils/units';
import { analyzeVsp3Model, FLIGHT_CONDITION_PRESETS } from '../utils/vsp3Analyzer';
import { lintVsp3Model } from '../utils/vsp3Linter';
import { downloadVspRunScript } from '../utils/vspscriptGenerator';
import { exportCompGeomCsv, exportParasiteCsv, exportPolarCsv } from '../utils/workspaceCodec';

type AnalysisTab = 'polar' | 'geometry' | 'drag' | 'envelope';

interface PolarTableRow {
  aoa_deg: number;
  primary: PolarPoint;
  secondary?: PolarPoint;
}

const DIM_LABELS: Record<string, { label: string; unit?: string }> = {
  fuselage_length_m: { label: 'Fuselage Length', unit: 'm' },
  fuselage_width_m: { label: 'Fuselage Width', unit: 'm' },
  fuselage_height_m: { label: 'Fuselage Height', unit: 'm' },
  wingspan_clean_m: { label: 'Baseline Wingspan', unit: 'm' },
  wingspan_with_winglets_m: { label: 'Wingspan (Winglets)', unit: 'm' },
  wingspan_adg_iv_limit_m: { label: 'ADG IV Span Cap', unit: 'm' },
  tail_height_m: { label: 'Vertical Tail Height', unit: 'm' },
  s_ref_m2: { label: 'Wing Area (Sref)', unit: 'm²' },
  wing_sweep_c4_deg: { label: 'Sweep (c/4)', unit: 'deg' },
  wing_dihedral_deg: { label: 'Dihedral', unit: 'deg' },
  source: { label: 'Source' },
};

/**
 * Unified, low-noise OpenVSP Explorer supporting both the bundled archive airframes
 * and any user-uploaded .vsp3 file with instant geometry, drag, polar, and envelope analysis.
 */
export function AeroExplorerPage() {
  const {
    bundle,
    builtinIds,
    uploadedModels,
    allModelOptions,
    flightCondition,
    setFlightCondition,
    rulePackId,
    setRulePackId,
    customGateDims,
    setCustomGateDims,
    activeRulePack,
    lastViewerSnapshotUrl,
    openUpload,
    uploadFiles,
    removeUploadedModel,
    getAnalyzedUpload,
    resolveActiveId,
    exportWorkspace,
    exportModelJson,
  } = useModelLibrary();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    airframe?: string;
    tab?: AnalysisTab;
    variant?: 'lng' | 'clean';
    rulePack?: string;
    condition?: string;
    compare?: string;
  };

  const selectedId = resolveActiveId(search.airframe);
  const builtin = bundle.airframes[selectedId];
  const uploaded = uploadedModels.find((u) => u.id === selectedId);
  const uploadedAnalysis = uploaded ? getAnalyzedUpload(uploaded.id) : undefined;
  const isUploaded = Boolean(uploaded && uploadedAnalysis);

  const [activeTab, setActiveTab] = useState<AnalysisTab>(() =>
    search.tab && ['polar', 'geometry', 'drag', 'envelope'].includes(search.tab) ? search.tab : 'polar'
  );
  const { units } = useUnits();
  const [polarMode, setPolarMode] = useState<'curve' | 'spanwise'>('curve');
  const [geometryMode, setGeometryMode] = useState<'table' | 'residuals' | 'lint'>('table');
  const [dragMode, setDragMode] = useState<
    'breakdown' | 'decomposition' | 'waterfall' | 'mission' | 'cryo' | 'sensitivity'
  >('breakdown');
  const [envelopeMode, setEnvelopeMode] = useState<
    'summary' | 'blueprint' | 'stability' | 'vn' | 'sweetspots'
  >('summary');
  const [tradeModalOpen, setTradeModalOpen] = useState(false);
  const [reportOpen, setReportOpen] = useState(false);
  const [polarMetric, setPolarMetric] = useState<PolarMetricKey>('lod_w');
  const [variantView, setVariantView] = useState<'lng' | 'clean'>(
    search.variant === 'clean' ? 'clean' : 'lng'
  );
  const [compareId, setCompareId] = useState<string>(search.compare ?? '');
  const [sidecarMsg, setSidecarMsg] = useState<string | null>(null);
  const sidecarInputRef = useRef<HTMLInputElement | null>(null);

  // Hydrate shared rulePack / flight condition from URL on mount
  useEffect(() => {
    if (search.rulePack) setRulePackId(search.rulePack);
    if (search.condition) {
      const found = FLIGHT_CONDITION_PRESETS.find((p) => p.id === search.condition);
      if (found) setFlightCondition(found);
    }
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Keep Explorer URL shareable with current tab, variant, rulePack, condition, and compare
  useEffect(() => {
    if (!selectedId) return;
    void navigate({
      to: '/',
      search: {
        airframe: selectedId,
        tab: activeTab,
        variant: isUploaded ? undefined : variantView,
        rulePack: rulePackId !== 'adg-iv' ? rulePackId : undefined,
        condition: isUploaded && flightCondition.id !== FLIGHT_CONDITION_PRESETS[0].id ? flightCondition.id : undefined,
        compare: compareId || undefined,
      },
      replace: true,
    });
  }, [selectedId, activeTab, variantView, rulePackId, flightCondition.id, compareId, isUploaded, navigate]);

  const needsBuiltinVsp =
    !isUploaded &&
    builtin &&
    (reportOpen ||
      (activeTab === 'envelope' && envelopeMode !== 'summary') ||
      (activeTab === 'polar' && polarMode === 'spanwise') ||
      (activeTab === 'geometry' && (geometryMode === 'residuals' || geometryMode === 'lint')) ||
      (activeTab === 'drag' && (dragMode === 'sensitivity' || dragMode === 'mission' || dragMode === 'cryo')));
  const blueprintPrefix = needsBuiltinVsp
    ? variantView === 'lng'
      ? builtin.lng.prefix
      : builtin.clean.prefix
    : '';
  const blueprintQuery = useQuery(vsp3ModelQueryOptions(blueprintPrefix));
  const blueprintModel = isUploaded ? uploaded!.parsed : blueprintQuery.data ?? null;

  const activeDims = useMemo(() => {
    if (isUploaded && uploaded) {
      return {
        spanM: uploaded.parsed.bbox.yLen,
        heightM: uploaded.parsed.bbox.zLen,
        lengthM: uploaded.parsed.bbox.xLen,
      };
    }
    const pm = builtin.published_macro_dims;
    return {
      spanM: Number(pm.wingspan_with_winglets_m ?? pm.wingspan_clean_m ?? 0),
      heightM: Number(pm.tail_height_m ?? 0),
      lengthM: Number(pm.fuselage_length_m ?? 0),
    };
  }, [isUploaded, uploaded, builtin]);

  const ruleEval = useMemo(() => evaluateRulePack(activeRulePack, activeDims), [activeRulePack, activeDims]);

  const tradeStudyRows = useMemo<TradeStudyModelRow[]>(() => {
    const out: TradeStudyModelRow[] = [];
    for (const id of builtinIds) {
      const rec = bundle.airframes[id];
      const v = rec[variantView];
      const pm = rec.published_macro_dims;
      const spanM = Number(pm.wingspan_with_winglets_m ?? pm.wingspan_clean_m ?? 0);
      const sRefM2 = Number(pm.s_ref_m2 ?? v.parasite_drag.conditions.s_ref_m2 ?? 0);
      const peakLod = v.polar_m080.reduce((best, p) => Math.max(best, p.lod_w), 0);
      out.push({
        id,
        label: `${rec.name} (${variantView.toUpperCase()})`,
        origin: 'archive',
        metrics: {
          f_m2: v.parasite_drag.totals.f_m2,
          cd0_counts: v.parasite_drag.totals.cd0_form * 10000,
          swet_m2: v.comp_geom.totals.wet_area_m2,
          wet_vol_m3: v.comp_geom.totals.wet_vol_m3,
          span_m: spanM > 0 ? spanM : undefined,
          length_m: Number(pm.fuselage_length_m ?? 0) || undefined,
          lod_2deg: findPolarAtAoA(v.polar_m080, 2.0)?.lod_w,
          peak_lod: peakLod > 0 ? peakLod : undefined,
          ar: spanM > 0 && sRefM2 > 0 ? (spanM * spanM) / sRefM2 : undefined,
        },
      });
    }
    for (const u of uploadedModels) {
      const analysis = getAnalyzedUpload(u.id);
      if (!analysis) continue;
      const v = analysis.variant;
      out.push({
        id: u.id,
        label: u.name,
        origin: analysis.sourceKind === 'imported_csv' ? 'overlay' : 'estimate',
        metrics: {
          f_m2: v.parasite_drag.totals.f_m2,
          cd0_counts: v.parasite_drag.totals.cd0_form * 10000,
          swet_m2: v.comp_geom.totals.wet_area_m2,
          wet_vol_m3: v.comp_geom.totals.wet_vol_m3,
          span_m: u.parsed.bbox.yLen,
          length_m: u.parsed.bbox.xLen,
          lod_2deg: findPolarAtAoA(v.polar_m080, 2.0)?.lod_w,
          peak_lod: analysis.peakLod?.lod,
          ar: analysis.wingSummary?.aspectRatio,
        },
      });
    }
    return out;
  }, [builtinIds, bundle, variantView, uploadedModels, getAnalyzedUpload]);

  const handleSelectModel = (id: string) => {
    setSidecarMsg(null);
    void navigate({ to: '/', search: { airframe: id }, replace: true });
  };

  const handleRemoveUpload = (id: string) => {
    removeUploadedModel(id);
    if (id === selectedId) {
      const next = uploadedModels.find((u) => u.id !== id)?.id ?? builtinIds[0];
      void navigate({ to: '/', search: next ? { airframe: next } : {}, replace: true });
    }
  };

  const activeVariant = isUploaded
    ? uploadedAnalysis!.variant
    : variantView === 'lng'
      ? builtin.lng
      : builtin.clean;

  const residualSummary = useMemo(() => {
    const canAudit = isUploaded
      ? uploadedAnalysis!.sourceKind === 'imported_csv' && Boolean(uploaded)
      : Boolean(blueprintModel);
    if (!canAudit || !blueprintModel) return null;
    const pureEst = analyzeVsp3Model(
      blueprintModel,
      isUploaded ? flightCondition : FLIGHT_CONDITION_PRESETS[0]
    );
    return computeSolverResiduals(activeVariant, pureEst.variant);
  }, [isUploaded, uploadedAnalysis, uploaded, blueprintModel, flightCondition, activeVariant]);

  const lintReport = useMemo(
    () => (blueprintModel ? lintVsp3Model(blueprintModel) : null),
    [blueprintModel]
  );

  const syncCheck = useMemo(
    () => (blueprintModel ? checkModelSolverSync(blueprintModel, activeVariant) : null),
    [blueprintModel, activeVariant]
  );

  const waterfallPair = useMemo(() => {
    if (!isUploaded && builtin) {
      return {
        baseVariant: builtin.clean,
        baseLabel: 'Clean Baseline',
        targetVariant: builtin.lng,
        targetLabel: 'LNG Concept',
      };
    }
    if (isUploaded && compareId && compareId !== selectedId) {
      const cb = bundle.airframes[compareId];
      if (cb) {
        return {
          baseVariant: cb.clean,
          baseLabel: `${cb.name} (Clean)`,
          targetVariant: activeVariant,
          targetLabel: uploaded!.name,
        };
      }
      const cu = uploadedModels.find((u) => u.id === compareId);
      const ca = cu ? getAnalyzedUpload(cu.id) : undefined;
      if (cu && ca) {
        return {
          baseVariant: ca.variant,
          baseLabel: cu.name,
          targetVariant: activeVariant,
          targetLabel: uploaded!.name,
        };
      }
    }
    return null;
  }, [isUploaded, builtin, compareId, selectedId, bundle, uploadedModels, getAnalyzedUpload, activeVariant, uploaded]);

  // Optional comparison series for uploaded models
  const compareSeries = useMemo(() => {
    if (!isUploaded || !compareId || compareId === selectedId) return null;
    const cBuiltin = bundle.airframes[compareId];
    if (cBuiltin) {
      return { label: `${cBuiltin.name} (Clean)`, polar: cBuiltin.clean.polar_m080 };
    }
    const cUpload = uploadedModels.find((u) => u.id === compareId);
    const cAnalysis = cUpload ? getAnalyzedUpload(cUpload.id) : undefined;
    if (cUpload && cAnalysis && cAnalysis.variant.polar_m080.length > 0) {
      return { label: cUpload.name, polar: cAnalysis.variant.polar_m080 };
    }
    return null;
  }, [isUploaded, compareId, selectedId, bundle, uploadedModels, getAnalyzedUpload]);

  const primaryPolar = isUploaded ? uploadedAnalysis!.variant.polar_m080 : builtin.lng.polar_m080;
  const secondaryPolar = isUploaded ? compareSeries?.polar : builtin.clean.polar_m080;
  const primaryLabel = isUploaded ? uploaded!.name : 'LNG Concept';
  const secondaryLabel = isUploaded ? compareSeries?.label : 'Clean Baseline';

  const polarRows = useMemo<PolarTableRow[]>(
    () =>
      primaryPolar.map((pt) => ({
        aoa_deg: pt.aoa_deg,
        primary: pt,
        secondary: secondaryPolar?.find((s) => Math.abs(s.aoa_deg - pt.aoa_deg) < 0.05),
      })),
    [primaryPolar, secondaryPolar]
  );

  const lod2Primary = findPolarAtAoA(primaryPolar, 2.0)?.lod_w;
  const lod2Secondary = secondaryPolar ? findPolarAtAoA(secondaryPolar, 2.0)?.lod_w : undefined;

  const hasPolar = primaryPolar.length > 0;
  const effectiveTab: AnalysisTab = activeTab === 'polar' && !hasPolar && isUploaded ? 'geometry' : activeTab;

  const handleAttachSidecar = async (files: FileList | null) => {
    if (!files || !uploaded) return;
    const res = await uploadFiles(files, uploaded.id);
    if (res.sidecarsAttached.length > 0) {
      setSidecarMsg(`Attached ${res.sidecarsAttached.join(', ')}.`);
    } else if (res.errors.length > 0) {
      setSidecarMsg(res.errors[0]);
    }
  };

  const polarColumns: TableColumn<PolarTableRow>[] = [
    {
      key: 'aoa',
      header: 'AoA',
      render: (r) => <span className="font-medium text-slate-900">{r.aoa_deg.toFixed(1)}°</span>,
    },
    {
      key: 'cl',
      header: secondaryPolar ? `${primaryLabel} CL` : 'CL',
      align: 'right',
      render: (r) => <span className="text-blue-700">{r.primary.cl_w.toFixed(4)}</span>,
    },
    ...(secondaryPolar
      ? [
          {
            key: 'cl_ref',
            header: 'Ref CL',
            align: 'right' as const,
            render: (r: PolarTableRow) => (
              <span className="text-slate-500">{r.secondary ? r.secondary.cl_w.toFixed(4) : '—'}</span>
            ),
          },
        ]
      : []),
    {
      key: 'cd',
      header: secondaryPolar ? `${primaryLabel} CD` : 'CD',
      align: 'right',
      render: (r) => <span className="text-blue-700">{r.primary.cd_w.toFixed(5)}</span>,
    },
    ...(secondaryPolar
      ? [
          {
            key: 'cd_ref',
            header: 'Ref CD',
            align: 'right' as const,
            render: (r: PolarTableRow) => (
              <span className="text-slate-500">{r.secondary ? r.secondary.cd_w.toFixed(5) : '—'}</span>
            ),
          },
        ]
      : []),
    {
      key: 'lod',
      header: secondaryPolar ? `${primaryLabel} L/D` : 'L/D',
      align: 'right',
      render: (r) => <span className="font-medium text-slate-900">{r.primary.lod_w.toFixed(2)}</span>,
    },
    ...(secondaryPolar
      ? [
          {
            key: 'lod_ref',
            header: 'Ref L/D',
            align: 'right' as const,
            render: (r: PolarTableRow) => (
              <span className="text-slate-500">{r.secondary ? r.secondary.lod_w.toFixed(2) : '—'}</span>
            ),
          },
        ]
      : []),
  ];

  const compGeomColumns: TableColumn<CompGeomEntry>[] = [
    {
      key: 'name',
      header: 'Component',
      render: (c) => <span className="font-medium text-slate-800">{c.name}</span>,
      footer: 'Totals',
    },
    {
      key: 'theo_area',
      header: 'Theo Area (m²)',
      align: 'right',
      render: (c) => <span className="text-slate-600">{formatMetric(c.theo_area_m2)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.theo_area_m2),
    },
    {
      key: 'wet_area',
      header: 'Wet Area (m²)',
      align: 'right',
      render: (c) => <span className="text-slate-900">{formatMetric(c.wet_area_m2)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.wet_area_m2),
    },
    {
      key: 'theo_vol',
      header: 'Theo Vol (m³)',
      align: 'right',
      render: (c) => <span className="text-slate-600">{formatMetric(c.theo_vol_m3)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.theo_vol_m3),
    },
    {
      key: 'wet_vol',
      header: 'Wet Vol (m³)',
      align: 'right',
      render: (c) => <span className="text-slate-900">{formatMetric(c.wet_vol_m3)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.wet_vol_m3),
    },
  ];

  const parasiteColumns: TableColumn<ParasiteComponent>[] = [
    {
      key: 'name',
      header: 'Component',
      render: (c) => <span className="font-medium text-slate-800">{c.name}</span>,
      footer: 'Totals',
    },
    {
      key: 'swet',
      header: 'Swet (m²)',
      align: 'right',
      render: (c) => <span className="text-slate-600">{formatMetric(c.s_wet_m2)}</span>,
    },
    {
      key: 'ff',
      header: 'FF',
      align: 'right',
      render: (c) => <span className="text-slate-600">{c.ff.toFixed(3)}</span>,
    },
    {
      key: 'cf',
      header: 'Cf',
      align: 'right',
      render: (c) => <span className="text-slate-600">{c.cf.toFixed(5)}</span>,
    },
    {
      key: 'f',
      header: 'f (m²)',
      align: 'right',
      render: (c) => <span className="text-slate-900">{c.f_m2.toFixed(4)}</span>,
      footer: activeVariant.parasite_drag.totals.f_m2.toFixed(4),
    },
    {
      key: 'cd0',
      header: 'CD0',
      align: 'right',
      render: (c) => <span className="text-slate-600">{c.cd0.toFixed(5)}</span>,
      footer: activeVariant.parasite_drag.totals.cd0_form.toFixed(5),
    },
    {
      key: 'pct',
      header: 'Share',
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.pct_total.toFixed(1)}%</span>,
      footer: '100.0%',
    },
  ];

  const title = isUploaded ? uploaded!.name : builtin.name;
  const subtitle = isUploaded
    ? `${uploaded!.parsed.geoms.length} components · ${formatMetric(uploaded!.parsed.bbox.xLen, 1)} m × ${formatMetric(uploaded!.parsed.bbox.yLen, 1)} m × ${formatMetric(uploaded!.parsed.bbox.zLen, 1)} m`
    : `${formatArchitectureLabel(builtin.tank_architecture)} · Mach 0.80 FL370 trade study`;

  const provenanceText = isUploaded
    ? uploadedAnalysis!.sourceKind === 'imported_csv'
      ? 'OpenVSP solver overlay'
      : 'Estimated from .vsp3 geometry'
    : `OpenVSP ${bundle.openvsp_version} archive`;

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:px-6 sm:py-8">
      {/* Model Library Strip */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-1.5" role="tablist" aria-label="Models">
          {allModelOptions.map((item) => {
            const active = item.id === selectedId;
            return (
              <div
                key={item.id}
                className={`inline-flex items-center rounded-lg border transition-colors ${
                  active
                    ? 'border-slate-900 bg-slate-900 text-white'
                    : 'border-slate-200 bg-white text-slate-700 hover:border-slate-300'
                }`}
              >
                <button
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => handleSelectModel(item.id)}
                  className="px-3 py-1.5 text-xs font-medium whitespace-nowrap"
                >
                  {item.label}
                  {item.origin === 'uploaded' && (
                    <span className={`ml-1.5 text-[10px] font-normal ${active ? 'text-blue-200' : 'text-blue-600'}`}>
                      .vsp3
                    </span>
                  )}
                </button>
                {item.origin === 'uploaded' && (
                  <button
                    type="button"
                    onClick={() => handleRemoveUpload(item.id)}
                    aria-label={`Remove ${item.label}`}
                    className={`pr-2 py-1.5 ${active ? 'text-slate-300 hover:text-white' : 'text-slate-400 hover:text-red-600'}`}
                  >
                    <X className="h-3 w-3" aria-hidden="true" />
                  </button>
                )}
              </div>
            );
          })}
          <button
            type="button"
            onClick={openUpload}
            className="inline-flex items-center gap-1.5 rounded-lg border border-dashed border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-600 hover:border-blue-400 hover:text-blue-700 transition-colors whitespace-nowrap"
          >
            <Upload className="h-3 w-3" aria-hidden="true" />
            Add model
          </button>
          {tradeStudyRows.length >= 2 && (
            <button
              type="button"
              onClick={() => setTradeModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-blue-300 hover:text-blue-700 transition-colors whitespace-nowrap"
            >
              <GitCompareArrows className="h-3.5 w-3.5" aria-hidden="true" />
              Compare All
            </button>
          )}
        </div>
      </div>

      {/* Focused Header Row */}
      <section className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
        <div className="space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
            <span>{provenanceText}</span>
            {isUploaded && uploaded && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-mono text-[11px]">{uploaded.fileName}</span>
              </>
            )}
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl text-balance">
            {title}
          </h1>
          <p className="text-sm text-slate-500">{subtitle}</p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Link
            to="/viewer"
            search={{ airframe: selectedId, variant: isUploaded ? undefined : variantView }}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-800 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <Box className="h-3.5 w-3.5 text-blue-600" aria-hidden="true" />
            Inspect 3D
          </Link>
          <button
            type="button"
            onClick={() => setReportOpen(true)}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
          >
            <FileText className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
            Report PDF
          </button>
          <select
            aria-label="Export data"
            defaultValue=""
            onChange={(e) => {
              const action = e.target.value;
              const slug = (isUploaded ? uploaded!.name : `${selectedId}_${variantView}`).replace(/[^a-z0-9_-]+/gi, '_');
              if (action === 'json') exportModelJson(selectedId);
              else if (action === 'workspace') exportWorkspace();
              else if (action === 'import') openUpload();
              else if (action === 'compgeom') exportCompGeomCsv(activeVariant, slug);
              else if (action === 'parasite') exportParasiteCsv(activeVariant, slug);
              else if (action === 'polar') exportPolarCsv(activeVariant, slug);
              else if (action === 'vspscript') {
                const vsp3File = isUploaded ? uploaded!.fileName : `${activeVariant.prefix}.vsp3`;
                downloadVspRunScript({
                  vsp3FileName: vsp3File,
                  mach: activeVariant.parasite_drag.conditions.mach,
                  altitudeM: activeVariant.parasite_drag.conditions.altitude_m,
                  sRefM2: activeVariant.parasite_drag.conditions.s_ref_m2,
                  bRefM: activeDims.spanM,
                  cRefM: uploadedAnalysis?.wingSummary?.macM,
                });
              }
              e.target.value = '';
            }}
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-white px-3 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors cursor-pointer"
          >
            <option value="" disabled>
              Export…
            </option>
            <option value="json">Analysis JSON</option>
            <option value="compgeom">CompGeom CSV</option>
            <option value="parasite">Parasite Drag CSV</option>
            <option value="polar">Polar CSV</option>
            <option value="vspscript">OpenVSP Script (.vspscript)</option>
            <option value="workspace">Workspace Bundle (.json)</option>
            <option value="import">Import Workspace / Model…</option>
          </select>
        </div>
      </section>

      {/* Uploaded Model Controls (Flight Condition, Sidecar Overlay, Compare) */}
      {isUploaded && uploadedAnalysis && (
        <div className="flex flex-wrap items-center justify-between gap-3 rounded-xl border border-slate-200 bg-white px-4 py-3 text-xs">
          <div className="flex flex-wrap items-center gap-3">
            <label className="flex items-center gap-2 text-slate-600">
              <span className="font-medium">Condition</span>
              <select
                value={flightCondition.id}
                onChange={(e) => {
                  const found = FLIGHT_CONDITION_PRESETS.find((p) => p.id === e.target.value);
                  if (found) setFlightCondition(found);
                }}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs font-mono text-slate-800"
              >
                {FLIGHT_CONDITION_PRESETS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
                  </option>
                ))}
              </select>
            </label>

            {hasPolar && (
              <label className="flex items-center gap-2 text-slate-600">
                <span className="font-medium">Compare</span>
                <select
                  value={compareId}
                  onChange={(e) => setCompareId(e.target.value)}
                  className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
                >
                  <option value="">None</option>
                  {allModelOptions
                    .filter((m) => m.id !== selectedId)
                    .map((m) => (
                      <option key={m.id} value={m.id}>
                        {m.label}
                      </option>
                    ))}
                </select>
              </label>
            )}
          </div>

          <div className="flex items-center gap-2">
            {uploadedAnalysis?.sourceKind === 'imported_csv' && (
              <span className="inline-flex items-center gap-1 rounded border border-emerald-200 bg-emerald-50 px-2 py-0.5 text-[11px] font-medium text-emerald-700 whitespace-nowrap">
                <CheckCircle2 className="h-3 w-3" aria-hidden="true" />
                OpenVSP-Verified
              </span>
            )}
            {sidecarMsg && <span className="text-[11px] text-slate-500">{sidecarMsg}</span>}
            <input
              ref={sidecarInputRef}
              type="file"
              accept=".csv,.polar,.txt"
              multiple
              className="hidden"
              onChange={(e) => {
                void handleAttachSidecar(e.target.files);
                e.target.value = '';
              }}
            />
            <button
              type="button"
              onClick={() => sidecarInputRef.current?.click()}
              className="inline-flex items-center gap-1.5 rounded-md border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap"
            >
              <FilePlus2 className="h-3.5 w-3.5 text-slate-500" aria-hidden="true" />
              Attach Results
            </button>
          </div>
        </div>
      )}

      {/* 4 Focused Headline KPIs */}
      <section className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          label="Wetted Area"
          value={convArea(
            isUploaded ? uploadedAnalysis!.variant.comp_geom.totals.wet_area_m2 : builtin.lng.comp_geom.totals.wet_area_m2,
            units
          ).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          unit={unitArea(units)}
          metricId="compgeom_wet_area"
          airframeId={isUploaded ? undefined : selectedId}
          context={
            isUploaded
              ? `Theo ${fmtArea(uploadedAnalysis!.variant.comp_geom.totals.theo_area_m2, units, 1)}`
              : `Clean ${fmtArea(builtin.clean.comp_geom.totals.wet_area_m2, units, 1)} (${formatDeltaPct(builtin.clean.comp_geom.totals.wet_area_m2, builtin.lng.comp_geom.totals.wet_area_m2)})`
          }
        />
        <MetricCard
          label="Enclosed Volume"
          value={convVol(
            isUploaded ? uploadedAnalysis!.variant.comp_geom.totals.wet_vol_m3 : builtin.lng.comp_geom.totals.wet_vol_m3,
            units
          ).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}
          unit={unitVol(units)}
          metricId="compgeom_wet_vol"
          airframeId={isUploaded ? undefined : selectedId}
          context={
            isUploaded
              ? `Theo ${fmtVol(uploadedAnalysis!.variant.comp_geom.totals.theo_vol_m3, units, 1)}`
              : `Clean ${fmtVol(builtin.clean.comp_geom.totals.wet_vol_m3, units, 1)} (${formatDeltaPct(builtin.clean.comp_geom.totals.wet_vol_m3, builtin.lng.comp_geom.totals.wet_vol_m3)})`
          }
        />
        <MetricCard
          label="Parasite Drag (f)"
          value={convArea(
            isUploaded ? uploadedAnalysis!.variant.parasite_drag.totals.f_m2 : builtin.lng.parasite_drag.totals.f_m2,
            units
          ).toFixed(units === 'imperial' ? 2 : 3)}
          unit={unitArea(units)}
          metricId="parasite_drag_area"
          airframeId={isUploaded ? undefined : selectedId}
          context={
            isUploaded
              ? `CD0 ${uploadedAnalysis!.variant.parasite_drag.totals.cd0_form.toFixed(5)} · M ${flightCondition.mach.toFixed(2)}`
              : `Clean ${fmtArea(builtin.clean.parasite_drag.totals.f_m2, units, units === 'imperial' ? 2 : 3)} (${formatDeltaPct(builtin.clean.parasite_drag.totals.f_m2, builtin.lng.parasite_drag.totals.f_m2)})`
          }
        />
        <MetricCard
          label={isUploaded ? 'Peak L/D (est.)' : 'L/D at 2° (M 0.80)'}
          value={
            isUploaded
              ? uploadedAnalysis!.peakLod
                ? formatMetric(uploadedAnalysis!.peakLod.lod, 1)
                : '—'
              : formatMetric(lod2Primary ?? 0, 2)
          }
          unit={isUploaded ? (uploadedAnalysis!.peakLod ? 'ratio' : 'no wing') : 'wake'}
          accent={Boolean(isUploaded ? uploadedAnalysis!.peakLod : true)}
          metricId="vspaero_lod"
          airframeId={isUploaded ? undefined : selectedId}
          deltaTone={
            !isUploaded && lod2Primary && lod2Secondary && lod2Primary >= lod2Secondary ? 'positive' : 'neutral'
          }
          context={
            isUploaded
              ? uploadedAnalysis!.peakLod
                ? `At AoA ${uploadedAnalysis!.peakLod.aoa_deg.toFixed(0)}° · AR ${uploadedAnalysis!.wingSummary?.aspectRatio.toFixed(1) ?? '—'}`
                : 'Requires a Wing component'
              : `Clean ${formatMetric(lod2Secondary ?? 0, 2)} (${formatDeltaPct(lod2Secondary ?? 0, lod2Primary ?? 0)})`
          }
        />
      </section>

      {/* Primary Focused Workspace Card */}
      <section className="rounded-xl border border-slate-200 bg-white">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-100 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-1 overflow-x-auto" role="tablist" aria-label="Analysis views">
            {(
              [
                ['polar', 'Polar'],
                ['geometry', 'Geometry'],
                ['drag', 'Drag Buildup'],
                ['envelope', 'Envelope'],
              ] as const
            ).map(([key, label]) => {
              const active = effectiveTab === key;
              return (
                <button
                  key={key}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setActiveTab(key)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    active
                      ? 'bg-slate-900 text-white'
                      : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
                  }`}
                >
                  {label}
                </button>
              );
            })}
          </div>

          {effectiveTab === 'polar' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setPolarMode('curve')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    polarMode === 'curve' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Polar Curve
                </button>
                <button
                  type="button"
                  onClick={() => setPolarMode('spanwise')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    polarMode === 'spanwise' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Spanwise Load
                </button>
              </div>
              {polarMode === 'curve' && hasPolar && (
                <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-0.5">
                  {(
                    [
                      ['lod_w', 'L/D'],
                      ['cl_w', 'CL'],
                      ['cd_w', 'CD'],
                    ] as const
                  ).map(([mKey, mLabel]) => (
                    <button
                      key={mKey}
                      type="button"
                      onClick={() => setPolarMetric(mKey)}
                      className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                        polarMetric === mKey
                          ? 'bg-white text-slate-900 shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {mLabel}
                    </button>
                  ))}
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'geometry' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                <button
                  type="button"
                  onClick={() => setGeometryMode('table')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    geometryMode === 'table' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  CompGeom
                </button>
                <button
                  type="button"
                  onClick={() => setGeometryMode('residuals')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    geometryMode === 'residuals' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Solver Audit
                </button>
                <button
                  type="button"
                  onClick={() => setGeometryMode('lint')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                    geometryMode === 'lint' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                  }`}
                >
                  Health Linter
                </button>
              </div>
              {!isUploaded && (
                <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setVariantView('lng')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      variantView === 'lng' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    LNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setVariantView('clean')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      variantView === 'clean' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Clean
                  </button>
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'drag' && (
            <div className="flex flex-wrap items-center gap-2">
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    ['breakdown', 'Breakdown'],
                    ['decomposition', 'Decomposition'],
                    ['waterfall', 'Waterfall'],
                    ['mission', 'Mission & Range'],
                    ['cryo', 'Cryo Thermal'],
                    ['sensitivity', 'Sensitivity'],
                  ] as const
                ).map(([k, lbl]) => (
                  <button
                    key={k}
                    type="button"
                    onClick={() => setDragMode(k)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      dragMode === k ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {lbl}
                  </button>
                ))}
              </div>
              {!isUploaded && (
                <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                  <button
                    type="button"
                    onClick={() => setVariantView('lng')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      variantView === 'lng' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    LNG
                  </button>
                  <button
                    type="button"
                    onClick={() => setVariantView('clean')}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      variantView === 'clean' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    Clean
                  </button>
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'envelope' && (
            <div className="flex flex-wrap items-center gap-2">
              <select
                aria-label="Certification rule pack"
                value={rulePackId}
                onChange={(e) => setRulePackId(e.target.value)}
                className="rounded-md border border-slate-200 bg-slate-50 px-2.5 py-1 text-xs text-slate-800"
              >
                {CERTIFICATION_RULE_PACKS.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.label}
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
                    className="w-14 rounded border border-slate-200 bg-white px-1.5 py-1 text-center"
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
                    className="w-14 rounded border border-slate-200 bg-white px-1.5 py-1 text-center"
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
                    className="w-14 rounded border border-slate-200 bg-white px-1.5 py-1 text-center"
                    title="Max height (m)"
                  />
                </div>
              )}
              <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
                {(
                  [
                    ['summary', 'Summary'],
                    ['blueprint', '3-View Blueprint'],
                    ['stability', 'Stability'],
                    ['vn', 'V-n Envelope'],
                    ['sweetspots', 'Sweet Spots'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setEnvelopeMode(key)}
                    className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors whitespace-nowrap ${
                      envelopeMode === key ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>

        <div className="p-4 sm:p-6">
          {effectiveTab === 'polar' && polarMode === 'curve' && (
            <div className="space-y-6">
              <PolarChart
                primaryPolar={primaryPolar}
                primaryLabel={primaryLabel}
                secondaryPolar={secondaryPolar}
                secondaryLabel={secondaryLabel}
                metric={polarMetric}
                mach={isUploaded ? flightCondition.mach : 0.8}
              />
              {polarRows.length > 0 && (
                <DataTable columns={polarColumns} rows={polarRows} rowKey={(r, idx) => `${r.aoa_deg}-${idx}`} />
              )}
            </div>
          )}

          {effectiveTab === 'polar' && polarMode === 'spanwise' && (
            <div>
              {blueprintModel ? (
                <SpanwiseChart
                  model={blueprintModel}
                  mach={isUploaded ? flightCondition.mach : 0.8}
                />
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Loading wing geometry for lifting-line solve...
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'geometry' && geometryMode === 'table' && (
            <div className="space-y-4">
              <DataTable
                columns={compGeomColumns}
                rows={activeVariant.comp_geom.components}
                rowKey={(c, idx) => `${c.name}-${idx}`}
                showFooter
              />
            </div>
          )}

          {effectiveTab === 'geometry' && geometryMode === 'residuals' && (
            <div>
              {residualSummary ? (
                <ResidualAuditTable
                  summary={residualSummary}
                  solverLabel={isUploaded ? 'Attached OpenVSP CSV' : `OpenVSP ${bundle.openvsp_version}`}
                />
              ) : isUploaded ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-6 py-10 text-center text-xs text-slate-500">
                  Attach a matching <span className="font-mono">_CompGeom.csv</span> or{' '}
                  <span className="font-mono">_ParasiteBuildUp.csv</span> file above to audit browser estimator residuals against OpenVSP.
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Computing residual audit against OpenVSP {bundle.openvsp_version}...
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'geometry' && geometryMode === 'lint' && (
            <div className="space-y-4">
              {!blueprintModel ? (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Loading `.vsp3` geometry for health audit...
                </div>
              ) : (
                <>
                  {syncCheck && (
                    <div
                      className={`flex flex-wrap items-center justify-between gap-3 rounded-lg border px-3.5 py-2.5 text-xs ${
                        syncCheck.inSync
                          ? 'border-emerald-200 bg-emerald-50 text-emerald-800'
                          : 'border-amber-200 bg-amber-50 text-amber-800'
                      }`}
                    >
                      <span className="font-medium">
                        {syncCheck.inSync ? '✓ CAD ↔ Solver In Sync' : '⚠ CAD ↔ Solver Drift Detected'}
                      </span>
                      <span className="text-[11px] opacity-90">{syncCheck.summary}</span>
                    </div>
                  )}

                  {lintReport && (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center gap-3 text-xs">
                        <span className="font-semibold text-slate-900">
                          OpenVSP Geometry Health ({blueprintModel.geoms.length} geoms)
                        </span>
                        <span className="font-mono text-[11px] text-red-700">
                          {lintReport.errorCount} errors
                        </span>
                        <span className="font-mono text-[11px] text-amber-700">
                          {lintReport.warningCount} warnings
                        </span>
                        <span className="font-mono text-[11px] text-slate-500">
                          {lintReport.infoCount} notes
                        </span>
                      </div>

                      {lintReport.issues.length === 0 ? (
                        <div className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-6 text-center text-xs text-emerald-800">
                          No geometry, station-monotonicity, airfoil, or topology issues detected.
                        </div>
                      ) : (
                        <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 bg-white">
                          {lintReport.issues.map((issue) => (
                            <div key={issue.id} className="flex items-start gap-3 px-4 py-3 text-xs">
                              <span
                                className={`mt-0.5 shrink-0 rounded px-1.5 py-0.5 font-mono text-[10px] font-semibold uppercase ${
                                  issue.severity === 'error'
                                    ? 'bg-red-100 text-red-800'
                                    : issue.severity === 'warning'
                                      ? 'bg-amber-100 text-amber-800'
                                      : 'bg-slate-100 text-slate-600'
                                }`}
                              >
                                {issue.severity}
                              </span>
                              <div className="min-w-0 space-y-0.5">
                                <div className="font-medium text-slate-900">
                                  {issue.rule} · <span className="font-mono text-slate-600">{issue.geomName}</span>
                                </div>
                                <div className="text-slate-600">{issue.message}</div>
                              </div>
                            </div>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </>
              )}
            </div>
          )}

          {effectiveTab === 'drag' && dragMode === 'breakdown' && (
            <div className="space-y-5">
              <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-[11px] tabular-nums text-slate-500">
                <span>
                  Mach {activeVariant.parasite_drag.conditions.mach.toFixed(2)} · Alt{' '}
                  {formatMetric(activeVariant.parasite_drag.conditions.altitude_m, 0)} m · V{' '}
                  {formatMetric(activeVariant.parasite_drag.conditions.vinf_m_s, 1)} m/s · Sref{' '}
                  {formatMetric(activeVariant.parasite_drag.conditions.s_ref_m2, 1)} m²
                </span>
                <span>f = Swet × FF × Q × Cf</span>
              </div>
              <DragShareChart components={activeVariant.parasite_drag.components} />
              <DataTable
                columns={parasiteColumns}
                rows={activeVariant.parasite_drag.components}
                rowKey={(c, idx) => `${c.name}-${idx}`}
                showFooter
              />
            </div>
          )}

          {effectiveTab === 'drag' && dragMode === 'decomposition' && (
            <DragBucketChart
              polar={primaryPolar}
              parasiteComponents={activeVariant.parasite_drag.components}
              totalCd0={activeVariant.parasite_drag.totals.cd0_form}
            />
          )}

          {effectiveTab === 'drag' && dragMode === 'waterfall' && (
            <div>
              {waterfallPair ? (
                <DragWaterfallChart
                  baseVariant={waterfallPair.baseVariant}
                  baseLabel={waterfallPair.baseLabel}
                  targetVariant={waterfallPair.targetVariant}
                  targetLabel={waterfallPair.targetLabel}
                />
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-6 py-10 text-center text-xs text-slate-500">
                  Select a <strong className="font-medium text-slate-700">Compare</strong> model above to view component-by-component drag and wetted-area deltas.
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'drag' && dragMode === 'cryo' && (
            <CryoThermalPanel
              defaultTankVolM3={
                isUploaded
                  ? uploadedAnalysis!.componentAudits
                      .filter((c) => c.role === 'cryo_tank')
                      .reduce((s, c) => s + c.theo_vol_m3, 0) || 85
                  : Math.max(
                      10,
                      builtin.lng.comp_geom.totals.wet_vol_m3 - builtin.clean.comp_geom.totals.wet_vol_m3
                    ) || 105
              }
            />
          )}

          {effectiveTab === 'drag' && dragMode === 'mission' && (
            <MissionRangePanel
              defaultLod={
                isUploaded
                  ? uploadedAnalysis?.peakLod?.lod ?? 12
                  : findPolarAtAoA(activeVariant.polar_m080, 2.0)?.lod_w ?? 20
              }
              defaultVelocityMS={activeVariant.parasite_drag.conditions.vinf_m_s}
              defaultFuelVolM3={
                isUploaded
                  ? Math.max(
                      1,
                      uploadedAnalysis!.componentAudits
                        .filter((c) => c.role === 'cryo_tank')
                        .reduce((s, c) => s + c.theo_vol_m3, 0) ||
                        uploadedAnalysis!.variant.comp_geom.totals.theo_vol_m3 * 0.14
                    )
                  : variantView === 'lng'
                    ? 135
                    : 88
              }
              defaultDryMassTonnes={
                isUploaded
                  ? Math.max(2, uploadedAnalysis!.variant.comp_geom.totals.wet_vol_m3 * 0.12)
                  : 140
              }
              defaultFuelPreset={!isUploaded && variantView === 'clean' ? 'jet-a1' : 'lng'}
              pairedBaseline={
                !isUploaded && builtin
                  ? {
                      label: variantView === 'lng' ? 'Clean Baseline' : 'LNG Concept',
                      lod:
                        findPolarAtAoA(
                          (variantView === 'lng' ? builtin.clean : builtin.lng).polar_m080,
                          2.0
                        )?.lod_w ?? 20,
                      fuelVolM3: variantView === 'lng' ? 88 : 135,
                      fuelPresetId: variantView === 'lng' ? 'jet-a1' : 'lng',
                    }
                  : null
              }
              model={blueprintModel}
              cruiseMach={activeVariant.parasite_drag.conditions.mach}
              cruiseCl={findPolarAtAoA(primaryPolar, 2.0)?.cl_w ?? 0.48}
            />
          )}

          {effectiveTab === 'drag' && dragMode === 'sensitivity' && (
            <div>
              {blueprintModel ? (
                <SensitivityTornadoChart
                  model={blueprintModel}
                  flightCondition={isUploaded ? flightCondition : FLIGHT_CONDITION_PRESETS[0]}
                />
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Loading `.vsp3` geometry for ±5% sensitivity sweep...
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'envelope' && envelopeMode === 'blueprint' && (
            <div className="space-y-3">
              {blueprintModel ? (
                <BlueprintView model={blueprintModel} rulePack={activeRulePack} />
              ) : blueprintQuery.isError ? (
                <div className="rounded-lg border border-red-200 bg-red-50 px-4 py-6 text-center text-xs text-red-700">
                  Could not load `.vsp3` geometry for orthographic projection.
                </div>
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Generating 3-view engineering drawing...
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'envelope' && envelopeMode === 'stability' && (
            <div>
              {blueprintModel ? (
                <StabilityPanel model={blueprintModel} />
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Loading `.vsp3` geometry for mass &amp; balance analysis...
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'envelope' && envelopeMode === 'vn' && (
            <VnDiagramChart
              defaultMassTonnes={
                isUploaded
                  ? Math.max(0.5, activeVariant.comp_geom.totals.wet_vol_m3 * 0.14)
                  : 185
              }
              wingAreaM2={activeVariant.parasite_drag.conditions.s_ref_m2}
              cruiseMach={activeVariant.parasite_drag.conditions.mach}
              cruiseAltitudeM={activeVariant.parasite_drag.conditions.altitude_m}
              cruiseLod={
                isUploaded
                  ? uploadedAnalysis?.peakLod?.lod ?? 12
                  : findPolarAtAoA(activeVariant.polar_m080, 2.0)?.lod_w ?? 20
              }
            />
          )}

          {effectiveTab === 'envelope' && envelopeMode === 'sweetspots' && (
            <div>
              {blueprintModel ? (
                <SweetSpotPanel
                  model={blueprintModel}
                  mach={isUploaded ? flightCondition.mach : 0.8}
                  totalSwetM2={activeVariant.comp_geom.totals.wet_area_m2}
                  sRefM2={activeVariant.parasite_drag.conditions.s_ref_m2}
                />
              ) : (
                <div className="rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-xs text-slate-500">
                  Loading `.vsp3` geometry for sweet-spot checks...
                </div>
              )}
            </div>
          )}

          {effectiveTab === 'envelope' && envelopeMode === 'summary' && (
            <div className="space-y-6">
              <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-4">
                <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-200/70">
                  <div className="text-xs font-semibold text-slate-900">
                    {activeRulePack.label} Envelope Check
                  </div>
                  <span
                    className={`font-mono text-xs font-semibold ${
                      ruleEval.allPass ? 'text-emerald-700' : 'text-red-700'
                    }`}
                  >
                    {ruleEval.allPass ? 'PASS' : 'EXCEEDS LIMIT'}
                  </span>
                </div>
                <div className="mt-3 grid grid-cols-1 gap-3 sm:grid-cols-3 text-xs">
                  {ruleEval.axes.map((ax) => (
                    <div key={ax.axis} className="space-y-0.5">
                      <div className="text-slate-500">{ax.label}</div>
                      <div className="font-mono tabular-nums text-slate-900 font-medium">
                        {formatMetric(ax.actualM, 2)} m
                        {ax.limitM !== null && (
                          <span className="text-slate-400"> / {formatMetric(ax.limitM, 2)} m</span>
                        )}
                      </div>
                      {ax.clearanceM !== null && (
                        <div
                          className={`font-mono text-[11px] tabular-nums ${
                            ax.pass ? 'text-emerald-700' : 'text-red-700'
                          }`}
                        >
                          {ax.clearanceM >= 0 ? `+${ax.clearanceM.toFixed(2)} m margin` : `${ax.clearanceM.toFixed(2)} m over`}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              </div>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              {isUploaded && uploadedAnalysis ? (
                <>
                  <div className="space-y-4">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Bounding Box &amp; Wing Planform
                    </h2>
                    <dl className="divide-y divide-slate-100 text-xs">
                      {[
                        ['Length (X)', `${formatMetric(uploaded!.parsed.bbox.xLen, 2)} m`],
                        ['Span (Y)', `${formatMetric(uploaded!.parsed.bbox.yLen, 2)} m`],
                        ['Height (Z)', `${formatMetric(uploaded!.parsed.bbox.zLen, 2)} m`],
                        ['Components', String(uploaded!.parsed.geoms.length)],
                        ...(uploadedAnalysis.wingSummary
                          ? [
                              ['Reference Wing Area', `${formatMetric(uploadedAnalysis.wingSummary.sRefM2, 2)} m²`],
                              ['Aspect Ratio (AR)', formatMetric(uploadedAnalysis.wingSummary.aspectRatio, 2)],
                              ['Mean Aerodynamic Chord', `${formatMetric(uploadedAnalysis.wingSummary.macM, 2)} m`],
                              ['Taper Ratio (λ)', formatMetric(uploadedAnalysis.wingSummary.taperRatio, 2)],
                              ['Sweep', `${formatMetric(uploadedAnalysis.wingSummary.sweepC4Deg, 1)}°`],
                              ['Avg Thickness (t/c)', `${(uploadedAnalysis.wingSummary.avgThicknessRatio * 100).toFixed(1)}%`],
                            ]
                          : []),
                      ].map(([k, v]) => (
                        <div key={k} className="flex items-center justify-between py-2.5">
                          <dt className="text-slate-600">{k}</dt>
                          <dd className="font-mono tabular-nums text-slate-900">{v}</dd>
                        </div>
                      ))}
                    </dl>
                  </div>

                  <div className="space-y-4">
                    <h2 className="text-sm font-semibold text-slate-900">Automated Checks</h2>
                    <div className="space-y-2.5">
                      {uploadedAnalysis.diagnostics.map((d) => (
                        <div
                          key={d.id}
                          className="flex items-start gap-2.5 rounded-lg border border-slate-100 bg-slate-50/70 p-3 text-xs"
                        >
                          {d.severity === 'ok' ? (
                            <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                          ) : (
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" aria-hidden="true" />
                          )}
                          <div>
                            <div className="font-medium text-slate-900">{d.title}</div>
                            <p className="mt-0.5 text-slate-600 leading-relaxed">{d.detail}</p>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                </>
              ) : (
                <>
                  <div className="space-y-4">
                    <h2 className="text-sm font-semibold text-slate-900">
                      Published Dimensions &amp; Gate Envelope
                    </h2>
                    <dl className="divide-y divide-slate-100 text-xs">
                      {Object.entries(builtin.published_macro_dims).map(([key, val]) => {
                        const meta = DIM_LABELS[key];
                        const formatted =
                          typeof val === 'number'
                            ? `${formatMetric(val, 2)}${meta?.unit ? ` ${meta.unit}` : ''}`
                            : String(val);
                        return (
                          <div key={key} className="flex items-start justify-between gap-4 py-2.5">
                            <dt className="text-slate-600">{meta?.label ?? key}</dt>
                            <dd className="text-right font-mono tabular-nums text-slate-900 max-w-xs break-words">
                              {formatted}
                            </dd>
                          </div>
                        );
                      })}
                    </dl>
                  </div>

                  <div className="space-y-4">
                    <h2 className="text-sm font-semibold text-slate-900">Architecture &amp; Provenance</h2>
                    <div className="space-y-3 text-xs text-slate-600 leading-relaxed">
                      <p>
                        {builtin.tank_architecture === 'twin_internal_aft_cylinders'
                          ? 'Twin insulated LNG cylinders sit inside the aft cargo barrel. Outer wetted area changes by +0.27%, keeping VLM L/Dw essentially unchanged while displacing aft cargo volume.'
                          : selectedId === '767-300f'
                            ? 'A 27.6 m dorsal fairing preserves the full main cargo deck. Wetted area increases +5.82%, while canted winglets raise VLM L/Dw from 21.37 to 22.00 at 2°.'
                            : 'A dorsal fairing preserves the main cargo deck. Wetted area increases +5.93%, while winglets raise VLM L/Dw from 20.99 to 21.48 at 2°.'}
                      </p>
                      <div className="rounded-lg border border-slate-100 bg-slate-50/70 p-3.5 font-mono text-[11px] text-slate-700 space-y-1">
                        <div>Clean: {builtin.clean.prefix}.vsp3</div>
                        <div>LNG: {builtin.lng.prefix}.vsp3</div>
                        <div>Solver: OpenVSP {bundle.openvsp_version}</div>
                      </div>
                      <Link
                        to="/guide"
                        search={{ airframe: selectedId }}
                        className="inline-block text-xs font-medium text-blue-600 hover:text-blue-800"
                      >
                        Read full metric &amp; formula guide →
                      </Link>
                    </div>
                  </div>
                </>
              )}
              </div>
            </div>
          )}
        </div>
      </section>

      {isUploaded && uploadedAnalysis && (
        <p className="text-[11px] text-slate-500">
          {uploadedAnalysis.notes[0]}
        </p>
      )}

      <TradeStudyModal
        open={tradeModalOpen}
        onClose={() => setTradeModalOpen(false)}
        rows={tradeStudyRows}
        activeId={selectedId}
        onSelectModel={handleSelectModel}
      />

      <DesignReviewReport
        open={reportOpen}
        onClose={() => setReportOpen(false)}
        title={title}
        provenance={provenanceText}
        fileName={isUploaded ? uploaded!.fileName : `${activeVariant.prefix}.vsp3`}
        variant={activeVariant}
        model={blueprintModel}
        rulePack={activeRulePack}
        snapshotUrl={lastViewerSnapshotUrl}
        lodLabel={
          isUploaded
            ? uploadedAnalysis?.peakLod
              ? `${uploadedAnalysis.peakLod.lod.toFixed(2)} (peak)`
              : '—'
            : lod2Primary !== undefined
              ? `${lod2Primary.toFixed(2)} (@ 2°)`
              : '—'
        }
      />
    </main>
  );
}
