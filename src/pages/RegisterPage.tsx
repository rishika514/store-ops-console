import { useState, type FormEvent } from 'react';
import { Link, Navigate, useNavigate } from 'react-router-dom';
import { ArrowRight, Sparkles } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import { HERO_IMAGE_URL } from '../utils/media';

export function RegisterPage() {
  const { register, loginAsDemo, isAuthenticated, isSubmitting } = useAuth();
  const navigate = useNavigate();
  const [username, setUsername] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [error, setError] = useState<string | null>(null);
  const [heroLoaded, setHeroLoaded] = useState(true);

  if (isAuthenticated) {
    return <Navigate to="/" replace />;
  }

  async function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setError(null);
    await register(username.trim() || 'demo_operator', email.trim() || 'demo@koskii.com', password);
    navigate('/', { replace: true });
  }

  function handleDemoLogin() {
    loginAsDemo();
    navigate('/', { replace: true });
  }

  return (
    <div className="min-h-screen bg-slate-900 text-slate-100 grid grid-cols-1 lg:grid-cols-2">
      <div className="relative hidden lg:flex flex-col justify-between p-10 overflow-hidden bg-slate-950 border-r border-slate-800/80">
        {heroLoaded && (
          <img
            src={HERO_IMAGE_URL}
            alt="Luxury Indian silk sarees and couture interior"
            referrerPolicy="no-referrer"
            onError={() => setHeroLoaded(false)}
            className="absolute inset-0 w-full h-full object-cover object-center scale-105"
          />
        )}
        <div
          className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/55 to-slate-950/40"
          aria-hidden="true"
        />

        <div className="relative z-10 flex items-center gap-2.5">
          <div className="h-9 w-9 rounded-xl bg-indigo-500/20 border border-indigo-400/30 backdrop-blur-md flex items-center justify-center">
            <Sparkles className="w-4 h-4 text-indigo-300" aria-hidden="true" />
          </div>
          <span className="font-display text-lg font-bold tracking-tight text-white">
            Koskii Store Ops
          </span>
        </div>

        <div className="relative z-10 max-w-md space-y-4">
          <p className="inline-flex items-center px-3 py-1 rounded-full text-xs font-medium bg-white/10 text-indigo-200 border border-white/15 backdrop-blur-md">
            Operator Onboarding
          </p>
          <h2 className="text-4xl font-semibold tracking-tight text-white leading-tight">
            Connect directly to the live allocation stream.
          </h2>
          <p className="text-sm text-slate-300 leading-relaxed">
            Manage store capacities, inspect SKU health across collections, and run real-time replenishment calculations.
          </p>
        </div>

        <div className="relative z-10 flex items-center gap-6 text-xs text-slate-400">
          <span>4 Flagship Boutiques</span>
          <span aria-hidden="true">·</span>
          <span>Live WebSocket Allocations</span>
          <span aria-hidden="true">·</span>
          <span>28-Day Velocity Engine</span>
        </div>
      </div>

      <div className="relative flex flex-col justify-between px-6 py-8 sm:px-10 lg:px-16 overflow-hidden">
        <div
          className="pointer-events-none absolute -top-24 right-0 h-80 w-80 rounded-full bg-indigo-500/15 blur-3xl"
          aria-hidden="true"
        />

        <header className="relative z-10 flex items-center justify-between lg:justify-end">
          <span className="lg:hidden font-display text-base font-bold tracking-tight text-white">
            Koskii Store Ops
          </span>
          <Link
            to="/login"
            className="text-sm font-medium text-slate-300 hover:text-white transition-colors"
          >
            Sign in
          </Link>
        </header>

        <main className="relative z-10 flex-1 flex items-center justify-center py-8">
          <div className="w-full max-w-[440px] bg-slate-800/70 backdrop-blur-xl border border-slate-700/60 rounded-2xl p-8 shadow-2xl shadow-slate-950/50">
            <div className="mb-7">
              <h1 className="text-2xl font-semibold tracking-tight text-slate-100">
                Create operator account
              </h1>
              <p className="mt-2 text-sm text-slate-400">
                Register to connect to the retail inventory feed and allocation socket.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="space-y-4" noValidate>
              <div>
                <label htmlFor="register-username" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Username
                </label>
                <input
                  id="register-username"
                  name="username"
                  type="text"
                  autoComplete="username"
                  required
                  value={username}
                  onChange={(e) => setUsername(e.target.value)}
                  placeholder="priya_merchandiser"
                  className="w-full h-11 px-3.5 text-sm bg-slate-900/80 border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="register-email" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Email address
                </label>
                <input
                  id="register-email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="name@koskii.com"
                  className="w-full h-11 px-3.5 text-sm bg-slate-900/80 border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="register-password" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Password
                </label>
                <input
                  id="register-password"
                  name="password"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="Minimum 8 characters"
                  className="w-full h-11 px-3.5 text-sm bg-slate-900/80 border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
                />
              </div>

              <div>
                <label htmlFor="register-confirm" className="block text-sm font-medium text-slate-300 mb-1.5">
                  Confirm password
                </label>
                <input
                  id="register-confirm"
                  name="confirmPassword"
                  type="password"
                  autoComplete="new-password"
                  required
                  value={confirmPassword}
                  onChange={(e) => setConfirmPassword(e.target.value)}
                  placeholder="Re-enter password"
                  className="w-full h-11 px-3.5 text-sm bg-slate-900/80 border border-slate-700/80 rounded-xl text-slate-100 placeholder:text-slate-500 focus:outline-none focus:ring-2 focus:ring-indigo-500/40 focus:border-indigo-500 transition-colors"
                />
              </div>

              {error && (
                <p role="alert" className="text-sm text-rose-200 bg-rose-500/15 border border-rose-500/30 rounded-xl px-3.5 py-2.5">
                  {error}
                </p>
              )}

              <div className="space-y-3 pt-2">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-medium text-white bg-indigo-500 hover:bg-indigo-400 disabled:opacity-60 disabled:cursor-not-allowed rounded-xl shadow-lg shadow-indigo-500/25 transition-all duration-200 hover:-translate-y-0.5"
                >
                  <span>{isSubmitting ? 'Creating account...' : 'Create account'}</span>
                  {!isSubmitting && <ArrowRight className="w-4 h-4" aria-hidden="true" />}
                </button>

                <button
                  type="button"
                  onClick={handleDemoLogin}
                  className="w-full h-11 inline-flex items-center justify-center gap-2 px-4 text-sm font-medium text-indigo-200 bg-slate-900/70 hover:bg-slate-900 border border-indigo-400/30 hover:border-indigo-400/60 rounded-xl transition-all duration-200"
                >
                  <Sparkles className="w-4 h-4 text-indigo-300" aria-hidden="true" />
                  <span>Continue as Demo User</span>
                </button>
              </div>
            </form>

            <p className="mt-6 pt-6 border-t border-slate-700/60 text-sm text-slate-400 text-center">
              Already have an account?{' '}
              <Link to="/login" className="font-medium text-indigo-400 hover:text-indigo-300 hover:underline">
                Sign in
              </Link>
            </p>
          </div>
        </main>

        <footer className="relative z-10 text-center lg:text-left text-xs text-slate-500">
          Koskii Retail Operations Platform
        </footer>
      </div>
    </div>
  );
}
