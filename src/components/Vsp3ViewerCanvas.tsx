import { forwardRef, useEffect, useImperativeHandle, useRef, useState } from 'react';
import {
  type CameraPreset,
  type ColorMode,
  type CompareAlign,
  type CompareMode,
  type DisplayMode,
  type PartColorMetric,
  type SelectedPartInfo,
  type SpanwiseClSample,
  Vsp3ViewportEngine,
} from '../three/vsp3Scene';
import type { ParsedVsp3Model } from '../types/vsp3';
import type { CertificationRulePack } from '../utils/certificationRules';

export interface CameraRequest {
  preset: CameraPreset;
  seq: number;
}

export interface Vsp3ViewerCanvasHandle {
  capturePng: () => string | null;
}

interface Vsp3ViewerCanvasProps {
  model: ParsedVsp3Model | null;
  compareModel?: ParsedVsp3Model | null;
  compareAlign?: CompareAlign;
  compareMode?: CompareMode;
  clipFraction?: number;
  gateRulePack?: CertificationRulePack | null;
  displayMode: DisplayMode;
  colorMode?: ColorMode;
  partColorMetrics?: Record<string, PartColorMetric>;
  spanwiseSamples?: SpanwiseClSample[];
  hardwareDetail: boolean;
  explodeFactor: number;
  showGrid: boolean;
  autoRotate: boolean;
  cameraRequest: CameraRequest;
  onSelectPart: (part: SelectedPartInfo | null) => void;
}

/**
 * Isolated Three.js viewport wrapper keeping all WebGL lifecycle out of React state.
 */
export const Vsp3ViewerCanvas = forwardRef<Vsp3ViewerCanvasHandle, Vsp3ViewerCanvasProps>(
  function Vsp3ViewerCanvas(
    {
      model,
      compareModel = null,
      compareAlign = 'nose',
      compareMode = 'ghost',
      clipFraction = 0.5,
      gateRulePack = null,
      displayMode,
      colorMode = 'role',
      partColorMetrics = {},
      spanwiseSamples = [],
      hardwareDetail,
      explodeFactor,
      showGrid,
      autoRotate,
      cameraRequest,
      onSelectPart,
    },
    ref
  ) {
    const mountRef = useRef<HTMLDivElement | null>(null);
    const engineRef = useRef<Vsp3ViewportEngine | null>(null);
    const onSelectRef = useRef(onSelectPart);
    onSelectRef.current = onSelectPart;

    const [contextLost, setContextLost] = useState(false);
    const [webglError, setWebglError] = useState<string | null>(null);

    useImperativeHandle(
      ref,
      () => ({
        capturePng: () => engineRef.current?.capturePngDataUrl() ?? null,
      }),
      []
    );

    useEffect(() => {
      const container = mountRef.current;
      if (!container) return undefined;

      try {
        const engine = new Vsp3ViewportEngine(container, {
          onSelectPart: (part) => onSelectRef.current(part),
          onContextLost: (lost) => setContextLost(lost),
        });
        engineRef.current = engine;

        return () => {
          engine.dispose();
          engineRef.current = null;
        };
      } catch (err) {
        setWebglError(err instanceof Error ? err.message : 'WebGL initialization failed.');
        return undefined;
      }
    }, []);

    useEffect(() => {
      if (model && engineRef.current) {
        engineRef.current.loadModel(model, true);
        engineRef.current.setCompareModel(compareModel, compareAlign, compareMode, clipFraction);
        engineRef.current.setGateRulePack(gateRulePack);
        engineRef.current.setColorMode(colorMode, partColorMetrics, spanwiseSamples);
      }
    }, [model]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
      engineRef.current?.setCompareModel(compareModel, compareAlign, compareMode, clipFraction);
    }, [compareModel, compareAlign]); // eslint-disable-line react-hooks/exhaustive-deps

    useEffect(() => {
      engineRef.current?.setCompareClip(compareMode, clipFraction);
    }, [compareMode, clipFraction]);

    useEffect(() => {
      engineRef.current?.setGateRulePack(gateRulePack);
    }, [gateRulePack]);

    useEffect(() => {
      engineRef.current?.setDisplayMode(displayMode);
    }, [displayMode]);

    useEffect(() => {
      engineRef.current?.setColorMode(colorMode, partColorMetrics, spanwiseSamples);
    }, [colorMode, partColorMetrics, spanwiseSamples]);

    useEffect(() => {
      engineRef.current?.setHardwareDetail(hardwareDetail);
    }, [hardwareDetail]);

    useEffect(() => {
      engineRef.current?.setExplodeFactor(explodeFactor);
    }, [explodeFactor]);

    useEffect(() => {
      engineRef.current?.setGridVisible(showGrid);
    }, [showGrid]);

    useEffect(() => {
      engineRef.current?.setAutoRotate(autoRotate);
    }, [autoRotate]);

    useEffect(() => {
      if (cameraRequest.seq > 0) {
        engineRef.current?.setCameraPreset(cameraRequest.preset, false);
      }
    }, [cameraRequest]);

    return (
      <div className="relative h-full w-full select-none">
        <div
          ref={mountRef}
          className="h-full w-full"
          aria-label="Interactive OpenVSP 3D CAD Viewport"
        />

        {webglError && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100 p-6">
            <div className="max-w-md rounded-lg border border-slate-300 bg-white p-6 text-center space-y-2">
              <h2 className="text-sm font-semibold text-slate-900">3D Viewport Unavailable</h2>
              <p className="text-xs text-slate-600">{webglError}</p>
            </div>
          </div>
        )}

        {contextLost && !webglError && (
          <div className="absolute inset-0 flex items-center justify-center bg-slate-100/90 p-6">
            <div className="rounded-lg border border-slate-300 bg-white px-5 py-4 text-xs text-slate-700">
              WebGL rendering context paused — restoring viewport...
            </div>
          </div>
        )}
      </div>
    );
  }
);
