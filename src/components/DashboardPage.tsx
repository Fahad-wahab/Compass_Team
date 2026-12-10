import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  Calendar,
  ExternalLink,
  RotateCcw,
  Trash2,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authorizedFetch, isSafeHttpUrl } from '../lib/api.ts';
import {
  DEGREE_LEVEL_LABELS,
  DashboardResponseSchema,
  REGION_FOCUS_LABELS,
  type DashboardResponse,
  type OpportunityType,
} from '../shared/schemas.ts';
import { type AppRoute } from './Navbar.tsx';
import { MissingProfilePrompt, SignInPrompt } from './ProfileGate.tsx';

interface DashboardPageProps {
  onNavigate: (route: AppRoute) => void;
}

type SavedFilter = 'ALL' | OpportunityType;

const TYPE_LABELS: Record<OpportunityType, string> = {
  INTERNSHIP: 'Internship',
  JOB: 'Job',
  SCHOLARSHIP: 'Scholarship',
};

function DashboardSkeleton() {
  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14" aria-busy="true">
      <div className="h-8 w-52 animate-pulse rounded bg-slate-200" />
      <div className="mt-2 h-4 w-72 animate-pulse rounded bg-slate-100" />
      <div className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4">
        {[1, 2, 3, 4].map((n) => (
          <div key={n} className="h-24 animate-pulse rounded-xl border border-slate-200 bg-slate-50" />
        ))}
      </div>
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-slate-50 lg:col-span-8" />
        <div className="h-72 animate-pulse rounded-xl border border-slate-200 bg-slate-50 lg:col-span-4" />
      </div>
    </main>
  );
}

