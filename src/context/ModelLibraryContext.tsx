import {
  createContext,
  type ReactNode,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useState,
} from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import { aeroBundleQueryOptions } from '../queries/aeroQueries';
import type { AeroBundle, AirframeRecord, CompGeomEntry, ParasiteComponent, PolarPoint } from '../types/aero';
import type { ParsedVsp3Model } from '../types/vsp3';
import {
  analyzeVsp3Model,
  type AnalyzedVsp3Result,
  FLIGHT_CONDITION_PRESETS,
  type FlightCondition,
  tryParseCompGeomCsv,
  tryParseParasiteCsv,
  tryParsePolarFile,
} from '../utils/vsp3Analyzer';
import {
  type CertificationRulePack,
  type CustomGateDims,
  getRulePackById,
} from '../utils/certificationRules';
import { parseVsp3Xml } from '../utils/vsp3Parser';
import { exportWorkspaceBundle, parseWorkspaceBundle } from '../utils/workspaceCodec';

const STORAGE_KEY = 'openvsp_studio_uploads_v1';
const MAX_PERSIST_BYTES = 2_400_000;

export interface UploadedSidecars {
  compGeom?: { totals: CompGeomEntry; components: CompGeomEntry[]; fileName: string };
  parasite?: { totals: { f_m2: number; cd0_form: number }; components: ParasiteComponent[]; fileName: string };
  polar?: { points: PolarPoint[]; fileName: string };
}

export interface UploadedModelRecord {
  id: string;
  name: string;
  fileName: string;
  rawXml: string;
  parsed: ParsedVsp3Model;
  sizeBytes: number;
  uploadedAt: string;
  sidecars: UploadedSidecars;
}

interface PersistedUpload {
  id: string;
  name: string;
  fileName: string;
  rawXml: string;
  sizeBytes: number;
  uploadedAt: string;
  sidecars: UploadedSidecars;
}

export interface ModelSummaryItem {
  id: string;
  label: string;
  origin: 'builtin' | 'uploaded';
  fileName?: string;
}

export interface UploadBatchResult {
  addedIds: string[];
  sidecarsAttached: string[];
  errors: string[];
}

interface ModelLibraryContextValue {
  bundle: AeroBundle;
  builtinIds: string[];
  uploadedModels: UploadedModelRecord[];
  allModelOptions: ModelSummaryItem[];
  flightCondition: FlightCondition;
  setFlightCondition: (fc: FlightCondition) => void;
  rulePackId: string;
  setRulePackId: (id: string) => void;
  customGateDims: CustomGateDims;
  setCustomGateDims: (dims: CustomGateDims) => void;
  activeRulePack: CertificationRulePack;
  lastViewerSnapshotUrl: string | null;
  setLastViewerSnapshotUrl: (url: string | null) => void;
  isUploadOpen: boolean;
  openUpload: () => void;
  closeUpload: () => void;
  uploadFiles: (files: FileList | File[], targetModelId?: string) => Promise<UploadBatchResult>;
  importWorkspaceFile: (file: File) => Promise<{ importedCount: number; error?: string }>;
  removeUploadedModel: (id: string) => void;
  getUploadedModel: (id?: string) => UploadedModelRecord | undefined;
  getBuiltinAirframe: (id?: string) => AirframeRecord | undefined;
  getAnalyzedUpload: (id: string) => AnalyzedVsp3Result | undefined;
  resolveActiveId: (requestedId?: string) => string;
  saveVariantFromXml: (name: string, fileName: string, rawXml: string) => string;
  exportWorkspace: () => void;
  exportModelJson: (activeId: string) => void;
}

const ModelLibraryContext = createContext<ModelLibraryContextValue | null>(null);

function makeSlug(name: string): string {
  const cleaned = name
    .replace(/\.vsp3$/i, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 32);
  return cleaned || 'model';
}

