import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  AlertCircle,
  Bookmark,
  BookmarkCheck,
  ExternalLink,
  RefreshCw,
  RotateCcw,
  Search,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { authorizedFetch, isSafeHttpUrl } from '../lib/api.ts';
import {
  DEGREE_LEVELS,
  DEGREE_LEVEL_LABELS,
  DiscoverScholarshipsResponseSchema,
  ProfileApiResponseSchema,
  SavedOpportunitiesListResponseSchema,
  type DegreeLevel,
  type DiscoveredScholarship,
  type GroundingSource,
  type OpportunityScope,
  type ProfileApiResponse,
} from '../shared/schemas.ts';
import { type AppRoute } from './Navbar.tsx';
import { MissingProfilePrompt, SignInPrompt } from './ProfileGate.tsx';

interface ScholarshipsPageProps {
  onNavigate: (route: AppRoute) => void;
}

function ScholarshipsSkeleton() {
  return (
    <div className="mt-8 space-y-4" aria-busy="true">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="h-3.5 w-60 animate-pulse rounded bg-slate-100" />
          <div className="mt-3 h-5 w-80 animate-pulse rounded bg-slate-200" />
          <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="mt-2 h-4 w-4/5 animate-pulse rounded bg-slate-100" />
        </div>
      ))}
    </div>
  );
}

