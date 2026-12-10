import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  CheckSquare,
  RefreshCw,
  RotateCcw,
  Square,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authorizedFetch } from '../lib/api.ts';
import {
  CareerPathwayApiResponseSchema,
  ProfileApiResponseSchema,
  REGION_FOCUS_LABELS,
  type CareerPathwayApiResponse,
  type ProfileApiResponse,
} from '../shared/schemas.ts';
import { type AppRoute } from './Navbar.tsx';
import { MissingProfilePrompt, SignInPrompt } from './ProfileGate.tsx';

interface CareerPathwayPageProps {
  onNavigate: (route: AppRoute) => void;
}

function PathwaySkeleton() {
  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14" aria-busy="true">
      <div className="h-8 w-64 animate-pulse rounded-md bg-slate-200" />
      <div className="mt-3 h-4 w-full max-w-xl animate-pulse rounded-md bg-slate-100" />
      <div className="mt-8 space-y-6">
        {[1, 2, 3].map((item) => (
          <div key={item} className="rounded-xl border border-slate-200 bg-white p-6">
            <div className="h-4 w-32 animate-pulse rounded bg-slate-100" />
            <div className="mt-3 h-6 w-72 animate-pulse rounded bg-slate-200" />
            <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
            <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
              <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
              <div className="h-14 animate-pulse rounded-lg bg-slate-100" />
            </div>
          </div>
        ))}
      </div>
    </main>
  );
}

