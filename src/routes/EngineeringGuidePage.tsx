import { useEffect, useMemo, useState } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { Link, useNavigate, useSearch } from '@tanstack/react-router';
import { ArrowLeft, Box, Calculator, Compass, Lightbulb } from 'lucide-react';
import { AirframeSelector } from '../components/AirframeSelector';
import {
  METRIC_CATEGORY_LABELS,
  METRIC_GUIDE_LIST,
  type MetricCategory,
  type MetricId,
} from '../data/metricGlossary';
import { aeroBundleQueryOptions } from '../queries/aeroQueries';
import { formatArchitectureLabel } from '../utils/aeroMath';

/**
 * Plain-English Engineering Guide route (`/guide`) explaining every metric,
 * formula, intuition analogy, and its relevance to the Dream With Us PCSSII-LNG design.
 */
export function EngineeringGuidePage() {
  const { data: bundle } = useSuspenseQuery(aeroBundleQueryOptions());
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as {
    topic?: string;
    airframe?: string;
  };

  const airframeEntries = useMemo(
    () =>
      Object.entries(bundle.airframes).map(([id, record]) => ({
        id,
        label: record.name,
      })),
    [bundle]
  );

  const uploadedActive = search.airframe && !bundle.airframes[search.airframe] ? search.airframe : undefined;
  const selectedId =
    search.airframe && bundle.airframes[search.airframe]
      ? search.airframe
      : airframeEntries[0]?.id ?? '';
  const selectedAirframe = bundle.airframes[selectedId] ?? bundle.airframes[airframeEntries[0].id];
  const backAirframeId = uploadedActive ?? selectedId;

  const [categoryFilter, setCategoryFilter] = useState<'all' | MetricCategory>('all');
  const highlightedTopic = search.topic as MetricId | undefined;

  useEffect(() => {
    if (!highlightedTopic) return;
    setCategoryFilter('all');
    const el = document.getElementById(`topic-${highlightedTopic}`);
    if (el) {
      el.scrollIntoView({ behavior: 'smooth', block: 'center' });
    }
  }, [highlightedTopic]);

  const filteredTopics = useMemo(
    () =>
      categoryFilter === 'all'
        ? METRIC_GUIDE_LIST
        : METRIC_GUIDE_LIST.filter((item) => item.category === categoryFilter),
    [categoryFilter]
  );

  return (
    <main className="mx-auto max-w-7xl space-y-6 px-4 py-6 sm:space-y-8 sm:px-6 sm:py-8">
      {/* Top Navigation & Live Airframe Context Switcher */}
      <div className="flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
        <div className="space-y-2 max-w-3xl">
          <div className="flex flex-wrap items-center gap-3 text-xs">
            <Link
              to="/"
              search={{ airframe: backAirframeId }}
              className="inline-flex items-center gap-1 font-medium text-blue-700 hover:text-blue-900"
            >
              <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
              Back to Explorer
            </Link>
            <span className="text-slate-300">|</span>
            <Link
              to="/viewer"
              search={{ airframe: backAirframeId, variant: uploadedActive ? undefined : 'lng' }}
              className="inline-flex items-center gap-1 font-medium text-slate-600 hover:text-slate-900"
            >
              <Box className="h-3.5 w-3.5" aria-hidden="true" />
              Inspect in 3D
            </Link>
          </div>
          <h1 className="text-2xl font-semibold tracking-tight text-slate-900 sm:text-3xl">
            Plain-English Guide to Every Metric &amp; Formula
          </h1>
          <p className="text-sm text-slate-600 leading-relaxed">
            No aerospace background required. Pick an aircraft on the right to see live Clean vs.
            PCSSII-LNG numbers inside every explanation and learn how each measurement shapes the{' '}
            <strong className="font-semibold text-slate-900">Dream With Us</strong> cryogenic
            freighter design.
          </p>
        </div>

        <AirframeSelector
          options={airframeEntries}
          selectedId={selectedId}
          onSelect={(id) =>
            void navigate({
              to: '/guide',
              search: { topic: search.topic, airframe: id },
              replace: true,
            })
          }
        />
      </div>

      {/* Mission Brief: Why All This Matters for "Dream With Us" */}
      <section className="space-y-5 rounded-lg border border-blue-200 bg-white p-4 sm:p-6">
        <div className="flex flex-wrap items-start justify-between gap-4 border-b border-slate-100 pb-4">
          <div className="space-y-1">
            <div className="text-xs font-semibold text-blue-700">
              Big Picture — The &ldquo;Dream With Us&rdquo; (PCSSII-LNG) Design Challenge
            </div>
            <h2 className="text-lg font-semibold text-slate-900">
              Why Converting Cargo Jets to Liquid Methane Needs Every Number on This Site
            </h2>
          </div>
          <span className="font-mono text-xs text-slate-500">
            Active Airframe: {selectedAirframe.name} ({formatArchitectureLabel(selectedAirframe.tank_architecture)})
          </span>
        </div>

        <div className="grid grid-cols-1 gap-4 md:grid-cols-3 text-xs leading-relaxed text-slate-600">
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <div className="font-semibold text-slate-900">1. Fuel Takes 4× More Volume</div>
            <p>
              Cryogenic Liquid Natural Gas (-162 °C) cannot fit inside thin aircraft wings like
              Jet-A kerosene. We must house large insulated AlLi-2195 cylinders either inside a{' '}
              <strong className="text-slate-800">rooftop dorsal fairing</strong> (767-300F &amp;
              A300F) or <strong className="text-slate-800">inside the aft cargo bay</strong>{' '}
              (MD-11F).
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <div className="font-semibold text-slate-900">2. Skin Area &amp; Shape Govern Range</div>
            <p>
              Adding an exterior fairing grows{' '}
              <strong className="text-slate-800">Wetted Area (Swet)</strong> and{' '}
              <strong className="text-slate-800">Parasite Drag (f)</strong>. Adding{' '}
              <strong className="text-slate-800">winglets</strong> counters that penalty, keeping
              cruise <strong className="text-slate-800">L/Dw</strong> within ~1% of legacy Jet-A
              freighters.
            </p>
          </div>
          <div className="rounded-md border border-slate-200 bg-slate-50 p-4 space-y-1.5">
            <div className="font-semibold text-slate-900">3. Must Fit Existing Airport Gates</div>
            <p>
              Every modification must stay strictly under{' '}
              <strong className="text-slate-800">FAA ADG IV</strong> airport limits (wingspan under{' '}
              <span className="font-mono text-slate-900">52.12 m</span>, tail height under{' '}
              <span className="font-mono text-slate-900">18.29 m</span>) so Dream With Us airlines
              can operate without airport gate upgrades.
            </p>
          </div>
        </div>
      </section>

      {/* Topic Jump Bar & Category Filter */}
      <section className="space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <div className="flex w-full min-w-0 items-center gap-1 overflow-x-auto rounded-lg border border-slate-200 bg-white p-1 lg:w-auto">
            <button
              type="button"
              onClick={() => setCategoryFilter('all')}
              className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                categoryFilter === 'all'
                  ? 'bg-slate-900 text-white'
                  : 'text-slate-600 hover:text-slate-900'
              }`}
            >
              All Concepts ({METRIC_GUIDE_LIST.length})
            </button>
            {(Object.keys(METRIC_CATEGORY_LABELS) as MetricCategory[]).map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setCategoryFilter(cat)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
                  categoryFilter === cat
                    ? 'bg-slate-900 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {METRIC_CATEGORY_LABELS[cat]}
              </button>
            ))}
          </div>

          <div className="text-xs text-slate-500">
            Jump directly from any <span className="font-medium text-slate-700">?</span> icon across
            the dashboard
          </div>
        </div>

        {/* Deep-Dive Concept Cards */}
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          {filteredTopics.map((item) => {
            const isHighlighted = item.id === highlightedTopic;
            const liveVal = item.liveSummary?.(selectedAirframe);

            return (
              <article
                key={item.id}
                id={`topic-${item.id}`}
                className={`min-w-0 space-y-4 rounded-lg border bg-white p-4 transition-all sm:p-6 ${
                  isHighlighted
                    ? 'border-blue-500 ring-2 ring-blue-100 shadow-sm'
                    : 'border-slate-200'
                }`}
              >
                <div className="flex items-start justify-between gap-3 border-b border-slate-100 pb-3">
                  <div className="min-w-0">
                    <div className="text-[11px] font-medium text-blue-700">
                      {METRIC_CATEGORY_LABELS[item.category]}
                    </div>
                    <h3 className="mt-0.5 text-base font-semibold text-slate-900">{item.term}</h3>
                    <div className="text-xs text-slate-500">{item.plainTitle}</div>
                  </div>
                  <span className="max-w-24 shrink-0 break-words rounded bg-slate-100 px-2 py-0.5 text-right font-mono text-[11px] text-slate-700">
                    {item.unit}
                  </span>
                </div>

                {liveVal && (
                  <div className="break-words rounded-md border border-slate-200 bg-slate-50 px-3 py-2 font-mono text-xs tabular-nums text-slate-800">
                    <span className="font-sans font-semibold text-slate-600 mr-2">
                      {selectedAirframe.name}:
                    </span>
                    {liveVal}
                  </div>
                )}

                <div className="space-y-3 text-xs leading-relaxed text-slate-600">
                  <div>
                    <span className="font-semibold text-slate-900">What it means: </span>
                    {item.explanation}
                  </div>

                  <div className="flex items-start gap-2 rounded-md bg-amber-50/70 border border-amber-200/70 p-3 text-slate-700">
                    <Lightbulb className="h-4 w-4 shrink-0 text-amber-600 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="font-semibold text-slate-900">Everyday Analogy: </span>
                      {item.analogy}
                    </div>
                  </div>

                  <div className="flex items-start gap-2 rounded-md bg-slate-50 border border-slate-200 p-3 text-slate-700">
                    <Calculator
                      className="h-4 w-4 shrink-0 text-slate-500 mt-0.5"
                      aria-hidden="true"
                    />
                    <div className="min-w-0 w-full space-y-1.5">
                      <div>
                        <span className="font-semibold text-slate-900">How it&apos;s calculated: </span>
                        {item.howCalculated}
                      </div>
                      {item.formula && (
                        <div className="rounded bg-white border border-slate-200 px-2.5 py-1.5 font-mono text-[11px] text-slate-900 overflow-x-auto">
                          {item.formula}
                        </div>
                      )}
                      <div className="text-[11px] text-slate-500">
                        <strong className="text-slate-700">How to read it:</strong> {item.howToRead}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-start gap-2 rounded-md bg-blue-50/80 border border-blue-200 p-3 text-slate-800">
                    <Compass className="h-4 w-4 shrink-0 text-blue-700 mt-0.5" aria-hidden="true" />
                    <div>
                      <span className="font-semibold text-blue-900">
                        Why it matters for Dream With Us:{' '}
                      </span>
                      {item.dreamWithUsRelevance}
                    </div>
                  </div>
                </div>
              </article>
            );
          })}
        </div>
      </section>
    </main>
  );
}