export function ScholarshipsPage({ onNavigate }: ScholarshipsPageProps) {
  const { user, authReady, getIdToken } = useAuth();

  const [profileState, setProfileState] = useState<ProfileApiResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [scope, setScope] = useState<OpportunityScope>('ALL');
  const [degreeFilter, setDegreeFilter] = useState<'ALL' | DegreeLevel>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<DiscoveredScholarship[]>([]);
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);
  const [isGrounded, setIsGrounded] = useState(true);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);

  const fetchScholarships = useCallback(
    async (
      selectedScope: OpportunityScope,
      selectedDegree: 'ALL' | DegreeLevel,
      forceRefresh = false,
    ) => {
      if (!user) return;
      setLoading(true);
      setError(null);

      try {
        const token = await getIdToken();
        if (!token) throw new Error('Please sign in again.');

        const [discovered, savedList] = await Promise.all([
          authorizedFetch('/api/scholarships/discover', token, DiscoverScholarshipsResponseSchema, {
            method: 'POST',
            body: JSON.stringify({
              scope: selectedScope,
              degreeFilter: selectedDegree,
              forceRefresh,
            }),
          }),
          authorizedFetch('/api/saved-opportunities', token, SavedOpportunitiesListResponseSchema),
        ]);

        setItems(discovered.items);
        setGroundingSources(discovered.groundingSources);
        setIsGrounded(discovered.grounded);
        setSavedIds(new Set(savedList.items.map((item) => item.externalId)));
      } catch (err) {
        setError(err instanceof Error ? err.message : 'Unable to load scholarships.');
      } finally {
        setLoading(false);
      }
    },
    [user, getIdToken],
  );

  const initialize = useCallback(async () => {
    if (!user) return;
    setProfileLoading(true);
    setError(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Please sign in again.');

      const profileRes = await authorizedFetch('/api/profile', token, ProfileApiResponseSchema);
      setProfileState(profileRes);
      setProfileLoading(false);

      if (profileRes.exists) {
        await fetchScholarships(scope, degreeFilter, false);
      }
    } catch (err) {
      setProfileLoading(false);
      setError(err instanceof Error ? err.message : 'Unable to load your profile.');
    }
  }, [user, getIdToken, fetchScholarships, scope, degreeFilter]);

  useEffect(() => {
    if (authReady && user) {
      void initialize();
    }
  }, [authReady, user]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleScopeChange = (nextScope: OpportunityScope) => {
    setScope(nextScope);
    if (profileState?.exists) {
      void fetchScholarships(nextScope, degreeFilter, false);
    }
  };

  const handleDegreeChange = (nextDegree: 'ALL' | DegreeLevel) => {
    setDegreeFilter(nextDegree);
    if (profileState?.exists) {
      void fetchScholarships(scope, nextDegree, false);
    }
  };

  const handleToggleSave = async (scholarship: DiscoveredScholarship) => {
    if (!user) return;
    const isSaved = savedIds.has(scholarship.externalId);
    setSavingId(scholarship.externalId);
    setError(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Session expired.');

      if (isSaved) {
        const res = await fetch(
          `/api/saved-opportunities/${encodeURIComponent(scholarship.externalId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        if (!res.ok) throw new Error('Could not remove saved scholarship.');
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(scholarship.externalId);
          return next;
        });
      } else {
        const res = await fetch('/api/saved-opportunities', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            externalId: scholarship.externalId,
            type: 'SCHOLARSHIP',
            title: scholarship.title,
            organization: scholarship.organization,
            location: scholarship.country,
            url: scholarship.url,
            matchScore: scholarship.matchScore,
            readinessScore: scholarship.readinessScore,
            readinessLabel: scholarship.readinessLabel,
            deadline: scholarship.deadline,
          }),
        });
        if (!res.ok) throw new Error('Could not save scholarship.');
        setSavedIds((prev) => new Set(prev).add(scholarship.externalId));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved scholarships.');
    } finally {
      setSavingId(null);
    }
  };

  const filteredItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return items;
    return items.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.organization.toLowerCase().includes(q) ||
        item.country.toLowerCase().includes(q) ||
        item.eligibility.toLowerCase().includes(q) ||
        item.fields.some((f) => f.toLowerCase().includes(q)),
    );
  }, [items, searchQuery]);

  if (!authReady || profileLoading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="h-8 w-52 animate-pulse rounded bg-slate-200" />
        <ScholarshipsSkeleton />
      </main>
    );
  }

  if (!user) {
    return (
      <SignInPrompt
        title="Sign in to explore Scholarships"
        description="Browse curated Pakistan and international scholarships alongside live search-grounded funding opportunities ranked for your profile."
      />
    );
  }

  if (error && !profileState) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6">
        <div role="alert" className="rounded-xl border border-red-200 bg-red-50/70 p-6 text-center">
          <AlertCircle className="mx-auto h-6 w-6 text-red-700" aria-hidden="true" />
          <p className="mt-3 text-sm text-slate-700">{error}</p>
          <button
            type="button"
            onClick={() => void initialize()}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white min-h-[44px]"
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
        featureName="Scholarships"
        description="Complete your profile first so Compass can rank domestic and international scholarships matching your degree level and field."
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Scholarships
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600">
            Curated Pakistani and international programs merged with live search grounding for{' '}
            <span className="font-medium text-slate-800">
              {profileState.profile?.fieldOfStudy}
            </span>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchScholarships(scope, degreeFilter, true)}
          disabled={loading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{loading ? 'Refreshing...' : 'Refresh results'}</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="mt-6 flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between">
        <div className="flex flex-wrap items-center gap-3">
          <div
            role="group"
            aria-label="Scholarship region filter"
            className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1"
          >
            {(
              [
                { value: 'ALL', label: 'All' },
                { value: 'INTERNATIONAL', label: 'International' },
                { value: 'PAKISTAN', label: 'Pakistan' },
              ] as const
            ).map((tab) => (
              <button
                key={tab.value}
                type="button"
                onClick={() => handleScopeChange(tab.value)}
                className={`rounded-md px-3 py-1.5 text-xs font-medium transition-colors min-h-[36px] whitespace-nowrap shrink-0 ${
                  scope === tab.value
                    ? 'bg-white text-slate-900 shadow-sm'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                {tab.label}
              </button>
            ))}
          </div>

          <select
            aria-label="Filter by degree level"
            value={degreeFilter}
            onChange={(e) => handleDegreeChange(e.target.value as 'ALL' | DegreeLevel)}
            className="rounded-lg border border-slate-300 bg-white px-3 py-2 text-xs font-medium text-slate-800 focus:border-[#1D4ED8] focus:outline-none min-h-[40px]"
          >
            <option value="ALL">All degree levels</option>
            {DEGREE_LEVELS.map((level) => (
              <option key={level} value={level}>
                {DEGREE_LEVEL_LABELS[level]}
              </option>
            ))}
          </select>
        </div>

        <div className="relative w-full lg:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Filter scholarships by country or field..."
            aria-label="Filter scholarships"
            className="block w-full rounded-lg border border-slate-300 bg-white py-2 pl-9 pr-3 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[40px]"
          />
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
            onClick={() => void fetchScholarships(scope, degreeFilter, true)}
            className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {!loading && !error && !isGrounded && items.length > 0 && (
        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          Live web search quota was temporarily limited, so Compass ranked curated Pakistan and
          international scholarships directly against your profile.
        </div>
      )}

      {loading ? (
        <ScholarshipsSkeleton />
      ) : filteredItems.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            No scholarships matched your active filters.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try switching to All degree levels or All regions to broaden your results.
          </p>
        </div>
      ) : (
        <div className="mt-6 space-y-4">
          {filteredItems.map((item) => {
            const isSaved = savedIds.has(item.externalId);
            const isBusy = savingId === item.externalId;
            const validUrl = isSafeHttpUrl(item.url);

            return (
              <article
                key={item.externalId}
                className="rounded-xl border border-slate-200 bg-white p-5 sm:p-6 hover:border-slate-300 transition-colors"
              >
                <div className="flex flex-col gap-2 sm:flex-row sm:items-baseline sm:justify-between">
                  <div className="flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                    <span className="font-medium text-slate-700">{item.organization}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.country}</span>
                    <span aria-hidden="true">·</span>
                    <span>{item.isInternational ? 'International' : 'Pakistan'}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">Deadline: {item.deadline ?? 'Rolling'}</span>
                  </div>

                  <div className="flex items-center gap-2 text-xs font-medium tabular-nums">
                    <span className="text-[#1D4ED8]">{item.matchScore}% match</span>
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                    <span className="text-slate-700">
                      {item.readinessScore}% readiness ({item.readinessLabel})
                    </span>
                  </div>
                </div>

                <h2 className="mt-2.5 font-display text-lg font-semibold text-slate-900">
                  {item.title}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.description}</p>

                <div className="mt-4 space-y-1.5 border-t border-slate-100 pt-3.5 text-xs text-slate-600">
                  <p>
                    <span className="font-semibold text-slate-800">Why it fits: </span>
                    {item.matchReason}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">Eligibility: </span>
                    {item.eligibility}
                  </p>
                  <p>
                    <span className="font-semibold text-slate-800">Eligible levels: </span>
                    {item.degreeLevels.join(' · ')}
                  </p>
                </div>

                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                  {validUrl && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[40px] whitespace-nowrap"
                    >
                      <span>Official portal</span>
                      <ExternalLink className="h-3.5 w-3.5" aria-hidden="true" />
                    </a>
                  )}

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleSave(item)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-4 py-2 text-xs font-semibold transition-colors min-h-[40px] whitespace-nowrap ${
                      isSaved
                        ? 'border-blue-200 bg-[#EFF6FF] text-[#1D4ED8] hover:bg-blue-100'
                        : 'border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {isSaved ? (
                      <>
                        <BookmarkCheck className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Saved</span>
                      </>
                    ) : (
                      <>
                        <Bookmark className="h-3.5 w-3.5" aria-hidden="true" />
                        <span>Save</span>
                      </>
                    )}
                  </button>
                </div>
              </article>
            );
          })}
        </div>
      )}

      {groundingSources.length > 0 && !loading && (
        <section className="mt-10 rounded-xl border border-slate-200 bg-slate-50/70 p-5 sm:p-6">
          <h2 className="text-xs font-semibold text-slate-700">
            Live Google Search Grounding Sources
          </h2>
          <ul className="mt-3 grid grid-cols-1 gap-2 sm:grid-cols-2">
            {groundingSources.map((src) =>
              isSafeHttpUrl(src.url) ? (
                <li key={src.url} className="truncate text-xs">
                  <a
                    href={src.url}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center gap-1 text-[#1D4ED8] hover:underline"
                  >
                    <ExternalLink className="h-3 w-3 shrink-0" aria-hidden="true" />
                    <span className="truncate">{src.title}</span>
                  </a>
                </li>
              ) : null,
            )}
          </ul>
        </section>
      )}
    </main>
  );
}
