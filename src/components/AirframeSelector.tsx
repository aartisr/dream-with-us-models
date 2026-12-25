interface AirframeOption {
  id: string;
  label: string;
}

interface AirframeSelectorProps {
  options: readonly AirframeOption[];
  selectedId: string;
  onSelect: (id: string) => void;
}

/**
 * Config-driven segmented selector supporting any number of airframes.
 */
export function AirframeSelector({ options, selectedId, onSelect }: AirframeSelectorProps) {
  return (
    <div
      className="flex flex-wrap items-center gap-1 rounded-lg border border-slate-200 bg-white p-1"
      role="tablist"
      aria-label="Airframe selection"
    >
      {options.map((item) => {
        const active = item.id === selectedId;
        return (
          <button
            key={item.id}
            type="button"
            role="tab"
            aria-selected={active}
            onClick={() => onSelect(item.id)}
            className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap shrink-0 ${
              active
                ? 'bg-slate-900 text-white'
                : 'text-slate-600 hover:bg-slate-100 hover:text-slate-900'
            }`}
          >
            {item.label}
          </button>
        );
      })}
    </div>
  );
}
