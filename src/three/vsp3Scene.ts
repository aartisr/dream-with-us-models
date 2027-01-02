/**
 * Three.js Studio Scene Engine for interactive OpenVSP (.vsp3) aircraft inspection.
 * Enforces software-WebGL protection, RoomEnvironment IBL, coalesced on-demand rendering,
 * smooth camera preset transitions (MathUtils.damp), exploded assembly, cutaway X-ray, and raycasting.
 */

import * as THREE from 'three';
import { OrbitControls } from 'three/addons/controls/OrbitControls.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import type { AeroPartRole, ParsedVsp3Model, VspGeomNode } from '../types/vsp3';
import {
  buildCockpitVisorGeometry,
  buildCryoHardwareGeometries,
  buildGeomNodeGeometry,
  buildNacellePylonGeometry,
  buildTurbofanHardwareGeometries,
  createMirroredXZGeometry,
  createMirroredXZWireGeometry,
} from './vsp3Geometry';
import type { CertificationRulePack } from '../utils/certificationRules';
import { buildGateCageOverlay, type GateCageHandle } from './gateCageOverlay';

export type CameraPreset = 'iso' | 'top' | 'side' | 'front' | 'cryo';
export type DisplayMode = 'shaded' | 'cutaway' | 'wireframe';
export type CompareAlign = 'nose' | 'center';
export type CompareMode = 'ghost' | 'clip';
export type ColorMode = 'role' | 'drag_share' | 'form_factor' | 'spanwise_cl';

export interface PartColorMetric {
  dragSharePct: number;
  formFactor: number;
}

export interface SpanwiseClSample {
  eta: number;
  clLocal: number;
}

function heatmapColor(tRaw: number): THREE.Color {
  const t = Math.max(0, Math.min(1, tRaw));
  // Crisp scientific ramp: cool blue -> teal -> amber -> crimson
  const c = new THREE.Color();
  if (t < 0.35) {
    c.lerpColors(new THREE.Color(0x2563eb), new THREE.Color(0x0d9488), t / 0.35);
  } else if (t < 0.7) {
    c.lerpColors(new THREE.Color(0x0d9488), new THREE.Color(0xf59e0b), (t - 0.35) / 0.35);
  } else {
    c.lerpColors(new THREE.Color(0xf59e0b), new THREE.Color(0xdc2626), (t - 0.7) / 0.3);
  }
  return c;
}

export interface SelectedPartInfo {
  id: string;
  name: string;
  typeName: string;
  role: AeroPartRole;
  symPlanarXZ: boolean;
  bbox: {
    xLen: number;
    yLen: number;
    zLen: number;
  };
}

interface PartMeshMeta {
  color: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
  opacity: number;
  transparent: boolean;
  emissive: number;
  emissiveIntensity: number;
  isLiquidCore?: boolean;
}

interface PartEntry {
  node: VspGeomNode;
  pivot: THREE.Group;
  cadMeshes: THREE.Mesh[];
  hardwareMeshes: THREE.Mesh[];
  wireLines: THREE.LineSegments[];
  baseLocalPos: THREE.Vector3;
  explodeOffsetLocal: THREE.Vector3;
  baseMaterialProps: {
    color: number;
    metalness: number;
    roughness: number;
    clearcoat: number;
    opacity: number;
    transparent: boolean;
  };
}

const DEG2RAD = Math.PI / 180;

function getRolePalette(role: AeroPartRole): {
  color: number;
  metalness: number;
  roughness: number;
  clearcoat: number;
} {
  switch (role) {
    case 'fuselage':
      return { color: 0xf4f7fb, metalness: 0.14, roughness: 0.28, clearcoat: 0.65 };
    case 'fairing':
      return { color: 0x3b82f6, metalness: 0.22, roughness: 0.24, clearcoat: 0.72 };
    case 'cryo_tank':
      return { color: 0x10b981, metalness: 0.62, roughness: 0.22, clearcoat: 0.45 };
    case 'wing':
      return { color: 0xe2e8f0, metalness: 0.25, roughness: 0.32, clearcoat: 0.5 };
    case 'hstab':
    case 'vstab':
      return { color: 0xdbe4ef, metalness: 0.22, roughness: 0.34, clearcoat: 0.45 };
    case 'nacelle':
      return { color: 0x475569, metalness: 0.68, roughness: 0.26, clearcoat: 0.3 };
    default:
      return { color: 0x94a3b8, metalness: 0.3, roughness: 0.4, clearcoat: 0.2 };
  }
}

function getExplodeOffsetVsp(role: AeroPartRole): THREE.Vector3 {
  switch (role) {
    case 'cryo_tank':
      return new THREE.Vector3(0, 0, 7.2);
    case 'fairing':
      return new THREE.Vector3(0, 0, 12.2);
    case 'vstab':
      return new THREE.Vector3(4.5, 0, 6.2);
    case 'hstab':
      return new THREE.Vector3(5.2, 0, 2.0);
    case 'wing':
      return new THREE.Vector3(0, 0, -4.4);
    case 'nacelle':
      return new THREE.Vector3(0, 0, -8.5);
    default:
      return new THREE.Vector3(0, 0, 0);
  }
}

export class Vsp3ViewportEngine {
  private container: HTMLElement;
  private renderer: THREE.WebGLRenderer;
  private scene: THREE.Scene;
  private camera: THREE.PerspectiveCamera;
  private controls: OrbitControls;
  private pmremGenerator: THREE.PMREMGenerator;
  private envRenderTarget: THREE.WebGLRenderTarget | null = null;
  private roomEnv: RoomEnvironment | null = null;
  private aircraftFrame: THREE.Group;
  private aircraftNative: THREE.Group;
  private gridHelper: THREE.GridHelper;
  private floorMesh: THREE.Mesh;
  private keyLight: THREE.DirectionalLight;

  private parts: PartEntry[] = [];
  private clickableMeshes: THREE.Mesh[] = [];
  private hoveredMesh: THREE.Mesh | null = null;
  private selectedNodeId: string | null = null;
  private compareGroup: THREE.Group | null = null;
  private compareDisposables: Array<{ dispose: () => void }> = [];
  private compareMode: CompareMode = 'ghost';
  private clipFraction = 0.5;
  private clipPlaneActive = new THREE.Plane(new THREE.Vector3(-1, 0, 0), 100);
  private clipPlaneGhost = new THREE.Plane(new THREE.Vector3(1, 0, 0), 100);
  private compareMats: THREE.Material[] = [];
  private activeGatePack: CertificationRulePack | null = null;
  private gateCage: GateCageHandle | null = null;

  private isSoftwareGl = false;
  private modelRadius = 28;
  private centerY = 4;
  private modelBox = new THREE.Box3(new THREE.Vector3(-25, 0, -25), new THREE.Vector3(25, 16, 25));
  private cryoBox = new THREE.Box3(new THREE.Vector3(-8, 2, -4), new THREE.Vector3(8, 8, 4));
  private hasCryoPart = false;
  private activePreset: CameraPreset = 'iso';
  private hasLoadedModel = false;
  private userHasOrbited = false;

  private displayMode: DisplayMode = 'shaded';
  private hardwareDetail = true;
  private explodeTarget = 0;
  private explodeCurrent = 0;
  private autoRotate = false;
  private colorMode: ColorMode = 'role';
  private partColorMetrics: Record<string, PartColorMetric> = {};
  private spanwiseSamples: SpanwiseClSample[] = [];

  private desiredCamPos: THREE.Vector3 | null = null;
  private desiredTarget: THREE.Vector3 | null = null;

