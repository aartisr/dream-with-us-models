import { Link, useRouterState } from '@tanstack/react-router';
import { BookOpen, Box, Download, LineChart } from 'lucide-react';

interface HeaderBarProps {
  title: string;
  activeAirframe?: string;
  onExportJson: () => void;
}

/**
 * Three-zone top navigation header adhering to single-row layout discipline.
 */
export function HeaderBar({ title, activeAirframe, onExportJson }: HeaderBarProps) {
  const pathname = useRouterState({ select: (s) => s.location.pathname });
  const isViewer = pathname === '/viewer';
  const isGuide = pathname === '/guide';
  const isExplorer = !isViewer && !isGuide;

  return (
    <header className="h-16 border-b border-slate-200 bg-white">
      <div className="mx-auto flex h-full max-w-7xl items-center justify-between gap-8 px-6">
        <Link
          to="/"
          search={activeAirframe ? { airframe: activeAirframe } : {}}
          className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          {title}
        </Link>

        <nav className="flex items-center gap-6 text-sm" aria-label="Primary navigation">
          <Link
            to="/"
            search={activeAirframe ? { airframe: activeAirframe } : {}}
            className={`inline-flex items-center gap-1.5 py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              isExplorer
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <LineChart className="h-3.5 w-3.5" aria-hidden="true" />
            Aero Explorer
          </Link>
          <Link
            to="/viewer"
            search={activeAirframe ? { airframe: activeAirframe, variant: 'lng' } : { variant: 'lng' }}
            className={`inline-flex items-center gap-1.5 py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              isViewer
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <Box className="h-3.5 w-3.5" aria-hidden="true" />
            3D VSP3 Viewer
          </Link>
          <Link
            to="/guide"
            search={activeAirframe ? { airframe: activeAirframe } : {}}
            className={`inline-flex items-center gap-1.5 py-1 border-b-2 transition-colors whitespace-nowrap shrink-0 ${
              isGuide
                ? 'border-blue-600 font-medium text-slate-900'
                : 'border-transparent text-slate-600 hover:text-slate-900'
            }`}
          >
            <BookOpen className="h-3.5 w-3.5" aria-hidden="true" />
            Design Guide
          </Link>
        </nav>

        <div className="flex items-center shrink-0">
          <button
            type="button"
            onClick={onExportJson}
            className="inline-flex items-center gap-2 rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600"
          >
            <Download className="h-3.5 w-3.5" aria-hidden="true" />
            Export JSON
          </button>
        </div>
      </div>
    </header>
  );
}
