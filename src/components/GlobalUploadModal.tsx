import { useEffect, useRef, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { AlertCircle, Box, CheckCircle2, FileUp, LineChart, Trash2, Upload, X } from 'lucide-react';
import { useModelLibrary } from '../context/ModelLibraryContext';

function formatBytes(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(1)} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(2)} MB`;
}

/**
 * Global Upload Modal accessible from any route (and triggered by header CTA or file drop).
 * Accepts .vsp3 models plus optional OpenVSP _CompGeom.csv, _ParasiteBuildUp.csv, and .polar files.
 */
export function GlobalUploadModal() {
  const {
    isUploadOpen,
    closeUpload,
    uploadFiles,
    importWorkspaceFile,
    uploadedModels,
    removeUploadedModel,
  } = useModelLibrary();
  const navigate = useNavigate();
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [isDragging, setIsDragging] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [errors, setErrors] = useState<string[]>([]);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);

  useEffect(() => {
    if (!isUploadOpen) {
      setErrors([]);
      setSuccessMsg(null);
      setIsDragging(false);
      return undefined;
    }
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') closeUpload();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isUploadOpen, closeUpload]);

  if (!isUploadOpen) return null;

  const handleFiles = async (files: FileList | File[]) => {
    if (!files || files.length === 0) return;
    setIsProcessing(true);
    setErrors([]);
    setSuccessMsg(null);

    const arr = Array.from(files);
    const jsonFiles = arr.filter((f) => f.name.toLowerCase().endsWith('.json'));
    const otherFiles = arr.filter((f) => !f.name.toLowerCase().endsWith('.json'));
    const nextErrors: string[] = [];
    let importedWsCount = 0;

    for (const jf of jsonFiles) {
      const wsRes = await importWorkspaceFile(jf);
      if (wsRes.error) nextErrors.push(wsRes.error);
      else importedWsCount += wsRes.importedCount;
    }

    const result =
      otherFiles.length > 0
        ? await uploadFiles(otherFiles)
        : { addedIds: [] as string[], sidecarsAttached: [] as string[], errors: [] as string[] };
    setIsProcessing(false);

    const allErrors = [...nextErrors, ...result.errors];
    if (allErrors.length > 0) {
      setErrors(allErrors);
    }

    if (result.addedIds.length > 0 || importedWsCount > 0) {
      const targetId = result.addedIds[0];
      const parts: string[] = [];
      if (result.addedIds.length > 0) {
        parts.push(`Loaded ${result.addedIds.length} model${result.addedIds.length > 1 ? 's' : ''}`);
      }
      if (importedWsCount > 0) {
        parts.push(`Restored ${importedWsCount} model${importedWsCount > 1 ? 's' : ''} from workspace`);
      }
      if (result.sidecarsAttached.length > 0) {
        parts.push(`attached ${result.sidecarsAttached.length} solver file${result.sidecarsAttached.length > 1 ? 's' : ''}`);
      }
      setSuccessMsg(`${parts.join(' · ')}.`);
      if (allErrors.length === 0 && targetId && result.addedIds.length === 1 && importedWsCount === 0) {
        closeUpload();
        void navigate({ to: '/', search: { airframe: targetId } });
      }
    } else if (result.sidecarsAttached.length > 0) {
      setSuccessMsg(`Attached ${result.sidecarsAttached.join(', ')} to the active uploaded model.`);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-900/45 p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="upload-modal-title"
      onClick={(e) => {
        if (e.target === e.currentTarget) closeUpload();
      }}
    >
      <div className="w-full max-w-xl rounded-xl border border-slate-200 bg-white shadow-2xl overflow-hidden">
        <div className="flex items-start justify-between gap-4 border-b border-slate-100 px-6 py-4">
          <div>
            <h2 id="upload-modal-title" className="text-base font-semibold text-slate-900">
              Upload OpenVSP Model
            </h2>
            <p className="mt-0.5 text-xs text-slate-500">
              Analyze any <span className="font-mono text-slate-700">.vsp3</span> file locally — geometry, drag buildup, polar, and 3D view.
            </p>
          </div>
          <button
            type="button"
            onClick={closeUpload}
            aria-label="Close upload dialog"
            className="rounded-md p-1.5 text-slate-400 hover:bg-slate-100 hover:text-slate-700 transition-colors"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>

        <div className="space-y-5 p-6">
          <div
            onDragOver={(e) => {
              e.preventDefault();
              setIsDragging(true);
            }}
            onDragLeave={() => setIsDragging(false)}
            onDrop={(e) => {
              e.preventDefault();
              setIsDragging(false);
              void handleFiles(e.dataTransfer.files);
            }}
            onClick={() => inputRef.current?.click()}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                inputRef.current?.click();
              }
            }}
            className={`cursor-pointer rounded-xl border-2 border-dashed px-6 py-10 text-center transition-colors ${
              isDragging
                ? 'border-blue-500 bg-blue-50/60'
                : 'border-slate-300 bg-slate-50/70 hover:border-blue-400 hover:bg-slate-50'
            }`}
          >
            <input
              ref={inputRef}
              type="file"
              accept=".vsp3,.xml,.csv,.polar,.txt,.json"
              multiple
              className="hidden"
              onChange={(e) => {
                if (e.target.files) {
                  void handleFiles(e.target.files);
                }
                e.target.value = '';
              }}
            />
            <div className="mx-auto flex h-11 w-11 items-center justify-center rounded-full bg-white border border-slate-200 text-blue-600 shadow-xs">
              {isProcessing ? (
                <FileUp className="h-5 w-5 animate-pulse" aria-hidden="true" />
              ) : (
                <Upload className="h-5 w-5" aria-hidden="true" />
              )}
            </div>
            <p className="mt-3 text-sm font-medium text-slate-900">
              {isProcessing ? 'Parsing model geometry...' : 'Drop a .vsp3 or workspace .json file here, or click to browse'}
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Optional: include <span className="font-mono">_CompGeom.csv</span>,{' '}
              <span className="font-mono">_ParasiteBuildUp.csv</span>, or <span className="font-mono">.polar</span> solver files.
            </p>
          </div>

          {successMsg && (
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-3.5 py-2.5 text-xs text-emerald-800">
              <div className="flex items-start gap-2">
                <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" aria-hidden="true" />
                <span>{successMsg}</span>
              </div>
              {uploadedModels.length >= 2 && (
                <button
                  type="button"
                  onClick={() => {
                    closeUpload();
                    void navigate({ to: '/', search: { airframe: uploadedModels[0].id } });
                  }}
                  className="rounded border border-emerald-300 bg-white px-2.5 py-1 text-[11px] font-medium text-emerald-800 hover:bg-emerald-100 whitespace-nowrap"
                >
                  Open Explorer
                </button>
              )}
            </div>
          )}

          {errors.length > 0 && (
            <div className="space-y-1 rounded-lg border border-red-200 bg-red-50 px-3.5 py-2.5 text-xs text-red-800">
              {errors.map((err, i) => (
                <div key={i} className="flex items-start gap-2">
                  <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-red-600" aria-hidden="true" />
                  <span>{err}</span>
                </div>
              ))}
            </div>
          )}

          {uploadedModels.length > 0 && (
            <div className="space-y-2">
              <div className="text-xs font-medium text-slate-500">
                Your uploaded models ({uploadedModels.length})
              </div>
              <div className="divide-y divide-slate-100 rounded-lg border border-slate-200 max-h-48 overflow-y-auto">
                {uploadedModels.map((item) => (
                  <div key={item.id} className="flex items-center justify-between gap-3 px-3.5 py-2.5">
                    <div className="min-w-0">
                      <div className="truncate text-xs font-medium text-slate-900">{item.name}</div>
                      <div className="truncate font-mono text-[11px] text-slate-500">
                        {item.fileName} · {item.parsed.geoms.length} geoms · {formatBytes(item.sizeBytes)}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          closeUpload();
                          void navigate({ to: '/', search: { airframe: item.id } });
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <LineChart className="h-3 w-3" aria-hidden="true" />
                        Analyze
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          closeUpload();
                          void navigate({ to: '/viewer', search: { airframe: item.id } });
                        }}
                        className="inline-flex items-center gap-1 rounded-md border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-700 hover:bg-slate-50"
                      >
                        <Box className="h-3 w-3" aria-hidden="true" />
                        3D
                      </button>
                      <button
                        type="button"
                        onClick={() => removeUploadedModel(item.id)}
                        aria-label={`Remove ${item.name}`}
                        className="rounded-md p-1.5 text-slate-400 hover:bg-red-50 hover:text-red-600 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            </div>
          )}

          <p className="text-[11px] text-slate-500">
            Files are parsed and analyzed directly in your browser — nothing leaves your device.
          </p>
        </div>
      </div>
    </div>
  );
}