export function CareerPathwayPage({ onNavigate }: CareerPathwayPageProps) {
  const { user, authReady, getIdToken } = useAuth();

  const [loading, setLoading] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [profileState, setProfileState] = useState<ProfileApiResponse | null>(null);
  const [pathwayState, setPathwayState] = useState<CareerPathwayApiResponse | null>(null);
  const [togglingMilestoneKey, setTogglingMilestoneKey] = useState<string | null>(null);

  const loadData = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setError(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Please sign in again to view your career pathways.');

      const profileRes = await authorizedFetch('/api/profile', token, ProfileApiResponseSchema);
      setProfileState(profileRes);

      if (profileRes.exists) {
        const pathwayRes = await authorizedFetch(
          '/api/career-pathway',
          token,
          CareerPathwayApiResponseSchema,
        );
        setPathwayState(pathwayRes);
      } else {
        setPathwayState(null);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to load career pathways.');
    } finally {
      setLoading(false);
    }
  }, [user, getIdToken]);

  useEffect(() => {
    if (authReady && user) {
      void loadData();
    }
  }, [authReady, user, loadData]);

  const handleGenerate = async () => {
    if (!user) return;
    setGenerating(true);
    setError(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Session expired. Please sign in again.');

      const result = await authorizedFetch('/api/career-pathway', token, CareerPathwayApiResponseSchema, {
        method: 'POST',
      });
      setPathwayState(result);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not generate career pathways.');
    } finally {
      setGenerating(false);
    }
  };

  const handleToggleMilestone = async (
    trackId: string,
    milestoneId: string,
    nextCompleted: boolean,
  ) => {
    if (!user || !pathwayState?.pathway) return;
    const key = `${trackId}:${milestoneId}`;
    const previousState = pathwayState;

    // Optimistic update
    setPathwayState({
      ...pathwayState,
      pathway: {
        ...pathwayState.pathway,
        tracks: pathwayState.pathway.tracks.map((track) =>
          track.id !== trackId
            ? track
            : {
                ...track,
                milestones: track.milestones.map((m) =>
                  m.id !== milestoneId ? m : { ...m, completed: nextCompleted },
                ),
              },
        ),
      },
    });

    setTogglingMilestoneKey(key);
    try {
      const token = await getIdToken();
      if (!token) throw new Error('Session expired.');

      const updated = await authorizedFetch(
        '/api/career-pathway/milestone',
        token,
        CareerPathwayApiResponseSchema,
        {
          method: 'PATCH',
          body: JSON.stringify({ trackId, milestoneId, completed: nextCompleted }),
        },
      );
      setPathwayState(updated);
    } catch (err) {
      setPathwayState(previousState);
      setError(err instanceof Error ? err.message : 'Failed to save milestone status.');
    } finally {
      setTogglingMilestoneKey(null);
    }
  };

  if (!authReady) {
    return <PathwaySkeleton />;
  }

  if (!user) {
    return (
      <SignInPrompt
        title="Sign in to view your Career Pathways"
        description="Generate personalized Pakistan and international career tracks tailored to your degree, interests, and experience."
      />
    );
  }

  if (loading) {
    return <PathwaySkeleton />;
  }

  if (error && !profileState) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50/70 p-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-red-700" aria-hidden="true" />
          <h1 className="mt-3 font-display text-xl font-semibold text-slate-900">
            Unable to load Career Pathways
          </h1>
          <p className="mt-2 text-sm text-slate-700">{error}</p>
          <button
            type="button"
            onClick={() => void loadData()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] min-h-[44px]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      </main>
    );
  }

  if (!profileState?.exists) {
    return (
      <MissingProfilePrompt
        featureName="Career Pathways"
        description="Tell Compass about your field of study, degree level, interests, and location first so we can map realistic career tracks for you."
        onNavigate={onNavigate}
      />
    );
  }

  const pathway = pathwayState?.pathway;

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Career Pathways
          </h1>
          <p className="mt-1.5 max-w-2xl text-sm sm:text-base text-slate-600 leading-relaxed">
            Multi-track roadmaps tailored to your {profileState.profile?.fieldOfStudy} background and
            relocation preferences.
          </p>
        </div>

        {pathway && (
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating}
            className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
          >
            <RefreshCw
              className={`h-4 w-4 ${generating ? 'animate-spin' : ''}`}
              aria-hidden="true"
            />
            <span>{generating ? 'Generating...' : 'Regenerate pathways'}</span>
          </button>
        )}
      </div>

      {error && (
        <div
          role="alert"
          className="mt-6 flex items-center justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
        >
          <span>{error}</span>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {pathwayState?.profileStale && (
        <div className="mt-6 flex flex-col gap-3 rounded-lg border border-blue-200 bg-[#EFF6FF] px-4 py-3.5 text-sm text-slate-800 sm:flex-row sm:items-center sm:justify-between">
          <span>
            You updated your profile since this roadmap was generated. Regenerate to reflect your
            latest goals.
          </span>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            disabled={generating}
            className="inline-flex items-center justify-center rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 whitespace-nowrap shrink-0 min-h-[36px]"
          >
            {generating ? 'Updating...' : 'Update pathways'}
          </button>
        </div>
      )}

      {generating && !pathway && (
        <div className="mt-8 space-y-6" aria-busy="true">
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-6">
            <p className="text-sm font-medium text-slate-900">
              Mapping your personalized career tracks...
            </p>
            <p className="mt-1 text-xs text-slate-500">
              Analyzing your field of study, interests, and experience for Pakistan and global
              options.
            </p>
            <div className="mt-5 space-y-3">
              <div className="h-5 w-2/3 animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-full animate-pulse rounded bg-slate-200" />
              <div className="h-4 w-4/5 animate-pulse rounded bg-slate-200" />
            </div>
          </div>
        </div>
      )}

      {!pathway && !generating && (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-10">
          <h2 className="font-display text-xl font-semibold text-slate-900">
            Ready to map your career tracks
          </h2>
          <p className="mt-2 max-w-xl text-sm leading-relaxed text-slate-600">
            Compass will generate three tailored tracks—covering domestic Pakistan opportunities and
            international or remote trajectories—with required skills and trackable milestones.
          </p>
          <button
            type="button"
            onClick={() => void handleGenerate()}
            className="mt-6 inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[44px]"
          >
            Generate my career pathways
          </button>
        </div>
      )}

      {pathway && (
        <div className="mt-8 space-y-8">
          <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
            <h2 className="text-xs font-semibold uppercase tracking-wide text-[#1D4ED8]">
              Strategic Overview
            </h2>
            <p className="mt-2 text-sm sm:text-base leading-relaxed text-slate-800">
              {pathway.summary}
            </p>
          </section>

          <div className="space-y-6">
            {pathway.tracks.map((track, idx) => {
              const completedCount = track.milestones.filter((m) => m.completed).length;
              return (
                <article
                  key={track.id}
                  className="rounded-xl border border-slate-200 bg-white p-6 sm:p-8"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-slate-500">
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-semibold tabular-nums text-[#1D4ED8]">
                        0{idx + 1}.
                      </span>
                      <span className="font-medium text-slate-700">
                        {REGION_FOCUS_LABELS[track.regionFocus]}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="tabular-nums">{track.timeline}</span>
                    </div>
                    <span className="tabular-nums font-medium text-slate-600">
                      {completedCount}/{track.milestones.length} milestones complete
                    </span>
                  </div>

                  <h2 className="mt-3 font-display text-xl font-bold text-slate-900">
                    {track.title}
                  </h2>
                  <p className="mt-2 text-sm leading-relaxed text-slate-600">{track.fitSummary}</p>

                  <div className="mt-5 grid grid-cols-1 gap-4 border-y border-slate-100 py-4 sm:grid-cols-2">
                    <div>
                      <p className="text-xs font-medium text-slate-500">Target roles</p>
                      <p className="mt-1 text-sm font-medium text-slate-800">
                        {track.targetRoles.join(' / ')}
                      </p>
                    </div>
                    <div>
                      <p className="text-xs font-medium text-slate-500">Core skills to build</p>
                      <p className="mt-1 text-sm text-slate-700">
                        {track.requiredSkills.join(' · ')}
                      </p>
                    </div>
                  </div>

                  <div className="mt-5">
                    <h3 className="text-sm font-semibold text-slate-900">Actionable milestones</h3>
                    <div className="mt-3 divide-y divide-slate-100">
                      {track.milestones.map((milestone) => {
                        const toggleKey = `${track.id}:${milestone.id}`;
                        const isBusy = togglingMilestoneKey === toggleKey;
                        return (
                          <button
                            key={milestone.id}
                            type="button"
                            disabled={isBusy}
                            onClick={() =>
                              void handleToggleMilestone(
                                track.id,
                                milestone.id,
                                !milestone.completed,
                              )
                            }
                            className="flex w-full items-start gap-3 py-3 text-left hover:bg-slate-50/70 rounded-lg px-2 -mx-2 transition-colors min-h-[44px]"
                          >
                            <span className="mt-0.5 shrink-0 text-[#1D4ED8]">
                              {milestone.completed ? (
                                <CheckSquare className="h-5 w-5" aria-hidden="true" />
                              ) : (
                                <Square className="h-5 w-5 text-slate-400" aria-hidden="true" />
                              )}
                            </span>
                            <span className="min-w-0 flex-1">
                              <span className="flex flex-wrap items-baseline justify-between gap-2">
                                <span
                                  className={`text-sm font-medium ${
                                    milestone.completed
                                      ? 'line-through text-slate-400'
                                      : 'text-slate-900'
                                  }`}
                                >
                                  {milestone.title}
                                </span>
                                <span className="text-xs text-slate-500 tabular-nums">
                                  {milestone.timeframe}
                                </span>
                              </span>
                              <span className="mt-1 block text-xs leading-relaxed text-slate-600">
                                {milestone.action}
                              </span>
                            </span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}
    </main>
  );
}
