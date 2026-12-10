import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getDashboardPath } from '../utils/roleRedirect';

export default function UnauthorizedPage() {
  const { user, logout } = useAuth();
  const dashboardPath = user ? getDashboardPath(user.role) : null;

  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 text-center">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <p className="text-sm font-semibold text-red-600">403</p>
        <h1 className="mt-2 text-2xl font-bold text-slate-900">Not authorized</h1>
        <p className="mt-2 text-sm text-slate-600">
          You do not have permission to view this page.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-3">
          {dashboardPath ? (
            <Link
              to={dashboardPath}
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
            >
              Go to my dashboard
            </Link>
          ) : (
            <Link
              to="/login"
              className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
            >
              Sign in
            </Link>
          )}
          {user && (
            <button
              type="button"
              onClick={() => logout()}
              className="rounded-lg border border-slate-300 px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50"
            >
              Logout
            </button>
          )}
        </div>
      </div>
    </main>
  );
}
