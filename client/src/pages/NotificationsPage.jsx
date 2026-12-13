import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { NOTIFICATIONS_UPDATED_EVENT } from '../components/NotificationBell';
import { useAuth } from '../hooks/useAuth';
import { formatIstTimestamp, formatRelativeTime } from '../utils/istDate';
import { getDashboardPath } from '../utils/roleRedirect';

const PAGE_LIMIT = 10;

export default function NotificationsPage() {
  const { user } = useAuth();
  const dashboardPath = getDashboardPath(user?.role) || '/';

  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionError, setActionError] = useState('');
  const [markingAll, setMarkingAll] = useState(false);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get('/notifications', { params: { page, limit: PAGE_LIMIT } })
      .then((response) => {
        if (cancelled) return;
        setNotifications(response.data?.notifications || []);
        setUnreadCount(response.data?.unreadCount ?? 0);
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
          apiMessage || 'Unable to load notifications. Please try again.'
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
  }, [page, reloadNonce]);

  function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage === page) return;
    setLoading(true);
    setError('');
    setActionError('');
    setPage(nextPage);
  }

  function handleRetry() {
    setLoading(true);
    setError('');
    setActionError('');
    setReloadNonce((n) => n + 1);
  }

  async function handleMarkRead(item) {
    if (item.isRead || markingAll) return;

    setActionError('');
    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await apiClient.patch(`/notifications/${item.id}/read`);
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    } catch (err) {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: false } : n))
      );
      setUnreadCount((prev) => prev + 1);
      const apiMessage = err?.response?.data?.error?.message;
      setActionError(apiMessage || 'Unable to mark notification as read.');
    }
  }

  async function handleMarkAllOnPageAsRead() {
    const unreadItems = notifications.filter((n) => !n.isRead);
    if (unreadItems.length === 0 || markingAll) return;

    setActionError('');
    setMarkingAll(true);

    try {
      await Promise.all(
        unreadItems.map((item) =>
          apiClient.patch(`/notifications/${item.id}/read`)
        )
      );
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
      setLoading(true);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      const apiMessage = err?.response?.data?.error?.message;
      setActionError(
        apiMessage || 'Unable to mark all notifications as read.'
      );
    } finally {
      setMarkingAll(false);
    }
  }

  const unreadOnPageCount = notifications.filter((n) => !n.isRead).length;
  const totalPagesDisplay = Math.max(pagination.totalPages || 0, 1);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <span className="inline-block rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-800 ring-1 ring-teal-200 uppercase">
              Clinical Activity Feed
            </span>
            {unreadCount > 0 && (
              <span className="inline-block rounded-full bg-rose-50 px-2.5 py-0.5 text-xs font-semibold text-rose-800 ring-1 ring-rose-200">
                {unreadCount} unread
              </span>
            )}
          </div>
          <Link
            to={dashboardPath}
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <div className="mt-3 flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900">
              All Notifications
            </h1>
            <p className="mt-1 text-sm text-slate-600">
              Click any unread notification to mark it as read.
            </p>
          </div>

          <button
            type="button"
            onClick={handleMarkAllOnPageAsRead}
            disabled={unreadOnPageCount === 0 || markingAll || loading}
            className="rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-xs font-semibold text-slate-700 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-50 sm:text-sm"
          >
            {markingAll ? 'Marking...' : 'Mark all on this page as read'}
          </button>
        </div>

        {actionError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {actionError}
          </div>
        )}

        {loading && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
            Loading notifications...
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

        {!loading && !error && notifications.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-600">
            No notifications yet.
          </div>
        )}

        {!loading && !error && notifications.length > 0 && (
          <>
            <div className="mt-6 divide-y divide-slate-200 overflow-hidden rounded-2xl border border-slate-200">
              {notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => handleMarkRead(item)}
                  className={`flex w-full items-start gap-3 p-4 text-left transition-colors ${
                    item.isRead
                      ? 'bg-white hover:bg-slate-50/70'
                      : 'bg-teal-50/50 hover:bg-teal-50/80'
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full ${
                      item.isRead ? 'bg-slate-200' : 'bg-teal-600'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                        {item.type.replace(/_/g, ' ')}
                      </span>
                      <span
                        title={formatIstTimestamp(item.createdAt)}
                        className="font-mono text-xs text-slate-500"
                      >
                        {formatIstTimestamp(item.createdAt) ||
                          formatRelativeTime(item.createdAt)}
                      </span>
                    </div>
                    <p
                      className={`mt-1 text-sm break-words ${
                        item.isRead
                          ? 'text-slate-600'
                          : 'font-semibold text-slate-900'
                      }`}
                    >
                      {item.message}
                    </p>
                  </div>
                </button>
              ))}
            </div>

            <div className="mt-6 flex flex-wrap items-center justify-between gap-3 border-t border-slate-200 pt-4">
              <p className="text-sm text-slate-600">
                Page {pagination.page} of {totalPagesDisplay}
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
