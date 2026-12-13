import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { useAuth } from '../hooks/useAuth';
import { formatRelativeTime } from '../utils/istDate';

const POLL_INTERVAL_MS = 60000;
export const NOTIFICATIONS_UPDATED_EVENT = 'mediconnect:notifications-updated';

export default function NotificationBell() {
  const { user } = useAuth();
  const containerRef = useRef(null);

  const [open, setOpen] = useState(false);
  const [notifications, setNotifications] = useState([]);
  const [unreadCount, setUnreadCount] = useState(0);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchNotifications = useCallback(async () => {
    if (!user) return;
    try {
      const response = await apiClient.get('/notifications', {
        params: { page: 1, limit: 10 },
      });
      setNotifications(response.data?.notifications || []);
      setUnreadCount(response.data?.unreadCount ?? 0);
      setError('');
    } catch {
      setError('Unable to load notifications.');
    } finally {
      setLoading(false);
    }
  }, [user]);

  useEffect(() => {
    if (!user) {
      return undefined;
    }

    let active = true;

    const loadIfActive = () => {
      if (!active) return;
      fetchNotifications();
    };

    loadIfActive();

    const intervalId = window.setInterval(() => {
      if (document.visibilityState === 'visible') {
        loadIfActive();
      }
    }, POLL_INTERVAL_MS);

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'visible') {
        loadIfActive();
      }
    };

    const handleSyncEvent = () => {
      loadIfActive();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSyncEvent);

    return () => {
      active = false;
      window.clearInterval(intervalId);
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener(NOTIFICATIONS_UPDATED_EVENT, handleSyncEvent);
    };
  }, [user, fetchNotifications]);

  useEffect(() => {
    if (!open) return undefined;

    function handleClickOutside(event) {
      if (
        containerRef.current &&
        !containerRef.current.contains(event.target)
      ) {
        setOpen(false);
      }
    }

    function handleKeyDown(event) {
      if (event.key === 'Escape') {
        setOpen(false);
      }
    }

    document.addEventListener('mousedown', handleClickOutside);
    document.addEventListener('keydown', handleKeyDown);

    return () => {
      document.removeEventListener('mousedown', handleClickOutside);
      document.removeEventListener('keydown', handleKeyDown);
    };
  }, [open]);

  if (!user) {
    return null;
  }

  function handleToggle() {
    const nextOpen = !open;
    setOpen(nextOpen);
    if (nextOpen) {
      setLoading(notifications.length === 0);
      fetchNotifications();
    }
  }

  async function handleNotificationClick(item) {
    if (item.isRead) {
      return;
    }

    setNotifications((prev) =>
      prev.map((n) => (n.id === item.id ? { ...n, isRead: true } : n))
    );
    setUnreadCount((prev) => Math.max(0, prev - 1));

    try {
      await apiClient.patch(`/notifications/${item.id}/read`);
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
    } catch {
      setNotifications((prev) =>
        prev.map((n) => (n.id === item.id ? { ...n, isRead: false } : n))
      );
      setUnreadCount((prev) => prev + 1);
    }
  }

  const badgeText = unreadCount > 9 ? '9+' : String(unreadCount);

  return (
    <div ref={containerRef} className="relative">
      <button
        type="button"
        onClick={handleToggle}
        aria-label="Notifications"
        aria-expanded={open}
        aria-haspopup="menu"
        className="relative inline-flex items-center justify-center rounded-lg border border-slate-200 bg-white p-2 text-slate-600 transition-colors hover:border-teal-300 hover:bg-teal-50/50 hover:text-teal-700 focus:outline-none focus:ring-2 focus:ring-teal-500"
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
          <path
            strokeLinecap="round"
            strokeLinejoin="round"
            d="M14.857 17.082a23.848 23.848 0 005.454-1.31A8.967 8.967 0 0118 9.75v-.7V9A6 6 0 006 9v.75a8.967 8.967 0 01-2.312 6.022c1.733.64 3.56 1.085 5.455 1.31m5.714 0a24.255 24.255 0 01-5.714 0m5.714 0a3 3 0 11-5.714 0"
          />
        </svg>

        {unreadCount > 0 && (
          <span
            aria-label={`${unreadCount} unread notifications`}
            className="absolute -top-1.5 -right-1.5 inline-flex min-w-[1.25rem] items-center justify-center rounded-full bg-rose-600 px-1.5 py-0.5 text-[10px] font-bold leading-none text-white ring-2 ring-white"
          >
            {badgeText}
          </span>
        )}
      </button>

      {open && (
        <div
          role="menu"
          aria-label="Recent notifications"
          className="absolute right-0 z-50 mt-2 w-72 max-w-[calc(100vw-2rem)] overflow-hidden rounded-2xl border border-slate-200 bg-white shadow-xl sm:w-80"
        >
          <div className="flex items-center justify-between border-b border-slate-200 bg-slate-50/70 px-4 py-3">
            <span className="font-display text-sm font-semibold text-slate-900">
              Clinical Alerts
            </span>
            {unreadCount > 0 && (
              <span className="rounded-full bg-teal-100 px-2 py-0.5 text-[11px] font-semibold text-teal-800">
                {unreadCount} unread
              </span>
            )}
          </div>

          <div className="max-h-80 divide-y divide-slate-100 overflow-y-auto">
            {loading && (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                Loading notifications...
              </p>
            )}

            {!loading && error && (
              <p className="px-4 py-4 text-center text-xs text-rose-600">
                {error}
              </p>
            )}

            {!loading && !error && notifications.length === 0 && (
              <p className="px-4 py-6 text-center text-xs text-slate-500">
                No notifications yet
              </p>
            )}

            {!loading &&
              !error &&
              notifications.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  role="menuitem"
                  onClick={() => handleNotificationClick(item)}
                  className={`flex w-full items-start gap-2.5 px-4 py-3 text-left transition-colors hover:bg-slate-50 ${
                    item.isRead ? 'bg-white' : 'bg-teal-50/60'
                  }`}
                >
                  <span
                    className={`mt-1.5 h-2 w-2 shrink-0 rounded-full ${
                      item.isRead ? 'bg-transparent' : 'bg-teal-600'
                    }`}
                    aria-hidden="true"
                  />
                  <div className="min-w-0 flex-1">
                    <p
                      className={`text-xs leading-snug break-words ${
                        item.isRead
                          ? 'text-slate-600'
                          : 'font-medium text-slate-900'
                      }`}
                    >
                      {item.message}
                    </p>
                    <p className="mt-1 font-mono text-[11px] text-slate-400">
                      {formatRelativeTime(item.createdAt)}
                    </p>
                  </div>
                </button>
              ))}
          </div>

          <div className="border-t border-slate-200 bg-slate-50/70 px-4 py-2.5 text-center">
            <Link
              to="/notifications"
              onClick={() => setOpen(false)}
              className="text-xs font-semibold text-teal-700 hover:text-teal-800 hover:underline"
            >
              View all notifications →
            </Link>
          </div>
        </div>
      )}
    </div>
  );
}
