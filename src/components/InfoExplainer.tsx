import { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { Link } from '@tanstack/react-router';
import { HelpCircle } from 'lucide-react';
import { METRIC_GLOSSARY, type MetricId } from '../data/metricGlossary';

interface InfoExplainerProps {
  metricId: MetricId;
  label?: string;
  airframeId?: string;
  align?: 'left' | 'right' | 'center';
  compact?: boolean;
  className?: string;
}

interface TooltipCoords {
  top: number;
  left: number;
  width: number;
  placement: 'bottom' | 'top';
}

/**
 * Portal-backed hover/focus explainer popover paired with click-through navigation to `/guide`.
 * Never clips inside overflow-x tables or overflow-hidden viewports.
 */
export function InfoExplainer({
  metricId,
  label,
  airframeId,
  align = 'left',
  compact = false,
  className = '',
}: InfoExplainerProps) {
  const triggerRef = useRef<HTMLAnchorElement | null>(null);
  const [open, setOpen] = useState(false);
  const [coords, setCoords] = useState<TooltipCoords | null>(null);
  const entry = METRIC_GLOSSARY[metricId];

  const updatePosition = useCallback(() => {
    const el = triggerRef.current;
    if (!el) return;
    const rect = el.getBoundingClientRect();
    const margin = 12;
    const tooltipWidth = Math.min(310, window.innerWidth - margin * 2);
    const estimatedHeight = 205;

    const spaceBelow = window.innerHeight - rect.bottom;
    const placement: 'bottom' | 'top' =
      spaceBelow >= estimatedHeight + margin || rect.top < estimatedHeight + margin
        ? 'bottom'
        : 'top';

    const rawTop = placement === 'bottom' ? rect.bottom + 8 : rect.top - 8;
    let rawLeft =
      align === 'right'
        ? rect.right - tooltipWidth
        : align === 'center'
          ? rect.left + rect.width / 2 - tooltipWidth / 2
          : rect.left;

    rawLeft = Math.max(margin, Math.min(window.innerWidth - tooltipWidth - margin, rawLeft));
    setCoords({ top: rawTop, left: rawLeft, width: tooltipWidth, placement });
  }, [align]);

  useEffect(() => {
    if (!open) return undefined;
    updatePosition();
    window.addEventListener('scroll', updatePosition, true);
    window.addEventListener('resize', updatePosition);
    return () => {
      window.removeEventListener('scroll', updatePosition, true);
      window.removeEventListener('resize', updatePosition);
    };
  }, [open, updatePosition]);

  return (
    <span
      className={`inline-flex max-w-full min-w-0 items-center gap-1 ${className}`}
      onMouseEnter={() => {
        updatePosition();
        setOpen(true);
      }}
      onMouseLeave={() => setOpen(false)}
      onFocus={() => {
        updatePosition();
        setOpen(true);
      }}
      onBlur={() => setOpen(false)}
    >
      <Link
        ref={triggerRef}
        to="/guide"
        search={{ topic: metricId, airframe: airframeId }}
        className={`group inline-flex max-w-full min-w-0 items-center gap-1 rounded transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-blue-600 ${
          compact
            ? 'text-inherit hover:text-blue-700'
            : 'border-b border-dotted border-slate-400 hover:border-blue-600 hover:text-blue-700'
        }`}
        aria-label={`Explain ${entry.term}`}
      >
        {label && <span className="min-w-0 break-words">{label}</span>}
        <HelpCircle
          className={`shrink-0 text-slate-400 group-hover:text-blue-600 transition-colors ${
            compact ? 'h-3 w-3' : 'h-3.5 w-3.5'
          }`}
          aria-hidden="true"
        />
      </Link>

      {open &&
        coords &&
        typeof document !== 'undefined' &&
        createPortal(
          <div
            role="tooltip"
            style={{
              position: 'fixed',
              top: coords.top,
              left: coords.left,
              width: coords.width,
              transform: coords.placement === 'top' ? 'translateY(-100%)' : undefined,
            }}
            className="pointer-events-none z-50 rounded-lg border border-slate-700 bg-slate-900 p-3.5 text-left text-xs text-slate-100 shadow-2xl"
          >
            <div className="flex items-start justify-between gap-2">
              <div className="font-semibold text-white leading-snug">{entry.plainTitle}</div>
              <span className="shrink-0 font-mono text-[10px] text-blue-300">{entry.unit}</span>
            </div>
            <p className="mt-1.5 text-slate-300 leading-relaxed font-normal font-sans">
              {entry.shortHover}
            </p>
            <div className="mt-2.5 border-t border-slate-700/80 pt-2">
              <div className="text-[10px] font-semibold uppercase tracking-wide text-blue-300">
                Dream With Us Relevance
              </div>
              <p className="mt-0.5 text-slate-200 leading-relaxed font-normal font-sans">
                {entry.dreamWithUsQuick}
              </p>
            </div>
            <div className="mt-2 text-[11px] font-medium text-blue-400">
              Click to view formula &amp; calculation →
            </div>
          </div>,
          document.body
        )}
    </span>
  );
}
