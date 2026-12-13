import dayjs from 'dayjs';
import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import {
  CareCalendarIcon,
  DoctorBadgeIcon,
  MedicalCrossShield,
  RxEmblemIcon,
} from '../components/MedicalIllustrations';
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
      accent: 'border-sky-200 bg-sky-50/60 text-sky-950',
      labelClass: 'text-sky-800',
      iconClass: 'bg-sky-100 text-sky-700',
      Icon: CareCalendarIcon,
    },
    {
      label: 'Total Doctors',
      value: totals.doctors ?? 0,
      accent: 'border-teal-200 bg-teal-50/60 text-teal-950',
      labelClass: 'text-teal-800',
      iconClass: 'bg-teal-100 text-teal-700',
      Icon: DoctorBadgeIcon,
    },
    {
      label: 'Booked',
      value: byStatus.BOOKED ?? 0,
      accent: 'border-sky-200 bg-white text-slate-900',
      labelClass: 'text-sky-700',
      iconClass: 'bg-sky-50 text-sky-700',
      Icon: CareCalendarIcon,
    },
    {
      label: 'Completed',
      value: byStatus.COMPLETED ?? 0,
      accent: 'border-emerald-200 bg-emerald-50/50 text-emerald-950',
      labelClass: 'text-emerald-800',
      iconClass: 'bg-emerald-100 text-emerald-700',
      Icon: RxEmblemIcon,
    },
    {
      label: 'Cancelled',
      value: byStatus.CANCELLED ?? 0,
      accent: 'border-rose-200 bg-rose-50/50 text-rose-950',
      labelClass: 'text-rose-800',
      iconClass: 'bg-rose-100 text-rose-700',
      Icon: MedicalCrossShield,
    },
  ];

  const managementCards = [
    {
      title: 'Clinical Departments',
      description:
        'Create and maintain hospital specialties available for doctor profiles and booking.',
      to: '/admin/departments',
      cta: 'Manage departments',
      Icon: MedicalCrossShield,
      badgeClass: 'bg-teal-50 text-teal-700 ring-teal-200',
    },
    {
      title: 'Onboard Specialist',
      description:
        'Provision verified doctor credentials linked to a clinical department.',
      to: '/admin/doctors/new',
      cta: 'Add doctor',
      Icon: DoctorBadgeIcon,
      badgeClass: 'bg-sky-50 text-sky-700 ring-sky-200',
    },
    {
      title: 'Security & Audit Trail',
      description:
        'Inspect immutable record access, cancellations, and denied RBAC attempts in IST.',
      to: '/admin/audit-logs',
      cta: 'View audit logs',
      Icon: RxEmblemIcon,
      badgeClass: 'bg-indigo-50 text-indigo-700 ring-indigo-200',
    },
  ];

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <div className="space-y-6">
        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-800 ring-1 ring-indigo-200 uppercase">
                <MedicalCrossShield className="h-3.5 w-3.5" />
                Hospital Operations
              </span>
              <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Admin Dashboard
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Welcome,{' '}
                <span className="font-semibold text-slate-800">{user?.name}</span>
                . Overview of hospital capacity, consultation volume, and system
                activity (IST).
              </p>
            </div>

            <nav
              aria-label="Admin actions"
              className="flex flex-wrap items-center gap-2.5"
            >
              <Link
                to="/admin/departments"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
              >
                Departments
              </Link>
              <Link
                to="/admin/doctors/new"
                className="rounded-xl bg-teal-700 px-3.5 py-2 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
              >
                Add doctor
              </Link>
              <Link
                to="/admin/audit-logs"
                className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm font-medium text-slate-700 transition-colors hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
              >
                Audit logs
              </Link>
            </nav>
          </div>

          {loading && (
            <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
              Loading hospital statistics...
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="mt-6 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
            >
              <p>{error}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-3 rounded-lg bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !error && stats && (
            <div className="mt-7 space-y-8">
              <section aria-labelledby="kpi-summary-heading">
                <h2
                  id="kpi-summary-heading"
                  className="text-xs font-semibold tracking-wider text-slate-500 uppercase"
                >
                  Hospital Summary
                </h2>
                <div className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
                  {kpiCards.map((card) => {
                    const IconComponent = card.Icon;
                    return (
                      <div
                        key={card.label}
                        className={`rounded-2xl border p-4 shadow-xs ${card.accent}`}
                      >
                        <div className="flex items-center justify-between gap-2">
                          <p
                            className={`text-xs font-semibold uppercase ${card.labelClass}`}
                          >
                            {card.label}
                          </p>
                          <span
                            className={`flex h-7 w-7 items-center justify-center rounded-lg ${card.iconClass}`}
                          >
                            <IconComponent className="h-4 w-4" />
                          </span>
                        </div>
                        <p className="mt-2.5 font-display text-2xl font-bold tracking-tight tabular-nums">
                          {card.value}
                        </p>
                      </div>
                    );
                  })}
                </div>
              </section>

              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                <section
                  aria-labelledby="dept-chart-heading"
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="dept-chart-heading"
                      className="font-display text-base font-bold text-slate-900"
                    >
                      Appointments by Department
                    </h2>
                    <span className="rounded-full bg-white px-2.5 py-0.5 text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                      All time
                    </span>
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
                            ? Math.max(
                                4,
                                Math.round((dept.count / maxDeptCount) * 100)
                              )
                            : 0;
                        return (
                          <div key={dept.departmentId}>
                            <div className="flex items-center justify-between gap-2 text-sm">
                              <span className="truncate font-medium text-slate-800">
                                {dept.departmentName}
                              </span>
                              <span className="shrink-0 font-mono font-semibold text-slate-900 tabular-nums">
                                {dept.count}
                              </span>
                            </div>
                            <div className="mt-1.5 h-2.5 w-full overflow-hidden rounded-full bg-slate-200">
                              <div
                                className="h-full rounded-full bg-teal-600 transition-all"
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
                  className="rounded-2xl border border-slate-200 bg-slate-50/50 p-5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <h2
                      id="daily-chart-heading"
                      className="font-display text-base font-bold text-slate-900"
                    >
                      Last 7 Days Trend
                    </h2>
                    <span className="rounded-full bg-white px-2.5 py-0.5 font-mono text-xs font-medium text-slate-500 ring-1 ring-slate-200">
                      IST
                    </span>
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
                            ? Math.max(
                                8,
                                Math.round((day.count / maxDayCount) * 100)
                              )
                            : 0;
                        return (
                          <div
                            key={day.date}
                            className="flex h-full min-w-0 flex-1 flex-col items-center justify-end"
                          >
                            <span className="mb-1 font-mono text-xs font-semibold text-slate-700 tabular-nums">
                              {day.count}
                            </span>
                            <div className="flex w-full flex-1 items-end rounded-t-lg bg-slate-200/70 px-1 pt-2">
                              <div
                                className="w-full rounded-t-md bg-sky-600 transition-all"
                                style={{ height: `${pct}%` }}
                                title={`${day.date}: ${day.count} appointments`}
                              />
                            </div>
                            <div className="mt-2 text-center leading-tight">
                              <p className="text-[11px] font-semibold text-slate-700">
                                {formatWeekday(day.date)}
                              </p>
                              <p className="font-mono text-[10px] text-slate-500">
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
        </section>

        <section aria-label="Quick hospital management">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
            {managementCards.map((card) => {
              const IconComponent = card.Icon;
              return (
                <Link
                  key={card.to}
                  to={card.to}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-sm transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
                >
                  <div>
                    <span
                      className={`inline-flex h-10 w-10 items-center justify-center rounded-xl ring-1 ${card.badgeClass}`}
                    >
                      <IconComponent className="h-5 w-5" />
                    </span>
                    <h2 className="mt-3.5 font-display text-base font-bold text-slate-900 group-hover:text-teal-800">
                      {card.title}
                    </h2>
                    <p className="mt-1 text-xs leading-relaxed text-slate-600">
                      {card.description}
                    </p>
                  </div>
                  <span className="mt-4 inline-flex items-center gap-1 text-xs font-semibold text-teal-700">
                    {card.cta} →
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
