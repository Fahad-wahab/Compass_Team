import { useState } from 'react';
import { ArrowRight, Compass as CompassIcon, RotateCcw } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { type AppRoute } from './Navbar.tsx';

interface LandingPageProps {
  onNavigate: (route: AppRoute) => void;
}

const HERO_ILLUSTRATION_PATH = '/src/assets/images/compass_hero_illustration_1796883682000.jpg';

interface FeatureCardData {
  index: string;
  title: string;
  subtitle: string;
  description: string;
  targetRoute: AppRoute;
  spanClass: string;
}

const FEATURE_CARDS: FeatureCardData[] = [
  {
    index: '01.',
    title: 'Career Pathways',
    subtitle: 'Local & Global Trajectories',
    description:
      'Turn your degree, skills, and location preferences into concrete multi-step career roadmaps across Pakistan and international hubs.',
    targetRoute: 'pathway',
    spanClass: 'md:col-span-2 lg:col-span-1',
  },
  {
    index: '02.',
    title: 'Internships & Jobs',
    subtitle: 'Matched to Your Readiness',
    description:
      'Discover early-career roles and summer internships ranked by how well your coursework, projects, and interests align with each opening.',
    targetRoute: 'internships',
    spanClass: 'md:col-span-1 lg:col-span-1',
  },
  {
    index: '03.',
    title: 'Scholarships',
    subtitle: 'Pakistan & International Funding',
    description:
      'Filter merit and fully funded scholarships for Bachelor, Master, and PhD study with clear eligibility notes and application timelines.',
    targetRoute: 'scholarships',
    spanClass: 'md:col-span-1 lg:col-span-1',
  },
];

export function LandingPage({ onNavigate }: LandingPageProps) {
  const { user, signingIn, authError, signIn, clearAuthError } = useAuth();
  const [imageError, setImageError] = useState(false);

  const handleBuildProfile = async () => {
    clearAuthError();
    if (user) {
      onNavigate('profile');
      return;
    }
    const signedInUser = await signIn();
    if (signedInUser) {
      onNavigate('profile');
    }
  };

  return (
    <main className="bg-white">
      {/* Split Hero Section */}
      <section className="mx-auto max-w-6xl px-4 pt-10 pb-14 sm:px-6 sm:pt-14 sm:pb-20">
        <div className="grid grid-cols-1 items-stretch gap-10 lg:grid-cols-12 lg:gap-12">
          {/* Left Column: Editorial Value Proposition & Single Primary CTA */}
          <div className="flex flex-col justify-center lg:col-span-6">
            <p className="text-sm font-medium text-[#1D4ED8]">
              For university students &amp; recent graduates in Pakistan
            </p>
            <h1 className="mt-4 font-display text-[clamp(2.125rem,4vw,3.375rem)] font-bold leading-[1.12] tracking-tight text-slate-900 [text-wrap:balance]">
              Your compass to careers, internships, and scholarships.
            </h1>
            <p className="mt-5 max-w-[60ch] text-base leading-relaxed text-slate-600 sm:text-lg">
              Build a single academic and experience profile to explore tailored career routes,
              early-career roles in Pakistan and abroad, and funded study opportunities.
            </p>

            <div className="mt-8 flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={handleBuildProfile}
                disabled={signingIn}
                className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors min-h-[44px] whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              >
                <span>
                  {signingIn
                    ? 'Connecting with Google...'
                    : user
                      ? 'Go to my profile'
                      : 'Build my profile'}
                </span>
                <ArrowRight className="h-4 w-4" aria-hidden="true" />
              </button>

              {!user && (
                <span className="text-sm text-slate-500">
                  Sign in with Google to get started
                </span>
              )}
            </div>

            {authError && (
              <div
                role="alert"
                className="mt-5 flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                <p className="leading-relaxed">{authError}</p>
                <button
                  type="button"
                  onClick={handleBuildProfile}
                  className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2 hover:text-red-700 shrink-0 min-h-[32px]"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}
          </div>

          {/* Right Column: Custom Editorial Illustration */}
          <div className="lg:col-span-6">
            <div className="relative h-full min-h-[260px] overflow-hidden rounded-2xl border border-slate-200 bg-slate-50">
              {!imageError ? (
                <img
                  src={HERO_ILLUSTRATION_PATH}
                  alt="Editorial illustration of a compass intersecting globe meridian lines and an open academic book"
                  referrerPolicy="no-referrer"
                  onError={() => setImageError(true)}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full min-h-[300px] flex-col items-center justify-center bg-gradient-to-br from-slate-50 via-white to-blue-50 p-8 text-center">
                  <div className="flex h-16 w-16 items-center justify-center rounded-full border border-blue-200 bg-white text-[#1D4ED8]">
                    <CompassIcon className="h-8 w-8" aria-hidden="true" />
                  </div>
                  <p className="mt-4 font-display text-lg font-semibold text-slate-900">
                    Compass Navigator
                  </p>
                  <p className="mt-1 max-w-xs text-sm text-slate-600">
                    Connecting Pakistani students to local and international opportunities.
                  </p>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Core Capabilities Section (3 Feature Cards) */}
      <section className="border-t border-slate-200 bg-slate-50/70 py-14 sm:py-20">
        <div className="mx-auto max-w-6xl px-4 sm:px-6">
          <div className="max-w-2xl">
            <h2 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Three pillars built around your academic profile
            </h2>
            <p className="mt-3 text-base text-slate-600 leading-relaxed">
              Start by capturing your field of study, interests, and experience once. Compass uses
              your profile as the anchor for every pathway and match.
            </p>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-3">
            {FEATURE_CARDS.map((card) => (
              <article
                key={card.title}
                className={`flex flex-col justify-between rounded-xl border border-slate-200 bg-white p-6 transition-colors hover:border-slate-300 ${card.spanClass}`}
              >
                <div>
                  <div className="flex items-baseline justify-between gap-4">
                    <span className="font-mono text-xs font-semibold tabular-nums text-[#1D4ED8]">
                      {card.index}
                    </span>
                    <span className="text-xs text-slate-500">{card.subtitle}</span>
                  </div>
                  <h3 className="mt-4 font-display text-xl font-semibold text-slate-900">
                    {card.title}
                  </h3>
                  <p className="mt-2.5 text-sm leading-relaxed text-slate-600">
                    {card.description}
                  </p>
                </div>

                <div className="mt-6 border-t border-slate-100 pt-4">
                  <button
                    type="button"
                    onClick={() => onNavigate(card.targetRoute)}
                    className="inline-flex items-center gap-1.5 text-sm font-medium text-[#1D4ED8] hover:text-[#1E40AF] transition-colors min-h-[36px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8] rounded"
                  >
                    <span>Explore {card.title}</span>
                    <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                  </button>
                </div>
              </article>
            ))}
          </div>
        </div>
      </section>
    </main>
  );
}