  private rafId: number | null = null;
  private renderQueued = false;
  private lastFrameTime = performance.now();
  private pointerDownPos = new THREE.Vector2();
  private raycaster = new THREE.Raycaster();
  private pointerNdc = new THREE.Vector2();
  private resizeObserver: ResizeObserver;

  private onSelectCallback?: (part: SelectedPartInfo | null) => void;
  private onContextLostCallback?: (lost: boolean) => void;

  constructor(
    container: HTMLElement,
    options?: {
      onSelectPart?: (part: SelectedPartInfo | null) => void;
      onContextLost?: (lost: boolean) => void;
    }
  ) {
    this.container = container;
    this.onSelectCallback = options?.onSelectPart;
    this.onContextLostCallback = options?.onContextLost;

    const width = Math.max(1, container.clientWidth);
    const height = Math.max(1, container.clientHeight);

    // Probe renderer string safely on initial context
    this.renderer = new THREE.WebGLRenderer({
      antialias: true,
      powerPreference: 'high-performance',
    });

    const gl = this.renderer.getContext();
    const debugExt = gl.getExtension('WEBGL_debug_renderer_info');
    const rendererStr = String(
      debugExt
        ? gl.getParameter(debugExt.UNMASKED_RENDERER_WEBGL)
        : gl.getParameter(gl.RENDERER) ?? ''
    );
    this.isSoftwareGl = /swiftshader|llvmpipe|software/i.test(rendererStr);

    this.renderer.setSize(width, height);
    this.renderer.setPixelRatio(this.isSoftwareGl ? 1 : Math.min(window.devicePixelRatio || 1, 2));
    this.renderer.outputColorSpace = THREE.SRGBColorSpace;
    this.renderer.toneMapping = THREE.ACESFilmicToneMapping;
    this.renderer.toneMappingExposure = 1.05;
    this.renderer.shadowMap.enabled = !this.isSoftwareGl;
    this.renderer.shadowMap.type = THREE.PCFSoftShadowMap;
    this.renderer.domElement.style.display = 'block';
    this.renderer.domElement.style.width = '100%';
    this.renderer.domElement.style.height = '100%';
    this.renderer.domElement.style.outline = 'none';
    container.appendChild(this.renderer.domElement);

    this.scene = new THREE.Scene();
    this.scene.background = new THREE.Color(0xeef2f7);
    this.scene.fog = new THREE.Fog(0xeef2f7, 140, 380);

    this.camera = new THREE.PerspectiveCamera(40, width / height, 0.25, 600);
    this.camera.position.set(42, 24, 48);

    this.controls = new OrbitControls(this.camera, this.renderer.domElement);
    this.controls.enableDamping = true;
    this.controls.dampingFactor = 0.08;
    this.controls.minDistance = 4;
    this.controls.maxDistance = 240;
    this.controls.maxPolarAngle = Math.PI * 0.495;
    this.controls.target.set(0, 4, 0);

    // Environment reflections (RoomEnvironment + PMREMGenerator)
    this.pmremGenerator = new THREE.PMREMGenerator(this.renderer);
    this.roomEnv = new RoomEnvironment();
    this.envRenderTarget = this.pmremGenerator.fromScene(this.roomEnv, 0.04);
    this.scene.environment = this.envRenderTarget.texture;
    this.scene.environmentIntensity = 0.72;

    // Three-point aerospace studio lighting
    const hemi = new THREE.HemisphereLight(0xf0f6ff, 0xcbd5e1, 0.75);
    this.scene.add(hemi);

    this.keyLight = new THREE.DirectionalLight(0xfffaf0, 1.55);
    this.keyLight.position.set(45, 72, 38);
    this.keyLight.castShadow = !this.isSoftwareGl;
    this.keyLight.shadow.mapSize.set(2048, 2048);
    this.keyLight.shadow.camera.near = 5;
    this.keyLight.shadow.camera.far = 220;
    const shadowBound = 46;
    this.keyLight.shadow.camera.left = -shadowBound;
    this.keyLight.shadow.camera.right = shadowBound;
    this.keyLight.shadow.camera.top = shadowBound;
    this.keyLight.shadow.camera.bottom = -shadowBound;
    this.keyLight.shadow.bias = -0.0004;
    this.keyLight.shadow.normalBias = 0.025;
    this.scene.add(this.keyLight);

    const rimLight = new THREE.DirectionalLight(0xbfdbfe, 0.65);
    rimLight.position.set(-48, 28, -42);
    this.scene.add(rimLight);

    // Hangar ground reference plane + polygonOffset grid to eliminate z-fighting
    const floorGeom = new THREE.CircleGeometry(140, 64);
    floorGeom.rotateX(-Math.PI / 2);
    const floorMat = new THREE.ShadowMaterial({ opacity: 0.14 });
    this.floorMesh = new THREE.Mesh(floorGeom, floorMat);
    this.floorMesh.position.y = -0.02;
    this.floorMesh.receiveShadow = true;
    this.scene.add(this.floorMesh);

    this.gridHelper = new THREE.GridHelper(110, 22, 0x94a3b8, 0xcbd5e1);
    const gridMat = this.gridHelper.material as THREE.Material;
    gridMat.transparent = true;
    gridMat.opacity = 0.55;
    gridMat.polygonOffset = true;
    gridMat.polygonOffsetFactor = 1;
    gridMat.polygonOffsetUnits = 1;
    this.scene.add(this.gridHelper);

    this.aircraftFrame = new THREE.Group();
    this.aircraftNative = new THREE.Group();
    // Convert OpenVSP (+X aft, +Y starboard, +Z up) -> Three.js (+X aft, +Y up, -Z starboard)
    this.aircraftNative.rotation.x = -Math.PI / 2;
    this.aircraftFrame.add(this.aircraftNative);
    this.scene.add(this.aircraftFrame);

    this.bindEvents();
    this.resizeObserver = new ResizeObserver(() => this.handleResize());
    this.resizeObserver.observe(this.container);

    this.requestRender();
  }

  private bindEvents() {
    const canvas = this.renderer.domElement;
    canvas.addEventListener('webglcontextlost', this.handleContextLost);
    canvas.addEventListener('webglcontextrestored', this.handleContextRestored);
    canvas.addEventListener('pointerdown', this.handlePointerDown);
    canvas.addEventListener('pointermove', this.handlePointerMove);
    canvas.addEventListener('pointerup', this.handlePointerUp);
    this.controls.addEventListener('change', this.handleControlsChange);
  }

  private handleContextLost = (e: Event) => {
    e.preventDefault();
    this.onContextLostCallback?.(true);
  };

  private handleContextRestored = () => {
    this.onContextLostCallback?.(false);
    this.requestRender();
  };

  private handleControlsChange = () => {
    this.requestRender();
  };

  private handlePointerDown = (e: PointerEvent) => {
    this.pointerDownPos.set(e.clientX, e.clientY);
    this.userHasOrbited = true;
    // Cancel camera preset animation immediately if the user grabs the orbit controls
    if (this.desiredCamPos) {
      this.desiredCamPos = null;
      this.desiredTarget = null;
    }
  };

  private handlePointerMove = (e: PointerEvent) => {
    if (this.clickableMeshes.length === 0) return;
    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);
    const nextHover = hits.length > 0 ? (hits[0].object as THREE.Mesh) : null;

