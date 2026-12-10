import { useCallback, useEffect, useState, type KeyboardEvent } from 'react';
import {
  AlertCircle,
  ArrowRight,
  CheckCircle2,
  Edit3,
  MapPin,
  Plus,
  RotateCcw,
  Trash2,
  X,
} from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import {
  DEGREE_LEVELS,
  DEGREE_LEVEL_LABELS,
  ProfileApiResponseSchema,
  ProfileStep1Schema,
  ProfileStep2Schema,
  ProfileStep3Schema,
  type DegreeLevel,
  type ExperienceEntry,
  type ProfileApiResponse,
  type ProfileInput,
} from '../shared/schemas.ts';
import { type AppRoute } from './Navbar.tsx';

interface ProfileFormState {
  name: string;
  fieldOfStudy: string;
  degreeLevel: DegreeLevel;
  location: string;
  country: string;
  willingToRelocate: boolean;
  interests: string[];
  experience: ExperienceEntry[];
}

const SUGGESTED_INTERESTS = [
  'Software Engineering',
  'Artificial Intelligence',
  'Data Science',
  'FinTech',
  'Product Management',
  'Renewable Energy',
  'Public Policy',
  'Biotechnology',
];

function createEmptyExperience(): ExperienceEntry {
  return {
    title: '',
    org: '',
    duration: '',
    description: '',
  };
}

function ProfileSkeleton() {
  return (
    <div className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14" aria-busy="true">
      <div className="h-7 w-48 animate-pulse rounded-md bg-slate-200" />
      <div className="mt-2 h-4 w-72 animate-pulse rounded-md bg-slate-100" />
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-6 sm:p-8">
        <div className="grid grid-cols-3 gap-4 pb-6 border-b border-slate-100">
          <div className="h-8 animate-pulse rounded-md bg-slate-100" />
          <div className="h-8 animate-pulse rounded-md bg-slate-100" />
          <div className="h-8 animate-pulse rounded-md bg-slate-100" />
        </div>
        <div className="mt-6 space-y-5">
          <div className="h-11 w-full animate-pulse rounded-lg bg-slate-100" />
          <div className="h-11 w-full animate-pulse rounded-lg bg-slate-100" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
            <div className="h-11 animate-pulse rounded-lg bg-slate-100" />
          </div>
          <div className="h-11 w-40 animate-pulse rounded-lg bg-slate-200" />
        </div>
      </div>
    </div>
  );
}

interface ProfilePageProps {
  onNavigate?: (route: AppRoute) => void;
}

