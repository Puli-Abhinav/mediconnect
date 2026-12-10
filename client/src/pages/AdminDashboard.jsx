import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function AdminDashboard() {
  const { user, logout } = useAuth();

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
          Admin
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Admin Dashboard
        </h1>
        <p className="mt-2 text-base text-slate-700">
          Welcome, {user?.name}
        </p>

        <div className="mt-6 flex flex-wrap gap-3">
          <Link
            to="/admin/departments"
            className="rounded-lg border border-slate-300 bg-white px-4 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
          >
            Departments
          </Link>
          <Link
            to="/admin/doctors/new"
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
          >
            Add doctor
          </Link>
          <button
            type="button"
            onClick={() => logout()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
          >
            Logout
          </button>
        </div>
      </div>
    </main>
  );
}