    if (nextHover !== this.hoveredMesh) {
      this.hoveredMesh = nextHover;
      this.renderer.domElement.style.cursor = nextHover ? 'pointer' : 'grab';
      this.applyPartHighlights();
      this.requestRender();
    }
  };

  private handlePointerUp = (e: PointerEvent) => {
    const moved = this.pointerDownPos.distanceTo(new THREE.Vector2(e.clientX, e.clientY));
    if (moved > 5) return; // Drag orbit, not a click

    const rect = this.renderer.domElement.getBoundingClientRect();
    this.pointerNdc.x = ((e.clientX - rect.left) / rect.width) * 2 - 1;
    this.pointerNdc.y = -((e.clientY - rect.top) / rect.height) * 2 + 1;
    this.raycaster.setFromCamera(this.pointerNdc, this.camera);
    const hits = this.raycaster.intersectObjects(this.clickableMeshes, false);

    if (hits.length > 0) {
      const hitMesh = hits[0].object as THREE.Mesh;
      const nodeId = hitMesh.userData.nodeId as string | undefined;
      this.selectedNodeId = nodeId && this.selectedNodeId === nodeId ? null : nodeId ?? null;
    } else {
      this.selectedNodeId = null;
    }

    this.applyPartHighlights();
    this.emitSelectedInfo();
    this.requestRender();
  };

  private emitSelectedInfo() {
    if (!this.selectedNodeId) {
      this.onSelectCallback?.(null);
      return;
    }
    const found = this.parts.find((p) => p.node.id === this.selectedNodeId);
    if (!found) {
      this.onSelectCallback?.(null);
      return;
    }
    const { node } = found;
    this.onSelectCallback?.({
      id: node.id,
      name: node.name,
      typeName: node.typeName,
      role: node.role,
      symPlanarXZ: node.symPlanarXZ,
      bbox: {
        xLen: node.bbox.xLen,
        yLen: node.bbox.yLen,
        zLen: node.bbox.zLen,
      },
    });
  }

  private applyPartHighlights() {
    const hoveredNodeId = (this.hoveredMesh?.userData.nodeId as string | undefined) ?? null;

    for (const part of this.parts) {
      const isSelected = part.node.id === this.selectedNodeId;
      const isHovered = part.node.id === hoveredNodeId;

      for (const mesh of [...part.cadMeshes, ...part.hardwareMeshes]) {
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        const meta = mesh.userData.hwMeta as PartMeshMeta | undefined;
        if (isSelected) {
          mat.emissive.setHex(0x1d4ed8);
          mat.emissiveIntensity = 0.28;
        } else if (isHovered) {
          mat.emissive.setHex(0x2563eb);
          mat.emissiveIntensity = 0.14;
        } else {
          mat.emissive.setHex(meta?.emissive ?? 0x000000);
          mat.emissiveIntensity = meta?.emissiveIntensity ?? 0;
        }
      }
    }
  }

  private applyDisplayModeMaterials() {
    const hasCryoTank = this.parts.some((p) => p.node.role === 'cryo_tank');
    const hasFairing = this.parts.some((p) => p.node.role === 'fairing');
    const useHardware = this.hardwareDetail && this.displayMode !== 'wireframe';

    const dragVals = Object.values(this.partColorMetrics).map((m) => m.dragSharePct);
    const maxDrag = Math.max(1, ...dragVals);
    const ffVals = Object.values(this.partColorMetrics).map((m) => m.formFactor);
    const minFf = ffVals.length > 0 ? Math.min(1.0, ...ffVals) : 1.0;
    const maxFf = ffVals.length > 0 ? Math.max(minFf + 0.05, ...ffVals) : 1.4;
    const clVals = this.spanwiseSamples.map((s) => s.clLocal);
    const minCl = clVals.length > 0 ? Math.min(...clVals) : 0;
    const maxCl = clVals.length > 0 ? Math.max(minCl + 0.05, ...clVals) : 1;

    const sampleClAtEta = (etaAbs: number) => {
      if (this.spanwiseSamples.length === 0) return minCl;
      const clamped = Math.max(0, Math.min(1, etaAbs));
      for (let i = 0; i < this.spanwiseSamples.length - 1; i += 1) {
        const a = this.spanwiseSamples[i];
        const b = this.spanwiseSamples[i + 1];
        if (clamped <= b.eta || i === this.spanwiseSamples.length - 2) {
          const u = b.eta > a.eta ? (clamped - a.eta) / (b.eta - a.eta) : 0;
          return a.clLocal + (b.clLocal - a.clLocal) * Math.max(0, Math.min(1, u));
        }
      }
      return this.spanwiseSamples[this.spanwiseSamples.length - 1].clLocal;
    };

    for (const part of this.parts) {
      const { role, name } = part.node;
      const base = part.baseMaterialProps;
      const replaceCadWithHardware =
        useHardware && role === 'nacelle' && part.hardwareMeshes.length > 0;

      const metric = this.partColorMetrics[name];
      let overrideColor: THREE.Color | null = null;
      if (this.displayMode !== 'wireframe') {
        if (this.colorMode === 'drag_share' && metric) {
          overrideColor = heatmapColor(metric.dragSharePct / maxDrag);
        } else if (this.colorMode === 'form_factor' && metric) {
          overrideColor = heatmapColor((metric.formFactor - minFf) / (maxFf - minFf));
        }
      }
      const useWingVertexHeat =
        this.displayMode !== 'wireframe' &&
        this.colorMode === 'spanwise_cl' &&
        role === 'wing' &&
        this.spanwiseSamples.length > 1;

      for (const mesh of part.cadMeshes) {
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        if (useWingVertexHeat) {
          const geom = mesh.geometry as THREE.BufferGeometry;
          const pos = geom.getAttribute('position') as THREE.BufferAttribute;
          let maxAbsY = 0.1;
          for (let i = 0; i < pos.count; i += 1) {
            const ay = Math.abs(pos.getY(i));
            if (ay > maxAbsY) maxAbsY = ay;
          }
          const colors = new Float32Array(pos.count * 3);
          for (let i = 0; i < pos.count; i += 1) {
            const eta = Math.abs(pos.getY(i)) / maxAbsY;
            const cl = sampleClAtEta(eta);
            const c = heatmapColor((cl - minCl) / Math.max(0.05, maxCl - minCl));
            colors[i * 3] = c.r;
            colors[i * 3 + 1] = c.g;
            colors[i * 3 + 2] = c.b;
          }
          geom.setAttribute('color', new THREE.BufferAttribute(colors, 3));
          mat.vertexColors = true;
          mat.color.setHex(0xffffff);
        } else {
          mat.vertexColors = false;
        }

        if (this.displayMode === 'wireframe') {
          mat.color.setHex(0xf8fafc);
          mat.transparent = true;
          mat.opacity = role === 'cryo_tank' ? 0.48 : 0.18;
          mat.depthWrite = role === 'cryo_tank';
          mesh.renderOrder = 0;
          mesh.visible = true;
        } else if (replaceCadWithHardware) {
          mesh.visible = false;
        } else if (this.displayMode === 'cutaway') {
          const isOuterShell =
            role === 'fairing' || (role === 'fuselage' && hasCryoTank && !hasFairing);
          const isCryoShell = role === 'cryo_tank' && useHardware;
          if (!useWingVertexHeat) {
            if (overrideColor) mat.color.copy(overrideColor);
            else mat.color.setHex(base.color);
          }
          mat.transparent = isOuterShell || isCryoShell;
          mat.opacity =
            role === 'fairing'
              ? 0.24
              : isOuterShell
                ? 0.30
                : isCryoShell
                  ? 0.46
                  : 1;
          mat.depthWrite = !(isOuterShell || isCryoShell);
          mesh.renderOrder = isOuterShell ? 5 : isCryoShell ? 3 : 1;
          mesh.visible = true;
        } else {
          const isCryoShell = role === 'cryo_tank' && useHardware;
          if (!useWingVertexHeat) {
            if (overrideColor) mat.color.copy(overrideColor);
            else mat.color.setHex(base.color);
          }
          mat.transparent = base.transparent || isCryoShell;
          mat.opacity = isCryoShell ? 0.46 : base.opacity;
          mat.depthWrite = !isCryoShell;
          mesh.renderOrder = isCryoShell ? 3 : 0;
          mesh.visible = true;
        }
        mat.needsUpdate = true;
      }

      for (const mesh of part.hardwareMeshes) {
        const mat = mesh.material as THREE.MeshPhysicalMaterial;
        const meta = mesh.userData.hwMeta as PartMeshMeta | undefined;
        mesh.visible = useHardware;
        if (useHardware && meta) {
          if (overrideColor && role === 'nacelle') mat.color.copy(overrideColor);
          else mat.color.setHex(meta.color);
          const isCutawayFade =
            this.displayMode === 'cutaway' &&
            hasCryoTank &&
            (role === 'fairing' || (role === 'fuselage' && !hasFairing));
          mat.transparent = meta.transparent || isCutawayFade;
          mat.opacity = isCutawayFade ? Math.min(meta.opacity, 0.35) : meta.opacity;
          mat.depthWrite = !mat.transparent;
          mesh.renderOrder = meta.isLiquidCore ? 2 : isCutawayFade ? 5 : 1;
          mat.needsUpdate = true;
        }
      }

      for (const wire of part.wireLines) {
        const wMat = wire.material as THREE.LineBasicMaterial;
        if (this.displayMode === 'wireframe') {
          wire.visible = true;
          wMat.opacity = role === 'cryo_tank' ? 0.92 : role === 'fairing' ? 0.78 : 0.72;
          wMat.color.setHex(
            role === 'cryo_tank'
              ? 0x059669
              : role === 'fairing'
                ? 0x2563eb
                : role === 'nacelle'
                  ? 0x0f172a
                  : 0x1e293b
          );
        } else if (this.displayMode === 'cutaway') {
          wire.visible = role === 'fairing' || role === 'fuselage';
          wMat.opacity = 0.16;
          wMat.color.setHex(role === 'fairing' ? 0x2563eb : 0x334155);
        } else {
          wire.visible = false;
        }
      }
    }
  }

  private makeHardwareMesh(
    geom: THREE.BufferGeometry,
    nodeId: string,
    meta: PartMeshMeta,
    castShadow = true,
    doubleSide = false
  ): THREE.Mesh {
    const mat = new THREE.MeshPhysicalMaterial({
      color: meta.color,
      metalness: meta.metalness,
      roughness: meta.roughness,
      clearcoat: meta.clearcoat,
      clearcoatRoughness: 0.16,
      transparent: meta.transparent,
      opacity: meta.opacity,
      emissive: meta.emissive,
      emissiveIntensity: meta.emissiveIntensity,
      side: doubleSide ? THREE.DoubleSide : THREE.FrontSide,
    });
    const mesh = new THREE.Mesh(geom, mat);
    mesh.castShadow = !this.isSoftwareGl && castShadow;
    mesh.receiveShadow = !this.isSoftwareGl;
    mesh.userData.nodeId = nodeId;
    mesh.userData.hwMeta = meta;
    return mesh;
  }

  public loadModel(model: ParsedVsp3Model, resetCamera = true) {
    this.clearCurrentModel();

    const highDetail = !this.isSoftwareGl;
    const wingMeshes: THREE.Mesh[] = [];
    const nacelleUnderwingRecords: Array<{
      node: VspGeomNode;
      pivot: THREE.Group;
      mirrorPivot?: THREE.Group;
      partEntry: PartEntry;
      length: number;
      maxR: number;
    }> = [];

    for (const node of model.geoms) {
      const pivot = new THREE.Group();
      pivot.name = node.name;
      const basePos = new THREE.Vector3(node.xform.x, node.xform.y, node.xform.z);
      pivot.position.copy(basePos);
      pivot.rotation.set(
        node.xform.rxDeg * DEG2RAD,
        node.xform.ryDeg * DEG2RAD,
        node.xform.rzDeg * DEG2RAD,
        'XYZ'
      );
      pivot.scale.setScalar(node.xform.scale);

      const palette = getRolePalette(node.role);
      const createMat = () =>
        new THREE.MeshPhysicalMaterial({
          color: palette.color,
          metalness: palette.metalness,
          roughness: palette.roughness,
          clearcoat: palette.clearcoat,
          clearcoatRoughness: 0.18,
          side: THREE.FrontSide,
        });

      const { surface: primaryGeom, wire: primaryWireGeom } = buildGeomNodeGeometry(node, highDetail);
      const primaryMesh = new THREE.Mesh(primaryGeom, createMat());
      primaryMesh.castShadow = !this.isSoftwareGl && node.role !== 'cryo_tank';
      primaryMesh.receiveShadow = !this.isSoftwareGl;
      primaryMesh.userData.nodeId = node.id;
      pivot.add(primaryMesh);

      const cadMeshes: THREE.Mesh[] = [primaryMesh];
      const hardwareMeshes: THREE.Mesh[] = [];
      const wireLines: THREE.LineSegments[] = [];

      const createWire = (wireGeom: THREE.BufferGeometry) => {
        const line = new THREE.LineSegments(
          wireGeom,
          new THREE.LineBasicMaterial({ color: 0x1e293b, transparent: true, opacity: 0.72 })
        );
        line.visible = false;
        return line;
      };

      const primaryWire = createWire(primaryWireGeom);
      pivot.add(primaryWire);
      wireLines.push(primaryWire);

      let mirrorPivotRef: THREE.Group | undefined;

      // Symmetrical XZ mirror copy (generated directly in world/fuselage plane across Y=0)
      if (node.symPlanarXZ) {
        const mirroredGeom = createMirroredXZGeometry(primaryGeom);
        const mirroredWireGeom = createMirroredXZWireGeometry(primaryWireGeom);
        const mirroredMesh = new THREE.Mesh(mirroredGeom, createMat());
        mirroredMesh.castShadow = !this.isSoftwareGl && node.role !== 'cryo_tank';
        mirroredMesh.receiveShadow = !this.isSoftwareGl;
        mirroredMesh.userData.nodeId = node.id;

        if (Math.abs(node.xform.y) > 1e-4) {
          // Off-center symmetric nodes (Wing nacelles, twin internal cryo pods): mirror Y_Location too
          const mirrorPivot = new THREE.Group();
          mirrorPivot.position.set(node.xform.x, -node.xform.y, node.xform.z);
          mirrorPivot.rotation.set(
            -node.xform.rxDeg * DEG2RAD,
            node.xform.ryDeg * DEG2RAD,
            -node.xform.rzDeg * DEG2RAD,
            'XYZ'
          );
          mirrorPivot.scale.setScalar(node.xform.scale);
          mirrorPivot.add(mirroredMesh);

          const mirrorWire = createWire(mirroredWireGeom);
          mirrorPivot.add(mirrorWire);
          wireLines.push(mirrorWire);
          this.aircraftNative.add(mirrorPivot);
          // Also move mirrored pivot with explode offset via world-up relative helper on primary part
          mirroredMesh.userData.mirrorPivot = mirrorPivot;
          mirroredMesh.userData.mirrorBasePos = mirrorPivot.position.clone();
          mirrorPivotRef = mirrorPivot;
        } else {
          pivot.add(mirroredMesh);
          const mirrorWire = createWire(mirroredWireGeom);
          pivot.add(mirrorWire);
          wireLines.push(mirrorWire);
        }
        cadMeshes.push(mirroredMesh);
      }

      if (node.role === 'wing') {
        wingMeshes.push(...cadMeshes);
      }

      // Layer hardware details strictly conformed to this .vsp3 node's dimensions
      if (node.role === 'fuselage') {
        const visor = buildCockpitVisorGeometry(node);
        if (visor) {
          const glassMesh = this.makeHardwareMesh(
            visor.glass,
            node.id,
            {
              color: 0x0b1120,
              metalness: 0.78,
              roughness: 0.08,
              clearcoat: 1.0,
              opacity: 1,
              transparent: false,
              emissive: 0x000000,
              emissiveIntensity: 0,
            },
            false,
            true
          );
          const mullionMesh = this.makeHardwareMesh(
            visor.mullion,
            node.id,
            {
              color: 0xf4f7fb,
              metalness: 0.16,
              roughness: 0.28,
              clearcoat: 0.6,
              opacity: 1,
              transparent: false,
              emissive: 0x000000,
              emissiveIntensity: 0,
            },
            false,
            true
          );
          pivot.add(glassMesh, mullionMesh);
          hardwareMeshes.push(glassMesh, mullionMesh);
        }
      } else if (node.typeName === 'Pod' && node.role === 'cryo_tank') {
        const length = node.pod?.length ?? (node.bbox.xLen || 10);
        const fineRatio = node.pod?.fineRatio ?? 10;
        const maxR = Math.max(0.05, length / Math.max(0.4, fineRatio));
        const cryoHw = buildCryoHardwareGeometries(length, maxR, highDetail);

        const collarMeta: PartMeshMeta = {
          color: 0x1e293b,
          metalness: 0.72,
          roughness: 0.34,
          clearcoat: 0.2,
          opacity: 1,
          transparent: false,
          emissive: 0x000000,
          emissiveIntensity: 0,
        };
        const liqMeta: PartMeshMeta = {
          color: 0x0ea5e9,
          metalness: 0.18,
          roughness: 0.2,
          clearcoat: 0.4,
          opacity: 0.88,
          transparent: true,
          emissive: 0x0369a1,
          emissiveIntensity: 0.45,
          isLiquidCore: true,
        };

        const addCryoToPivot = (targetPivot: THREE.Group, mirrored: boolean) => {
          const collarsGeom = mirrored ? createMirroredXZGeometry(cryoHw.collars) : cryoHw.collars;
          const liqGeom = mirrored ? createMirroredXZGeometry(cryoHw.liquidCore) : cryoHw.liquidCore;
          const collarsMesh = this.makeHardwareMesh(collarsGeom, node.id, collarMeta, false);
          const liqMesh = this.makeHardwareMesh(liqGeom, node.id, liqMeta, false);
          targetPivot.add(collarsMesh, liqMesh);
          hardwareMeshes.push(collarsMesh, liqMesh);
        };

        addCryoToPivot(pivot, false);
        if (mirrorPivotRef) {
          addCryoToPivot(mirrorPivotRef, true);
        }
      } else if (node.typeName === 'Pod' && node.role === 'nacelle') {
        const length = node.pod?.length ?? (node.bbox.xLen || 4.65);
        const fineRatio = node.pod?.fineRatio ?? 3.5;
        const maxR = Math.max(0.05, length / Math.max(0.4, fineRatio));
        const tf = buildTurbofanHardwareGeometries(length, maxR, highDetail);

        const cowlMeta: PartMeshMeta = {
          color: 0xcbd5e1,
          metalness: 0.42,
          roughness: 0.28,
          clearcoat: 0.5,
          opacity: 1,
          transparent: false,
          emissive: 0x000000,
          emissiveIntensity: 0,
        };
        const lipMeta: PartMeshMeta = {
          color: 0xf8fafc,
          metalness: 0.88,
          roughness: 0.14,
          clearcoat: 0.65,
          opacity: 1,
          transparent: false,
          emissive: 0x000000,
          emissiveIntensity: 0,
        };
        const darkMeta: PartMeshMeta = {
          color: 0x1e293b,
          metalness: 0.72,
          roughness: 0.36,
          clearcoat: 0.15,
          opacity: 1,
          transparent: false,
          emissive: 0x000000,
          emissiveIntensity: 0,
        };
        const spinnerMeta: PartMeshMeta = {
          color: 0x94a3b8,
          metalness: 0.78,
          roughness: 0.24,
          clearcoat: 0.35,
          opacity: 1,
          transparent: false,
          emissive: 0x000000,
          emissiveIntensity: 0,
        };

        const addTurbofanToPivot = (targetPivot: THREE.Group, mirrored: boolean) => {
          const cowlM = this.makeHardwareMesh(
            mirrored ? tf.cowl.clone() : tf.cowl,
            node.id,
            cowlMeta,
            true,
            true
          );
          const lipM = this.makeHardwareMesh(
            mirrored ? tf.lipRing.clone() : tf.lipRing,
            node.id,
            lipMeta,
            true
          );
          const fanM = this.makeHardwareMesh(
            mirrored ? tf.fanDisk.clone() : tf.fanDisk,
            node.id,
            darkMeta,
            false
          );
          const spinM = this.makeHardwareMesh(
            mirrored ? tf.spinner.clone() : tf.spinner,
            node.id,
            spinnerMeta,
            false
          );
          const coreM = this.makeHardwareMesh(
            mirrored ? tf.coreNozzle.clone() : tf.coreNozzle,
            node.id,
            darkMeta,
            true
          );
          const plugM = this.makeHardwareMesh(
            mirrored ? tf.exhaustPlug.clone() : tf.exhaustPlug,
            node.id,
            darkMeta,
            false
          );
          targetPivot.add(cowlM, lipM, fanM, spinM, coreM, plugM);
          hardwareMeshes.push(cowlM, lipM, fanM, spinM, coreM, plugM);
        };

        addTurbofanToPivot(pivot, false);
        if (mirrorPivotRef) {
          addTurbofanToPivot(mirrorPivotRef, true);
        }

        if (Math.abs(node.xform.y) > 1.5) {
          nacelleUnderwingRecords.push({
            node,
            pivot,
            mirrorPivot: mirrorPivotRef,
            partEntry: null as unknown as PartEntry,
            length,
            maxR,
          });
        }
      }

      this.aircraftNative.add(pivot);
      this.clickableMeshes.push(...cadMeshes, ...hardwareMeshes);

      const entry: PartEntry = {
        node,
        pivot,
        cadMeshes,
        hardwareMeshes,
        wireLines,
        baseLocalPos: basePos,
        explodeOffsetLocal: getExplodeOffsetVsp(node.role),
        baseMaterialProps: {
          ...palette,
          opacity: 1,
          transparent: false,
        },
      };
      this.parts.push(entry);

      const pendingNac = nacelleUnderwingRecords[nacelleUnderwingRecords.length - 1];
      if (pendingNac && pendingNac.node === node) {
        pendingNac.partEntry = entry;
      }
    }

    // Raycast from underwing nacelles upward (scanning aft from cowl into the swept .vsp3 wing underside)
    if (nacelleUnderwingRecords.length > 0 && wingMeshes.length > 0) {
      this.aircraftFrame.position.set(0, 0, 0);
      this.aircraftFrame.updateMatrixWorld(true);
      const upRaycaster = new THREE.Raycaster();
      const worldUp = new THREE.Vector3(0, 1, 0);
      const probeFracs = [0.65, 0.85, 1.05, 1.25, 1.45, 1.65];

      for (const rec of nacelleUnderwingRecords) {
        let firstHitDist: number | null = null;
        let firstHitFrac = 0.85;
        let aftHitDist: number | null = null;

        for (const frac of probeFracs) {
          const probeLocal = new THREE.Vector3(rec.length * frac, 0, rec.maxR * 0.48);
          const probeWorld = rec.pivot.localToWorld(probeLocal);
          upRaycaster.set(probeWorld, worldUp);
          const hits = upRaycaster.intersectObjects(wingMeshes, false);
          if (hits.length > 0 && hits[0].distance > 0.12 && hits[0].distance < 7.5) {
            if (firstHitDist === null) {
              firstHitDist = hits[0].distance;
              firstHitFrac = frac;
            } else {
              aftHitDist = hits[0].distance;
              break;
            }
          }
        }

        if (firstHitDist !== null) {
          const spanDist = Math.max(firstHitDist, aftHitDist ?? firstHitDist);
          const bottomZ = rec.maxR * 0.48;
          const topZ = bottomZ + spanDist + 0.2;
          const attachBaseX = rec.length * 0.30;
          const pylonChord = rec.length * 0.62;
          const pylonThick = Math.max(0.24, rec.maxR * 0.26);
          const pylonSweep = Math.max(0.08 * rec.length, (firstHitFrac + 0.08) * rec.length - attachBaseX);
          const pylonMeta: PartMeshMeta = {
            color: 0x334155,
            metalness: 0.68,
            roughness: 0.36,
            clearcoat: 0.2,
            opacity: 1,
            transparent: false,
            emissive: 0x000000,
            emissiveIntensity: 0,
          };

          const pylonGeom = buildNacellePylonGeometry(pylonChord, pylonThick, bottomZ, topZ, pylonSweep);
          const primaryPylon = this.makeHardwareMesh(pylonGeom, rec.node.id, pylonMeta, true);
          primaryPylon.position.set(attachBaseX, 0, 0);
          rec.pivot.add(primaryPylon);
          rec.partEntry.hardwareMeshes.push(primaryPylon);
          this.clickableMeshes.push(primaryPylon);

          if (rec.mirrorPivot) {
            const mirroredPylon = this.makeHardwareMesh(pylonGeom.clone(), rec.node.id, pylonMeta, true);
            mirroredPylon.position.set(attachBaseX, 0, 0);
            rec.mirrorPivot.add(mirroredPylon);
            rec.partEntry.hardwareMeshes.push(mirroredPylon);
            this.clickableMeshes.push(mirroredPylon);
          }
        }
      }
    }

    // Center the assembled aircraft nicely above the hangar grid (y = 0)
    this.aircraftFrame.position.set(0, 0, 0);
    this.aircraftFrame.updateMatrixWorld(true);
    const box = new THREE.Box3().setFromObject(this.aircraftFrame);
    const size = new THREE.Vector3();
    const center = new THREE.Vector3();
    box.getSize(size);
    box.getCenter(center);

    const clearance = Math.max(0.6, size.y * 0.14);
    this.aircraftFrame.position.set(-center.x, -box.min.y + clearance, -center.z);
    this.aircraftFrame.updateMatrixWorld(true);

    const centeredBox = new THREE.Box3().setFromObject(this.aircraftFrame);
    const centeredSphere = new THREE.Sphere();
    centeredBox.getBoundingSphere(centeredSphere);
    this.modelBox.copy(centeredBox);
    this.modelRadius = Math.max(1.5, centeredSphere.radius);
    this.centerY = centeredSphere.center.y;

    // Locate cryo tank bounds in world coordinates (including mirrored twin pivots) for the "Cryo Tank" camera preset
    const cryoPart = this.parts.find((p) => p.node.role === 'cryo_tank');
    if (cryoPart) {
      this.cryoBox.setFromObject(cryoPart.pivot);
      for (const mesh of cryoPart.cadMeshes) {
        const mp = mesh.userData.mirrorPivot as THREE.Group | undefined;
        if (mp) {
          this.cryoBox.expandByObject(mp);
        }
      }
      this.hasCryoPart = !this.cryoBox.isEmpty();
    } else {
      this.cryoBox.copy(centeredBox);
      this.hasCryoPart = false;
    }

    // Adapt camera clip planes, orbit range, fog, shadow frustum, and floor grid proportionally to model size
    const r = this.modelRadius;
    this.camera.near = Math.max(0.05, r * 0.008);
    this.camera.far = Math.max(300, r * 24);
    this.camera.updateProjectionMatrix();

    this.controls.minDistance = Math.max(0.5, r * 0.12);
    this.controls.maxDistance = Math.max(80, r * 8);

    this.scene.fog = new THREE.Fog(0xeef2f7, r * 4.5, r * 14);

    const footprint = Math.max(18, r * 2.3);
    const gridScale = footprint / 55;
    this.gridHelper.scale.setScalar(gridScale);
    this.floorMesh.scale.setScalar(footprint / 140);

    const sb = Math.max(10, r * 1.45);
    this.keyLight.position.set(r * 1.5, r * 2.3, r * 1.3);
    this.keyLight.shadow.camera.near = Math.max(0.5, r * 0.15);
    this.keyLight.shadow.camera.far = Math.max(100, r * 8);
    this.keyLight.shadow.camera.left = -sb;
    this.keyLight.shadow.camera.right = sb;
    this.keyLight.shadow.camera.top = sb;
    this.keyLight.shadow.camera.bottom = -sb;
    this.keyLight.shadow.camera.updateProjectionMatrix();

    this.hasLoadedModel = true;
    this.selectedNodeId = null;
    this.hoveredMesh = null;
    this.onSelectCallback?.(null);

    this.applyDisplayModeMaterials();
    this.applyExplodeOffset();
    this.rebuildGateCage();

    if (resetCamera) {
      this.userHasOrbited = false;
      this.setCameraPreset('iso', true);
    } else {
      this.requestRender();
    }
  }

  private clearCurrentModel() {
    for (const part of this.parts) {
      for (const mesh of [...part.cadMeshes, ...part.hardwareMeshes]) {
        mesh.geometry.dispose();
        (mesh.material as THREE.Material).dispose();
        const mp = mesh.userData.mirrorPivot as THREE.Group | undefined;
        if (mp) {
          this.aircraftNative.remove(mp);
        }
      }
      for (const wire of part.wireLines) {
        wire.geometry.dispose();
        (wire.material as THREE.Material).dispose();
      }
      this.aircraftNative.remove(part.pivot);
    }
    this.parts = [];
    this.clickableMeshes = [];
  }

  private applyExplodeOffset() {
    for (const part of this.parts) {
      part.pivot.position
        .copy(part.baseLocalPos)
        .addScaledVector(part.explodeOffsetLocal, this.explodeCurrent);

      for (const mesh of part.cadMeshes) {
        const mp = mesh.userData.mirrorPivot as THREE.Group | undefined;
        const mBase = mesh.userData.mirrorBasePos as THREE.Vector3 | undefined;
        if (mp && mBase) {
          mp.position.copy(mBase).addScaledVector(part.explodeOffsetLocal, this.explodeCurrent);
        }
      }
    }
  }

  public setDisplayMode(mode: DisplayMode) {
    this.displayMode = mode;
    this.applyDisplayModeMaterials();
    this.requestRender();
  }

  public setHardwareDetail(enabled: boolean) {
    this.hardwareDetail = enabled;
    this.applyDisplayModeMaterials();
    this.requestRender();
  }

  public setExplodeFactor(factor: number) {
    this.explodeTarget = THREE.MathUtils.clamp(factor, 0, 1);
    this.requestRender();
  }

  public setGridVisible(visible: boolean) {
    this.gridHelper.visible = visible;
    this.floorMesh.visible = visible;
    this.requestRender();
  }

  public setAutoRotate(enabled: boolean) {
    this.autoRotate = enabled;
    this.controls.autoRotate = enabled;
    this.controls.autoRotateSpeed = 1.2;
    this.requestRender();
  }

  public setColorMode(
    mode: ColorMode,
    partMetrics: Record<string, PartColorMetric>,
    spanwiseSamples: SpanwiseClSample[]
  ) {
    this.colorMode = mode;
    this.partColorMetrics = partMetrics;
    this.spanwiseSamples = spanwiseSamples;
    this.applyDisplayModeMaterials();
    this.requestRender();
  }

  public selectNodeById(nodeId: string | null) {
    this.selectedNodeId = nodeId;
    this.applyPartHighlights();
    this.emitSelectedInfo();
    this.requestRender();
  }

  private clearGateCage() {
    if (this.gateCage) {
      this.scene.remove(this.gateCage.group);
      this.gateCage.dispose();
      this.gateCage = null;
    }
  }

  private rebuildGateCage() {
    this.clearGateCage();
    if (!this.activeGatePack || !this.hasLoadedModel) return;
    this.gateCage = buildGateCageOverlay(this.activeGatePack, this.modelBox);
    this.scene.add(this.gateCage.group);
  }

  public setGateRulePack(rulePack: CertificationRulePack | null) {
    this.activeGatePack = rulePack;
    this.rebuildGateCage();
    this.requestRender();
  }

  private clearCompareOverlay() {
    if (this.compareGroup) {
      this.aircraftNative.remove(this.compareGroup);
      this.compareGroup = null;
    }
    this.compareMats = [];
    for (const d of this.compareDisposables) {
      d.dispose();
    }
    this.compareDisposables = [];
    this.applyClipState();
  }

  private applyClipState() {
    const clippingOn = this.compareMode === 'clip' && Boolean(this.compareGroup);
    this.renderer.localClippingEnabled = clippingOn;
    const xSplit = this.modelBox.min.x + (this.modelBox.max.x - this.modelBox.min.x) * this.clipFraction;
    // Active model keeps x <= xSplit; compare model keeps x >= xSplit
    this.clipPlaneActive.set(new THREE.Vector3(-1, 0, 0), xSplit);
    this.clipPlaneGhost.set(new THREE.Vector3(1, 0, 0), -xSplit);

    for (const entry of this.parts) {
      for (const m of [...entry.cadMeshes, ...entry.hardwareMeshes]) {
        const mat = m.material as THREE.Material;
        mat.clippingPlanes = clippingOn ? [this.clipPlaneActive] : null;
        mat.needsUpdate = true;
      }
      for (const l of entry.wireLines) {
        const mat = l.material as THREE.Material;
        mat.clippingPlanes = clippingOn ? [this.clipPlaneActive] : null;
        mat.needsUpdate = true;
      }
    }
    for (const mat of this.compareMats) {
      mat.clippingPlanes = clippingOn ? [this.clipPlaneGhost] : null;
      if (mat instanceof THREE.MeshBasicMaterial) {
        mat.opacity = clippingOn ? 0.55 : 0.08;
        mat.depthWrite = clippingOn;
      } else if (mat instanceof THREE.LineBasicMaterial) {
        mat.opacity = clippingOn ? 0.85 : 0.62;
      }
      mat.needsUpdate = true;
    }
  }

  public setCompareClip(mode: CompareMode, fraction: number) {
    this.compareMode = mode;
    this.clipFraction = Math.min(1, Math.max(0, fraction));
    this.applyClipState();
    this.requestRender();
  }

  /**
   * Renders a translucent cobalt wireframe ghost (or split-plane wipe) of a second .vsp3 model aligned to the active aircraft.
   * Never alters the active camera pose or clickable mesh raycast set.
   */
  public setCompareModel(
    model: ParsedVsp3Model | null,
    align: CompareAlign = 'nose',
    mode: CompareMode = this.compareMode,
    clipFraction: number = this.clipFraction
  ) {
    this.compareMode = mode;
    this.clipFraction = Math.min(1, Math.max(0, clipFraction));
    this.clearCompareOverlay();
    if (!model) {
      this.requestRender();
      return;
    }

    const group = new THREE.Group();
    group.name = 'GhostCompareOverlay';
    const highDetail = false;
    const wireMat = new THREE.LineBasicMaterial({
      color: 0x2563eb,
      transparent: true,
      opacity: 0.62,
      depthWrite: false,
    });
    const ghostMat = new THREE.MeshBasicMaterial({
      color: 0x3b82f6,
      transparent: true,
      opacity: 0.08,
      depthWrite: false,
      polygonOffset: true,
      polygonOffsetFactor: -1,
      polygonOffsetUnits: -1,
      side: THREE.DoubleSide,
    });
    this.compareDisposables.push(wireMat, ghostMat);
    this.compareMats = [wireMat, ghostMat];

    for (const node of model.geoms) {
      const pivot = new THREE.Group();
      pivot.position.set(node.xform.x, node.xform.y, node.xform.z);
      pivot.rotation.set(
        node.xform.rxDeg * DEG2RAD,
        node.xform.ryDeg * DEG2RAD,
        node.xform.rzDeg * DEG2RAD,
        'XYZ'
      );
      pivot.scale.setScalar((node.xform.scale || 1) * 1.002);

      const { surface, wire } = buildGeomNodeGeometry(node, highDetail);
      this.compareDisposables.push(surface, wire);
      const mesh = new THREE.Mesh(surface, ghostMat);
      const line = new THREE.LineSegments(wire, wireMat);
      mesh.renderOrder = 8;
      line.renderOrder = 9;
      pivot.add(mesh, line);

      if (node.symPlanarXZ) {
        const mSurf = createMirroredXZGeometry(surface);
        const mWire = createMirroredXZWireGeometry(wire);
        this.compareDisposables.push(mSurf, mWire);
        const mMesh = new THREE.Mesh(mSurf, ghostMat);
        const mLine = new THREE.LineSegments(mWire, wireMat);
        mMesh.renderOrder = 8;
        mLine.renderOrder = 9;
        if (Math.abs(node.xform.y) > 1e-4) {
          const mp = new THREE.Group();
          mp.position.set(node.xform.x, -node.xform.y, node.xform.z);
          mp.rotation.set(
            -node.xform.rxDeg * DEG2RAD,
            node.xform.ryDeg * DEG2RAD,
            -node.xform.rzDeg * DEG2RAD,
            'XYZ'
          );
          mp.scale.setScalar((node.xform.scale || 1) * 1.002);
          mp.add(mMesh, mLine);
          group.add(mp);
        } else {
          pivot.add(mMesh, mLine);
        }
      }

      group.add(pivot);
    }

    if (align === 'center' && this.parts.length > 0) {
      const refCenter = new THREE.Vector3();
      const refBox = new THREE.Box3().setFromObject(group);
      refBox.getCenter(refCenter);
      const nativeBox = new THREE.Box3().setFromObject(this.aircraftNative);
      const nativeCenter = new THREE.Vector3();
      nativeBox.getCenter(nativeCenter);
      group.position.subVectors(nativeCenter, refCenter);
    }

    this.compareGroup = group;
    this.aircraftNative.add(group);
    this.applyClipState();
    this.requestRender();
  }

  public capturePngDataUrl(): string {
    this.renderer.render(this.scene, this.camera);
    return this.renderer.domElement.toDataURL('image/png');
  }

  /**
   * Computes an exact perspective camera distance & target framing all 8 corners of `box`
   * within both horizontal and vertical frustum safe bounds (never clipped by edges or bottom dock).
   */
  private computeBoxFitPose(
    box: THREE.Box3,
    viewDir: THREE.Vector3,
    fillH: number,
    fillV: number,
    upwardScreenShiftRatio: number
  ): { target: THREE.Vector3; camPos: THREE.Vector3 } {
    const dir = viewDir.clone().normalize();
    const target = new THREE.Vector3();
    box.getCenter(target);

    const worldUp =
      Math.abs(dir.y) > 0.985 ? new THREE.Vector3(1, 0, 0) : new THREE.Vector3(0, 1, 0);
    const right = new THREE.Vector3().crossVectors(worldUp, dir).normalize();
    const camUp = new THREE.Vector3().crossVectors(dir, right).normalize();

    const vTan = Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) * fillV;
    const hTan = vTan / fillV * Math.max(0.35, this.camera.aspect) * fillH;

    const min = box.min;
    const max = box.max;
    const corners = [
      new THREE.Vector3(min.x, min.y, min.z),
      new THREE.Vector3(min.x, min.y, max.z),
      new THREE.Vector3(min.x, max.y, min.z),
      new THREE.Vector3(min.x, max.y, max.z),
      new THREE.Vector3(max.x, min.y, min.z),
      new THREE.Vector3(max.x, min.y, max.z),
      new THREE.Vector3(max.x, max.y, min.z),
      new THREE.Vector3(max.x, max.y, max.z),
    ];

    let requiredDist = this.modelRadius * 0.6;
    const delta = new THREE.Vector3();
    for (const c of corners) {
      delta.subVectors(c, target);
      const px = Math.abs(delta.dot(right));
      const py = Math.abs(delta.dot(camUp));
      const pz = delta.dot(dir); // >0 means corner is closer to camera than box center
      requiredDist = Math.max(requiredDist, pz + px / hTan, pz + py / vTan);
    }

    // Shift look-at target slightly downward along camUp so the aircraft floats clear above the bottom dock
    if (upwardScreenShiftRatio !== 0) {
      const shiftWorld =
        requiredDist *
        Math.tan(THREE.MathUtils.degToRad(this.camera.fov * 0.5)) *
        upwardScreenShiftRatio;
      target.addScaledVector(camUp, -shiftWorld);
    }

    const camPos = target.clone().addScaledVector(dir, requiredDist);
    return { target, camPos };
  }

  public setCameraPreset(preset: CameraPreset, immediate = false) {
    this.activePreset = preset;
    if (!immediate) {
      this.userHasOrbited = false;
    }

    let dir: THREE.Vector3;
    let box = this.modelBox;
    let fillH = 0.84;
    let fillV = 0.66;
    let upwardShift = 0.08;

    switch (preset) {
      case 'iso':
        dir = new THREE.Vector3(-1.05, 0.46, 1.15);
        break;
      case 'top':
        dir = new THREE.Vector3(0.001, 1, 0.015);
        fillH = 0.82;
        fillV = 0.68;
        upwardShift = 0.08;
        break;
      case 'side':
        dir = new THREE.Vector3(0, 0.08, 1);
        fillH = 0.86;
        fillV = 0.64;
        upwardShift = 0.06;
        break;
      case 'front':
        dir = new THREE.Vector3(-1, 0.14, 0.01);
        fillH = 0.84;
        fillV = 0.64;
        upwardShift = 0.06;
        break;
      case 'cryo':
        box = this.hasCryoPart ? this.cryoBox : this.modelBox;
        dir = new THREE.Vector3(-0.92, 0.46, 1.05);
        fillH = 0.68;
        fillV = 0.58;
        upwardShift = 0.06;
        break;
    }

    const { target, camPos } = this.computeBoxFitPose(box, dir, fillH, fillV, upwardShift);

    if (immediate) {
      this.controls.target.copy(target);
      this.camera.position.copy(camPos);
      this.controls.update();
      this.desiredCamPos = null;
      this.desiredTarget = null;
      this.requestRender();
    } else {
      this.desiredTarget = target;
      this.desiredCamPos = camPos;
      this.requestRender();
    }
  }

  public handleResize() {
    const width = Math.max(1, this.container.clientWidth);
    const height = Math.max(1, this.container.clientHeight);
    this.camera.aspect = width / height;
    this.camera.updateProjectionMatrix();
    this.renderer.setSize(width, height);
    if (this.hasLoadedModel && !this.userHasOrbited) {
      this.setCameraPreset(this.activePreset, true);
      return;
    }
    this.requestRender();
  }

  public requestRender() {
    if (this.renderQueued) return;
    this.renderQueued = true;
    this.rafId = requestAnimationFrame(this.tick);
  }

  private tick = (now: number) => {
    this.renderQueued = false;
    const dt = Math.min(0.05, Math.max(0.001, (now - this.lastFrameTime) / 1000));
    this.lastFrameTime = now;

    let needsMore = false;

    if (Math.abs(this.explodeCurrent - this.explodeTarget) > 0.0015) {
      this.explodeCurrent = THREE.MathUtils.damp(this.explodeCurrent, this.explodeTarget, 9, dt);
      this.applyExplodeOffset();
      needsMore = true;
    } else if (this.explodeCurrent !== this.explodeTarget) {
      this.explodeCurrent = this.explodeTarget;
      this.applyExplodeOffset();
    }

    if (this.desiredCamPos && this.desiredTarget) {
      this.camera.position.x = THREE.MathUtils.damp(this.camera.position.x, this.desiredCamPos.x, 7.5, dt);
      this.camera.position.y = THREE.MathUtils.damp(this.camera.position.y, this.desiredCamPos.y, 7.5, dt);
      this.camera.position.z = THREE.MathUtils.damp(this.camera.position.z, this.desiredCamPos.z, 7.5, dt);

      this.controls.target.x = THREE.MathUtils.damp(this.controls.target.x, this.desiredTarget.x, 7.5, dt);
      this.controls.target.y = THREE.MathUtils.damp(this.controls.target.y, this.desiredTarget.y, 7.5, dt);
      this.controls.target.z = THREE.MathUtils.damp(this.controls.target.z, this.desiredTarget.z, 7.5, dt);

      if (
        this.camera.position.distanceTo(this.desiredCamPos) < 0.05 &&
        this.controls.target.distanceTo(this.desiredTarget) < 0.05
      ) {
        this.camera.position.copy(this.desiredCamPos);
        this.controls.target.copy(this.desiredTarget);
        this.desiredCamPos = null;
        this.desiredTarget = null;
      } else {
        needsMore = true;
      }
    }

    // OrbitControls.update returns true if damping is still settling
    const controlsActive = this.controls.update();
    if (controlsActive || this.autoRotate) {
      needsMore = true;
    }

    this.renderer.render(this.scene, this.camera);

    if (needsMore) {
      this.requestRender();
    }
  };

  public dispose() {
    if (this.rafId !== null) {
      cancelAnimationFrame(this.rafId);
      this.rafId = null;
    }
    this.resizeObserver.disconnect();
    const canvas = this.renderer.domElement;
    canvas.removeEventListener('webglcontextlost', this.handleContextLost);
    canvas.removeEventListener('webglcontextrestored', this.handleContextRestored);
    canvas.removeEventListener('pointerdown', this.handlePointerDown);
    canvas.removeEventListener('pointermove', this.handlePointerMove);
    canvas.removeEventListener('pointerup', this.handlePointerUp);
    this.controls.removeEventListener('change', this.handleControlsChange);
    this.controls.dispose();

    this.clearGateCage();
    this.clearCompareOverlay();
    this.clearCurrentModel();
    this.floorMesh.geometry.dispose();
    (this.floorMesh.material as THREE.Material).dispose();
    this.gridHelper.geometry.dispose();
    (this.gridHelper.material as THREE.Material).dispose();
    this.envRenderTarget?.dispose();
    this.roomEnv?.dispose();
    this.pmremGenerator.dispose();
    this.renderer.dispose();
    if (canvas.parentElement === this.container) {
      this.container.removeChild(canvas);
    }
  }
}
