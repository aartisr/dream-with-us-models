import { Link, useRouterState } from '@tanstack/react-router';
import { Upload } from 'lucide-react';
import { useUnits } from '../context/UnitContext';

interface HeaderBarProps {
  activeAirframe?: string;
  onOpenUpload: () => void;
}

/**
 * Calm, strict 3-zone top navigation bar:
 * Zone 1: single-line wordmark · Zone 2: 3 concise links · Zone 3: 1 primary Upload CTA.
 */
export function HeaderBar({ activeAirframe, onOpenUpload }: HeaderBarProps) {
  const { units, toggleUnits } = useUnits();
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isViewer = pathname === '/viewer';
  const isGuide = pathname === '/guide';
  const isExplorer = !isViewer && !isGuide;

  return (
    <header className="sticky top-0 z-30 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-14 max-w-7xl items-center justify-between gap-4 px-4 sm:px-6">
        <Link
          to="/"
          search={activeAirframe ? { airframe: activeAirframe } : {}}
          className="text-sm font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0 sm:text-base"
        >
          OpenVSP Studio
        </Link>

        <nav className="flex items-center gap-4 text-xs sm:gap-7 sm:text-sm" aria-label="Primary navigation">
          <Link
            to="/"
            search={activeAirframe ? { airframe: activeAirframe } : {}}
            className={`inline-flex h-14 items-center border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              isExplorer
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Explorer
          </Link>
          <Link
            to="/viewer"
            search={activeAirframe ? { airframe: activeAirframe, variant: 'lng' } : { variant: 'lng' }}
            className={`inline-flex h-14 items-center border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              isViewer
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            3D Viewer
          </Link>
          <Link
            to="/guide"
            search={activeAirframe ? { airframe: activeAirframe } : {}}
            className={`inline-flex h-14 items-center border-b-2 whitespace-nowrap shrink-0 transition-colors ${
              isGuide
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            Guide
          </Link>
        </nav>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={toggleUnits}
            title="Switch display units between SI (metric) and Imperial (ft / lb / ktas / nm)"
            className="inline-flex h-9 items-center rounded-lg border border-slate-200 bg-slate-50 px-2.5 font-mono text-[11px] font-medium text-slate-700 hover:bg-slate-100 transition-colors whitespace-nowrap"
          >
            <span className={units === 'si' ? 'font-semibold text-blue-700' : 'text-slate-400'}>SI</span>
            <span className="mx-1 text-slate-300">|</span>
            <span className={units === 'imperial' ? 'font-semibold text-blue-700' : 'text-slate-400'}>IMP</span>
          </button>

          <button
            type="button"
            onClick={onOpenUpload}
            className="inline-flex h-9 items-center gap-1.5 rounded-lg bg-slate-900 px-3.5 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 sm:px-4"
          >
            <Upload className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden">Upload</span>
            <span className="hidden sm:inline">Upload .vsp3</span>
          </button>
        </div>
      </div>
    </header>
  );
}