function loadPersistedUploads(): UploadedModelRecord[] {
  if (typeof window === 'undefined') return [];
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return [];
    const items = JSON.parse(raw) as PersistedUpload[];
    if (!Array.isArray(items)) return [];
    const restored: UploadedModelRecord[] = [];
    for (const item of items) {
      try {
        const parsed = parseVsp3Xml(item.rawXml, item.fileName);
        restored.push({
          id: item.id,
          name: item.name || parsed.vehicleName || item.fileName,
          fileName: item.fileName,
          rawXml: item.rawXml,
          parsed,
          sizeBytes: item.sizeBytes,
          uploadedAt: item.uploadedAt,
          sidecars: item.sidecars ?? {},
        });
      } catch {
        // Skip corrupted entries quietly
      }
    }
    return restored;
  } catch {
    return [];
  }
}

function persistUploads(records: UploadedModelRecord[]) {
  if (typeof window === 'undefined') return;
  try {
    const payload: PersistedUpload[] = records.map((r) => ({
      id: r.id,
      name: r.name,
      fileName: r.fileName,
      rawXml: r.rawXml,
      sizeBytes: r.sizeBytes,
      uploadedAt: r.uploadedAt,
      sidecars: r.sidecars,
    }));
    const serialized = JSON.stringify(payload);
    if (serialized.length <= MAX_PERSIST_BYTES) {
      window.localStorage.setItem(STORAGE_KEY, serialized);
    }
  } catch {
    // Quota exceeded or storage disabled — keep in memory for the session
  }
}

function applySidecarsToAnalysis(
  base: AnalyzedVsp3Result,
  sidecars: UploadedSidecars
): AnalyzedVsp3Result {
  const hasAny = Boolean(sidecars.compGeom || sidecars.parasite || sidecars.polar);
  if (!hasAny) return base;

  const variant = {
    ...base.variant,
    comp_geom: sidecars.compGeom
      ? { totals: sidecars.compGeom.totals, components: sidecars.compGeom.components }
      : base.variant.comp_geom,
    parasite_drag: sidecars.parasite
      ? {
          conditions: base.variant.parasite_drag.conditions,
          totals: sidecars.parasite.totals,
          components: sidecars.parasite.components,
        }
      : base.variant.parasite_drag,
    polar_m080: sidecars.polar ? sidecars.polar.points : base.variant.polar_m080,
  };

  let peakLod = base.peakLod;
  if (sidecars.polar && sidecars.polar.points.length > 0) {
    peakLod = sidecars.polar.points.reduce<{ aoa_deg: number; lod: number } | null>(
      (best, pt) => (!best || pt.lod_w > best.lod ? { aoa_deg: pt.aoa_deg, lod: pt.lod_w } : best),
      null
    );
  }

  const attachedList = [
    sidecars.compGeom ? sidecars.compGeom.fileName : null,
    sidecars.parasite ? sidecars.parasite.fileName : null,
    sidecars.polar ? sidecars.polar.fileName : null,
  ].filter(Boolean) as string[];

  return {
    ...base,
    variant,
    peakLod,
    hasWing: base.hasWing || variant.polar_m080.length > 0,
    sourceKind: 'imported_csv',
    notes: [
      `Overlaying imported OpenVSP output file(s): ${attachedList.join(', ')}.`,
      'Metrics without an attached solver file remain physics-based estimates from the .vsp3 geometry.',
    ],
  };
}

