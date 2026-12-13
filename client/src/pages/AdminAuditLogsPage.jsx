import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { MedicalCrossShield } from '../components/MedicalIllustrations';
import { formatIstTimestamp } from '../utils/istDate';

const PAGE_LIMIT = 10;
const AUTO_REFRESH_MS = 30000;

const OUTCOME_FILTERS = [
  { label: 'All', value: 'ALL' },
  { label: 'SUCCESS', value: 'SUCCESS' },
  { label: 'DENIED', value: 'DENIED' },
];

const ACTION_FILTERS = [
  { label: 'All actions', value: 'ALL' },
  { label: 'Appointment Booked', value: 'APPOINTMENT_BOOKED' },
  { label: 'Appointment Completed', value: 'APPOINTMENT_COMPLETED' },
  { label: 'Appointment Cancelled', value: 'APPOINTMENT_CANCELLED' },
  { label: 'Record Created', value: 'RECORD_CREATED' },
  { label: 'Record Viewed', value: 'RECORD_VIEWED' },
  { label: 'Department Created', value: 'DEPARTMENT_CREATED' },
  { label: 'Department Updated', value: 'DEPARTMENT_UPDATED' },
  { label: 'Doctor Created', value: 'DOCTOR_CREATED' },
  { label: 'Access Denied', value: 'ACCESS_DENIED' },
];

const OUTCOME_BADGE_CLASSES = {
  SUCCESS: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  DENIED: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
};

function formatResource(resourceType, resourceId) {
  if (!resourceType && !resourceId) {
    return '—';
  }
  if (resourceType && resourceId) {
    return `${resourceType} #${resourceId}`;
  }
  return resourceType || `#${resourceId}`;
}

