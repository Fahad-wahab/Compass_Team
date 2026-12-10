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
  DiscoverOpportunitiesResponseSchema,
  ProfileApiResponseSchema,
  SavedOpportunitiesListResponseSchema,
  type DiscoveredOpportunity,
  type GroundingSource,
  type OpportunityScope,
  type ProfileApiResponse,
} from '../shared/schemas.ts';
import { type AppRoute } from './Navbar.tsx';
import { MissingProfilePrompt, SignInPrompt } from './ProfileGate.tsx';

interface OpportunitiesPageProps {
  mode: 'INTERNSHIP' | 'JOB';
  onNavigate: (route: AppRoute) => void;
}

function OpportunitiesSkeleton() {
  return (
    <div className="mt-8 space-y-4" aria-busy="true">
      {[1, 2, 3, 4].map((item) => (
        <div key={item} className="rounded-xl border border-slate-200 bg-white p-6">
          <div className="h-3.5 w-52 animate-pulse rounded bg-slate-100" />
          <div className="mt-3 h-5 w-72 animate-pulse rounded bg-slate-200" />
          <div className="mt-3 h-4 w-full animate-pulse rounded bg-slate-100" />
          <div className="mt-5 flex gap-3">
            <div className="h-9 w-28 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-9 w-24 animate-pulse rounded-lg bg-slate-100" />
          </div>
        </div>
      ))}
    </div>
  );
}

