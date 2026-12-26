import { useMemo, useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { Box } from 'lucide-react';
import { AirframeSelector } from '../components/AirframeSelector';
import { DataTable, type TableColumn } from '../components/DataTable';
import { DimensionsPanel } from '../components/DimensionsPanel';
import { MetricCard } from '../components/MetricCard';
import { PolarChart, type PolarMetricKey } from '../components/PolarChart';
import { aeroBundleQueryOptions } from '../queries/aeroQueries';
import type { CompGeomEntry, ParasiteComponent, PolarPoint } from '../types/aero';
import { findPolarAtAoA, formatDeltaPct, formatMetric } from '../utils/aeroMath';

interface PairedPolarRow {
  aoa_deg: number;
  clean: PolarPoint;
  lng?: PolarPoint;
}

/**
 * Primary Aero Explorer route displaying Mach 0.80 polars, CompGeom, and parasite drag tables.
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
      render: (r) => <span className="font-medium text-slate-900">{r.aoa_deg.toFixed(1)}</span>,
    },
    {
      key: 'clean_cl',
      header: 'Clean CLw',
      align: 'right',
      render: (r) => <span className="text-slate-700">{r.clean.cl_w.toFixed(4)}</span>,
    },
    {
      key: 'lng_cl',
      header: 'LNG CLw',
      align: 'right',
      render: (r) => (
        <span className="text-blue-700">{r.lng ? r.lng.cl_w.toFixed(4) : '—'}</span>
      ),
    },
    {
      key: 'clean_cd',
      header: 'Clean CDw',
      align: 'right',
      render: (r) => <span className="text-slate-700">{r.clean.cd_w.toFixed(5)}</span>,
    },
    {
      key: 'lng_cd',
      header: 'LNG CDw',
      align: 'right',
      render: (r) => (
        <span className="text-blue-700">{r.lng ? r.lng.cd_w.toFixed(5) : '—'}</span>
      ),
    },
    {
      key: 'clean_lod',
      header: 'Clean L/Dw',
      align: 'right',
      render: (r) => <span className="text-slate-900">{r.clean.lod_w.toFixed(2)}</span>,
    },
    {
      key: 'lng_lod',
      header: 'LNG L/Dw',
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
      align: 'right',
      render: (c) => <span className="text-slate-700">{formatMetric(c.theo_area_m2)}</span>,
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
      render: (c) => <span className="text-slate-700">{formatMetric(c.theo_vol_m3)}</span>,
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
      render: (c) => <span className="text-slate-800">{c.name}</span>,
      footer: 'Totals',
    },
    {
      key: 'swet',
      header: 'Swet (m²)',
      align: 'right',
      render: (c) => <span className="text-slate-700">{formatMetric(c.s_wet_m2)}</span>,
    },
    {
      key: 'ff',
      header: 'FF',
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.ff.toFixed(3)}</span>,
    },
    {
      key: 'cf',
      header: 'Cf',
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.cf.toFixed(5)}</span>,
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
      render: (c) => <span className="text-slate-700">{c.cd0.toFixed(5)}</span>,
      footer: activeVariant.parasite_drag.totals.cd0_form.toFixed(5),
    },
    {
      key: 'pct',
      header: 'Share',
      align: 'right',
      render: (c) => <span className="text-slate-700">{c.pct_total.toFixed(2)}%</span>,
      footer: '100.00%',
    },
  ];

  return (
    <main className="mx-auto max-w-7xl px-6 py-8 space-y-8">
      <section id="overview" className="space-y-6">
        <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div className="space-y-2 max-w-3xl">
            <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500">
              <span>OpenVSP {bundle.openvsp_version}</span>
              <span aria-hidden="true">·</span>
              <span>Mach 0.80 VSPAERO Thin-Surface VLM</span>
              <span aria-hidden="true">·</span>
              <span>Schema v{bundle.schema_version}</span>
            </div>
            <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl text-balance">
              Widebody Cryogenic Freighter Geometry & Aero Bundle
            </h1>
            <p className="text-sm text-slate-600 leading-relaxed">{bundle.notes}</p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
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
          </div>
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <MetricCard
            label="CompGeom Wetted Area"
            value={formatMetric(selected.lng.comp_geom.totals.wet_area_m2)}
            unit="m²"
            comparisonLabel={`Clean ${formatMetric(selected.clean.comp_geom.totals.wet_area_m2)} m² (${formatDeltaPct(selected.clean.comp_geom.totals.wet_area_m2, selected.lng.comp_geom.totals.wet_area_m2)})`}
          />
          <MetricCard
            label="CompGeom Wet Volume"
            value={formatMetric(selected.lng.comp_geom.totals.wet_vol_m3)}
            unit="m³"
            comparisonLabel={`Clean ${formatMetric(selected.clean.comp_geom.totals.wet_vol_m3)} m³ (${formatDeltaPct(selected.clean.comp_geom.totals.wet_vol_m3, selected.lng.comp_geom.totals.wet_vol_m3)})`}
          />
          <MetricCard
            label="Parasite Drag Area (f)"
            value={formatMetric(selected.lng.parasite_drag.totals.f_m2, 4)}
            unit="m²"
            comparisonLabel={`Clean ${formatMetric(selected.clean.parasite_drag.totals.f_m2, 4)} m² (${formatDeltaPct(selected.clean.parasite_drag.totals.f_m2, selected.lng.parasite_drag.totals.f_m2)})`}
          />
          <MetricCard
            label="VSPAERO L/Dw (M 0.80, 2°)"
            value={formatMetric(lod2Lng, 2)}
            unit="wake"
            accent
            comparisonLabel={`Clean ${formatMetric(lod2Clean, 2)} (${formatDeltaPct(lod2Clean, lod2Lng)})`}
          />
        </div>
      </section>

      <section id="analysis" className="rounded-lg border border-slate-200 bg-white p-6 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 border-b border-slate-200 pb-4">
          <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
            {(
              [
                ['polar', 'VSPAERO Polar'],
                ['compgeom', 'CompGeom Breakdown'],
                ['parasite', 'Parasite Drag Build-Up'],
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
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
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
            <div className="flex items-center gap-1 rounded-lg bg-slate-100 p-1">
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
            />
            <DataTable
              columns={polarColumns}
              rows={pairedPolarRows}
              rowKey={(r) => String(r.aoa_deg)}
            />
          </div>
        )}

        {activeTab === 'compgeom' && (
          <DataTable
            columns={compGeomColumns}
            rows={activeVariant.comp_geom.components}
            rowKey={(c) => c.name}
            showFooter
          />
        )}

        {activeTab === 'parasite' && (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 font-mono tabular-nums">
              <span>Mach {activeVariant.parasite_drag.conditions.mach}</span>
              <span aria-hidden="true">·</span>
              <span>Alt {formatMetric(activeVariant.parasite_drag.conditions.altitude_m, 0)} m</span>
              <span aria-hidden="true">·</span>
              <span>Vinf {formatMetric(activeVariant.parasite_drag.conditions.vinf_m_s, 1)} m/s</span>
              <span aria-hidden="true">·</span>
              <span>Sref {formatMetric(activeVariant.parasite_drag.conditions.s_ref_m2, 2)} m²</span>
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

      <DimensionsPanel airframe={selected} />
    </main>
  );
}
