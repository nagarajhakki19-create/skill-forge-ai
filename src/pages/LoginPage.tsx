import React, { useEffect, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { NeuralBackground } from '../components/ui/NeuralBackground';
import { useAuth } from '../context/AuthContext';
import { ApiError } from '../services/api';

export const LoginPage: React.FC = () => {
  const { user, isLoading: authLoading, login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  const [portal, setPortal] = useState<'student' | 'admin'>('student');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [rememberMe, setRememberMe] = useState(false);
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  useEffect(() => {
    document.title = 'Sign In — SkillForge AI';
  }, []);

  useEffect(() => {
    if (!authLoading && user) {
      const target = user.role === 'ADMIN' ? '/admin/overview' : '/student/dashboard';
      navigate(target, { replace: true });
    }
  }, [authLoading, user, navigate]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setErrorMessage(null);
    setSuccessMessage(null);

    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      setErrorMessage('Please enter a valid email address.');
      return;
    }
    if (!password) {
      setErrorMessage('Please enter your password.');
      return;
    }

    setSubmitting(true);
    try {
      const signedInUser = await login({
        email: trimmedEmail,
        password,
        portal,
        rememberMe,
      });

      const redirectFrom = (location.state as { from?: string } | null)?.from;
      const defaultRoute =
        signedInUser.role === 'ADMIN' ? '/admin/overview' : '/student/dashboard';
      const destination =
        redirectFrom &&
        !(signedInUser.role !== 'ADMIN' && redirectFrom.startsWith('/admin'))
          ? redirectFrom
          : defaultRoute;

      setSuccessMessage(
        signedInUser.role === 'ADMIN'
          ? 'Authorized admin verified. Redirecting to Command Center...'
          : 'Credentials verified. Opening Student Dashboard...'
      );
      navigate(destination, { replace: true });
    } catch (err) {
      if (err instanceof ApiError) {
        setErrorMessage(err.message);
      } else {
        setErrorMessage('Unable to connect to authentication service.');
      }
    } finally {
      setSubmitting(false);
    }
  };

  const isAdmin = portal === 'admin';

  return (
    <div className="relative min-h-screen bg-background text-on-background">
      <NeuralBackground />

      <div className="relative z-10 min-h-screen grid grid-cols-1 lg:grid-cols-12">
        {/* Left: Branded Animated Visual (preserved Stitch design) */}
        <aside className="lg:col-span-6 relative bg-gradient-to-br from-surface via-background to-primary-container/50 border-b lg:border-b-0 lg:border-r border-outline-variant p-8 md:p-12 flex flex-col justify-between overflow-hidden">
          <div className="relative z-10 flex items-center justify-between">
            <Link
              to="/"
              className="inline-flex items-center gap-2.5 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-cyan rounded-sm"
            >
              <div className="w-9 h-9 rounded-md bg-primary-container border border-electric-violet/50 flex items-center justify-center">
                <span className="material-symbols-outlined text-cyan text-[20px]">hub</span>
              </div>
              <span className="font-headline text-title-lg text-on-surface">SkillForge AI</span>
            </Link>
            <Link
              to="/"
              className="font-label text-label-md text-on-surface-variant hover:text-on-surface inline-flex items-center gap-1"
            >
              <span className="material-symbols-outlined text-[16px]">arrow_back</span>
              <span>Back to Home</span>
            </Link>
          </div>

          <div className="relative z-10 my-12 flex flex-col gap-6 max-w-lg">
            <div className="inline-flex items-center gap-2 self-start px-3 py-1 rounded-full bg-surface-container border border-outline-variant">
              <span className="w-2 h-2 rounded-full bg-cyan" />
              <span className="font-label text-label-sm text-on-surface-variant">
                Learn. Build. Prove. Connect. Grow.
              </span>
            </div>
            <h1 className="font-display text-display-md-mobile md:text-display-md text-on-surface text-balance">
              Step back into your builder graph.
            </h1>
            <p className="font-body text-body-lg text-on-surface-variant text-pretty">
              Pick up your TeamForge sprints, review new AI skill matches, and keep your Proof-of-Work Ledger growing.
            </p>

            <div className="bg-surface-container/90 border border-outline-variant rounded-lg p-5 flex flex-col gap-4">
              <div className="flex items-center justify-between">
                <span className="font-label text-label-md text-on-surface">Live Campus Skill Graph</span>
                <span className="font-mono text-label-sm text-cyan">Active</span>
              </div>
              <div className="grid grid-cols-3 gap-3">
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <p className="font-mono text-title-md text-on-surface tabular-nums">96%</p>
                  <p className="font-body text-body-sm text-on-surface-variant">Match Score</p>
                </div>
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <p className="font-mono text-title-md text-on-primary-container tabular-nums">14</p>
                  <p className="font-body text-body-sm text-on-surface-variant">Verified Builds</p>
                </div>
                <div className="bg-surface-container-low border border-outline-variant rounded p-3">
                  <p className="font-mono text-title-md text-cyan tabular-nums">3</p>
                  <p className="font-body text-body-sm text-on-surface-variant">Active Teams</p>
                </div>
              </div>
            </div>
          </div>

          <div className="relative z-10 flex items-center justify-between text-on-surface-variant font-body text-body-sm">
            <span>Team Fusion Beasts · Skill-Connect</span>
            <span className="font-mono text-label-sm text-cyan">Session Protected</span>
          </div>
        </aside>

        {/* Right: Authentication Form */}
        <main className="lg:col-span-6 flex items-center justify-center p-6 sm:p-12">
          <div className="w-full max-w-md flex flex-col gap-6">
            <div>
              <h2 className="font-headline text-headline-lg text-on-surface mb-1.5">
                Sign in to SkillForge AI
              </h2>
              <p className="font-body text-body-md text-on-surface-variant">
                Choose your portal and enter your institutional credentials.
              </p>
            </div>

            {/* Role-Based Entry Switcher */}
            <div
              className="grid grid-cols-2 gap-2 p-1 rounded-md bg-surface-container border border-outline-variant"
              role="tablist"
              aria-label="Account Role"
            >
              <button
                type="button"
                role="tab"
                aria-selected={!isAdmin}
                onClick={() => {
                  setPortal('student');
                  setErrorMessage(null);
                }}
                className={
                  !isAdmin
                    ? 'py-2 px-3 rounded-sm bg-primary text-on-primary font-label text-label-md transition-colors'
                    : 'py-2 px-3 rounded-sm text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors'
                }
              >
                Student Portal
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={isAdmin}
                onClick={() => {
                  setPortal('admin');
                  setErrorMessage(null);
                }}
                className={
                  isAdmin
                    ? 'py-2 px-3 rounded-sm bg-primary text-on-primary font-label text-label-md transition-colors'
                    : 'py-2 px-3 rounded-sm text-on-surface-variant hover:text-on-surface font-label text-label-md transition-colors'
                }
              >
                Administrator
              </button>
            </div>

            {isAdmin && (
              <div className="rounded-md bg-secondary-container/40 border border-cyan/40 p-3.5 flex items-start gap-2.5">
                <span className="material-symbols-outlined text-cyan text-[18px] mt-0.5">
                  admin_panel_settings
                </span>
                <p className="font-body text-body-sm text-on-surface-variant">
                  Authorized administrators only. Public self-registration is disabled for admin accounts.
                </p>
              </div>
            )}

            <form onSubmit={handleSubmit} className="flex flex-col gap-4" noValidate>
              <label
                data-component-id="input-field-icon"
                data-component-type="input-field"
                data-component-variant="with-icon"
                className="flex flex-col gap-1.5"
              >
                <span className="font-label text-label-md text-on-surface">
                  College email address
                </span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3.5 pointer-events-none"
                  >
                    mail
                  </span>
                  <input
                    id="login-email"
                    type="email"
                    required
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="maya.lin@stanford.edu"
                    inputMode="email"
                    autoComplete="email"
                    className="w-full rounded bg-surface-container-low border border-outline-variant pl-10 pr-3.5 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                  />
                </div>
                <span className="inline-flex items-center gap-1.5 font-body text-body-sm text-cyan">
                  <span className="material-symbols-outlined text-[15px]">verified</span>
                  <span>College .edu email verification supported</span>
                </span>
              </label>

              <label className="flex flex-col gap-1.5">
                <span className="font-label text-label-md text-on-surface">Password</span>
                <div className="relative flex items-center">
                  <span
                    aria-hidden="true"
                    className="material-symbols-outlined text-[18px] text-on-surface-variant absolute left-3.5 pointer-events-none"
                  >
                    lock
                  </span>
                  <input
                    id="login-password"
                    type={showPassword ? 'text' : 'password'}
                    required
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder="Enter your password"
                    autoComplete="current-password"
                    className="w-full rounded bg-surface-container-low border border-outline-variant pl-10 pr-11 py-2.5 text-body-md text-on-surface placeholder:text-outline focus:border-electric-violet focus:ring-1 focus:ring-electric-violet focus:outline-none"
                  />
                  <button
                    type="button"
                    onClick={() => setShowPassword((prev) => !prev)}
                    aria-label={showPassword ? 'Hide password' : 'Show password'}
                    className="absolute right-3 text-on-surface-variant hover:text-on-surface"
                  >
                    <span className="material-symbols-outlined text-[18px]">
                      {showPassword ? 'visibility_off' : 'visibility'}
                    </span>
                  </button>
                </div>
              </label>

              <div className="flex items-center justify-between gap-2">
                <label className="inline-flex items-center gap-2 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={rememberMe}
                    onChange={(e) => setRememberMe(e.target.checked)}
                    className="rounded bg-surface-container-low border-outline-variant text-primary focus:ring-electric-violet"
                  />
                  <span className="font-body text-body-sm text-on-surface-variant">
                    Remember me
                  </span>
                </label>
                <Link
                  to="/forgot-password"
                  className="font-label text-label-md text-cyan hover:underline"
                >
                  Forgot password?
                </Link>
              </div>

              {errorMessage && (
                <div
                  role="alert"
                  className="rounded-md bg-error-container border border-error/50 px-4 py-3 flex items-center gap-2.5"
                >
                  <span className="material-symbols-outlined text-error text-[18px]">error</span>
                  <span className="font-body text-body-sm text-on-error-container">
                    {errorMessage}
                  </span>
                </div>
              )}

              {successMessage && (
                <div
                  role="status"
                  className="rounded-md bg-surface-container border border-cyan px-4 py-3 flex items-center gap-2.5"
                >
                  <span className="material-symbols-outlined text-cyan text-[18px]">
                    check_circle
                  </span>
                  <span className="font-body text-body-sm text-on-surface">{successMessage}</span>
                </div>
              )}

              <button
                type="submit"
                disabled={submitting}
                data-component-id="button-primary"
                data-component-type="button"
                data-component-variant="primary"
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 rounded bg-primary text-on-primary hover:bg-electric-violet transition-colors disabled:opacity-60 disabled:cursor-not-allowed"
              >
                <span className="font-label text-label-lg">
                  {submitting
                    ? 'Verifying credentials...'
                    : isAdmin
                      ? 'Sign In as Administrator'
                      : 'Sign In as Student'}
                </span>
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  {submitting ? 'progress_activity' : 'arrow_forward'}
                </span>
              </button>
            </form>

            {!isAdmin && (
              <div className="pt-4 border-t border-outline-variant flex items-center justify-between gap-2">
                <span className="font-body text-body-sm text-on-surface-variant">
                  New to SkillForge AI?
                </span>
                <Link
                  to="/register"
                  className="font-label text-label-md text-on-primary-container hover:underline"
                >
                  Create Student Account
                </Link>
              </div>
            )}
          </div>
        </main>
      </div>
    </div>
  );
};
