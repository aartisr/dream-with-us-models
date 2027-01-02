import { Suspense, useEffect, useRef, useState } from 'react';
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  useNavigate,
  useSearch,
} from '@tanstack/react-router';
import { Upload } from 'lucide-react';
import { GlobalUploadModal } from './components/GlobalUploadModal';
import { HeaderBar } from './components/HeaderBar';
import { ModelLibraryProvider, useModelLibrary } from './context/ModelLibraryContext';
import { UnitProvider } from './context/UnitContext';
import { AeroExplorerPage } from './routes/AeroExplorerPage';
import { EngineeringGuidePage } from './routes/EngineeringGuidePage';
import { Vsp3ViewerPage } from './routes/Vsp3ViewerPage';

interface ExplorerSearch {
  airframe?: string;
  tab?: 'polar' | 'geometry' | 'drag' | 'envelope';
  variant?: 'lng' | 'clean';
  rulePack?: string;
  condition?: string;
  compare?: string;
}

interface ViewerSearch {
  airframe?: string;
  variant?: 'lng' | 'clean';
}

interface GuideSearch {
  topic?: string;
  airframe?: string;
}

function RootShell() {
  const { openUpload, uploadFiles } = useModelLibrary();
  const navigate = useNavigate();
  const search = useSearch({ strict: false }) as { airframe?: string };
  const [globalDragging, setGlobalDragging] = useState(false);
  const dragDepthRef = useRef(0);

  useEffect(() => {
    const isFileDrag = (e: DragEvent) =>
      Array.from(e.dataTransfer?.types ?? []).includes('Files');

    const onDragEnter = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      dragDepthRef.current += 1;
      setGlobalDragging(true);
    };

    const onDragOver = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
    };

    const onDragLeave = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      dragDepthRef.current = Math.max(0, dragDepthRef.current - 1);
      if (dragDepthRef.current === 0) setGlobalDragging(false);
    };

    const onDrop = (e: DragEvent) => {
      if (!isFileDrag(e)) return;
      e.preventDefault();
      dragDepthRef.current = 0;
      setGlobalDragging(false);
      const files = e.dataTransfer?.files;
      if (!files || files.length === 0) return;

      void (async () => {
        const result = await uploadFiles(files, search.airframe);
        if (result.addedIds.length > 0 && result.errors.length === 0) {
          void navigate({ to: '/', search: { airframe: result.addedIds[0] } });
        } else if (result.errors.length > 0) {
          openUpload();
        }
      })();
    };

    window.addEventListener('dragenter', onDragEnter);
    window.addEventListener('dragover', onDragOver);
    window.addEventListener('dragleave', onDragLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onDragEnter);
      window.removeEventListener('dragover', onDragOver);
      window.removeEventListener('dragleave', onDragLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, [uploadFiles, openUpload, navigate, search.airframe]);

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <HeaderBar activeAirframe={search.airframe} onOpenUpload={openUpload} />
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-6 py-12 text-xs text-slate-500">
            Loading workspace...
          </div>
        }
      >
        <Outlet />
      </Suspense>

      <GlobalUploadModal />

      {globalDragging && (
        <div className="pointer-events-none fixed inset-0 z-50 flex items-center justify-center bg-slate-900/50 p-6">
          <div className="flex max-w-md flex-col items-center rounded-2xl border-2 border-dashed border-white bg-white px-10 py-8 text-center shadow-2xl">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-blue-50 text-blue-600">
              <Upload className="h-6 w-6" aria-hidden="true" />
            </div>
            <p className="mt-3 text-base font-semibold text-slate-900">
              Drop .vsp3 file to analyze
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Also accepts matching OpenVSP .csv or .polar files.
            </p>
          </div>
        </div>
      )}
    </div>
  );
}

function RootLayout() {
  return (
    <Suspense
      fallback={
        <div className="min-h-screen bg-slate-50 px-6 py-12 text-xs text-slate-500">
          Loading OpenVSP Studio...
        </div>
      }
    >
      <UnitProvider>
        <ModelLibraryProvider>
          <RootShell />
        </ModelLibraryProvider>
      </UnitProvider>
    </Suspense>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => (
    <div className="mx-auto max-w-lg px-6 py-16 text-center space-y-4">
      <h1 className="text-lg font-semibold text-slate-900">Page Not Found</h1>
      <p className="text-sm text-slate-600">
        Choose Explorer, 3D Viewer, or Guide to inspect OpenVSP models.
      </p>
      <div className="flex justify-center gap-3">
        <Link
          to="/"
          className="rounded-lg bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          Explorer
        </Link>
        <Link
          to="/viewer"
          search={{ variant: 'lng' }}
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          3D Viewer
        </Link>
        <Link
          to="/guide"
          className="rounded-lg border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Guide
        </Link>
      </div>
    </div>
  ),
});

const indexRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/',
  validateSearch: (raw: Record<string, unknown>): ExplorerSearch => ({
    airframe: typeof raw.airframe === 'string' ? raw.airframe : undefined,
    tab:
      raw.tab === 'polar' || raw.tab === 'geometry' || raw.tab === 'drag' || raw.tab === 'envelope'
        ? raw.tab
        : undefined,
    variant: raw.variant === 'clean' ? 'clean' : raw.variant === 'lng' ? 'lng' : undefined,
    rulePack: typeof raw.rulePack === 'string' ? raw.rulePack : undefined,
    condition: typeof raw.condition === 'string' ? raw.condition : undefined,
    compare: typeof raw.compare === 'string' ? raw.compare : undefined,
  }),
  component: AeroExplorerPage,
});

const viewerRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/viewer',
  validateSearch: (raw: Record<string, unknown>): ViewerSearch => ({
    airframe: typeof raw.airframe === 'string' ? raw.airframe : undefined,
    variant: raw.variant === 'clean' ? 'clean' : raw.variant === 'lng' ? 'lng' : undefined,
  }),
  component: Vsp3ViewerPage,
});

const guideRoute = createRoute({
  getParentRoute: () => rootRoute,
  path: '/guide',
  validateSearch: (raw: Record<string, unknown>): GuideSearch => ({
    topic: typeof raw.topic === 'string' ? raw.topic : undefined,
    airframe: typeof raw.airframe === 'string' ? raw.airframe : undefined,
  }),
  component: EngineeringGuidePage,
});

const routeTree = rootRoute.addChildren([indexRoute, viewerRoute, guideRoute]);

export const router = createRouter({
  routeTree,
  defaultPreload: 'intent',
});

declare module '@tanstack/react-router' {
  interface Register {
    router: typeof router;
  }
}
