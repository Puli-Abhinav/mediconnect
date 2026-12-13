import { Link } from 'react-router-dom';
import { MedicalCrossShield } from '../components/MedicalIllustrations';
import { useAuth } from '../hooks/useAuth';
import { getDashboardPath } from '../utils/roleRedirect';

export default function UnauthorizedPage() {
  const { user, logout } = useAuth();
  const dashboardPath = user ? getDashboardPath(user.role) : null;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mx-auto flex h-12 w-12 items-center justify-center rounded-xl bg-rose-50 text-rose-600 ring-1 ring-rose-200">
          <MedicalCrossShield className="h-6 w-6" />
        </div>
        <p className="mt-4 font-mono text-xs font-semibold tracking-wider text-rose-600 uppercase">
          403 • Access Restricted
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
          Not authorized
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          You do not have permission to view this page.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {dashboardPath ? (
            <Link
              to={dashboardPath}
              className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Go to my dashboard
            </Link>
          ) : (
            <Link
              to="/login"
              className="rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
            >
              Sign in
            </Link>
          )}
          {user && (
            <button
              type="button"
              onClick={() => logout()}
              className="rounded-xl border border-slate-300 bg-white px-4 py-2 text-sm font-semibold text-slate-700 hover:bg-slate-50"
            >
              Logout
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
