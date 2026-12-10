import { useCallback, useEffect, useState } from 'react';
import { CareerPathwayPage } from './components/CareerPathwayPage.tsx';
import { DashboardPage } from './components/DashboardPage.tsx';
import { ErrorBoundary } from './components/ErrorBoundary.tsx';
import { LandingPage } from './components/LandingPage.tsx';
import { Navbar, type AppRoute } from './components/Navbar.tsx';
import { OpportunitiesPage } from './components/OpportunitiesPage.tsx';
import { ProfilePage } from './components/ProfilePage.tsx';
import { ScholarshipsPage } from './components/ScholarshipsPage.tsx';
import { AuthProvider } from './context/AuthContext.tsx';

const ROUTE_PATHS: Record<AppRoute, string> = {
  home: '/',
  profile: '/profile',
  pathway: '/career-pathway',
  internships: '/internships',
  jobs: '/jobs',
  scholarships: '/scholarships',
  dashboard: '/dashboard',
};

function parseRouteFromPath(pathname: string): AppRoute {
  const normalized = pathname.toLowerCase().replace(/\/+$/, '') || '/';
  const entry = Object.entries(ROUTE_PATHS).find(([, path]) => path === normalized);
  return entry ? (entry[0] as AppRoute) : 'home';
}

function CompassShell() {
  const [route, setRoute] = useState<AppRoute>(() => parseRouteFromPath(window.location.pathname));

  useEffect(() => {
    const handlePopState = () => {
      setRoute(parseRouteFromPath(window.location.pathname));
    };
    window.addEventListener('popstate', handlePopState);
    return () => window.removeEventListener('popstate', handlePopState);
  }, []);

  const navigate = useCallback((nextRoute: AppRoute) => {
    const targetPath = ROUTE_PATHS[nextRoute];
    if (window.location.pathname !== targetPath) {
      window.history.pushState({}, '', targetPath);
    }
    setRoute(nextRoute);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-white text-slate-900">
      <Navbar currentRoute={route} onNavigate={navigate} />

      <div className="flex-1">
        {route === 'home' && <LandingPage onNavigate={navigate} />}
        {route === 'profile' && <ProfilePage onNavigate={navigate} />}
        {route === 'pathway' && <CareerPathwayPage onNavigate={navigate} />}
        {route === 'internships' && (
          <OpportunitiesPage mode="INTERNSHIP" onNavigate={navigate} />
        )}
        {route === 'jobs' && <OpportunitiesPage mode="JOB" onNavigate={navigate} />}
        {route === 'scholarships' && <ScholarshipsPage onNavigate={navigate} />}
        {route === 'dashboard' && <DashboardPage onNavigate={navigate} />}
      </div>

      <footer className="border-t border-slate-200 bg-white">
        <div className="mx-auto flex max-w-6xl flex-col gap-3 px-4 py-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between sm:px-6">
          <div className="flex items-center gap-2">
            <span className="font-display font-semibold text-slate-900">Compass</span>
            <span aria-hidden="true">·</span>
            <span>Your compass to careers, internships, and scholarships.</span>
          </div>
          <div className="flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={() => navigate('profile')}
              className="hover:text-slate-900 transition-colors"
            >
              Profile
            </button>
            <button
              type="button"
              onClick={() => navigate('pathway')}
              className="hover:text-slate-900 transition-colors"
            >
              Career Pathway
            </button>
            <button
              type="button"
              onClick={() => navigate('internships')}
              className="hover:text-slate-900 transition-colors"
            >
              Internships
            </button>
            <button
              type="button"
              onClick={() => navigate('jobs')}
              className="hover:text-slate-900 transition-colors"
            >
              Jobs
            </button>
            <button
              type="button"
              onClick={() => navigate('scholarships')}
              className="hover:text-slate-900 transition-colors"
            >
              Scholarships
            </button>
            <button
              type="button"
              onClick={() => navigate('dashboard')}
              className="hover:text-slate-900 transition-colors"
            >
              Dashboard
            </button>
          </div>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <AuthProvider>
        <CompassShell />
      </AuthProvider>
    </ErrorBoundary>
  );
}
