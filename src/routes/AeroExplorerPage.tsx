import { useMemo, useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { BookOpen, Box } from 'lucide-react';
import { AirframeSelector } from '../components/AirframeSelector';
import { DataTable, type TableColumn } from '../components/DataTable';
import { DimensionsPanel } from '../components/DimensionsPanel';
import { InfoExplainer } from '../components/InfoExplainer';
import { MetricCard } from '../components/MetricCard';
import { PolarChart, type PolarMetricKey } from '../components/PolarChart';
import { aeroBundleQueryOptions } from '../queries/aeroQueries';
import type { CompGeomEntry, ParasiteComponent, PolarPoint } from '../types/aero';
import {
  findPolarAtAoA,
  formatArchitectureLabel,
  formatDeltaPct,
  formatMetric,
} from '../utils/aeroMath';

interface PairedPolarRow {
  aoa_deg: number;
  clean: PolarPoint;
  lng?: PolarPoint;
}

/**
 * Primary Aero Explorer route displaying Mach 0.80 polars, CompGeom, and parasite drag tables
 * with plain-English hover tooltips, calculation breakdowns, and Dream With Us trade relevance.
 */
export function AeroExplorerPage() {
  const { data: bundle } = useSuspenseQuery(aeroBundleQueryOptions());
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { airframe?: string };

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

  const [activeTab, setActiveTab] = useState<'polar' | 'compgeom' | 'parasite'>('polar');
  const [polarMetric, setPolarMetric] = useState<PolarMetricKey>('lod_w');
  const [variantView, setVariantView] = useState<'lng' | 'clean'>('lng');

  const selected = bundle.airframes[selectedId] ?? bundle.airframes[airframeEntries[0].id];
  const activeVariant = variantView === 'lng' ? selected.lng : selected.clean;

  const handleSelectAirframe = (id: string) => {
    void navigate({
      to: '/',
      search: { airframe: id },
      replace: true,
    });
  };

  const lod2Clean = useMemo(
    () => findPolarAtAoA(selected.clean.polar_m080, 2.0)?.lod_w ?? 0,
    [selected]
  );
  const lod2Lng = useMemo(
    () => findPolarAtAoA(selected.lng.polar_m080, 2.0)?.lod_w ?? 0,
    [selected]
  );

  const pairedPolarRows = useMemo<PairedPolarRow[]>(
    () =>
      selected.clean.polar_m080.map((cp) => ({
        aoa_deg: cp.aoa_deg,
        clean: cp,
        lng: selected.lng.polar_m080.find((lp) => Math.abs(lp.aoa_deg - cp.aoa_deg) < 0.05),
      })),
    [selected]
  );

  const polarColumns: TableColumn<PairedPolarRow>[] = [
    {
      key: 'aoa',
      header: 'AoA (deg)',
      metricId: 'aoa_deg',
      airframeId: selectedId,
      render: (r) => <span className="font-medium text-slate-900">{r.aoa_deg.toFixed(1)}</span>,
    },
    {
      key: 'clean_cl',
      header: 'Clean CLw',
      metricId: 'vspaero_clw',
      airframeId: selectedId,
      align: 'right',
      render: (r) => <span className="text-slate-700">{r.clean.cl_w.toFixed(4)}</span>,
    },
    {
      key: 'lng_cl',
      header: 'LNG CLw',
      metricId: 'vspaero_clw',
      airframeId: selectedId,
      align: 'right',
      render: (r) => (
        <span className="text-blue-700">{r.lng ? r.lng.cl_w.toFixed(4) : '—'}</span>
      ),
    },
    {
      key: 'clean_cd',
      header: 'Clean CDw',
      metricId: 'vspaero_cdw',
      airframeId: selectedId,
      align: 'right',
      render: (r) => <span className="text-slate-700">{r.clean.cd_w.toFixed(5)}</span>,
    },
    {
      key: 'lng_cd',
      header: 'LNG CDw',
      metricId: 'vspaero_cdw',
      airframeId: selectedId,
      align: 'right',
      render: (r) => (
        <span className="text-blue-700">{r.lng ? r.lng.cd_w.toFixed(5) : '—'}</span>
      ),
    },
    {
      key: 'clean_lod',
      header: 'Clean L/Dw',
      metricId: 'vspaero_lod',
      airframeId: selectedId,
      align: 'right',
      render: (r) => <span className="text-slate-900">{r.clean.lod_w.toFixed(2)}</span>,
    },
    {
      key: 'lng_lod',
      header: 'LNG L/Dw',
      metricId: 'vspaero_lod',
      airframeId: selectedId,
      align: 'right',
      render: (r) => (
        <span className="font-medium text-blue-700">{r.lng ? r.lng.lod_w.toFixed(2) : '—'}</span>
      ),
    },
  ];

  const compGeomColumns: TableColumn<CompGeomEntry>[] = [
    {
      key: 'name',
      header: 'Component',
      render: (c) => <span className="text-slate-800">{c.name}</span>,
      footer: 'Totals',
    },
    {
      key: 'theo_area',
      header: 'Theo Area (m²)',
      metricId: 'compgeom_theo_area',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-700">{formatMetric(c.theo_area_m2)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.theo_area_m2),
    },
    {
      key: 'wet_area',
      header: 'Wet Area (m²)',
      metricId: 'compgeom_wet_area',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-900">{formatMetric(c.wet_area_m2)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.wet_area_m2),
    },
    {
      key: 'theo_vol',
      header: 'Theo Vol (m³)',
      metricId: 'compgeom_theo_vol',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-700">{formatMetric(c.theo_vol_m3)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.theo_vol_m3),
    },
    {
      key: 'wet_vol',
      header: 'Wet Vol (m³)',
      metricId: 'compgeom_wet_vol',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-900">{formatMetric(c.wet_vol_m3)}</span>,
      footer: formatMetric(activeVariant.comp_geom.totals.wet_vol_m3),
    },
  ];

  const parasiteColumns: TableColumn<ParasiteComponent>[] = [
    {
      key: 'name',
      header: 'Component',
      render: (c) => <span className="text-slate-800">{c.name}</span>,
      footer: 'Totals',
    },
    {
      key: 'swet',
      header: 'Swet (m²)',
      metricId: 'compgeom_wet_area',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-700">{formatMetric(c.s_wet_m2)}</span>,
    },
    {
      key: 'ff',
      header: 'FF',
      metricId: 'form_factor_ff',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.ff.toFixed(3)}</span>,
    },
    {
      key: 'cf',
      header: 'Cf',
      metricId: 'skin_friction_cf',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.cf.toFixed(5)}</span>,
    },
    {
      key: 'f',
      header: 'f (m²)',
      metricId: 'parasite_drag_area',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-900">{c.f_m2.toFixed(4)}</span>,
      footer: activeVariant.parasite_drag.totals.f_m2.toFixed(4),
    },
    {
      key: 'cd0',
      header: 'CD0',
      metricId: 'cd0_form',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.cd0.toFixed(5)}</span>,
      footer: activeVariant.parasite_drag.totals.cd0_form.toFixed(5),
    },
    {
      key: 'pct',
      header: 'Share',
      metricId: 'parasite_share',
      airframeId: selectedId,
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.pct_total.toFixed(2)}%</span>,
      footer: '100.00%',
    },
  ];

  const isInternalTwinTanks = selected.tank_architecture === 'twin_internal_aft_cylinders';

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-8">
      <section id="overview" className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>OpenVSP {bundle.openvsp_version}</span>
              <span aria-hidden="true">·</span>
              <InfoExplainer
                metricId="flight_conditions"
                label="Mach 0.80 VSPAERO Thin-Surface VLM"
                airframeId={selectedId}
                compact
              />
              <span aria-hidden="true">·</span>
              <InfoExplainer
                metricId="tank_architecture"
                label={formatArchitectureLabel(selected.tank_architecture)}
                airframeId={selectedId}
                compact
              />
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl text-balance">
              Widebody Cryogenic Freighter Geometry &amp; Aero Bundle
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">
              Comparing legacy Jet-A cargo planes against our{' '}
              <strong className="font-semibold text-slate-900">Dream With Us (PCSSII-LNG)</strong>{' '}
              liquid-methane conversions. Hover any <span className="font-medium text-slate-800">?</span>{' '}
              badge for a quick plain-English summary, or click it to open its step-by-step formula
              and aircraft design tradeoff.
            </p>
          </div>

          <div className="flex w-full flex-wrap items-center gap-3 lg:w-auto">
            <AirframeSelector
              options={airframeEntries}
              selectedId={selectedId}
              onSelect={handleSelectAirframe}
            />
            <Link
              to="/viewer"
              search={{ airframe: selectedId, variant: variantView }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-blue-50 px-3.5 py-2 text-xs font-medium text-blue-700 hover:bg-blue-100 transition-colors whitespace-nowrap shrink-0"
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              Inspect 3D Model
            </Link>
            <Link
              to="/guide"
              search={{ airframe: selectedId }}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-3.5 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors whitespace-nowrap shrink-0"
            >
              <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
              How to Read Everything
            </Link>
          </div>
        </div>

        {/* Dynamic "Dream With Us" Design Strategy Callout tailored to active airframe */}
        <div className="flex flex-col gap-2 rounded-lg border border-slate-200 bg-white px-4 py-4 sm:px-5 md:flex-row md:items-center md:justify-between">
          <div className="space-y-1 text-xs leading-relaxed text-slate-600 max-w-4xl">
            <div className="font-semibold text-slate-900">
              Dream With Us Tradeoff — {selected.name} ({formatArchitectureLabel(selected.tank_architecture)})
            </div>
            <p>
              {isInternalTwinTanks
                ? 'The MD-11F hides twin insulated LNG cylinders inside its aft cargo barrel. Outer wetted area grows 0.27% and lifting-surface VLM L/Dw remains 21.71 at 2°, while the tanks displace cargo volume.'
                : selectedId === '767-300f'
                  ? 'The 27.6 m dorsal spine preserves the 767 main cargo deck. Wetted area rises 5.82%, while winglets change lifting-surface VLM L/Dw from 21.37 to 22.00 at 2°. Installed aircraft drag requires separate allowances.'
                  : 'The A300 dorsal spine preserves its main cargo deck. Wetted area rises 5.93%, while winglets change lifting-surface VLM L/Dw from 20.99 to 21.48 at 2°. Installed aircraft drag requires separate allowances.'}
            </p>
          </div>
          <Link
            to="/guide"
            search={{ topic: 'tank_architecture', airframe: selectedId }}
            className="text-xs font-medium text-blue-600 hover:text-blue-800 whitespace-nowrap shrink-0"
          >
            Compare tank strategies →
          </Link>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="CompGeom Wetted Area"
            plainSubtitle="Outer skin touching rushing air (lower = less drag)"
            metricId="compgeom_wet_area"
            airframeId={selectedId}
            value={formatMetric(selected.lng.comp_geom.totals.wet_area_m2)}
            unit="m²"
            comparisonLabel={`Clean ${formatMetric(selected.clean.comp_geom.totals.wet_area_m2)} m² (${formatDeltaPct(selected.clean.comp_geom.totals.wet_area_m2, selected.lng.comp_geom.totals.wet_area_m2)})`}
          />
          <MetricCard
            label="CompGeom Wet Volume"
            plainSubtitle="True merged aircraft volume (shows cryo housing growth)"
            metricId="compgeom_wet_vol"
            airframeId={selectedId}
            value={formatMetric(selected.lng.comp_geom.totals.wet_vol_m3)}
            unit="m³"
            comparisonLabel={`Clean ${formatMetric(selected.clean.comp_geom.totals.wet_vol_m3)} m³ (${formatDeltaPct(selected.clean.comp_geom.totals.wet_vol_m3, selected.lng.comp_geom.totals.wet_vol_m3)})`}
          />
          <MetricCard
            label="Parasite Drag Area (f)"
            plainSubtitle="Equivalent flat-plate air resistance (lower = sleeker)"
            metricId="parasite_drag_area"
            airframeId={selectedId}
            value={formatMetric(selected.lng.parasite_drag.totals.f_m2, 4)}
            unit="m²"
            comparisonLabel={`Clean ${formatMetric(selected.clean.parasite_drag.totals.f_m2, 4)} m² (${formatDeltaPct(selected.clean.parasite_drag.totals.f_m2, selected.lng.parasite_drag.totals.f_m2)})`}
          />
          <MetricCard
            label="VSPAERO L/Dw (M 0.80, 2°)"
            plainSubtitle="Cruise gliding mileage (higher = further flight range)"
            metricId="vspaero_lod"
            airframeId={selectedId}
            value={formatMetric(lod2Lng, 2)}
            unit="wake"
            accent
            comparisonLabel={`Clean ${formatMetric(lod2Clean, 2)} (${formatDeltaPct(lod2Clean, lod2Lng)})`}
          />
        </div>
      </section>

      <section id="analysis" className="min-w-0 space-y-6 rounded-lg border border-slate-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 lg:w-auto">
            {(
              [
                ['polar', 'VSPAERO Polar (Flight Mileage)'],
                ['compgeom', 'CompGeom Breakdown (Skin & Volume)'],
                ['parasite', 'Parasite Drag Build-Up (By Part)'],
              ] as const
            ).map(([tabKey, tabLabel]) => (
              <button
                key={tabKey}
                type="button"
                onClick={() => setActiveTab(tabKey)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  activeTab === tabKey
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tabLabel}
              </button>
            ))}
          </div>

          {activeTab === 'polar' ? (
            <div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 sm:w-auto">
              {(
                [
                  ['lod_w', 'L/Dw vs AoA'],
                  ['cl_w', 'CLw vs AoA'],
                  ['cd_w', 'CDw vs AoA'],
                ] as const
              ).map(([mKey, mLabel]) => (
                <button
                  key={mKey}
                  type="button"
                  onClick={() => setPolarMetric(mKey)}
                  className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                    polarMetric === mKey
                      ? 'bg-white text-slate-900 shadow-xs'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {mLabel}
                </button>
              ))}
            </div>
          ) : (
            <div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg bg-slate-100 p-1 sm:w-auto">
              <button
                type="button"
                onClick={() => setVariantView('lng')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  variantView === 'lng'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                LNG Concept ({selected.lng.prefix})
              </button>
              <button
                type="button"
                onClick={() => setVariantView('clean')}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  variantView === 'clean'
                    ? 'bg-white text-slate-900 shadow-xs'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                Clean Baseline ({selected.clean.prefix})
              </button>
            </div>
          )}
        </div>

        {activeTab === 'polar' && (
          <div className="space-y-6">
            <PolarChart
              cleanPolar={selected.clean.polar_m080}
              lngPolar={selected.lng.polar_m080}
              metric={polarMetric}
              airframeId={selectedId}
            />
            <div className="space-y-2">
              <p className="text-xs text-slate-500">
                Each row tests a different pitch angle (<InfoExplainer metricId="aoa_deg" label="AoA" airframeId={selectedId} compact />) at Mach 0.80 cruise. Hover or click any column header below to see what that symbol means and how it&apos;s calculated.
              </p>
              <DataTable
                columns={polarColumns}
                rows={pairedPolarRows}
                rowKey={(r) => String(r.aoa_deg)}
              />
            </div>
          </div>
        )}

        {activeTab === 'compgeom' && (
          <div className="space-y-3">
            <p className="text-xs text-slate-500 leading-relaxed">
              Part-by-part geometry budget from OpenVSP CompGeom. Compare{' '}
              <InfoExplainer metricId="compgeom_theo_area" label="Theo Area" airframeId={selectedId} compact /> vs.{' '}
              <InfoExplainer metricId="compgeom_wet_area" label="Wet Area" airframeId={selectedId} compact /> — internal parts like{' '}
              <span className="font-mono text-slate-700">LNG_Vessel</span> show high theoretical volume while sitting hidden inside the outer fairing (near-zero wet area).
            </p>
            <DataTable
              columns={compGeomColumns}
              rows={activeVariant.comp_geom.components}
              rowKey={(c) => c.name}
              showFooter
            />
          </div>
        )}

        {activeTab === 'parasite' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-4 text-xs text-slate-600">
              <div className="flex flex-wrap items-center gap-4 font-mono tabular-nums">
                <InfoExplainer
                  metricId="flight_conditions"
                  label={`Mach ${activeVariant.parasite_drag.conditions.mach}`}
                  airframeId={selectedId}
                  compact
                />
                <span aria-hidden="true">·</span>
                <span>Cruise Alt {formatMetric(activeVariant.parasite_drag.conditions.altitude_m, 0)} m (FL370)</span>
                <span aria-hidden="true">·</span>
                <span>True Airspeed {formatMetric(activeVariant.parasite_drag.conditions.vinf_m_s, 1)} m/s</span>
                <span aria-hidden="true">·</span>
                <span>Wing Area Sref {formatMetric(activeVariant.parasite_drag.conditions.s_ref_m2, 2)} m²</span>
              </div>
              <span className="text-[11px] text-slate-500">
                Formula: f = Swet × FF × Q × Cf (hover column headers for details)
              </span>
            </div>
            <DataTable
              columns={parasiteColumns}
              rows={activeVariant.parasite_drag.components}
              rowKey={(c) => c.name}
              showFooter
            />
          </div>
        )}
      </section>

      <DimensionsPanel airframe={selected} airframeId={selectedId} />
    </main>
  );
}
