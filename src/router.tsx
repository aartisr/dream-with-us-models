import { Suspense } from 'react';
import { useSuspenseQuery } from '@tanstack/react-query';
import {
  Link,
  Outlet,
  createRootRoute,
  createRoute,
  createRouter,
  useSearch,
} from '@tanstack/react-router';
import { HeaderBar } from './components/HeaderBar';
import { aeroBundleQueryOptions } from './queries/aeroQueries';
import { AeroExplorerPage } from './routes/AeroExplorerPage';
import { EngineeringGuidePage } from './routes/EngineeringGuidePage';
import { Vsp3ViewerPage } from './routes/Vsp3ViewerPage';

interface ExplorerSearch {
  airframe?: string;
}

interface ViewerSearch {
  airframe?: string;
  variant?: 'lng' | 'clean';
}

interface GuideSearch {
  topic?: string;
  airframe?: string;
}

function RootLayout() {
  const { data: bundle } = useSuspenseQuery(aeroBundleQueryOptions());
  const search = useSearch({ strict: false }) as { airframe?: string };

  const handleExportJson = () => {
    const blob = new Blob([JSON.stringify(bundle, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'aero_bundle.json';
    a.click();
    URL.revokeObjectURL(url);
  };

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      <HeaderBar
        title="PCSSII-LNG OpenVSP Models"
        activeAirframe={search.airframe}
        onExportJson={handleExportJson}
      />
      <Suspense
        fallback={
          <div className="mx-auto max-w-7xl px-6 py-12 text-xs text-slate-500">
            Loading OpenVSP bundle...
          </div>
        }
      >
        <Outlet />
      </Suspense>
    </div>
  );
}

const rootRoute = createRootRoute({
  component: RootLayout,
  notFoundComponent: () => (
    <div className="mx-auto max-w-lg px-6 py-16 text-center space-y-4">
      <h1 className="text-lg font-semibold text-slate-900">Route Not Found</h1>
      <p className="text-sm text-slate-600">
        Choose the Aero Explorer, 3D VSP3 Viewer, or Design Guide to inspect OpenVSP airframe models.
      </p>
      <div className="flex justify-center gap-3">
        <Link
          to="/"
          className="rounded-md bg-slate-900 px-4 py-2 text-xs font-medium text-white hover:bg-slate-800"
        >
          Aero Explorer
        </Link>
        <Link
          to="/viewer"
          search={{ variant: 'lng' }}
          className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          3D VSP3 Viewer
        </Link>
        <Link
          to="/guide"
          className="rounded-md border border-slate-200 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50"
        >
          Design Guide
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
