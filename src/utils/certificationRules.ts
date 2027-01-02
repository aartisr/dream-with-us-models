/**
 * Airport gate and certification envelope rule packs (FAA ADG III-VI, ICAO Code C-E, Custom).
 * Evaluates active aircraft bounding dimensions with exact per-axis clearance and pass/fail status.
 */

export interface CertificationRulePack {
  id: string;
  label: string;
  shortLabel: string;
  maxSpanM: number;
  maxHeightM: number | null;
  maxLengthM: number | null;
  description: string;
}

export const CERTIFICATION_RULE_PACKS: readonly CertificationRulePack[] = [
  {
    id: 'adg-iii',
    label: 'FAA ADG III',
    shortLabel: 'ADG III',
    maxSpanM: 36.0,
    maxHeightM: 13.7,
    maxLengthM: 45.0,
    description: 'Regional / narrowbody gate box (≤ 36.0 m span, ≤ 13.7 m tail height).',
  },
  {
    id: 'adg-iv',
    label: 'FAA ADG IV',
    shortLabel: 'ADG IV',
    maxSpanM: 52.12,
    maxHeightM: 18.29,
    maxLengthM: 65.0,
    description: 'Widebody freighter gate box (≤ 52.12 m span, ≤ 18.29 m tail height).',
  },
  {
    id: 'adg-v',
    label: 'FAA ADG V',
    shortLabel: 'ADG V',
    maxSpanM: 65.0,
    maxHeightM: 20.0,
    maxLengthM: 76.0,
    description: 'Large widebody gate box (≤ 65.0 m span, ≤ 20.0 m tail height).',
  },
  {
    id: 'adg-vi',
    label: 'FAA ADG VI',
    shortLabel: 'ADG VI',
    maxSpanM: 80.0,
    maxHeightM: 24.4,
    maxLengthM: 80.0,
    description: 'Super-heavy gate box (≤ 80.0 m span, ≤ 24.4 m tail height).',
  },
  {
    id: 'icao-c',
    label: 'ICAO Code C',
    shortLabel: 'ICAO C',
    maxSpanM: 36.0,
    maxHeightM: null,
    maxLengthM: null,
    description: 'International aerodrome Code C wingspan limit (≤ 36.0 m).',
  },
  {
    id: 'icao-d',
    label: 'ICAO Code D',
    shortLabel: 'ICAO D',
    maxSpanM: 52.0,
    maxHeightM: null,
    maxLengthM: null,
    description: 'International aerodrome Code D wingspan limit (≤ 52.0 m).',
  },
  {
    id: 'icao-e',
    label: 'ICAO Code E',
    shortLabel: 'ICAO E',
    maxSpanM: 65.0,
    maxHeightM: null,
    maxLengthM: null,
    description: 'International aerodrome Code E wingspan limit (≤ 65.0 m).',
  },
  {
    id: 'custom',
    label: 'Custom Box',
    shortLabel: 'Custom',
    maxSpanM: 52.0,
    maxHeightM: 18.0,
    maxLengthM: 65.0,
    description: 'User-defined launch rail, hangar, or trailer clearance box.',
  },
];

export interface CustomGateDims {
  maxSpanM: number;
  maxHeightM: number | null;
  maxLengthM: number | null;
}

export interface AxisComplianceResult {
  axis: 'span' | 'height' | 'length';
  label: string;
  actualM: number;
  limitM: number | null;
  clearanceM: number | null;
  pass: boolean;
}

export interface RuleEvaluationResult {
  pack: CertificationRulePack;
  allPass: boolean;
  axes: AxisComplianceResult[];
}

export function getRulePackById(id: string, customDims?: CustomGateDims): CertificationRulePack {
  const base =
    CERTIFICATION_RULE_PACKS.find((p) => p.id === id) ??
    CERTIFICATION_RULE_PACKS[1];
  if (base.id === 'custom' && customDims) {
    return {
      ...base,
      maxSpanM: Math.max(0.5, customDims.maxSpanM),
      maxHeightM: customDims.maxHeightM !== null ? Math.max(0.5, customDims.maxHeightM) : null,
      maxLengthM: customDims.maxLengthM !== null ? Math.max(0.5, customDims.maxLengthM) : null,
    };
  }
  return base;
}

export function evaluateRulePack(
  pack: CertificationRulePack,
  dims: { spanM: number; heightM: number; lengthM: number }
): RuleEvaluationResult {
  const axes: AxisComplianceResult[] = [
    {
      axis: 'span',
      label: 'Wingspan',
      actualM: dims.spanM,
      limitM: pack.maxSpanM,
      clearanceM: pack.maxSpanM - dims.spanM,
      pass: dims.spanM <= pack.maxSpanM + 1e-3,
    },
    {
      axis: 'height',
      label: 'Height',
      actualM: dims.heightM,
      limitM: pack.maxHeightM,
      clearanceM: pack.maxHeightM !== null ? pack.maxHeightM - dims.heightM : null,
      pass: pack.maxHeightM === null || dims.heightM <= pack.maxHeightM + 1e-3,
    },
    {
      axis: 'length',
      label: 'Length',
      actualM: dims.lengthM,
      limitM: pack.maxLengthM,
      clearanceM: pack.maxLengthM !== null ? pack.maxLengthM - dims.lengthM : null,
      pass: pack.maxLengthM === null || dims.lengthM <= pack.maxLengthM + 1e-3,
    },
  ];

  return {
    pack,
    allPass: axes.every((a) => a.pass),
    axes,
  };
}
