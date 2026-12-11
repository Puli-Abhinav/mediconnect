import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import apiClient from '../api/client';
import { canCancelAppointment } from '../utils/istDate';

const PAGE_LIMIT = 10;

const STATUS_TABS = [
  { label: 'All', value: '' },
  { label: 'Booked', value: 'BOOKED' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Cancelled', value: 'CANCELLED' },
];

const STATUS_BADGE_CLASSES = {
  BOOKED: 'bg-sky-100 text-sky-800',
  COMPLETED: 'bg-emerald-100 text-emerald-800',
  CANCELLED: 'bg-rose-100 text-rose-800',
};

export default function MyAppointmentsPage() {
  const location = useLocation();
  const bookedAppointment = location.state?.bookedAppointment || null;

  const [statusFilter, setStatusFilter] = useState('');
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

  const [confirmCancelId, setConfirmCancelId] = useState(null);
  const [cancellingId, setCancellingId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [actionSuccess, setActionSuccess] = useState(() =>
    bookedAppointment
      ? `Appointment booked with ${bookedAppointment.doctorName} on ${bookedAppointment.date} at ${bookedAppointment.timeSlot} IST.`
      : ''
  );

  useEffect(() => {
    let cancelled = false;

    const params = {
      page,
      limit: PAGE_LIMIT,
    };
    if (statusFilter) {
      params.status = statusFilter;
    }

    apiClient
      .get('/appointments/my', { params })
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
        setError(apiMessage || 'Unable to load appointments. Please try again.');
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
    setConfirmCancelId(null);
    setPage(1);
    setStatusFilter(nextStatus);
  }

  function handlePageChange(nextPage) {
    if (nextPage < 1 || nextPage === page) return;
    setLoading(true);
    setError('');
    setConfirmCancelId(null);
    setPage(nextPage);
  }

  function handleRetry() {
    setLoading(true);
    setError('');
    setReloadNonce((n) => n + 1);
  }

  async function handleConfirmCancel(appointmentId) {
    setActionError('');
    setActionSuccess('');
    setCancellingId(appointmentId);

    try {
      await apiClient.patch(`/appointments/${appointmentId}/cancel`);
      setConfirmCancelId(null);
      setActionSuccess('Appointment cancelled.');
      setLoading(true);
      setReloadNonce((n) => n + 1);
    } catch (err) {
      setConfirmCancelId(null);
      const apiMessage = err?.response?.data?.error?.message;
      setActionError(
        apiMessage || 'Unable to cancel appointment. Please try again.'
      );
    } finally {
      setCancellingId(null);
    }
  }

  const totalPagesDisplay = Math.max(pagination.totalPages || 0, 1);

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
            Patient
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/patient/doctors"
              className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
            >
              Find a Doctor
            </Link>
            <Link
              to="/patient"
              className="text-sm font-medium text-slate-600 hover:text-slate-900 hover:underline"
            >
              Back to dashboard
            </Link>
          </div>
        </div>

        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          My Appointments
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          View your scheduled, completed, and cancelled consultations.
        </p>

        <div
          role="tablist"
          aria-label="Filter appointments by status"
          className="mt-6 flex flex-wrap gap-2 border-b border-slate-200 pb-3"
        >
          {STATUS_TABS.map((tab) => {
            const active = statusFilter === tab.value;
            return (
              <button
                key={tab.label}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => handleStatusChange(tab.value)}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-medium transition-colors ${
                  active
                    ? 'bg-sky-600 text-white'
                    : 'bg-slate-100 text-slate-700 hover:bg-slate-200'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {actionSuccess && (
          <div
            role="status"
            className="mt-4 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {actionSuccess}
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mt-4 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {actionError}
          </div>
        )}

        {loading && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            Loading appointments...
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

        {!loading && !error && appointments.length === 0 && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            <p>No appointments found.</p>
            <Link
              to="/patient/doctors"
              className="mt-3 inline-block rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
            >
              Book an Appointment
            </Link>
          </div>
        )}

        {!loading && !error && appointments.length > 0 && (
          <>
            <div className="mt-6 space-y-4">
              {appointments.map((appt) => {
                const badgeClass =
                  STATUS_BADGE_CLASSES[appt.status] ||
                  'bg-slate-100 text-slate-800';
                const isBooked = appt.status === 'BOOKED';
                const cancellable =
                  isBooked && canCancelAppointment(appt.date, appt.timeSlot);
                const isConfirming = confirmCancelId === appt.id;
                const isCancelling = cancellingId === appt.id;

                return (
                  <article
                    key={appt.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h2 className="text-base font-semibold text-slate-900">
                          {appt.doctorName}
                        </h2>
                        <p className="text-sm text-slate-600">
                          {appt.departmentName}
                        </p>
                      </div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {appt.status}
                      </span>
                    </div>

                    <div className="mt-3 flex flex-wrap gap-x-6 gap-y-1 text-sm text-slate-700">
                      <p>
                        <span className="text-slate-500">Date: </span>
                        <span className="font-medium">{appt.date}</span>
                      </p>
                      <p>
                        <span className="text-slate-500">Time: </span>
                        <span className="font-medium">{appt.timeSlot} IST</span>
                      </p>
                    </div>

                    {appt.reason && (
                      <p className="mt-2 text-sm text-slate-600">
                        <span className="text-slate-500">Reason: </span>
                        {appt.reason}
                      </p>
                    )}

                    {isBooked && (
                      <div className="mt-4 border-t border-slate-200 pt-3">
                        {!cancellable ? (
                          <div className="flex flex-wrap items-center gap-3">
                            <button
                              type="button"
                              disabled
                              className="rounded-lg border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400 cursor-not-allowed"
                            >
                              Cancel
                            </button>
                            <span className="text-xs text-slate-500">
                              Can no longer be cancelled (less than 2 hours left)
                            </span>
                          </div>
                        ) : isConfirming ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-medium text-slate-700">
                              Cancel this appointment?
                            </span>
                            <button
                              type="button"
                              disabled={isCancelling}
                              onClick={() => handleConfirmCancel(appt.id)}
                              className="rounded-lg bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-700 disabled:opacity-60"
                            >
                              {isCancelling ? 'Cancelling...' : 'Yes, cancel'}
                            </button>
                            <button
                              type="button"
                              disabled={isCancelling}
                              onClick={() => setConfirmCancelId(null)}
                              className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
                            >
                              Keep
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            onClick={() => {
                              setConfirmCancelId(appt.id);
                              setActionError('');
                            }}
                            className="rounded-lg border border-red-300 bg-white px-3 py-1.5 text-xs font-semibold text-red-700 hover:bg-red-50"
                          >
                            Cancel
                          </button>
                        )}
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