export function ModelLibraryProvider({ children }: { children: ReactNode }) {
  const { data: bundle } = useSuspenseQuery(aeroBundleQueryOptions());
  const [uploadedModels, setUploadedModels] = useState<UploadedModelRecord[]>(() =>
    loadPersistedUploads()
  );
  const [flightCondition, setFlightCondition] = useState<FlightCondition>(
    FLIGHT_CONDITION_PRESETS[0]
  );
  const [rulePackId, setRulePackId] = useState<string>('adg-iv');
  const [customGateDims, setCustomGateDims] = useState<CustomGateDims>({
    maxSpanM: 52,
    maxHeightM: 18,
    maxLengthM: 65,
  });
  const activeRulePack = useMemo(
    () => getRulePackById(rulePackId, customGateDims),
    [rulePackId, customGateDims]
  );
  const [lastViewerSnapshotUrl, setLastViewerSnapshotUrl] = useState<string | null>(null);
  const [isUploadOpen, setIsUploadOpen] = useState(false);

  useEffect(() => {
    persistUploads(uploadedModels);
  }, [uploadedModels]);

  const builtinIds = useMemo(() => Object.keys(bundle.airframes), [bundle]);

  const analyzedMap = useMemo(() => {
    const map = new Map<string, AnalyzedVsp3Result>();
    for (const rec of uploadedModels) {
      const base = analyzeVsp3Model(rec.parsed, flightCondition);
      map.set(rec.id, applySidecarsToAnalysis(base, rec.sidecars));
    }
    return map;
  }, [uploadedModels, flightCondition]);

  const allModelOptions = useMemo<ModelSummaryItem[]>(() => {
    const builtins: ModelSummaryItem[] = builtinIds.map((id) => ({
      id,
      label: bundle.airframes[id].name,
      origin: 'builtin',
    }));
    const uploads: ModelSummaryItem[] = uploadedModels.map((u) => ({
      id: u.id,
      label: u.name,
      origin: 'uploaded',
      fileName: u.fileName,
    }));
    return [...uploads, ...builtins];
  }, [builtinIds, bundle, uploadedModels]);

  const openUpload = useCallback(() => setIsUploadOpen(true), []);
  const closeUpload = useCallback(() => setIsUploadOpen(false), []);

  const uploadFiles = useCallback(
    async (fileInput: FileList | File[], targetModelId?: string): Promise<UploadBatchResult> => {
      const files = Array.from(fileInput);
      const addedIds: string[] = [];
      const sidecarsAttached: string[] = [];
      const errors: string[] = [];

      const vspFiles: File[] = [];
      const sidecarFiles: File[] = [];

      for (const f of files) {
        const lower = f.name.toLowerCase();
        if (lower.endsWith('.vsp3') || lower.endsWith('.xml')) {
          vspFiles.push(f);
        } else if (lower.endsWith('.csv') || lower.endsWith('.polar') || lower.endsWith('.txt')) {
          sidecarFiles.push(f);
        } else {
          errors.push(`Unsupported file type: ${f.name}. Upload .vsp3 models or OpenVSP .csv/.polar files.`);
        }
      }

      const newlyAdded: UploadedModelRecord[] = [];
      for (const file of vspFiles) {
        try {
          const text = await file.text();
          const parsed = parseVsp3Xml(text, file.name);
          const slug = makeSlug(file.name);
          const uniqueId = `upload-${slug}-${Date.now().toString(36).slice(-4)}`;
          const record: UploadedModelRecord = {
            id: uniqueId,
            name: parsed.vehicleName && parsed.vehicleName !== 'Unnamed' ? parsed.vehicleName : file.name.replace(/\.vsp3$/i, ''),
            fileName: file.name,
            rawXml: text,
            parsed,
            sizeBytes: file.size,
            uploadedAt: new Date().toISOString(),
            sidecars: {},
          };
          newlyAdded.push(record);
          addedIds.push(uniqueId);
        } catch (err) {
          errors.push(err instanceof Error ? err.message : `Failed to parse ${file.name}.`);
        }
      }

      // Attach any CSV / .polar files either to a newly added model, the target model, or latest upload
      const pendingSidecars: Array<{ targetId: string; fileName: string; kind: 'compGeom' | 'parasite' | 'polar'; payload: unknown }> = [];
      if (sidecarFiles.length > 0) {
        const fallbackTarget = newlyAdded[0]?.id ?? targetModelId ?? uploadedModels[0]?.id;
        if (!fallbackTarget) {
          errors.push('Upload a .vsp3 model first before attaching solver .csv or .polar files.');
        } else {
          for (const sf of sidecarFiles) {
            try {
              const text = await sf.text();
              const lower = sf.name.toLowerCase();
              if (lower.endsWith('.polar')) {
                const polar = tryParsePolarFile(text);
                if (polar) {
                  pendingSidecars.push({ targetId: fallbackTarget, fileName: sf.name, kind: 'polar', payload: { points: polar, fileName: sf.name } });
                  sidecarsAttached.push(sf.name);
                } else {
                  errors.push(`Could not recognize polar columns in ${sf.name}.`);
                }
              } else {
                const cg = tryParseCompGeomCsv(text);
                const pd = cg ? null : tryParseParasiteCsv(text);
                const pl = !cg && !pd ? tryParsePolarFile(text) : null;
                if (cg) {
                  pendingSidecars.push({ targetId: fallbackTarget, fileName: sf.name, kind: 'compGeom', payload: { ...cg, fileName: sf.name } });
                  sidecarsAttached.push(sf.name);
                } else if (pd) {
                  pendingSidecars.push({ targetId: fallbackTarget, fileName: sf.name, kind: 'parasite', payload: { ...pd, fileName: sf.name } });
                  sidecarsAttached.push(sf.name);
                } else if (pl) {
                  pendingSidecars.push({ targetId: fallbackTarget, fileName: sf.name, kind: 'polar', payload: { points: pl, fileName: sf.name } });
                  sidecarsAttached.push(sf.name);
                } else {
                  errors.push(`Unrecognized OpenVSP CSV format in ${sf.name}.`);
                }
              }
            } catch {
              errors.push(`Could not read ${sf.name}.`);
            }
          }
        }
      }

      if (newlyAdded.length > 0 || pendingSidecars.length > 0) {
        setUploadedModels((prev) => {
          const merged = [...newlyAdded, ...prev];
          if (pendingSidecars.length === 0) return merged;
          return merged.map((rec) => {
            const matches = pendingSidecars.filter((s) => s.targetId === rec.id);
            if (matches.length === 0) return rec;
            const nextSidecars = { ...rec.sidecars };
            for (const m of matches) {
              if (m.kind === 'compGeom') nextSidecars.compGeom = m.payload as UploadedSidecars['compGeom'];
              if (m.kind === 'parasite') nextSidecars.parasite = m.payload as UploadedSidecars['parasite'];
              if (m.kind === 'polar') nextSidecars.polar = m.payload as UploadedSidecars['polar'];
            }
            return { ...rec, sidecars: nextSidecars };
          });
        });
      }

      return { addedIds, sidecarsAttached, errors };
    },
    [uploadedModels]
  );

  const importWorkspaceFile = useCallback(async (file: File): Promise<{ importedCount: number; error?: string }> => {
    try {
      const text = await file.text();
      const ws = parseWorkspaceBundle(text);
      const restored: UploadedModelRecord[] = [];
      for (const u of ws.uploads) {
        try {
          const parsed = parseVsp3Xml(u.rawXml, u.fileName);
          restored.push({
            id: u.id || `import-${makeSlug(u.fileName)}-${Date.now().toString(36).slice(-4)}`,
            name: u.name || parsed.vehicleName || u.fileName,
            fileName: u.fileName,
            rawXml: u.rawXml,
            parsed,
            sizeBytes: u.sizeBytes || u.rawXml.length,
            uploadedAt: u.uploadedAt || new Date().toISOString(),
            sidecars: (u.sidecars as UploadedSidecars) ?? {},
          });
        } catch {
          // Skip malformed entries inside bundle
        }
      }
      if (ws.rulePackId) setRulePackId(ws.rulePackId);
      if (ws.flightConditionId) {
        const fc = FLIGHT_CONDITION_PRESETS.find((p) => p.id === ws.flightConditionId);
        if (fc) setFlightCondition(fc);
      }
      if (restored.length > 0) {
        setUploadedModels((prev) => {
          const existingIds = new Set(prev.map((p) => p.id));
          const uniqueNew = restored.filter((r) => !existingIds.has(r.id));
          return [...uniqueNew, ...prev];
        });
      }
      return { importedCount: restored.length };
    } catch (err) {
      return {
        importedCount: 0,
        error: err instanceof Error ? err.message : 'Failed to import workspace bundle.',
      };
    }
  }, []);

  const removeUploadedModel = useCallback((id: string) => {
    setUploadedModels((prev) => prev.filter((r) => r.id !== id));
  }, []);

  const getUploadedModel = useCallback(
    (id?: string) => (id ? uploadedModels.find((r) => r.id === id) : undefined),
    [uploadedModels]
  );

  const getBuiltinAirframe = useCallback(
    (id?: string) => (id && bundle.airframes[id] ? bundle.airframes[id] : undefined),
    [bundle]
  );

  const getAnalyzedUpload = useCallback(
    (id: string) => analyzedMap.get(id),
    [analyzedMap]
  );

  const resolveActiveId = useCallback(
    (requestedId?: string) => {
      if (requestedId) {
        if (bundle.airframes[requestedId]) return requestedId;
        if (uploadedModels.some((u) => u.id === requestedId)) return requestedId;
      }
      return builtinIds[0] ?? uploadedModels[0]?.id ?? '';
    },
    [bundle, builtinIds, uploadedModels]
  );

  const saveVariantFromXml = useCallback((name: string, fileName: string, rawXml: string): string => {
    const parsed = parseVsp3Xml(rawXml, fileName);
    const id = `variant-${makeSlug(fileName)}-${Date.now().toString(36).slice(-4)}`;
    const record: UploadedModelRecord = {
      id,
      name,
      fileName,
      rawXml,
      parsed,
      sizeBytes: rawXml.length,
      uploadedAt: new Date().toISOString(),
      sidecars: {},
    };
    setUploadedModels((prev) => [record, ...prev]);
    return id;
  }, []);

  const exportWorkspace = useCallback(() => {
    exportWorkspaceBundle({
      schema: 'openvsp_studio_workspace_v1',
      exportedAt: new Date().toISOString(),
      rulePackId,
      flightConditionId: flightCondition.id,
      uploads: uploadedModels.map((u) => ({
        id: u.id,
        name: u.name,
        fileName: u.fileName,
        rawXml: u.rawXml,
        sizeBytes: u.sizeBytes,
        uploadedAt: u.uploadedAt,
        sidecars: u.sidecars,
      })),
    });
  }, [rulePackId, flightCondition, uploadedModels]);

  const exportModelJson = useCallback(
    (activeId: string) => {
      const upload = uploadedModels.find((u) => u.id === activeId);
      let payload: unknown = bundle;
      let downloadName = 'aero_bundle.json';

      if (upload) {
        const analysis = analyzedMap.get(upload.id);
        payload = {
          fileName: upload.fileName,
          vehicleName: upload.name,
          uploadedAt: upload.uploadedAt,
          vspVersion: upload.parsed.vspVersion,
          bbox: upload.parsed.bbox,
          analysis,
        };
        downloadName = `${makeSlug(upload.fileName)}_analysis.json`;
      }

      const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = downloadName;
      a.click();
      URL.revokeObjectURL(url);
    },
    [bundle, uploadedModels, analyzedMap]
  );

  const value = useMemo<ModelLibraryContextValue>(
    () => ({
      bundle,
      builtinIds,
      uploadedModels,
      allModelOptions,
      flightCondition,
      setFlightCondition,
      rulePackId,
      setRulePackId,
      customGateDims,
      setCustomGateDims,
      activeRulePack,
      lastViewerSnapshotUrl,
      setLastViewerSnapshotUrl,
      isUploadOpen,
      openUpload,
      closeUpload,
      uploadFiles,
      importWorkspaceFile,
      removeUploadedModel,
      getUploadedModel,
      getBuiltinAirframe,
      getAnalyzedUpload,
      resolveActiveId,
      saveVariantFromXml,
      exportWorkspace,
      exportModelJson,
    }),
    [
      bundle,
      builtinIds,
      uploadedModels,
      allModelOptions,
      flightCondition,
      rulePackId,
      customGateDims,
      activeRulePack,
      lastViewerSnapshotUrl,
      isUploadOpen,
      openUpload,
      closeUpload,
      uploadFiles,
      importWorkspaceFile,
      removeUploadedModel,
      getUploadedModel,
      getBuiltinAirframe,
      getAnalyzedUpload,
      resolveActiveId,
      saveVariantFromXml,
      exportWorkspace,
      exportModelJson,
    ]
  );

  return <ModelLibraryContext.Provider value={value}>{children}</ModelLibraryContext.Provider>;
}

export function useModelLibrary(): ModelLibraryContextValue {
  const ctx = useContext(ModelLibraryContext);
  if (!ctx) {
    throw new Error('useModelLibrary must be used within a ModelLibraryProvider.');
  }
  return ctx;
}
