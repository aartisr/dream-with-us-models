import { useMemo, useRef, useState } from 'react';
import { Download, Image as ImageIcon } from 'lucide-react';
import type { ParsedVsp3Model } from '../types/vsp3';
import {
  downloadSvgAsPng,
  downloadSvgElement,
  type ProjectedPolygon,
  projectVsp3Blueprint,
} from '../utils/blueprintProjector';
import { type CertificationRulePack, evaluateRulePack } from '../utils/certificationRules';

interface BlueprintViewProps {
  model: ParsedVsp3Model;
  rulePack: CertificationRulePack | null;
}

type ThemeMode = 'mono' | 'classic';

function toSvgPath(pts: Array<[number, number]>, mapX: (x: number) => number, mapY: (y: number) => number): string {
  if (pts.length === 0) return '';
  return pts.map(([x, y], i) => `${i === 0 ? 'M' : 'L'} ${mapX(x).toFixed(2)} ${mapY(y).toFixed(2)}`).join(' ') + ' Z';
}

function getPolyStyle(role: ProjectedPolygon['fillRole'], theme: ThemeMode) {
  if (theme === 'classic') {
    if (role === 'cryo') return { fill: 'rgba(16, 185, 129, 0.25)', stroke: '#6ee7b7', width: 1.1 };
    if (role === 'fairing') return { fill: 'rgba(96, 165, 250, 0.22)', stroke: '#bfdbfe', width: 1.1 };
    if (role === 'nacelle') return { fill: 'rgba(255, 255, 255, 0.12)', stroke: '#e2e8f0', width: 1.0 };
    return { fill: 'rgba(255, 255, 255, 0.06)', stroke: '#ffffff', width: 1.1 };
  }
  if (role === 'cryo') return { fill: '#d1fae5', stroke: '#047857', width: 1.05 };
  if (role === 'fairing') return { fill: '#dbeafe', stroke: '#1d4ed8', width: 1.05 };
  if (role === 'nacelle') return { fill: '#cbd5e1', stroke: '#334155', width: 1.0 };
  if (role === 'wing' || role === 'tail') return { fill: '#f1f5f9', stroke: '#1e293b', width: 1.05 };
  return { fill: '#ffffff', stroke: '#0f172a', width: 1.2 };
}

/**
 * Publication-grade orthographic 3-view SVG blueprint (Top, Side, Front)
 * projected directly from any parsed .vsp3 model with outer CAD dimension lines.
 */
