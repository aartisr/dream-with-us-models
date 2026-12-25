import { Download } from 'lucide-react';

interface HeaderBarProps {
  title: string;
  onExportJson: () => void;
}

/**
 * Three-zone navigation header adhering to single-row layout discipline.
 */
export function HeaderBar({ title, onExportJson }: HeaderBarProps) {
  return (
    <header className="border-b border-slate-200 bg-white">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-6 py-4">
        <a
          href="#overview"
          className="text-base font-semibold tracking-tight text-slate-900 whitespace-nowrap shrink-0"
        >
          {title}
        </a>

        <nav className="hidden md:flex items-center gap-6 text-sm text-slate-600">
          <a href="#overview" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Overview
          </a>
          <a href="#analysis" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Aerodynamics
          </a>
          <a href="#dimensions" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Dimensions
          </a>
          <a href="#workflow" className="hover:text-slate-900 transition-colors whitespace-nowrap shrink-0">
            Pipeline
          </a>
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
