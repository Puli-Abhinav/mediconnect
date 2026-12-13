import { useEffect, useState } from 'react';
import { Link, useLocation } from 'react-router-dom';
import apiClient from '../api/client';
import { CareCalendarIcon } from '../components/MedicalIllustrations';
import { canCancelAppointment } from '../utils/istDate';

const PAGE_LIMIT = 10;

const STATUS_TABS = [
  { label: 'Upcoming', value: 'BOOKED' },
  { label: 'Completed', value: 'COMPLETED' },
  { label: 'Cancelled', value: 'CANCELLED' },
  { label: 'All', value: '' },
];

const STATUS_BADGE_CLASSES = {
  BOOKED: 'bg-sky-50 text-sky-800 ring-1 ring-sky-200',
  COMPLETED: 'bg-emerald-50 text-emerald-800 ring-1 ring-emerald-200',
  CANCELLED: 'bg-rose-50 text-rose-800 ring-1 ring-rose-200',
};

export default function MyAppointmentsPage() {
  const location = useLocation();
  const bookedAppointment = location.state?.bookedAppointment || null;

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
    <main className="mx-auto w-full max-w-5xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 ring-1 ring-sky-200 uppercase">
            <CareCalendarIcon className="h-3.5 w-3.5" />
            Consultations
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/patient/doctors"
              className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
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

        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
          My Appointments
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          View your scheduled, completed, and cancelled consultations in IST.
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

        {actionSuccess && (
          <div
            role="status"
            className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm font-medium text-emerald-800"
          >
            {actionSuccess}
          </div>
        )}

        {actionError && (
          <div
            role="alert"
            className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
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
            <p className="font-medium text-slate-700">No appointments found.</p>
            <Link
              to="/patient/doctors"
              className="mt-4 inline-block rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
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
                  'bg-slate-100 text-slate-800 ring-1 ring-slate-200';
                const isBooked = appt.status === 'BOOKED';
                const cancellable =
                  isBooked && canCancelAppointment(appt.date, appt.timeSlot);
                const isConfirming = confirmCancelId === appt.id;
                const isCancelling = cancellingId === appt.id;

                return (
                  <article
                    key={appt.id}
                    className="rounded-2xl border border-slate-200 bg-slate-50/40 p-5 transition-colors hover:border-slate-300"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-base font-bold text-slate-900">
                            {appt.doctorName}
                          </h2>
                          <span className="rounded-full bg-teal-50 px-2.5 py-0.5 text-xs font-medium text-teal-800 ring-1 ring-teal-200">
                            {appt.departmentName}
                          </span>
                        </div>
                        <p className="mt-2 inline-flex items-center gap-2 rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                          <span>{appt.date}</span>
                          <span aria-hidden="true">•</span>
                          <span>{appt.timeSlot} IST</span>
                        </p>
                      </div>
                      <span
                        className={`inline-block rounded-full px-2.5 py-0.5 text-xs font-semibold ${badgeClass}`}
                      >
                        {appt.status}
                      </span>
                    </div>

                    {appt.reason && (
                      <p className="mt-3 rounded-xl bg-white px-3.5 py-2 text-sm text-slate-700 ring-1 ring-slate-200/70">
                        <span className="font-medium text-slate-500">
                          Reason:{' '}
                        </span>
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
                              className="cursor-not-allowed rounded-xl border border-slate-300 bg-slate-100 px-3 py-1.5 text-xs font-medium text-slate-400"
                            >
                              Cancel
                            </button>
                            <span className="text-xs text-slate-500">
                              Can no longer be cancelled (less than 2 hours left)
                            </span>
                          </div>
                        ) : isConfirming ? (
                          <div className="flex flex-wrap items-center gap-2">
                            <span className="text-xs font-semibold text-slate-700">
                              Cancel this appointment?
                            </span>
                            <button
                              type="button"
                              disabled={isCancelling}
                              onClick={() => handleConfirmCancel(appt.id)}
                              className="rounded-xl bg-rose-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-rose-700 disabled:opacity-60"
                            >
                              {isCancelling ? 'Cancelling...' : 'Yes, cancel'}
                            </button>
                            <button
                              type="button"
                              disabled={isCancelling}
                              onClick={() => setConfirmCancelId(null)}
                              className="rounded-xl border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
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
                            className="rounded-xl border border-rose-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-rose-700 transition-colors hover:bg-rose-50"
                          >
                            Cancel appointment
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
