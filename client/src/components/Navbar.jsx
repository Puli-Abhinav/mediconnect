import { useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';
import { getDashboardPath } from '../utils/roleRedirect';
import { BrandPulseMark } from './MedicalIllustrations';
import NotificationBell from './NotificationBell';

const ROLE_NAV_LINKS = {
  PATIENT: [
    { label: 'Dashboard', to: '/patient' },
    { label: 'Find a Doctor', to: '/patient/doctors' },
    { label: 'Appointments', to: '/patient/appointments' },
    { label: 'Medical Records', to: '/patient/records' },
  ],
  DOCTOR: [
    { label: 'Dashboard', to: '/doctor' },
    { label: 'Appointments', to: '/doctor/appointments' },
    { label: 'Notifications', to: '/notifications' },
  ],
  ADMIN: [
    { label: 'Dashboard', to: '/admin' },
    { label: 'Departments', to: '/admin/departments' },
    { label: 'Add Doctor', to: '/admin/doctors/new' },
    { label: 'Audit Logs', to: '/admin/audit-logs' },
  ],
};

const ROLE_BADGE_CLASSES = {
  PATIENT: 'bg-sky-50 text-sky-700 ring-1 ring-sky-200',
  DOCTOR: 'bg-teal-50 text-teal-700 ring-1 ring-teal-200',
  ADMIN: 'bg-indigo-50 text-indigo-700 ring-1 ring-indigo-200',
};

function isNavLinkActive(pathname, targetPath) {
  if (targetPath === '/patient' || targetPath === '/doctor' || targetPath === '/admin') {
    return pathname === targetPath;
  }
  return pathname === targetPath || pathname.startsWith(`${targetPath}/`);
}

export default function Navbar() {
  const { user, logout } = useAuth();
  const location = useLocation();
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  if (!user) {
    return null;
  }

  const dashboardPath = getDashboardPath(user.role) || '/';
  const navLinks = ROLE_NAV_LINKS[user.role] || [];
  const roleBadgeClass =
    ROLE_BADGE_CLASSES[user.role] || 'bg-slate-100 text-slate-700 ring-1 ring-slate-200';

  return (
    <header className="print:hidden sticky top-0 z-40 border-b border-slate-200 bg-white/90 backdrop-blur-md">
      <div className="mx-auto flex w-full max-w-6xl items-center justify-between gap-3 px-4 py-3">
        <div className="flex items-center gap-6">
          <Link
            to={dashboardPath}
            onClick={() => setMobileMenuOpen(false)}
            className="inline-flex items-center gap-2.5 text-slate-900 transition-colors hover:text-teal-700"
          >
            <span className="text-teal-700">
              <BrandPulseMark className="h-8 w-8" />
            </span>
            <span className="font-display text-lg font-bold tracking-tight">
              MediConnect
            </span>
          </Link>

          <nav
            aria-label="Primary navigation"
            className="hidden items-center gap-1 md:flex"
          >
            {navLinks.map((item) => {
              const active = isNavLinkActive(location.pathname, item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  className={`relative rounded-lg px-3 py-1.5 text-sm font-medium transition-colors ${
                    active
                      ? 'text-teal-700'
                      : 'text-slate-600 hover:bg-slate-100/80 hover:text-slate-900'
                  }`}
                >
                  {item.label}
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-x-3 -bottom-3 h-0.5 rounded-full bg-teal-600"
                    />
                  )}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="flex items-center gap-2 sm:gap-3">
          <NotificationBell />

          <div className="hidden items-center gap-2.5 border-l border-slate-200 pl-3 sm:flex">
            <div className="text-right">
              <p className="text-sm font-semibold leading-tight text-slate-900">
                {user.name}
              </p>
            </div>
            <span
              className={`inline-flex items-center rounded-full px-2.5 py-0.5 text-[11px] font-semibold tracking-wide uppercase ${roleBadgeClass}`}
            >
              {user.role}
            </span>
          </div>

          <span
            className={`inline-flex items-center rounded-full px-2 py-0.5 text-[10px] font-semibold tracking-wide uppercase sm:hidden ${roleBadgeClass}`}
          >
            {user.role}
          </span>

          <button
            type="button"
            onClick={() => logout()}
            className="hidden rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-slate-400 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 sm:inline-flex sm:text-sm"
          >
            Logout
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((open) => !open)}
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
            className="inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500 md:hidden"
          >
            <svg
              xmlns="http://www.w3.org/2000/svg"
              fill="none"
              viewBox="0 0 24 24"
              strokeWidth={1.8}
              stroke="currentColor"
              className="h-5 w-5"
              aria-hidden="true"
            >
              {mobileMenuOpen ? (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M6 18L18 6M6 6l12 12"
                />
              ) : (
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3.75 6.75h16.5M3.75 12h16.5m-16.5 5.25h16.5"
                />
              )}
            </svg>
          </button>
        </div>
      </div>

      {mobileMenuOpen && (
        <div className="border-t border-slate-200 bg-white px-4 py-3 md:hidden">
          <div className="mb-3 flex items-center justify-between rounded-lg bg-slate-50 px-3 py-2">
            <span className="text-xs font-semibold text-slate-900">
              {user.name}
            </span>
            <span
              className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${roleBadgeClass}`}
            >
              {user.role}
            </span>
          </div>

          <nav aria-label="Mobile navigation" className="space-y-1">
            {navLinks.map((item) => {
              const active = isNavLinkActive(location.pathname, item.to);
              return (
                <Link
                  key={item.to}
                  to={item.to}
                  onClick={() => setMobileMenuOpen(false)}
                  className={`block rounded-lg px-3 py-2 text-sm font-medium ${
                    active
                      ? 'bg-teal-50 text-teal-800'
                      : 'text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>

          <button
            type="button"
            onClick={() => {
              setMobileMenuOpen(false);
              logout();
            }}
            className="mt-3 w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm font-semibold text-slate-800 hover:bg-slate-50 sm:hidden"
          >
            Logout
          </button>
        </div>
      )}
    </header>
  );
}