export function ProfilePage({ onNavigate }: ProfilePageProps) {
  const { user, authReady, signingIn, authError, signIn, getIdToken } = useAuth();

  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);
  const [profileResponse, setProfileResponse] = useState<ProfileApiResponse | null>(null);

  const [mode, setMode] = useState<'summary' | 'edit'>('edit');
  const [step, setStep] = useState<1 | 2 | 3>(1);
  const [justSaved, setJustSaved] = useState(false);
  const [saving, setSaving] = useState(false);
  const [saveError, setSaveError] = useState<string | null>(null);

  const [interestInput, setInterestInput] = useState('');
  const [stepErrors, setStepErrors] = useState<Record<string, string>>({});

  const [form, setForm] = useState<ProfileFormState>({
    name: '',
    fieldOfStudy: '',
    degreeLevel: 'BACHELOR',
    location: '',
    country: 'Pakistan',
    willingToRelocate: true,
    interests: [],
    experience: [],
  });

  const hydrateFormFromResponse = useCallback(
    (data: ProfileApiResponse, fallbackName: string) => {
      if (data.profile) {
        setForm({
          name: data.user.name || fallbackName,
          fieldOfStudy: data.profile.fieldOfStudy,
          degreeLevel: data.profile.degreeLevel,
          location: data.profile.location,
          country: data.profile.country || 'Pakistan',
          willingToRelocate: data.profile.willingToRelocate,
          interests: data.profile.interests,
          experience: data.profile.experience,
        });
      } else {
        setForm({
          name: data.user.name || fallbackName,
          fieldOfStudy: '',
          degreeLevel: 'BACHELOR',
          location: '',
          country: 'Pakistan',
          willingToRelocate: true,
          interests: [],
          experience: [],
        });
      }
    },
    [],
  );

  const loadProfile = useCallback(async () => {
    if (!user) return;
    setLoading(true);
    setLoadError(null);

    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error('Please sign in again to load your profile.');
      }

      const res = await fetch('/api/profile', {
        method: 'GET',
        headers: {
          Authorization: `Bearer ${token}`,
        },
      });

      const body = (await res.json()) as unknown;
      if (!res.ok) {
        const errObj = body as { error?: string };
        throw new Error(errObj.error || 'Could not load your profile.');
      }

      const parsed = ProfileApiResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new Error('Received an unexpected response format while loading your profile.');
      }

      setProfileResponse(parsed.data);
      hydrateFormFromResponse(parsed.data, user.displayName ?? '');
      setMode(parsed.data.exists ? 'summary' : 'edit');
      setStep(1);
      setStepErrors({});
    } catch (error) {
      setLoadError(error instanceof Error ? error.message : 'Unable to load your profile.');
    } finally {
      setLoading(false);
    }
  }, [user, getIdToken, hydrateFormFromResponse]);

  useEffect(() => {
    if (authReady && user) {
      void loadProfile();
    } else if (authReady && !user) {
      setProfileResponse(null);
      setLoadError(null);
    }
  }, [authReady, user, loadProfile]);

  const addInterest = (rawValue: string) => {
    const trimmed = rawValue.trim();
    if (!trimmed) return;

    if (trimmed.length > 80) {
      setStepErrors((prev) => ({
        ...prev,
        interests: 'Each interest must be 80 characters or fewer.',
      }));
      return;
    }

    const alreadyAdded = form.interests.some(
      (item) => item.toLowerCase() === trimmed.toLowerCase(),
    );
    if (alreadyAdded) {
      setInterestInput('');
      setStepErrors((prev) => {
        const next = { ...prev };
        delete next.interests;
        return next;
      });
      return;
    }

    if (form.interests.length >= 20) {
      setStepErrors((prev) => ({
        ...prev,
        interests: 'You can add up to 20 interests.',
      }));
      return;
    }

    setForm((prev) => ({
      ...prev,
      interests: [...prev.interests, trimmed],
    }));
    setInterestInput('');
    setStepErrors((prev) => {
      const next = { ...prev };
      delete next.interests;
      return next;
    });
  };

  const handleInterestKeyDown = (e: KeyboardEvent<HTMLInputElement>) => {
    if (e.key === 'Enter' || e.key === ',') {
      e.preventDefault();
      addInterest(interestInput);
    }
  };

  const removeInterest = (target: string) => {
    setForm((prev) => ({
      ...prev,
      interests: prev.interests.filter((item) => item !== target),
    }));
  };

  const addExperienceEntry = () => {
    if (form.experience.length >= 15) {
      setStepErrors((prev) => ({
        ...prev,
        experience: 'You can add up to 15 experience entries.',
      }));
      return;
    }
    setForm((prev) => ({
      ...prev,
      experience: [...prev.experience, createEmptyExperience()],
    }));
  };

  const removeExperienceEntry = (index: number) => {
    setForm((prev) => ({
      ...prev,
      experience: prev.experience.filter((_, i) => i !== index),
    }));
    setStepErrors({});
  };

  const updateExperienceField = (
    index: number,
    field: keyof ExperienceEntry,
    value: string,
  ) => {
    setForm((prev) => ({
      ...prev,
      experience: prev.experience.map((entry, i) =>
        i === index ? { ...entry, [field]: value } : entry,
      ),
    }));
  };

  const validateCurrentStep = (targetStep: 1 | 2 | 3): boolean => {
    const errors: Record<string, string> = {};

    if (targetStep === 1) {
      const result = ProfileStep1Schema.safeParse({
        name: form.name,
        fieldOfStudy: form.fieldOfStudy,
        degreeLevel: form.degreeLevel,
        location: form.location,
        country: form.country,
        willingToRelocate: form.willingToRelocate,
      });

      if (!result.success) {
        for (const issue of result.error.issues) {
          const key = String(issue.path[0] ?? 'step1');
          if (!errors[key]) errors[key] = issue.message;
        }
      }
    }

    if (targetStep === 2) {
      const result = ProfileStep2Schema.safeParse({
        interests: form.interests,
      });

      if (!result.success) {
        errors.interests = result.error.issues[0]?.message ?? 'Add at least 1 interest.';
      }
    }

    if (targetStep === 3) {
      const result = ProfileStep3Schema.safeParse({
        experience: form.experience,
      });

      if (!result.success) {
        for (const issue of result.error.issues) {
          if (issue.path[0] === 'experience' && typeof issue.path[1] === 'number') {
            const idx = issue.path[1];
            const field = String(issue.path[2] ?? 'title');
            const key = `exp_${idx}_${field}`;
            if (!errors[key]) errors[key] = issue.message;
          } else {
            errors.experience = issue.message;
          }
        }
      }
    }

    setStepErrors(errors);
    return Object.keys(errors).length === 0;
  };

  const handleNextStep = () => {
    if (step === 1 && validateCurrentStep(1)) {
      setStep(2);
    } else if (step === 2 && validateCurrentStep(2)) {
      setStep(3);
    }
  };

  const handlePrevStep = () => {
    setStepErrors({});
    setSaveError(null);
    if (step === 2) setStep(1);
    if (step === 3) setStep(2);
  };

  const handleSaveProfile = async () => {
    setSaveError(null);
    if (!validateCurrentStep(3)) return;

    const payload: ProfileInput = {
      name: form.name.trim(),
      fieldOfStudy: form.fieldOfStudy.trim(),
      degreeLevel: form.degreeLevel,
      location: form.location.trim(),
      country: form.country.trim() || 'Pakistan',
      willingToRelocate: form.willingToRelocate,
      interests: form.interests,
      experience: form.experience.map((entry) => ({
        title: entry.title.trim(),
        org: entry.org.trim(),
        duration: entry.duration.trim(),
        description: entry.description.trim(),
      })),
    };

    setSaving(true);
    try {
      const token = await getIdToken();
      if (!token) {
        throw new Error('Your session expired. Please sign in with Google again.');
      }

      const res = await fetch('/api/profile', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify(payload),
      });

      const body = (await res.json()) as unknown;
      if (!res.ok) {
        const errObj = body as { error?: string };
        throw new Error(errObj.error || 'Could not save your profile. Please try again.');
      }

      const parsed = ProfileApiResponseSchema.safeParse(body);
      if (!parsed.success) {
        throw new Error('Profile saved, but received an unexpected response.');
      }

      setProfileResponse(parsed.data);
      hydrateFormFromResponse(parsed.data, user?.displayName ?? payload.name);
      setJustSaved(true);
      setMode('summary');
      setStep(1);
    } catch (error) {
      setSaveError(error instanceof Error ? error.message : 'Unable to save your profile.');
    } finally {
      setSaving(false);
    }
  };

  if (!authReady) {
    return <ProfileSkeleton />;
  }

  if (!user) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
        <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10 text-center">
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            Sign in to build your Compass profile
          </h1>
          <p className="mt-3 text-sm sm:text-base text-slate-600 leading-relaxed">
            Save your academic background, interests, and experience securely with your Google
            account so Compass can tailor opportunities for you.
          </p>
          <button
            type="button"
            onClick={() => void signIn()}
            disabled={signingIn}
            className="mt-6 inline-flex items-center justify-center rounded-lg bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            {signingIn ? 'Signing in...' : 'Sign in with Google'}
          </button>

          {authError && (
            <div
              role="alert"
              className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
            >
              {authError}
            </div>
          )}
        </div>
      </main>
    );
  }

  if (loading) {
    return <ProfileSkeleton />;
  }

  if (loadError) {
    return (
      <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50/70 p-6 sm:p-8 text-center"
        >
          <div className="mx-auto mb-3 flex h-10 w-10 items-center justify-center rounded-full bg-red-100 text-red-700">
            <AlertCircle className="h-5 w-5" aria-hidden="true" />
          </div>
          <h1 className="font-display text-xl font-semibold text-slate-900">
            Unable to load your profile
          </h1>
          <p className="mt-2 text-sm text-slate-700">{loadError}</p>
          <button
            type="button"
            onClick={() => void loadProfile()}
            className="mt-5 inline-flex items-center gap-2 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[44px]"
          >
            <RotateCcw className="h-4 w-4" aria-hidden="true" />
            Retry
          </button>
        </div>
      </main>
    );
  }

  const savedProfile = profileResponse?.profile;

  if (mode === 'summary' && savedProfile) {
    const formattedUpdated = new Date(savedProfile.updatedAt).toLocaleDateString('en-PK', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });

    return (
      <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
        {justSaved && (
          <div
            role="status"
            className="mb-6 flex items-center gap-2.5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-900"
          >
            <CheckCircle2 className="h-4 w-4 text-emerald-700 shrink-0" aria-hidden="true" />
            <span>Your Compass profile has been saved.</span>
          </div>
        )}

        <div className="flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              {profileResponse?.user.name}
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              {DEGREE_LEVEL_LABELS[savedProfile.degreeLevel]} in {savedProfile.fieldOfStudy}
            </p>
            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-xs text-slate-500">
              <span className="inline-flex items-center gap-1">
                <MapPin className="h-3.5 w-3.5" aria-hidden="true" />
                {savedProfile.location}, {savedProfile.country}
              </span>
              <span aria-hidden="true">·</span>
              <span>
                {savedProfile.willingToRelocate ? 'Open to relocating' : 'Local opportunities only'}
              </span>
              <span aria-hidden="true">·</span>
              <span className="tabular-nums">Updated {formattedUpdated}</span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => {
              setJustSaved(false);
              setStep(1);
              setMode('edit');
            }}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[44px] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
          >
            <Edit3 className="h-4 w-4" aria-hidden="true" />
            Edit profile
          </button>
        </div>

        <div className="mt-8 space-y-6">
          {/* Interests Section */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Areas of interest
            </h2>
            <div className="mt-3 flex flex-wrap items-center gap-2 text-sm text-slate-700">
              {savedProfile.interests.map((interest, idx) => (
                <span key={interest} className="inline-flex items-center gap-2">
                  <span className="font-medium text-slate-800">{interest}</span>
                  {idx < savedProfile.interests.length - 1 && (
                    <span className="text-slate-300" aria-hidden="true">
                      /
                    </span>
                  )}
                </span>
              ))}
            </div>
          </section>

          {/* Experience Section */}
          <section className="rounded-xl border border-slate-200 bg-white p-6">
            <h2 className="font-display text-base font-semibold text-slate-900">
              Experience &amp; projects
            </h2>
            {savedProfile.experience.length === 0 ? (
              <p className="mt-3 text-sm text-slate-500">
                No experience entries added yet. You can add internships, research, or university
                projects anytime by editing your profile.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-slate-100">
                {savedProfile.experience.map((exp, idx) => (
                  <div key={`${exp.title}-${idx}`} className="py-4 first:pt-0 last:pb-0">
                    <div className="flex flex-col gap-1 sm:flex-row sm:items-baseline sm:justify-between">
                      <h3 className="text-sm font-semibold text-slate-900">{exp.title}</h3>
                      <span className="text-xs text-slate-500 tabular-nums">{exp.duration}</span>
                    </div>
                    <p className="mt-0.5 text-sm font-medium text-[#1D4ED8]">{exp.org}</p>
                    {exp.description && (
                      <p className="mt-2 text-sm leading-relaxed text-slate-600">
                        {exp.description}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            )}
          </section>

          {onNavigate && (
            <section className="rounded-xl border border-slate-200 bg-slate-50/70 p-6">
              <h2 className="font-display text-base font-semibold text-slate-900">
                Explore tailored opportunities
              </h2>
              <p className="mt-1 text-xs text-slate-600">
                Your saved profile powers every Compass workspace below.
              </p>
              <div className="mt-4 flex flex-wrap gap-2.5">
                <button
                  type="button"
                  onClick={() => onNavigate('pathway')}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-[#1D4ED8] px-4 py-2 text-xs font-semibold text-white hover:bg-[#1E40AF] min-h-[38px]"
                >
                  <span>Career Pathway</span>
                  <ArrowRight className="h-3.5 w-3.5" aria-hidden="true" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('internships')}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                >
                  Internships
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('jobs')}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                >
                  Jobs
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('scholarships')}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                >
                  Scholarships
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('dashboard')}
                  className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-xs font-medium text-slate-700 hover:bg-slate-50 min-h-[38px]"
                >
                  Dashboard
                </button>
              </div>
            </section>
          )}
        </div>
      </main>
    );
  }

  return (
    <main className="mx-auto max-w-3xl px-4 py-10 sm:px-6 sm:py-14">
      <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
            {savedProfile ? 'Update your profile' : 'Build your profile'}
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Step <span className="tabular-nums font-medium text-slate-900">{step}</span> of{' '}
            <span className="tabular-nums">3</span> — Complete each step to save your Compass
            profile.
          </p>
        </div>
        {savedProfile && (
          <button
            type="button"
            onClick={() => {
              hydrateFormFromResponse(profileResponse, user.displayName ?? '');
              setStepErrors({});
              setSaveError(null);
              setMode('summary');
            }}
            className="self-start text-sm font-medium text-slate-600 hover:text-slate-900 underline underline-offset-4 min-h-[36px]"
          >
            Cancel editing
          </button>
        )}
      </div>

      {/* Multi-Step Progress Indicator */}
      <div className="mt-8 rounded-xl border border-slate-200 bg-white p-5 sm:p-8">
        <div
          aria-label="Profile setup progress"
          className="grid grid-cols-3 gap-2 border-b border-slate-200 pb-6 sm:gap-4"
        >
          {[
            { num: 1, title: 'Basic Info' },
            { num: 2, title: 'Interests' },
            { num: 3, title: 'Experience' },
          ].map((item) => {
            const isCurrent = step === item.num;
            const isComplete = step > item.num;
            return (
              <div key={item.num} className="flex flex-col gap-2">
                <div
                  className={`h-1.5 w-full rounded-full transition-colors ${
                    isCurrent || isComplete ? 'bg-[#1D4ED8]' : 'bg-slate-200'
                  }`}
                />
                <div className="flex items-center gap-1.5 text-xs sm:text-sm">
                  <span
                    className={`font-mono tabular-nums font-semibold ${
                      isCurrent || isComplete ? 'text-[#1D4ED8]' : 'text-slate-400'
                    }`}
                  >
                    0{item.num}.
                  </span>
                  <span
                    className={`truncate font-medium ${
                      isCurrent ? 'text-slate-900' : isComplete ? 'text-slate-700' : 'text-slate-400'
                    }`}
                  >
                    {item.title}
                  </span>
                </div>
              </div>
            );
          })}
        </div>

        {/* Step 1: Basic Info */}
        {step === 1 && (
          <div className="mt-6 space-y-5">
            <div>
              <label htmlFor="profile-name" className="block text-sm font-medium text-slate-900">
                Full name
              </label>
              <input
                id="profile-name"
                type="text"
                value={form.name}
                onChange={(e) => setForm((prev) => ({ ...prev, name: e.target.value }))}
                placeholder="e.g. Ayesha Khan"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[44px]"
              />
              {stepErrors.name && (
                <p className="mt-1.5 text-xs font-medium text-red-700">{stepErrors.name}</p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-field"
                className="block text-sm font-medium text-slate-900"
              >
                Field of study
              </label>
              <input
                id="profile-field"
                type="text"
                value={form.fieldOfStudy}
                onChange={(e) => setForm((prev) => ({ ...prev, fieldOfStudy: e.target.value }))}
                placeholder="e.g. Computer Science, Electrical Engineering, Economics"
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[44px]"
              />
              {stepErrors.fieldOfStudy && (
                <p className="mt-1.5 text-xs font-medium text-red-700">
                  {stepErrors.fieldOfStudy}
                </p>
              )}
            </div>

            <div>
              <label
                htmlFor="profile-degree"
                className="block text-sm font-medium text-slate-900"
              >
                Degree level
              </label>
              <select
                id="profile-degree"
                value={form.degreeLevel}
                onChange={(e) =>
                  setForm((prev) => ({ ...prev, degreeLevel: e.target.value as DegreeLevel }))
                }
                className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[44px]"
              >
                {DEGREE_LEVELS.map((level) => (
                  <option key={level} value={level}>
                    {DEGREE_LEVEL_LABELS[level]}
                  </option>
                ))}
              </select>
              {stepErrors.degreeLevel && (
                <p className="mt-1.5 text-xs font-medium text-red-700">{stepErrors.degreeLevel}</p>
              )}
            </div>

            <div className="grid grid-cols-1 gap-5 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="profile-city"
                  className="block text-sm font-medium text-slate-900"
                >
                  City
                </label>
                <input
                  id="profile-city"
                  type="text"
                  value={form.location}
                  onChange={(e) => setForm((prev) => ({ ...prev, location: e.target.value }))}
                  placeholder="e.g. Lahore, Karachi, Islamabad"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[44px]"
                />
                {stepErrors.location && (
                  <p className="mt-1.5 text-xs font-medium text-red-700">{stepErrors.location}</p>
                )}
              </div>

              <div>
                <label
                  htmlFor="profile-country"
                  className="block text-sm font-medium text-slate-900"
                >
                  Country
                </label>
                <input
                  id="profile-country"
                  type="text"
                  value={form.country}
                  onChange={(e) => setForm((prev) => ({ ...prev, country: e.target.value }))}
                  placeholder="Pakistan"
                  className="mt-1.5 block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[44px]"
                />
                {stepErrors.country && (
                  <p className="mt-1.5 text-xs font-medium text-red-700">{stepErrors.country}</p>
                )}
              </div>
            </div>

            <div className="pt-1">
              <label className="flex cursor-pointer items-start gap-3 rounded-lg border border-slate-200 bg-slate-50/70 p-4 hover:border-slate-300 transition-colors">
                <input
                  type="checkbox"
                  checked={form.willingToRelocate}
                  onChange={(e) =>
                    setForm((prev) => ({ ...prev, willingToRelocate: e.target.checked }))
                  }
                  className="mt-0.5 h-4 w-4 rounded border-slate-300 text-[#1D4ED8] focus:ring-[#1D4ED8]"
                />
                <span className="text-sm text-slate-700">
                  <span className="block font-medium text-slate-900">
                    Willing to relocate
                  </span>
                  <span className="mt-0.5 block text-xs text-slate-500">
                    Include internships, jobs, and scholarships in other cities or abroad.
                  </span>
                </span>
              </label>
            </div>

            <div className="flex justify-end border-t border-slate-100 pt-5">
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center justify-center rounded-lg bg-[#1D4ED8] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[44px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
              >
                Continue to Interests
              </button>
            </div>
          </div>
        )}

        {/* Step 2: Interests */}
        {step === 2 && (
          <div className="mt-6 space-y-6">
            <div>
              <label
                htmlFor="interest-input"
                className="block text-sm font-medium text-slate-900"
              >
                Add career, research, or industry interests
              </label>
              <p className="mt-1 text-xs text-slate-500">
                Type an interest and press Enter or click Add to turn it into a removable chip.
              </p>

              <div className="mt-2.5 flex flex-col gap-2 sm:flex-row">
                <input
                  id="interest-input"
                  type="text"
                  value={interestInput}
                  onChange={(e) => setInterestInput(e.target.value)}
                  onKeyDown={handleInterestKeyDown}
                  placeholder="e.g. Machine Learning, Clean Energy, Policy Research"
                  className="block w-full rounded-lg border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[44px]"
                />
                <button
                  type="button"
                  onClick={() => addInterest(interestInput)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#1D4ED8] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[44px] whitespace-nowrap shrink-0"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add
                </button>
              </div>

              {stepErrors.interests && (
                <p className="mt-2 text-xs font-medium text-red-700">{stepErrors.interests}</p>
              )}
            </div>

            {/* Active Removable Tag Chips */}
            <div>
              <div className="flex items-center justify-between">
                <span className="text-xs font-medium text-slate-600">
                  Selected interests (<span className="tabular-nums">{form.interests.length}</span>
                  /20)
                </span>
              </div>

              {form.interests.length === 0 ? (
                <div className="mt-2.5 rounded-lg border border-dashed border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-500">
                  No interests added yet. Add at least one above or pick a suggestion below.
                </div>
              ) : (
                <div className="mt-3 flex flex-wrap gap-2">
                  {form.interests.map((interest) => (
                    <button
                      key={interest}
                      type="button"
                      onClick={() => removeInterest(interest)}
                      aria-label={`Remove ${interest}`}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-blue-200 bg-[#EFF6FF] px-3 py-1.5 text-sm font-medium text-[#1E40AF] hover:bg-blue-100 transition-colors min-h-[36px] focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#1D4ED8]"
                    >
                      <span>{interest}</span>
                      <X className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  ))}
                </div>
              )}
            </div>

            {/* Quick Suggestions */}
            <div className="border-t border-slate-100 pt-4">
              <p className="text-xs font-medium text-slate-500">Quick suggestions</p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {SUGGESTED_INTERESTS.filter(
                  (s) => !form.interests.some((i) => i.toLowerCase() === s.toLowerCase()),
                ).map((suggestion) => (
                  <button
                    key={suggestion}
                    type="button"
                    onClick={() => addInterest(suggestion)}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:border-[#1D4ED8] hover:text-[#1D4ED8] transition-colors min-h-[34px]"
                  >
                    <Plus className="h-3 w-3" aria-hidden="true" />
                    {suggestion}
                  </button>
                ))}
              </div>
            </div>

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={handlePrevStep}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 transition-colors min-h-[44px]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={handleNextStep}
                className="inline-flex items-center justify-center rounded-lg bg-[#1D4ED8] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[44px]"
              >
                Continue to Experience
              </button>
            </div>
          </div>
        )}

        {/* Step 3: Experience */}
        {step === 3 && (
          <div className="mt-6 space-y-6">
            <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
              <div>
                <h2 className="text-base font-semibold text-slate-900">
                  Experience, internships &amp; key projects
                </h2>
                <p className="mt-0.5 text-xs text-slate-500">
                  Add internships, part-time roles, research, or notable university projects. Leave
                  empty if you are just getting started.
                </p>
              </div>
              <button
                type="button"
                onClick={addExperienceEntry}
                className="inline-flex items-center justify-center gap-1.5 rounded-lg border border-[#1D4ED8] bg-white px-4 py-2 text-xs font-semibold text-[#1D4ED8] hover:bg-[#EFF6FF] transition-colors min-h-[40px] whitespace-nowrap shrink-0"
              >
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add experience
              </button>
            </div>

            {stepErrors.experience && (
              <p className="text-xs font-medium text-red-700">{stepErrors.experience}</p>
            )}

            {form.experience.length === 0 ? (
              <div className="rounded-lg border border-dashed border-slate-200 bg-slate-50 px-5 py-8 text-center">
                <p className="text-sm text-slate-600">No experience entries added yet.</p>
                <button
                  type="button"
                  onClick={addExperienceEntry}
                  className="mt-3 inline-flex items-center gap-1.5 text-sm font-semibold text-[#1D4ED8] hover:text-[#1E40AF] min-h-[36px]"
                >
                  <Plus className="h-4 w-4" aria-hidden="true" />
                  Add your first internship or project
                </button>
              </div>
            ) : (
              <div className="space-y-5">
                {form.experience.map((entry, idx) => (
                  <div
                    key={idx}
                    className="rounded-lg border border-slate-200 bg-slate-50/60 p-4 sm:p-5 space-y-4"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold tabular-nums text-slate-500">
                        Entry 0{idx + 1}
                      </span>
                      <button
                        type="button"
                        onClick={() => removeExperienceEntry(idx)}
                        className="inline-flex items-center gap-1 text-xs font-medium text-red-700 hover:text-red-900 min-h-[32px] px-2 rounded hover:bg-red-50 transition-colors"
                      >
                        <Trash2 className="h-3.5 w-3.5" aria-hidden="true" />
                        Remove
                      </button>
                    </div>

                    <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                      <div>
                        <label
                          htmlFor={`exp-title-${idx}`}
                          className="block text-xs font-medium text-slate-800"
                        >
                          Role or project title
                        </label>
                        <input
                          id={`exp-title-${idx}`}
                          type="text"
                          value={entry.title}
                          onChange={(e) => updateExperienceField(idx, 'title', e.target.value)}
                          placeholder="e.g. Software Engineering Intern"
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[42px]"
                        />
                        {stepErrors[`exp_${idx}_title`] && (
                          <p className="mt-1 text-xs font-medium text-red-700">
                            {stepErrors[`exp_${idx}_title`]}
                          </p>
                        )}
                      </div>

                      <div>
                        <label
                          htmlFor={`exp-org-${idx}`}
                          className="block text-xs font-medium text-slate-800"
                        >
                          Organization or university
                        </label>
                        <input
                          id={`exp-org-${idx}`}
                          type="text"
                          value={entry.org}
                          onChange={(e) => updateExperienceField(idx, 'org', e.target.value)}
                          placeholder="e.g. Systems Limited / NUST"
                          className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[42px]"
                        />
                        {stepErrors[`exp_${idx}_org`] && (
                          <p className="mt-1 text-xs font-medium text-red-700">
                            {stepErrors[`exp_${idx}_org`]}
                          </p>
                        )}
                      </div>
                    </div>

                    <div>
                      <label
                        htmlFor={`exp-duration-${idx}`}
                        className="block text-xs font-medium text-slate-800"
                      >
                        Duration
                      </label>
                      <input
                        id={`exp-duration-${idx}`}
                        type="text"
                        value={entry.duration}
                        onChange={(e) => updateExperienceField(idx, 'duration', e.target.value)}
                        placeholder="e.g. Jun 2025 – Aug 2025"
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20 min-h-[42px]"
                      />
                      {stepErrors[`exp_${idx}_duration`] && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          {stepErrors[`exp_${idx}_duration`]}
                        </p>
                      )}
                    </div>

                    <div>
                      <label
                        htmlFor={`exp-desc-${idx}`}
                        className="block text-xs font-medium text-slate-800"
                      >
                        Description (optional)
                      </label>
                      <textarea
                        id={`exp-desc-${idx}`}
                        rows={3}
                        value={entry.description}
                        onChange={(e) => updateExperienceField(idx, 'description', e.target.value)}
                        placeholder="Briefly describe what you built, researched, or achieved."
                        className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder:text-slate-400 focus:border-[#1D4ED8] focus:outline-none focus:ring-2 focus:ring-[#1D4ED8]/20"
                      />
                      {stepErrors[`exp_${idx}_description`] && (
                        <p className="mt-1 text-xs font-medium text-red-700">
                          {stepErrors[`exp_${idx}_description`]}
                        </p>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}

            {saveError && (
              <div
                role="alert"
                className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-800"
              >
                <p>{saveError}</p>
                <button
                  type="button"
                  onClick={() => void handleSaveProfile()}
                  className="inline-flex items-center gap-1 font-semibold text-red-900 underline underline-offset-2 shrink-0"
                >
                  <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                  Retry
                </button>
              </div>
            )}

            <div className="flex flex-col-reverse gap-3 border-t border-slate-100 pt-5 sm:flex-row sm:justify-between">
              <button
                type="button"
                onClick={handlePrevStep}
                disabled={saving}
                className="inline-flex items-center justify-center rounded-lg border border-slate-300 bg-white px-5 py-2.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 transition-colors min-h-[44px]"
              >
                Back
              </button>
              <button
                type="button"
                onClick={() => void handleSaveProfile()}
                disabled={saving}
                className="inline-flex items-center justify-center rounded-lg bg-[#1D4ED8] px-6 py-2.5 text-sm font-semibold text-white hover:bg-[#1E40AF] disabled:opacity-60 transition-colors min-h-[44px]"
              >
                {saving ? 'Saving profile...' : 'Save profile'}
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
