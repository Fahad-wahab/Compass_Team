import { ArrowRight } from 'lucide-react';
import { useAuth } from '../context/AuthContext.tsx';
import { type AppRoute } from './Navbar.tsx';

interface SignInPromptProps {
  title: string;
  description: string;
}

export function SignInPrompt({ title, description }: SignInPromptProps) {
  const { signingIn, authError, signIn } = useAuth();

  return (
    <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10 text-center">
        <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          {title}
        </h1>
        <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600">{description}</p>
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

interface MissingProfilePromptProps {
  featureName: string;
  description: string;
  onNavigate: (route: AppRoute) => void;
}

export function MissingProfilePrompt({
  featureName,
  description,
  onNavigate,
}: MissingProfilePromptProps) {
  return (
    <main className="mx-auto max-w-2xl px-4 py-14 sm:px-6 sm:py-20">
      <div className="rounded-xl border border-slate-200 bg-white p-6 sm:p-10">
        <p className="text-xs font-semibold text-[#1D4ED8]">Profile required</p>
        <h1 className="mt-2 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          Complete your profile to unlock {featureName}
        </h1>
        <p className="mt-3 text-sm sm:text-base leading-relaxed text-slate-600">{description}</p>
        <div className="mt-6">
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="inline-flex items-center justify-center gap-2 rounded-lg bg-[#1D4ED8] px-6 py-3 text-sm font-semibold text-white hover:bg-[#1E40AF] transition-colors min-h-[44px]"
          >
            <span>Build my profile</span>
            <ArrowRight className="h-4 w-4" aria-hidden="true" />
          </button>
        </div>
      </div>
    </main>
  );
}
