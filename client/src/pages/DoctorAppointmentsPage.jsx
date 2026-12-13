import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { DoctorBadgeIcon } from '../components/MedicalIllustrations';
import { NOTIFICATIONS_UPDATED_EVENT } from '../components/NotificationBell';

const PAGE_LIMIT = 10;

const STATUS_TABS = [
  { label: 'Upcoming', value: 'BOOKED' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

const STATUS_BADGE_CLASSES = {
  BOOKED: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
};

export default function DoctorAppointmentsPage() {
  const [statusFilter, setStatusFilter] = useState('BOOKED');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [appointments, setAppointments] = useState([]);
  const [pagination, setPagination] = useState({
    page: 1,
    limit: PAGE_LIMIT,
    total: 0,
    totalPages: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const [confirmCompleteId, setConfirmCompleteId] = useState(null);
  const [completingId, setCompletingId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [completedApptId, setCompletedApptId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get('/appointments/my', {
        params: {
          status: statusFilter,
          page,
          limit: PAGE_LIMIT,
        },
      })
      .then((response) => {
        if (cancelled) return;
        setAppointments(response.data?.appointments || []);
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
          apiMessage || 'Unable to load appointments. Please try again.'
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
  }, [statusFilter, page, reloadNonce]);

  function handleStatusChange(nextStatus) {
    if (nextStatus === statusFilter) return;
    setLoading(true);
    setError('');
    setActionError('');
    setCompletedApptId(null);
    setConfirmCompleteId(null);
    setPage(1);
    setStatusFilter(nextStatus);
  }

  function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage === page) return;
    setLoading(true);
    setError('');
    setConfirmCompleteId(null);
    setPage(nextPage);
  }

  function handleRetry() {
    setLoading(true);
    setError('');
    setReloadNonce((n) => n + 1);
  }

  async function handleConfirmComplete(appointmentId) {
    setActionError('');
    setCompletedApptId(null);
    setCompletingId(appointmentId);

    try {
      await apiClient.patch(`/appointments/${appointmentId}/complete`);
      setConfirmCompleteId(null);
      setCompletedApptId(appointmentId);
      window.dispatchEvent(new CustomEvent(NOTIFICATIONS_UPDATED_EVENT));
      setLoading(true);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setConfirmCompleteId(null);
      const apiMessage = err?.response?.data?.error?.message;
      setActionError(
        apiMessage || 'Unable to mark appointment as completed.'
      );
    } finally {
      setCompletingId(null);
    }
  }

  const totalPagesDisplay = Math.max(pagination.totalPages || 0, 1);

  return (
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-800 ring-1 ring-teal-200 uppercase">
            <DoctorBadgeIcon className="h-3.5 w-3.5" />
            Consultation Queue
          </span>
          <Link
            to="/doctor"
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          My Appointments
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Manage upcoming consultations and write clinical records &amp;
          prescriptions for completed visits.
        </p>

        <div
          role="tablist"
          aria-label="Filter doctor appointments by status"
          className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.value}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleStatusChange(tab.value)}
                className={`rounded-xl px-3.5 py-1.5 text-sm font-semibold transition-colors ${
                  active
                    ? 'bg-teal-700 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {completedApptId && (
          <div
            role="status"
            className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
          >
            <span className="font-medium">
              Appointment marked as completed.
            </span>
            <Link
              to={`/doctor/appointments/${completedApptId}/record`}
              className="rounded-lg bg-emerald-700 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-800"
            >
              Write Prescription
            </Link>
          </div>
        )}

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
            Loading appointments...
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

        {!loading && !error && appointments.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-600">
            No appointments found in this status.
          </div>
        )}

        {!loading && !error && appointments.length > 0 && (
          <>
            <div className="mt-6 space-y-4">
              {appointments.map((appt) => {
                const badgeClass =
                  STATUS_BADGE_CLASSES[appt.status] ||
                  'bg-slate-100 text-slate-800 ring-1 ring-slate-200';
                const isBooked = appt.status === 'BOOKED';
                const isCompleted = appt.status === 'COMPLETED';
                const isConfirming = confirmCompleteId === appt.id;
                const isCompleting = completingId === appt.id;

                return (
                  <article
                    key={appt.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/40 p-5 transition-colors hover:border-teal-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="font-display text-base font-bold text-slate-900">
                          {appt.patientName}
                        </h2>
                        <div className="mt-1.5 flex flex-wrap items-center gap-2">
                          <span className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                            {appt.date} • {appt.timeSlot} IST
                          </span>
                          <span className="font-mono text-xs text-slate-500">
                            #{appt.id}
                          </span>
                        </div>
                      </div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {appt.status}
                      </span>
                    </div>

                    {appt.reason && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700">
                        <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          Reason:{' '}
                        </span>
                        <span>{appt.reason}</span>
                      </div>
                    )}

                    {isBooked && (
                      <div className="mt-4 border-t border-slate-200 pt-3">
                        {isConfirming ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Mark as completed?
                            </span>
                            <button
                              type="button"
                              disabled={isCompleting}
                              onClick={() => handleConfirmComplete(appt.id)}
                              className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                            >
                              {isCompleting ? 'Completing...' : 'Yes, complete'}
                            </button>
                            <button
                              type="button"
                              disabled={isCompleting}
                              onClick={() => setConfirmCompleteId(null)}
                              className="rounded-xl border border-slate-300 bg-white px-3.5 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmCompleteId(appt.id);
                              setActionError('');
                            }}
                            className="rounded-xl bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-emerald-700"
                          >
                            Mark completed
                          </button>
                        )}
                      </div>
                    )}

                    {isCompleted && (
                      <div className="mt-4 border-t border-slate-200 pt-3">
                        <Link
                          to={`/doctor/appointments/${appt.id}/record`}
                          className="inline-block rounded-xl bg-teal-700 px-4 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-teal-800"
                        >
                          Write Prescription
                        </Link>
                      </div>
                    )}
                  </article>
                );
              })}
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