export default function AdminAuditLogsPage() {
  const [outcomeFilter, setOutcomeFilter] = useState('ALL');
  const [actionFilter, setActionFilter] = useState('ALL');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [auditLogs, setAuditLogs] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [lastUpdatedAt, setLastUpdatedAt] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    const params = {
      page,
      limit: PAGE_LIMIT,
    };
    if (outcomeFilter !== 'ALL') {
      params.outcome = outcomeFilter;
    }
    if (actionFilter !== 'ALL') {
      params.action = actionFilter;
    }

    apiClient
      .get('/admin/audit-logs', { params })
      .then((response) => {
        if (cancelled) return;
        setAuditLogs(response.data?.auditLogs || []);
        setPagination(
          response.data?.pagination || {
            page,
            limit: PAGE_LIMIT,
            total: 0,
            totalPages: 0,
          }
        );
        setLastUpdatedAt(new Date().toISOString());
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        const apiMessage = err?.response?.data?.error?.message;
        setError(
          apiMessage || 'Unable to load audit logs. Please try again.'
        );
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
          setRefreshing(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [outcomeFilter, actionFilter, page, reloadNonce]);

  useEffect(() => {
    const triggerBackgroundRefresh = () => {
      if (document.visibilityState === 'visible') {
        setReloadNonce((n) => n + 1);
      }
    };

    const intervalId = window.setInterval(
      triggerBackgroundRefresh,
      AUTO_REFRESH_MS
    );

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        setReloadNonce((n) => n + 1);
      }
    };

    const handleFocus = () => {
      setReloadNonce((n) => n + 1);
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('focus', handleFocus);

    return () => {
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('focus', handleFocus);
    };
  }, []);

  function handleOutcomeChange(nextOutcome) {
    if (nextOutcome === outcomeFilter) return;
    setLoading(true);
    setError('');
    setPage(1);
    setOutcomeFilter(nextOutcome);
  }

  function handleActionChange(event) {
    const nextAction = event.target.value;
    if (nextAction === actionFilter) return;
    setLoading(true);
    setError('');
    setPage(1);
    setActionFilter(nextAction);
  }

  function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage === page) return;
    setLoading(true);
    setError('');
    setPage(nextPage);
  }

  function handleManualRefresh() {
    setRefreshing(true);
    setError('');
    setReloadNonce((n) => n + 1);
  }

  function handleRetry() {
    setLoading(true);
    setError('');
    setReloadNonce((n) => n + 1);
  }

  const totalPagesDisplay = Math.max(pagination.totalPages || 0, 1);

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-800 ring-1 ring-indigo-200 uppercase">
            <MedicalCrossShield className="h-3.5 w-3.5" />
            Security Compliance
          </span>
          <Link
            to="/admin"
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <div className="mt-3 flex flex-col gap-4 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
              Audit Logs
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Immutable security and clinical access trail ordered newest first
              (IST).
              {lastUpdatedAt && (
                <span className="ml-2 font-mono text-xs text-slate-400">
                  Updated {formatIstTimestamp(lastUpdatedAt)}
                </span>
              )}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div
              role="group"
              aria-label="Filter by outcome"
              className="flex flex-wrap items-center gap-1.5"
            >
              {OUTCOME_FILTERS.map((option) => {
                const active = outcomeFilter === option.value;
                return (
                  <button
                    key={option.value}
                    type="button"
                    onClick={() => handleOutcomeChange(option.value)}
                    className={`rounded-xl px-3.5 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                      active
                        ? 'bg-teal-700 text-white'
                        : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                    }`}
                  >
                    {option.label}
                  </button>
                );
              })}
            </div>

            <select
              aria-label="Filter by action"
              value={actionFilter}
              onChange={handleActionChange}
              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 sm:text-sm"
            >
              {ACTION_FILTERS.map((option) => (
                <option key={option.value} value={option.value}>
                  {option.label}
                </option>
              ))}
            </select>

            <button
              type="button"
              onClick={handleManualRefresh}
              disabled={loading || refreshing}
              className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-slate-700 transition-colors hover:border-teal-400 hover:bg-teal-50/50 hover:text-teal-800 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
            >
              {refreshing ? 'Refreshing...' : 'Refresh'}
            </button>
          </div>
        </div>

        {loading && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
            Loading audit logs...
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

        {!loading && !error && auditLogs.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-600">
            No audit log entries match the selected filter.
          </div>
        )}

        {!loading && !error && auditLogs.length > 0 && (
          <>
            {/* Mobile card list (375px friendly) */}
            <ul className="mt-6 space-y-3 md:hidden">
              {auditLogs.map((log) => {
                const badgeClass =
                  OUTCOME_BADGE_CLASSES[log.outcome] ||
                  'bg-slate-100 text-slate-800 ring-1 ring-slate-200';
                return (
                  <li
                    key={log.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/50 p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-mono text-xs font-semibold text-slate-900 break-all">
                        {log.action}
                      </span>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {log.outcome}
                      </span>
                    </div>

                    <dl className="mt-3 space-y-1.5 text-xs text-slate-600">
                      <div className="flex justify-between gap-2">
                        <dt className="font-medium text-slate-500">Time (IST)</dt>
                        <dd className="text-right font-mono text-slate-800">
                          {formatIstTimestamp(log.createdAt)}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="font-medium text-slate-500">Actor</dt>
                        <dd className="text-right text-slate-800">
                          {log.user ? (
                            <span>
                              {log.user.name}{' '}
                              <span className="text-slate-500">
                                ({log.user.role})
                              </span>
                            </span>
                          ) : (
                            'System'
                          )}
                        </dd>
                      </div>
                      <div className="flex justify-between gap-2">
                        <dt className="font-medium text-slate-500">Resource</dt>
                        <dd className="text-right font-mono text-slate-800">
                          {formatResource(log.resourceType, log.resourceId)}
                        </dd>
                      </div>
                    </dl>
                  </li>
                );
              })}
            </ul>

            {/* Desktop table */}
            <div className="mt-6 hidden overflow-x-auto rounded-2xl border border-slate-200 md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3.5">
                      Timestamp (IST)
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Actor
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Action
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Resource
                    </th>
                    <th scope="col" className="px-4 py-3.5">
                      Outcome
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {auditLogs.map((log) => {
                    const badgeClass =
                      OUTCOME_BADGE_CLASSES[log.outcome] ||
                      'bg-slate-100 text-slate-800 ring-1 ring-slate-200';
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-slate-700">
                          {formatIstTimestamp(log.createdAt)}
                        </td>
                        <td className="px-4 py-3 text-slate-900">
                          {log.user ? (
                            <div className="flex flex-wrap items-center gap-1.5">
                              <span className="font-medium">{log.user.name}</span>
                              <span className="rounded bg-slate-100 px-1.5 py-0.5 text-[11px] font-semibold text-slate-600 uppercase">
                                {log.user.role}
                              </span>
                            </div>
                          ) : (
                            <span className="font-medium text-slate-600">
                              System
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs font-semibold whitespace-nowrap text-slate-800">
                          {log.action}
                        </td>
                        <td className="px-4 py-3 font-mono text-xs whitespace-nowrap text-slate-700">
                          {formatResource(log.resourceType, log.resourceId)}
                        </td>
                        <td className="px-4 py-3 whitespace-nowrap">
                          <span
                            className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                          >
                            {log.outcome}
                          </span>
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-sm text-slate-600">
                Page {pagination.page} of {totalPagesDisplay}
                {pagination.total > 0 && (
                  <span className="ml-2 font-mono text-xs text-slate-400">
                    ({pagination.total} total)
                  </span>
                )}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page >= pagination.totalPages}
                  className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Next
                </button>
              </div>
            </div>
          </>
        )}
      </div>
    </main>
  );
}
