import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { HOSPITAL_TIMEZONE } from '../utils/istDate';

function formatShortDay(dateStr) {
  const parsed = dayjs.tz(dateStr, 'YYYY-MM-DD', HOSPITAL_TIMEZONE);
  if (!parsed.isValid()) {
    return dateStr;
  }
  return parsed.format('DD MMM');
}

function formatWeekday(dateStr) {
  const parsed = dayjs.tz(dateStr, 'YYYY-MM-DD', HOSPITAL_TIMEZONE);
  if (!parsed.isValid()) {
    return '';
  }
  return parsed.format('ddd');
}

export default function AdminDashboard() {
  const { user } = useAuth();

  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get('/admin/stats')
      .then((response) => {
        if (cancelled) return;
        setStats(response.data || null);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        const apiMessage = err?.response?.data?.error?.message;
        setError(
          apiMessage || 'Unable to load dashboard statistics. Please try again.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reloadNonce]);

  function handleRetry() {
    setLoading(true);
    setError('');
    setReloadNonce((n) => n + 1);
  }

  const totals = stats?.totals || { patients: 0, doctors: 0 };
  const byStatus = stats?.appointmentsByStatus || {
    BOOKED: 0,
    COMPLETED: 0,
    CANCELLED: 0,
  };
  const byDepartment = stats?.appointmentsByDepartment || [];
  const last7Days = stats?.appointmentsLast7Days || [];

  const maxDeptCount = Math.max(
    1,
    ...byDepartment.map((item) => item.count || 0)
  );
  const maxDayCount = Math.max(1, ...last7Days.map((item) => item.count || 0));

  const kpiCards = [
    {
      label: 'Total Patients',
      value: totals.patients ?? 0,
      accent: 'border-sky-200 bg-sky-50/70 text-sky-900',
      labelClass: 'text-sky-700',
    },
    {
      label: 'Total Doctors',
      value: totals.doctors ?? 0,
      accent: 'border-indigo-200 bg-indigo-50/70 text-indigo-900',
      labelClass: 'text-indigo-700',
    },
    {
      label: 'Booked',
      value: byStatus.BOOKED ?? 0,
      accent: 'border-amber-200 bg-amber-50/70 text-amber-900',
      labelClass: 'text-amber-700',
    },
    {
      label: 'Completed',
      value: byStatus.COMPLETED ?? 0,
      accent: 'border-emerald-200 bg-emerald-50/70 text-emerald-900',
      labelClass: 'text-emerald-700',
    },
    {
      label: 'Cancelled',
      value: byStatus.CANCELLED ?? 0,
      accent: 'border-rose-200 bg-rose-50/70 text-rose-900',
      labelClass: 'text-rose-700',
    },
  ];

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
          <div>
            <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
              Admin
            </span>
            <h1 className="mt-2.5 text-2xl font-bold text-slate-900">
              Admin Dashboard
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Welcome, <span className="font-medium text-slate-800">{user?.name}</span>. Overview of hospital capacity and appointment activity (IST).
            </p>
          </div>

          <nav
            aria-label="Admin actions"
            className="flex flex-wrap items-center gap-2.5"
          >
            <Link
              to="/admin/departments"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
            >
              Departments
            </Link>
            <Link
              to="/admin/doctors/new"
              className="rounded-lg bg-sky-600 px-3.5 py-2 text-sm font-medium text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
            >
              Add doctor
            </Link>
            <Link
              to="/admin/audit-logs"
              className="rounded-lg border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
            >
              Audit logs
            </Link>
          </nav>
        </div>

        {loading && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
            Loading hospital statistics...
          </div>
        )}

        {!loading && error && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <p>{error}</p>
            <button
              type="button"
              onClick={handleRetry}
              className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
            >
              Try again
            </button>
          </div>
        )}

        {!loading && !error && stats && (
          <div className="mt-6 space-y-8">
            <section aria-labelledby="kpi-summary-heading">
              <h2
                id="kpi-summary-heading"
                className="text-sm font-semibold tracking-wide text-slate-500 uppercase"
              >
                Hospital Summary
              </h2>
              <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                {kpiCards.map((card) => (
                  <div
                    key={card.label}
                    className={`rounded-xl border p-4 ${card.accent}`}
                  >
                    <p className={`text-xs font-semibold uppercase ${card.labelClass}`}>
                      {card.label}
                    </p>
                    <p className="mt-2 text-2xl font-bold tracking-tight">
                      {card.value}
                    </p>
                  </div>
                ))}
              </div>
            </section>

            <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
              <section
                aria-labelledby="dept-chart-heading"
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="dept-chart-heading"
                    className="text-base font-semibold text-slate-900"
                  >
                    Appointments per Department
                  </h2>
                  <span className="text-xs text-slate-500">All time</span>
                </div>

                {byDepartment.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">
                    No department appointment data available yet.
                  </p>
                ) : (
                  <div className="mt-4 space-y-3.5">
                    {byDepartment.map((dept) => {
                      const pct =
                        dept.count > 0
                          ? Math.max(4, Math.round((dept.count / maxDeptCount) * 100))
                          : 0;
                      return (
                        <div key={dept.departmentId}>
                          <div className="flex items-center justify-between gap-2 text-sm">
                            <span className="truncate font-medium text-slate-800">
                              {dept.departmentName}
                            </span>
                            <span className="shrink-0 font-semibold text-slate-900 tabular-nums">
                              {dept.count}
                            </span>
                          </div>
                          <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                            <div
                              className="h-full rounded-full bg-sky-600 transition-all"
                              style={{ width: `${pct}%` }}
                            />
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>

              <section
                aria-labelledby="daily-chart-heading"
                className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 sm:p-5"
              >
                <div className="flex items-center justify-between gap-2">
                  <h2
                    id="daily-chart-heading"
                    className="text-base font-semibold text-slate-900"
                  >
                    Appointments — Last 7 Days
                  </h2>
                  <span className="text-xs text-slate-500">IST</span>
                </div>

                {last7Days.length === 0 ? (
                  <p className="mt-6 text-sm text-slate-500">
                    No daily appointment data available yet.
                  </p>
                ) : (
                  <div className="mt-5 flex h-52 items-end gap-1.5 sm:gap-3">
                    {last7Days.map((day) => {
                      const pct =
                        day.count > 0
                          ? Math.max(8, Math.round((day.count / maxDayCount) * 100))
                          : 0;
                      return (
                        <div
                          key={day.date}
                          className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                        >
                          <span className="mb-1 text-xs font-semibold text-slate-700 tabular-nums">
                            {day.count}
                          </span>
                          <div className="flex w-full flex-1 items-end rounded-t-md bg-slate-200/70 px-1 pt-2">
                            <div
                              className="w-full rounded-t-md bg-emerald-600 transition-all"
                              style={{ height: `${pct}%` }}
                              title={`${day.date}: ${day.count} appointments`}
                            />
                          </div>
                          <div className="mt-2 text-center leading-tight">
                            <p className="text-[11px] font-medium text-slate-700">
                              {formatWeekday(day.date)}
                            </p>
                            <p className="text-[10px] text-slate-500">
                              {formatShortDay(day.date)}
                            </p>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </section>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