export function OpportunitiesPage({ mode, onNavigate }: OpportunitiesPageProps) {
  const { user, authReady, getIdToken } = useAuth();

  const [profileState, setProfileState] = useState<ProfileApiResponse | null>(null);
  const [profileLoading, setProfileLoading] = useState(false);

  const [scope, setScope] = useState<OpportunityScope>('ALL');
  const [searchQuery, setSearchQuery] = useState('');

  const [discoverLoading, setDiscoverLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [items, setItems] = useState<DiscoveredOpportunity[]>([]);
  const [groundingSources, setGroundingSources] = useState<GroundingSource[]>([]);
  const [isGrounded, setIsGrounded] = useState(true);
  const [savedIds, setSavedIds] = useState<Set<string>>(new Set());
  const [savingId, setSavingId] = useState<string | null>(null);

  const titleLabel = mode === 'INTERNSHIP' ? 'Internships' : 'Jobs';

  const fetchOpportunities = useCallback(
    async (selectedScope: OpportunityScope, forceRefresh = false) => {
      if (!user) return;
      setDiscoverLoading(true);
      setError(null);

      try {
        const token = await getIdToken();
        if (!token) throw new Error('Please sign in again.');

        const [discovered, savedList] = await Promise.all([
          authorizedFetch('/api/opportunities/discover', token, DiscoverOpportunitiesResponseSchema, {
            method: 'POST',
            body: JSON.stringify({
              type: mode,
              scope: selectedScope,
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
        setError(
          err instanceof Error ? err.message : `Unable to load ${titleLabel.toLowerCase()}.`,
        );
      } finally {
        setDiscoverLoading(false);
      }
    },
    [user, getIdToken, mode, titleLabel],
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
        await fetchOpportunities(scope, false);
      }
    } catch (err) {
      setProfileLoading(false);
      setError(err instanceof Error ? err.message : 'Unable to load your profile.');
    }
  }, [user, getIdToken, fetchOpportunities, scope]);

  useEffect(() => {
    if (authReady && user) {
      void initialize();
    }
  }, [authReady, user, mode]); // eslint-disable-line react-hooks/exhaustive-deps

  const handleScopeChange = (nextScope: OpportunityScope) => {
    setScope(nextScope);
    if (profileState?.exists) {
      void fetchOpportunities(nextScope, false);
    }
  };

  const handleToggleSave = async (opportunity: DiscoveredOpportunity) => {
    if (!user) return;
    const isSaved = savedIds.has(opportunity.externalId);
    setSavingId(opportunity.externalId);
    setError(null);

    try {
      const token = await getIdToken();
      if (!token) throw new Error('Session expired.');

      if (isSaved) {
        const res = await fetch(
          `/api/saved-opportunities/${encodeURIComponent(opportunity.externalId)}`,
          {
            method: 'DELETE',
            headers: { Authorization: `Bearer ${token}` },
          },
        );
        if (!res.ok) throw new Error('Could not remove saved item.');
        setSavedIds((prev) => {
          const next = new Set(prev);
          next.delete(opportunity.externalId);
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
            externalId: opportunity.externalId,
            type: opportunity.type,
            title: opportunity.title,
            organization: opportunity.organization,
            location: opportunity.location,
            url: opportunity.url,
            matchScore: opportunity.matchScore,
            readinessScore: opportunity.readinessScore,
            readinessLabel: opportunity.readinessLabel,
            deadline: opportunity.deadline,
          }),
        });
        if (!res.ok) throw new Error('Could not save opportunity.');
        setSavedIds((prev) => new Set(prev).add(opportunity.externalId));
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Could not update saved opportunities.');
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
        item.location.toLowerCase().includes(q) ||
        item.matchReason.toLowerCase().includes(q),
    );
  }, [items, searchQuery]);

  if (!authReady || profileLoading) {
    return (
      <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
        <div className="h-8 w-48 animate-pulse rounded bg-slate-200" />
        <OpportunitiesSkeleton />
      </main>
    );
  }

  if (!user) {
    return (
      <SignInPrompt
        title={`Sign in to explore ${titleLabel}`}
        description={`Discover real-world ${titleLabel.toLowerCase()} in Pakistan and internationally ranked for your academic profile.`}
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
        featureName={titleLabel}
        description={`Complete your profile first so Compass can search and rank live ${titleLabel.toLowerCase()} matched to your degree, skills, and location.`}
        onNavigate={onNavigate}
      />
    );
  }

  return (
    <main className="mx-auto max-w-5xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {titleLabel}
          </h1>
          <p className="mt-1.5 text-sm sm:text-base text-slate-600">
            Live web-grounded {titleLabel.toLowerCase()} ranked for{' '}
            <span className="font-medium text-slate-800">
              {profileState.profile?.fieldOfStudy}
            </span>
            .
          </p>
        </div>

        <button
          type="button"
          onClick={() => void fetchOpportunities(scope, true)}
          disabled={discoverLoading}
          className="inline-flex items-center justify-center gap-2 rounded-lg border border-slate-300 bg-white px-4 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors min-h-[44px] whitespace-nowrap shrink-0"
        >
          <RefreshCw
            className={`h-4 w-4 ${discoverLoading ? 'animate-spin' : ''}`}
            aria-hidden="true"
          />
          <span>{discoverLoading ? 'Searching...' : 'Refresh results'}</span>
        </button>
      </div>

      {/* Filter Toolbar */}
      <div className="mt-6 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div
          role="group"
          aria-label="Region filter"
          className="inline-flex items-center gap-1 rounded-lg bg-slate-100 p-1 self-start"
        >
          {(
            [
              { value: 'ALL', label: 'All Regions' },
              { value: 'PAKISTAN', label: 'Pakistan' },
              { value: 'INTERNATIONAL', label: 'International' },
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

        <div className="relative w-full sm:max-w-xs">
          <Search
            className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400"
            aria-hidden="true"
          />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={`Filter ${titleLabel.toLowerCase()}...`}
            aria-label={`Filter ${titleLabel.toLowerCase()}`}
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
            onClick={() => void fetchOpportunities(scope, true)}
            className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2 shrink-0"
          >
            <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
            Retry
          </button>
        </div>
      )}

      {!discoverLoading && !error && !isGrounded && items.length > 0 && (
        <div className="mt-5 rounded-lg border border-slate-200 bg-slate-50 px-4 py-2.5 text-xs text-slate-600">
          Live web search quota was temporarily limited, so Compass is showing AI-matched{' '}
          {titleLabel.toLowerCase()} tailored to your profile.
        </div>
      )}

      {discoverLoading ? (
        <OpportunitiesSkeleton />
      ) : filteredItems.length === 0 ? (
        <div className="mt-8 rounded-xl border border-slate-200 bg-white p-8 text-center">
          <p className="text-sm font-medium text-slate-900">
            No matching {titleLabel.toLowerCase()} found for the current filter.
          </p>
          <p className="mt-1 text-xs text-slate-500">
            Try switching to All Regions, clearing your search text, or refreshing live results.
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
                    <span>{item.location}</span>
                    <span aria-hidden="true">·</span>
                    <span className="tabular-nums">
                      Deadline: {item.deadline ?? 'Rolling'}
                    </span>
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
                <p className="mt-2 text-sm leading-relaxed text-slate-600">{item.matchReason}</p>

                <div className="mt-5 flex flex-wrap items-center gap-3 border-t border-slate-100 pt-4">
                  {validUrl && (
                    <a
                      href={item.url}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[40px] whitespace-nowrap"
                    >
                      <span>View &amp; apply</span>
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

      {groundingSources.length > 0 && !discoverLoading && (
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