export function DashboardPage({ onNavigate }: DashboardPageProps) {
  const { user, authReady, getIdToken } = useAuth();

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [data, setData] = useState<DashboardResponse | null>(null);
  const [filter, setFilter] = useState<SavedFilter>('ALL');
  const [removingId, setRemovingId] = useState<string | null>(null);

  const loadDashboard = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Please sign in again to view your dashboard.');

      const res = await authorizedFetch('/api/dashboard', token, DashboardResponseSchema);
      setData(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load your dashboard.');
    } finally {
      setLoading(false);
    }
  }, [user, getIdToken]);

  useEffect(() => {
    if (authReady && user) {
      void loadDashboard();
    }
  }, [authReady, user, loadDashboard]);

  const handleRemoveSaved = async (externalId: string) => {
    if (!user || !data) return;
    setRemovingId(externalId);
    setError(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Session expired.');

      const res = await fetch(`/api/saved-opportunities/${encodeURIComponent(externalId)}`, {
        method: 'DELETE',
        headers: { Authorization: `Bearer ${token}` },
      });
      if (!res.ok) throw new Error('Could not remove saved item.');

      setData((prev) =>
        prev
          ? {
              ...prev,
              savedOpportunities: prev.savedOpportunities.filter(
                (item) => item.externalId !== externalId,
              ),
            }
          : null,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not remove saved opportunity.');
    } finally {
      setRemovingId(null);
    }
  };

  const filteredSaved = useMemo(() => {
    const items = data?.savedOpportunities ?? [];
    if (filter === 'ALL') return items;
    return items.filter((item) => item.type === filter);
  }, [data, filter]);

  const deadlinesList = useMemo(() => {
    return (data?.savedOpportunities ?? []).filter(
      (item) => item.deadline !== null && item.deadline.trim().length > 0,
    );
  }, [data]);

  const avgReadiness = useMemo(() => {
    const items = data?.savedOpportunities ?? [];
    if (items.length === 0) return null;
    const sum = items.reduce((acc, item) => acc + item.readinessScore, 0);
    return Math.round(sum / items.length);
  }, [data]);

  const milestoneStats = useMemo(() => {
    const tracks = data?.pathway?.tracks ?? [];
    let total = 0;
    let done = 0;
    for (const track of tracks) {
      total += track.milestones.length;
      done += track.milestones.filter((m) => m.completed).length;
    }
    return { total, done };
  }, [data]);

  if (!authReady || loading) {
    return <DashboardSkeleton />;
  }

  if (!user) {
    return (
      <SignInPrompt
        title="Sign in to view your Dashboard"
        description="Track your saved internships, jobs, and scholarships alongside upcoming deadlines and career pathway progress."
      />
    );
  }

  if (error && !data) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50/70 p-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-red-700" aria-hidden="true" />
          <h1 className="mt-3 font-display text-xl font-semibold text-slate-900">
            Unable to load Dashboard
          </h1>
          <p className="mt-2 text-sm text-slate-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (data && !data.profileExists) {
    return (
      <MissingProfilePrompt
        featureName="Dashboard"
        description="Create your student profile first so Compass can track your readiness, career pathways, and saved opportunities."
        onNavigate={onNavigate}
      />
    );
  }

  const savedItems = data?.savedOpportunities ?? [];
  const topTrack = data?.pathway?.tracks[0] ?? null;

  return (
    <main className="mx-auto max-w-6xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-3 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Dashboard
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Welcome back, <span className="font-medium text-slate-900">{data?.user.name}</span>.
            Here is your Compass readiness and saved pipeline.
          </p>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void loadDashboard()}
            className="font-semibold underline underline-offset-2 shrink-0"
          >
            Retry
          </button>
        </div>
      )}

      {/* Top Metrics Strip */}
      <section
        aria-label="Readiness overview"
        className="mt-8 grid grid-cols-2 gap-4 lg:grid-cols-4"
      >
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Saved opportunities</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900">
            {savedItems.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Average readiness</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-[#1D4ED8]">
            {avgReadiness !== null ? `${avgReadiness}%` : '—'}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Tracked deadlines</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900">
            {deadlinesList.length}
          </p>
        </div>
        <div className="rounded-xl border border-slate-200 bg-white p-5">
          <p className="text-xs font-medium text-slate-500">Pathway milestones</p>
          <p className="mt-2 font-display text-2xl font-bold tabular-nums text-slate-900">
            {milestoneStats.total > 0 ? `${milestoneStats.done}/${milestoneStats.total}` : '—'}
          </p>
        </div>
      </section>

      {/* Main Workspace Grid */}
      <div className="mt-8 grid grid-cols-1 gap-8 lg:grid-cols-12">
        {/* Saved Opportunities Manager */}
        <section className="lg:col-span-8">
          <div className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex flex-col gap-3 border-b border-slate-100 pb-4 sm:flex-row sm:items-center sm:justify-between">
              <h2 className="font-display text-lg font-semibold text-slate-900">
                Saved Opportunities
              </h2>

              <div
                role="group"
                aria-label="Filter saved opportunities"
                className="inline-flex flex-wrap items-center gap-1 rounded-lg bg-slate-100 p-1 self-start"
              >
                {(
                  [
                    { value: 'ALL', label: `All (${savedItems.length})` },
                    {
                      value: 'INTERNSHIP',
                      label: `Internships (${savedItems.filter((i) => i.type === 'INTERNSHIP').length})`,
                    },
                    {
                      value: 'JOB',
                      label: `Jobs (${savedItems.filter((i) => i.type === 'JOB').length})`,
                    },
                    {
                      value: 'SCHOLARSHIP',
                      label: `Scholarships (${savedItems.filter((i) => i.type === 'SCHOLARSHIP').length})`,
                    },
                  ] as const
                ).map((tab) => (
                  <button
                    key={tab.value}
                    type="button"
                    onClick={() => setFilter(tab.value)}
                    className={`rounded-md px-2.5 py-1.5 text-xs font-medium tabular-nums transition-colors min-h-[34px] whitespace-nowrap ${
                      filter === tab.value
                        ? 'bg-white text-slate-900 shadow-sm'
                        : 'text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>
            </div>

            {filteredSaved.length === 0 ? (
              <div className="py-10 text-center">
                <p className="text-sm font-medium text-slate-900">
                  {savedItems.length === 0
                    ? 'You have not saved any opportunities yet.'
                    : 'No saved opportunities in this category.'}
                </p>
                <p className="mt-1 text-xs text-slate-500">
                  Explore live internships, graduate jobs, or scholarships and click Save to track
                  them here.
                </p>
                <div className="mt-5 flex flex-wrap items-center justify-center gap-2.5">
                  <button
                    type="button"
                    onClick={() => onNavigate('internships')}
                    className="rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] min-h-[38px]"
                  >
                    Browse Internships
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('jobs')}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                  >
                    Browse Jobs
                  </button>
                  <button
                    type="button"
                    onClick={() => onNavigate('scholarships')}
                    className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                  >
                    Explore Scholarships
                  </button>
                </div>
              </div>
            ) : (
              <div className="divide-y divide-slate-100">
                {filteredSaved.map((item) => {
                  const validUrl = isSafeHttpUrl(item.url);
                  const isRemoving = removingId === item.externalId;

                  return (
                    <div key={item.externalId} className="py-4 first:pt-4 last:pb-0">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-500">
                        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
                          <span className="font-semibold text-[#1D4ED8]">
                            {TYPE_LABELS[item.type]}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-medium text-slate-700">{item.organization}</span>
                          <span aria-hidden="true">·</span>
                          <span>{item.location}</span>
                        </div>
                        <span className="tabular-nums font-medium text-slate-700">
                          {item.matchScore}% match · {item.readinessScore}% readiness (
                          {item.readinessLabel})
                        </span>
                      </div>

                      <div className="mt-1.5 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                          <h3 className="text-sm font-semibold text-slate-900">{item.title}</h3>
                          <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                            Deadline: {item.deadline ?? 'Rolling'}
                          </p>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          {validUrl && (
                            <a
                              href={item.url}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[36px]"
                            >
                              <span>Apply</span>
                              <ExternalLink className="h-3 w-3" aria-hidden="true" />
                            </a>
                          )}
                          <button
                            type="button"
                            disabled={isRemoving}
                            onClick={() => void handleRemoveSaved(item.externalId)}
                            aria-label={`Remove ${item.title}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 px-3 py-1.5 text-xs font-medium text-red-700 hover:bg-red-50 disabled:opacity-50 min-h-[36px]"
                          >
                            <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                            <span>Remove</span>
                          </button>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </section>

        {/* Right Sidebar: Deadlines, Career Pathway Snapshot, Profile */}
        <aside className="space-y-6 lg:col-span-4">
          {/* Upcoming Deadlines */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <div className="flex items-center gap-2">
              <Calendar className="h-4 w-4 text-[#1D4ED8]" aria-hidden="true" />
              <h2 className="font-display text-base font-semibold text-slate-900">
                Upcoming Deadlines
              </h2>
            </div>

            {deadlinesList.length === 0 ? (
              <p className="mt-3 text-xs leading-relaxed text-slate-500">
                Saved opportunities with stated deadlines will appear here so you never miss a
                window.
              </p>
            ) : (
              <ul className="mt-3 divide-y divide-slate-100">
                {deadlinesList.slice(0, 5).map((item) => (
                  <li key={item.externalId} className="py-2.5 first:pt-0 last:pb-0">
                    <p className="truncate text-xs font-semibold text-slate-900">{item.title}</p>
                    <p className="mt-0.5 text-xs text-slate-500 tabular-nums">
                      {item.organization} · {item.deadline}
                    </p>
                  </li>
                ))}
              </ul>
            )}
          </section>

          {/* Career Pathway Snapshot */}
          <section className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Career Pathway
            </h2>
            {topTrack ? (
              <div className="mt-3">
                <p className="text-xs font-medium text-[#1D4ED8]">
                  {REGION_FOCUS_LABELS[topTrack.regionFocus]}
                </p>
                <p className="mt-1 text-sm font-semibold text-slate-900">{topTrack.title}</p>
                <p className="mt-1.5 text-xs leading-relaxed text-slate-600 line-clamp-3">
                  {topTrack.fitSummary}
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('pathway')}
                  className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] min-h-[32px]"
                >
                  <span>Open all tracks</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            ) : (
              <div className="mt-3">
                <p className="text-xs leading-relaxed text-slate-600">
                  Generate your personalized multi-track career roadmap for Pakistan and global
                  opportunities.
                </p>
                <button
                  type="button"
                  onClick={() => onNavigate('pathway')}
                  className="mt-4 inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] min-h-[38px]"
                >
                  <span>Generate pathways</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
              </div>
            )}
          </section>

          {/* Profile Snapshot */}
          {data?.profile && (
            <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Your Profile
              </h2>
              <p className="mt-2 text-xs font-medium text-slate-800">
                {DEGREE_LEVEL_LABELS[data.profile.degreeLevel]} in {data.profile.fieldOfStudy}
              </p>
              <p className="mt-1 text-xs text-slate-600">
                {data.profile.location}, {data.profile.country} ·{' '}
                {data.profile.willingToRelocate ? 'Open to relocating' : 'Local focus'}
              </p>
              <button
                type="button"
                onClick={() => onNavigate('profile')}
                className="mt-4 inline-flex items-center gap-1.5 text-xs font-semibold text-[#1D4ED8] hover:text-[#1E40AF] min-h-[32px]"
              >
                <span>View or edit profile</span>
                <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
              </button>
            </section>
          )}
        </aside>
      </div>
    </main>
  );
}
