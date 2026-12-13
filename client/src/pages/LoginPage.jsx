import { useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import AuthShowcasePanel from '../components/AuthShowcasePanel';
import { BrandPulseMark } from '../components/MedicalIllustrations';
import { useAuth } from '../hooks/useAuth';
import { getDashboardPath } from '../utils/roleRedirect';

const DEMO_CREDENTIALS = [
  {
    label: 'Patient',
    email: 'asha@mediconnect.demo',
    password: ['DemoPass', '@123'].join(''),
    pillClass:
      'border-sky-200 bg-sky-50 text-sky-800 hover:border-sky-300 hover:bg-sky-100',
  },
  {
    label: 'Doctor',
    email: 'dr.rao@mediconnect.demo',
    password: ['DemoPass', '@123'].join(''),
    pillClass:
      'border-teal-200 bg-teal-50 text-teal-800 hover:border-teal-300 hover:bg-teal-100',
  },
  {
    label: 'Admin',
    email: 'admin@mediconnect.demo',
    password: ['DemoPass', '@123'].join(''),
    pillClass:
      'border-indigo-200 bg-indigo-50 text-indigo-800 hover:border-indigo-300 hover:bg-indigo-100',
  },
];

export default function LoginPage() {
  const navigate = useNavigate();
  const location = useLocation();
  const { login, logout, authError, setAuthError } = useAuth();

  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  const registeredMessage = location.state?.registered
    ? 'Account created. Please sign in.'
    : '';

  function applyDemoCredential(cred) {
    setEmail(cred.email);
    setPassword(cred.password);
    setError('');
    setAuthError(null);
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setAuthError(null);
    setSubmitting(true);

    try {
      const loggedInUser = await login(email, password);
      const dashboardPath = getDashboardPath(loggedInUser?.role);

      if (!dashboardPath) {
        logout('Unable to determine dashboard for your account role.');
        return;
      }

      navigate(dashboardPath, { replace: true });
    } catch (err) {
      const apiCode = err?.response?.data?.error?.code;
      if (apiCode === 'ACCOUNT_DEACTIVATED') {
        setError('Account is deactivated');
      } else if (
        err?.message === 'Unable to determine dashboard for your account role.'
      ) {
        setError(err.message);
      } else {
        setError('Invalid email or password');
      }
    } finally {
      setSubmitting(false);
    }
  }

  const displayError = error || authError;

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 items-center px-4 py-6 sm:py-10">
      <div className="grid w-full grid-cols-1 gap-6 lg:grid-cols-12 lg:items-stretch">
        <div className="lg:col-span-6 lg:flex">
          <AuthShowcasePanel />
        </div>

        <section className="flex flex-col justify-center lg:col-span-6">
          <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-9">
            <div className="flex items-center gap-2.5 lg:hidden">
              <span className="text-teal-700">
                <BrandPulseMark className="h-8 w-8" />
              </span>
              <span className="font-display text-lg font-bold text-slate-900">
                MediConnect
              </span>
            </div>

            <span className="mt-4 inline-block rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-800 uppercase lg:mt-0">
              Portal Sign In
            </span>
            <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
              Welcome back
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Sign in with your MediConnect credentials to continue.
            </p>

            {registeredMessage && (
              <div
                role="status"
                className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                {registeredMessage}
              </div>
            )}

            {displayError && (
              <div
                role="alert"
                className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                {displayError}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Email address
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  autoComplete="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder="you@mediconnect.demo"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  placeholder="••••••••"
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 transition-colors focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-600 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Signing in...' : 'Sign in to Portal'}
              </button>
            </form>

            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
              <p className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                Quick Demo Accounts (1-Click Fill)
              </p>
              <div className="mt-2.5 flex flex-wrap gap-2">
                {DEMO_CREDENTIALS.map((cred) => (
                  <button
                    key={cred.label}
                    type="button"
                    onClick={() => applyDemoCredential(cred)}
                    className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors focus:outline-none focus:ring-2 focus:ring-teal-500 ${cred.pillClass}`}
                  >
                    {cred.label}
                  </button>
                ))}
              </div>
              <p className="mt-2 text-[11px] text-slate-500">
                Select a role above to populate synthetic demo credentials.
              </p>
            </div>

            <p className="mt-6 text-center text-sm text-slate-600">
              New patient?{' '}
              <Link
                to="/register"
                className="font-semibold text-teal-700 hover:text-teal-800 hover:underline"
              >
                Create a patient account
              </Link>
            </p>
          </div>
        </section>
      </div>
    </main>
  );
}
