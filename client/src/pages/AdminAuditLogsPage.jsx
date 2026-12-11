import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { formatIstTimestamp } from '../utils/istDate';

const PAGE_LIMIT = 10;

const OUTCOME_FILTERS = [
  { label: 'All', value: 'ALL' },
  { label: 'SUCCESS', value: 'SUCCESS' },
  { label: 'DENIED', value: 'DENIED' },
];

const OUTCOME_BADGE_CLASSES = {
  SUCCESS: 'bg-emerald-100 text-emerald-800',
  DENIED: 'bg-rose-100 text-rose-800',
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
        }
      });

    return () => {
      cancelled = true;
    };
  }, [outcomeFilter, page, reloadNonce]);

  function handleOutcomeChange(nextOutcome) {
    if (nextOutcome === outcomeFilter) return;
    setLoading(true);
    setError('');
    setPage(1);
    setOutcomeFilter(nextOutcome);
  }

  function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage === page) return;
    setLoading(true);
    setError('');
    setPage(nextPage);
  }

  function handleRetry() {
    setLoading(true);
    setError('');
    setReloadNonce((n) => n + 1);
  }

  const totalPagesDisplay = Math.max(pagination.totalPages || 0, 1);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
            Admin
          </span>
          <Link
            to="/admin"
            className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <div className="mt-3 flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-slate-900">Audit Logs</h1>
            <p className="mt-1 text-sm text-slate-600">
              Immutable security and clinical access trail ordered newest first (IST).
            </p>
          </div>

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
                  className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors sm:text-sm ${
                    active
                      ? 'bg-sky-600 text-white'
                      : 'border border-slate-300 bg-white text-slate-700 hover:bg-slate-50'
                  }`}
                >
                  {option.label}
                </button>
              );
            })}
          </div>
        </div>

        {loading && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            Loading audit logs...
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

        {!loading && !error && auditLogs.length === 0 && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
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
                  'bg-slate-100 text-slate-800';
                return (
                  <li
                    key={log.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4 text-sm"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 break-all">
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
                        <dd className="text-right text-slate-800">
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
            <div className="mt-6 hidden overflow-x-auto rounded-xl border border-slate-200 md:block">
              <table className="min-w-full divide-y divide-slate-200 text-left text-sm">
                <thead className="bg-slate-50 text-xs font-semibold tracking-wide text-slate-600 uppercase">
                  <tr>
                    <th scope="col" className="px-4 py-3">
                      Timestamp (IST)
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Actor
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Action
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Resource
                    </th>
                    <th scope="col" className="px-4 py-3">
                      Outcome
                    </th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 bg-white">
                  {auditLogs.map((log) => {
                    const badgeClass =
                      OUTCOME_BADGE_CLASSES[log.outcome] ||
                      'bg-slate-100 text-slate-800';
                    return (
                      <tr key={log.id} className="hover:bg-slate-50/70">
                        <td className="whitespace-nowrap px-4 py-3 text-xs text-slate-700">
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
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs font-medium text-slate-800">
                          {log.action}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3 font-mono text-xs text-slate-700">
                          {formatResource(log.resourceType, log.resourceId)}
                        </td>
                        <td className="whitespace-nowrap px-4 py-3">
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
                  <span className="ml-2 text-xs text-slate-400">
                    ({pagination.total} total)
                  </span>
                )}
              </p>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => handlePageChange(page - 1)}
                  disabled={page <= 1}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
                >
                  Previous
                </button>
                <button
                  type="button"
                  onClick={() => handlePageChange(page + 1)}
                  disabled={page >= pagination.totalPages}
                  className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-sm font-medium text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50"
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
