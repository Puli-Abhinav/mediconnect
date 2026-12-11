import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getDashboardPath } from '../utils/roleRedirect';
import NotificationBell from './NotificationBell';

export default function Navbar() {
  const { user, logout } = useAuth();

  if (!user) {
    return null;
  }

  const dashboardPath = getDashboardPath(user.role) || '/';

  return (
    <header className="print:hidden border-b border-slate-200 bg-white">
      <div className="mx-auto flex w-full max-w-5xl flex-wrap items-center justify-between gap-3 px-4 py-3">
        <Link
          to={dashboardPath}
          className="text-lg font-bold tracking-tight text-slate-900 hover:text-sky-700"
        >
          MediConnect
        </Link>

        <div className="flex flex-wrap items-center gap-2.5 sm:gap-3">
          <NotificationBell />

          <div className="hidden text-right sm:block">
            <p className="text-sm font-medium text-slate-900 leading-tight">
              {user.name}
            </p>
            <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
              {user.role}
            </p>
          </div>

          <span className="inline-block rounded-full bg-slate-100 px-2.5 py-0.5 text-[11px] font-semibold text-slate-700 uppercase sm:hidden">
            {user.role}
          </span>

          <button
            type="button"
            onClick={() => logout()}
            className="rounded-lg bg-slate-900 px-3 py-1.5 text-xs font-semibold text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2 sm:text-sm"
          >
            Logout
          </button>
        </div>
      </div>
    </header>
  );
}
