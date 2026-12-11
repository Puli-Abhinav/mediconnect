import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { NOTIFICATIONS_UPDATED_EVENT } from '../components/NotificationBell';
import { useAuth } from '../hooks/useAuth';
import { getTodayIst } from '../utils/istDate';

export default function DoctorDashboard() {
  const { user } = useAuth();
  const todayIst = getTodayIst();

  const [todayAppointments, setTodayAppointments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [confirmCompleteId, setConfirmCompleteId] = useState(null);
  const [completingId, setCompletingId] = useState(null);
  const [actionError, setActionError] = useState('');
  const [completedApptId, setCompletedApptId] = useState(null);

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get('/appointments/my', {
        params: { status: 'BOOKED', page: 1, limit: 50 },
      })
      .then((response) => {
        if (cancelled) return;
        const allBooked = response.data?.appointments || [];
        const todays = allBooked
          .filter((appt) => appt.date === todayIst)
          .sort((a, b) => a.timeSlot.localeCompare(b.timeSlot));
        setTodayAppointments(todays);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        const apiMessage = err?.response?.data?.error?.message;
        setError(
          apiMessage || "Unable to load today's appointments. Please try again."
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
  }, [todayIst, reloadNonce]);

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

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
          Doctor
        </span>
        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Doctor Dashboard
        </h1>
        <p className="mt-1 text-base text-slate-700">
          Welcome, {user?.name}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <Link
            to="/doctor/appointments"
            className="group rounded-xl border border-slate-200 bg-slate-50/60 p-5 transition-colors hover:border-sky-400 hover:bg-sky-50/60"
          >
            <h2 className="text-base font-semibold text-slate-900 group-hover:text-sky-700">
              My Appointments
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              View upcoming, completed, and cancelled consultations or add clinical records.
            </p>
            <span className="mt-3 inline-block text-sm font-medium text-sky-600">
              Manage appointments →
            </span>
          </Link>

          <Link
            to="/notifications"
            className="group rounded-xl border border-slate-200 bg-slate-50/60 p-5 transition-colors hover:border-sky-400 hover:bg-sky-50/60"
          >
            <h2 className="text-base font-semibold text-slate-900 group-hover:text-sky-700">
              Notifications
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Review booking alerts and cancellation updates from patients.
            </p>
            <span className="mt-3 inline-block text-sm font-medium text-sky-600">
              View notifications →
            </span>
          </Link>
        </div>

        <section className="mt-8 border-t border-slate-200 pt-6">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h2 className="text-lg font-semibold text-slate-900">
                Today&apos;s Appointments
              </h2>
              <p className="text-xs text-slate-500">{todayIst} (IST)</p>
            </div>
            <Link
              to="/doctor/appointments"
              className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
            >
              View all →
            </Link>
          </div>

          {completedApptId && (
            <div
              role="status"
              className="mt-4 flex flex-wrap items-center justify-between gap-2 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
            >
              <span>Appointment marked as completed.</span>
              <Link
                to={`/doctor/appointments/${completedApptId}/record`}
                className="font-semibold text-emerald-800 underline hover:text-emerald-950"
              >
                Add record
              </Link>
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
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
              Loading today&apos;s appointments...
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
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

          {!loading && !error && todayAppointments.length === 0 && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
              No upcoming appointments scheduled for today.
            </div>
          )}

          {!loading && !error && todayAppointments.length > 0 && (
            <div className="mt-4 space-y-3">
              {todayAppointments.map((appt) => {
                const isConfirming = confirmCompleteId === appt.id;
                const isCompleting = completingId === appt.id;

                return (
                  <article
                    key={appt.id}
                    className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                  >
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <h3 className="text-base font-semibold text-slate-900">
                          {appt.patientName}
                        </h3>
                        <p className="text-sm text-slate-600">
                          {appt.timeSlot} IST • {appt.departmentName}
                        </p>
                      </div>
                      <span className="inline-block rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-semibold text-sky-800">
                        {appt.status}
                      </span>
                    </div>

                    {appt.reason && (
                      <p className="mt-2 text-sm text-slate-600">
                        <span className="text-slate-500">Reason: </span>
                        {appt.reason}
                      </p>
                    )}

                    <div className="mt-3 border-t border-slate-200 pt-3">
                      {isConfirming ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-medium text-slate-700">
                            Mark as completed?
                          </span>
                          <button
                            type="button"
                            disabled={isCompleting}
                            onClick={() => handleConfirmComplete(appt.id)}
                            className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700 disabled:opacity-60"
                          >
                            {isCompleting ? 'Completing...' : 'Yes, complete'}
                          </button>
                          <button
                            type="button"
                            disabled={isCompleting}
                            onClick={() => setConfirmCompleteId(null)}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60"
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
                          className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-700"
                        >
                          Mark completed
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          )}
        </section>
      </div>
    </main>
  );
}
