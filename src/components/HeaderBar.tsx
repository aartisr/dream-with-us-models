import { Link, useRouterState } from '@tanstack/react-router';
import { BookOpen, Box, Download, LineChart } from 'lucide-react';

interface HeaderBarProps {
  title: string;
  activeAirframe?: string;
  onExportJson: () => void;
}

/** Primary navigation with a compact second row on narrow screens. */
export function HeaderBar({ title, activeAirframe, onExportJson }: HeaderBarProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isViewer = pathname === '/viewer';
  const isGuide = pathname === '/guide';
  const isExplorer = !isViewer && !isGuide;

  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto grid max-w-7xl grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 px-4 py-2 sm:px-6 lg:flex lg:h-16 lg:justify-between lg:gap-5 lg:py-0">
        <Link
          to="/"
          search={activeAirframe ? { airframe: activeAirframe } : {}}
          aria-label={`${title}, by PCSS II Dream with Us Team`}
          className="flex min-w-0 flex-col text-sm font-semibold tracking-tight text-slate-900 sm:text-base lg:shrink-0"
        >
          <span className="truncate sm:hidden">PCSSII-LNG Models</span>
          <span className="hidden truncate sm:inline">{title}</span>
          <span className="hidden text-[10px] font-normal tracking-normal text-slate-500 lg:inline">
            By PCSS II <span className="font-semibold text-blue-700">Dream with Us</span> Team
          </span>
        </Link>

        <nav className="col-span-2 flex min-w-0 items-center justify-between gap-2 overflow-x-auto pt-2 text-xs sm:justify-start sm:gap-6 md:text-sm lg:col-auto lg:pt-0" aria-label="Primary navigation">
          <Link
            to="/"
            search={activeAirframe ? { airframe: activeAirframe } : {}}
            className={`inline-flex min-h-10 items-center gap-1.5 border-b-2 py-1 whitespace-nowrap transition-colors shrink-0 ${
              isExplorer
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <LineChart className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden">Explorer</span>
            <span className="hidden sm:inline">Aero Explorer</span>
          </Link>
          <Link
            to="/viewer"
            search={activeAirframe ? { airframe: activeAirframe, variant: 'lng' } : { variant: 'lng' }}
            className={`inline-flex min-h-10 items-center gap-1.5 border-b-2 py-1 whitespace-nowrap transition-colors shrink-0 ${
              isViewer
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden">3D Viewer</span>
            <span className="hidden sm:inline">3D VSP3 Viewer</span>
          </Link>
          <Link
            to="/guide"
            search={activeAirframe ? { airframe: activeAirframe } : {}}
            className={`inline-flex min-h-10 items-center gap-1.5 border-b-2 py-1 whitespace-nowrap transition-colors shrink-0 ${
              isGuide
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            <span className="sm:hidden">Guide</span>
            <span className="hidden sm:inline">Design Guide</span>
          </Link>
        </nav>

        <p className="col-span-2 pt-1 text-[11px] text-slate-500 lg:hidden">
          By PCSS II <span className="font-semibold text-blue-700">Dream with Us</span> Team
        </p>

        <div className="col-start-2 row-start-1 flex items-center justify-end shrink-0 lg:col-auto lg:row-auto">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex min-h-9 items-center gap-2 rounded-md bg-slate-900 px-3 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 sm:px-4"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      </div>
    </header>
  );
}