export function BlueprintView({ model, rulePack }: BlueprintViewProps) {
  const svgRef = useRef<SVGSVGElement | null>(null);
  const [theme, setTheme] = useState<ThemeMode>('mono');
  const [showGate, setShowGate] = useState<boolean>(true);

  const proj = useMemo(() => projectVsp3Blueprint(model), [model]);
  const ruleEval = useMemo(
    () =>
      rulePack
        ? evaluateRulePack(rulePack, {
            spanM: proj.spanM,
            heightM: proj.heightM,
            lengthM: proj.lengthM,
          })
        : null,
    [rulePack, proj]
  );

  // Shared physical scale (px/m) so Top, Side, and Front views align in true engineering proportion
  const W = 1040;
  const H = 640;
  const leftColW = 580;
  const rightColX = 635;
  const rightColW = 365;
  const pad = 42;

  const spanEff = showGate && rulePack ? Math.max(proj.spanM, rulePack.maxSpanM) : proj.spanM;
  const lenEff = showGate && rulePack?.maxLengthM ? Math.max(proj.lengthM, rulePack.maxLengthM) : proj.lengthM;
  const heightEff = showGate && rulePack?.maxHeightM ? Math.max(proj.heightM, rulePack.maxHeightM) : proj.heightM;

  const scaleTop = Math.min((leftColW - pad * 2) / lenEff, (340 - pad * 2) / spanEff);
  const scaleSide = Math.min((leftColW - pad * 2) / lenEff, (220 - pad * 2) / heightEff);
  const scaleFront = Math.min((rightColW - pad * 2) / spanEff, (260 - pad * 2) / heightEff);
  const pxPerM = Math.max(1.2, Math.min(scaleTop, scaleSide, scaleFront));

  const xMid = (proj.xMin + proj.xMax) * 0.5;
  const yMid = (proj.yMin + proj.yMax) * 0.5;
  const zMid = (proj.zMin + proj.zMax) * 0.5;

  // Panel origins
  const topCx = 20 + leftColW * 0.5;
  const topCy = 200;
  const sideCx = 20 + leftColW * 0.5;
  const sideCy = 478;
  const frontCx = rightColX + rightColW * 0.5;
  const frontCy = 295;

  const mapTopX = (x: number) => topCx + (x - xMid) * pxPerM;
  const mapTopY = (y: number) => topCy - (y - yMid) * pxPerM;
  const mapSideX = (x: number) => sideCx + (x - xMid) * pxPerM;
  const mapSideY = (z: number) => sideCy - (z - zMid) * pxPerM;
  const mapFrontX = (y: number) => frontCx + (y - yMid) * pxPerM;
  const mapFrontY = (z: number) => frontCy - (z - zMid) * pxPerM;

  const isClassic = theme === 'classic';
  const bg = isClassic ? '#0f2952' : '#ffffff';
  const ink = isClassic ? '#e2e8f0' : '#0f172a';
  const muted = isClassic ? '#93c5fd' : '#64748b';
  const gridStroke = isClassic ? 'rgba(147,197,253,0.14)' : '#f1f5f9';
  const borderStroke = isClassic ? 'rgba(191,219,254,0.35)' : '#cbd5e1';
  const gateColor = ruleEval && !ruleEval.allPass ? '#dc2626' : isClassic ? '#34d399' : '#059669';

  const slug = model.fileName.replace(/\.vsp3$/i, '').replace(/[^a-z0-9_-]/gi, '_');

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-3 text-xs">
        <div className="flex flex-wrap items-center gap-2">
          <div className="flex items-center gap-0.5 rounded-lg bg-slate-100 p-0.5">
            <button
              type="button"
              onClick={() => setTheme('mono')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                theme === 'mono' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Mono
            </button>
            <button
              type="button"
              onClick={() => setTheme('classic')}
              className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                theme === 'classic' ? 'bg-white text-slate-900 shadow-xs' : 'text-slate-600'
              }`}
            >
              Blueprint
            </button>
          </div>

          {rulePack && (
            <button
              type="button"
              onClick={() => setShowGate((g) => !g)}
              className={`rounded-lg border px-2.5 py-1 text-xs font-medium transition-colors ${
                showGate
                  ? 'border-emerald-200 bg-emerald-50 text-emerald-700'
                  : 'border-slate-200 bg-white text-slate-600'
              }`}
            >
              {rulePack.shortLabel} box
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => {
              if (svgRef.current) downloadSvgElement(svgRef.current, `${slug}_3view.svg`);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            SVG
          </button>
          <button
            type="button"
            onClick={() => {
              if (svgRef.current) downloadSvgAsPng(svgRef.current, `${slug}_3view.png`, 2);
            }}
            className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 bg-white px-2.5 py-1 text-xs font-medium text-slate-700 hover:bg-slate-50 transition-colors"
          >
            <ImageIcon className="h-3.5 w-3.5" aria-hidden="true" />
            PNG
          </button>
        </div>
      </div>

      <div className="max-w-full overflow-x-auto rounded-lg border border-slate-200">
        <svg
          ref={svgRef}
          viewBox={`0 0 ${W} ${H}`}
          className="h-auto w-full min-w-[680px] select-none sm:min-w-0"
          xmlns="http://www.w3.org/2000/svg"
          role="img"
          aria-label={`Orthographic 3-view engineering drawing of ${model.vehicleName}`}
        >
          <title>{model.vehicleName} — Orthographic 3-View Drawing</title>
          <rect x={0} y={0} width={W} height={H} fill={bg} />

          {/* Subtle drafting grid */}
          <defs>
            <pattern id="bp-grid" width="24" height="24" patternUnits="userSpaceOnUse">
              <path d="M 24 0 L 0 0 0 24" fill="none" stroke={gridStroke} strokeWidth={0.8} />
            </pattern>
          </defs>
          <rect x={16} y={16} width={W - 32} height={H - 32} fill="url(#bp-grid)" stroke={borderStroke} strokeWidth={1.2} />

          {/* Centerlines */}
          <line x1={32} x2={leftColW + 8} y1={topCy} y2={topCy} stroke={muted} strokeWidth={0.6} strokeDasharray="8 4 2 4" opacity={0.55} />
          <line x1={frontCx} x2={frontCx} y1={130} y2={445} stroke={muted} strokeWidth={0.6} strokeDasharray="8 4 2 4" opacity={0.55} />
          <line x1={32} x2={leftColW + 8} y1={mapSideY(proj.zMin)} y2={mapSideY(proj.zMin)} stroke={muted} strokeWidth={0.6} opacity={0.4} />
          <line x1={rightColX + 16} x2={W - 32} y1={mapFrontY(proj.zMin)} y2={mapFrontY(proj.zMin)} stroke={muted} strokeWidth={0.6} opacity={0.4} />

          {/* View labels */}
          <text x={32} y={40} fill={muted} fontSize={10} fontFamily="IBM Plex Mono, monospace" letterSpacing={1.2}>
            TOP PLANFORM (X–Y)
          </text>
          <text x={32} y={376} fill={muted} fontSize={10} fontFamily="IBM Plex Mono, monospace" letterSpacing={1.2}>
            SIDE ELEVATION (X–Z)
          </text>
          <text x={rightColX + 16} y={40} fill={muted} fontSize={10} fontFamily="IBM Plex Mono, monospace" letterSpacing={1.2}>
            FRONT VIEW (Y–Z)
          </text>

          {/* Optional Gate Box dashed overlays */}
          {showGate && rulePack && (
            <g stroke={gateColor} strokeWidth={1.1} strokeDasharray="5 4" fill="none" opacity={0.85}>
              <rect
                x={topCx - ((rulePack.maxLengthM ?? proj.lengthM) * 0.5) * pxPerM}
                y={topCy - (rulePack.maxSpanM * 0.5) * pxPerM}
                width={(rulePack.maxLengthM ?? proj.lengthM) * pxPerM}
                height={rulePack.maxSpanM * pxPerM}
              />
              {rulePack.maxHeightM !== null && (
                <>
                  <rect
                    x={sideCx - ((rulePack.maxLengthM ?? proj.lengthM) * 0.5) * pxPerM}
                    y={mapSideY(proj.zMin + rulePack.maxHeightM)}
                    width={(rulePack.maxLengthM ?? proj.lengthM) * pxPerM}
                    height={rulePack.maxHeightM * pxPerM}
                  />
                  <rect
                    x={frontCx - (rulePack.maxSpanM * 0.5) * pxPerM}
                    y={mapFrontY(proj.zMin + rulePack.maxHeightM)}
                    width={rulePack.maxSpanM * pxPerM}
                    height={rulePack.maxHeightM * pxPerM}
                  />
                </>
              )}
            </g>
          )}

          {/* Top Planform */}
          <g>
            {proj.topPolys.map((poly, i) => {
              const st = getPolyStyle(poly.fillRole, theme);
              return (
                <path
                  key={`top-${i}`}
                  d={toSvgPath(poly.points, mapTopX, mapTopY)}
                  fill={st.fill}
                  stroke={st.stroke}
                  strokeWidth={st.width}
                  strokeLinejoin="round"
                />
              );
            })}
          </g>

          {/* Side Elevation */}
          <g>
            {proj.sidePolys.map((poly, i) => {
              const st = getPolyStyle(poly.fillRole, theme);
              return (
                <path
                  key={`side-${i}`}
                  d={toSvgPath(poly.points, mapSideX, mapSideY)}
                  fill={st.fill}
                  stroke={st.stroke}
                  strokeWidth={st.width}
                  strokeLinejoin="round"
                />
              );
            })}
          </g>

          {/* Front View */}
          <g>
            {proj.frontPolys.map((poly, i) => {
              const st = getPolyStyle(poly.fillRole, theme);
              return (
                <path
                  key={`front-${i}`}
                  d={toSvgPath(poly.points, mapFrontX, mapFrontY)}
                  fill={st.fill}
                  stroke={st.stroke}
                  strokeWidth={st.width}
                  strokeLinejoin="round"
                />
              );
            })}
          </g>

          {/* Dimension callouts */}
          <g fontFamily="IBM Plex Mono, monospace" fontSize={10.5} fill={ink} stroke={muted} strokeWidth={0.85}>
            {/* Length along top view bottom */}
            <line x1={mapTopX(proj.xMin)} x2={mapTopX(proj.xMax)} y1={342} y2={342} />
            <line x1={mapTopX(proj.xMin)} x2={mapTopX(proj.xMin)} y1={336} y2={348} />
            <line x1={mapTopX(proj.xMax)} x2={mapTopX(proj.xMax)} y1={336} y2={348} />
            <text x={topCx} y={336} textAnchor="middle" stroke="none">
              L = {proj.lengthM.toFixed(2)} m
            </text>

            {/* Span along front view bottom */}
            <line x1={mapFrontX(proj.yMin)} x2={mapFrontX(proj.yMax)} y1={422} y2={422} />
            <line x1={mapFrontX(proj.yMin)} x2={mapFrontX(proj.yMin)} y1={416} y2={428} />
            <line x1={mapFrontX(proj.yMax)} x2={mapFrontX(proj.yMax)} y1={416} y2={428} />
            <text x={frontCx} y={416} textAnchor="middle" stroke="none">
              b = {proj.spanM.toFixed(2)} m
            </text>

            {/* Height along front view right */}
            <line x1={W - 44} x2={W - 44} y1={mapFrontY(proj.zMin)} y2={mapFrontY(proj.zMax)} />
            <line x1={W - 50} x2={W - 38} y1={mapFrontY(proj.zMin)} y2={mapFrontY(proj.zMin)} />
            <line x1={W - 50} x2={W - 38} y1={mapFrontY(proj.zMax)} y2={mapFrontY(proj.zMax)} />
            <text
              x={W - 52}
              y={(mapFrontY(proj.zMin) + mapFrontY(proj.zMax)) * 0.5}
              textAnchor="end"
              dominantBaseline="middle"
              stroke="none"
            >
              H = {proj.heightM.toFixed(2)} m
            </text>
          </g>

          {/* Title Block */}
          <g transform={`translate(${rightColX + 8}, ${H - 134})`}>
            <rect x={0} y={0} width={W - rightColX - 24} height={106} fill={isClassic ? 'rgba(15,23,42,0.45)' : '#f8fafc'} stroke={borderStroke} strokeWidth={1} />
            <line x1={0} x2={W - rightColX - 24} y1={46} y2={46} stroke={borderStroke} strokeWidth={0.8} />
            <line x1={0} x2={W - rightColX - 24} y1={76} y2={76} stroke={borderStroke} strokeWidth={0.8} />
            <text x={14} y={24} fill={ink} fontSize={14} fontWeight={600} fontFamily="Plus Jakarta Sans, sans-serif">
              {model.vehicleName}
            </text>
            <text x={14} y={39} fill={muted} fontSize={9.5} fontFamily="IBM Plex Mono, monospace">
              {model.fileName}
            </text>
            <text x={14} y={65} fill={ink} fontSize={10} fontFamily="IBM Plex Mono, monospace">
              {proj.lengthM.toFixed(2)} × {proj.spanM.toFixed(2)} × {proj.heightM.toFixed(2)} m
            </text>
            <text x={14} y={95} fill={muted} fontSize={9.5} fontFamily="IBM Plex Mono, monospace">
              SCALE 1 : {Math.round(1000 / Math.max(0.1, pxPerM))} · UNITS: METERS
            </text>
            {rulePack && ruleEval && (
              <text
                x={W - rightColX - 38}
                y={65}
                textAnchor="end"
                fill={gateColor}
                fontSize={10}
                fontWeight={600}
                fontFamily="IBM Plex Mono, monospace"
              >
                {rulePack.shortLabel}: {ruleEval.allPass ? 'PASS' : 'FAIL'}
              </text>
            )}
          </g>
        </svg>
      </div>
    </div>
  );
}
