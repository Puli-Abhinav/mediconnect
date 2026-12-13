import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import {
  CareCalendarIcon,
  DoctorBadgeIcon,
  EcgPulseLine,
} from '../components/MedicalIllustrations';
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
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:py-8">
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="print:hidden pointer-events-none absolute right-0 bottom-0 w-72 text-teal-600/10 sm:w-96">
            <EcgPulseLine className="h-16 w-full" />
          </div>

          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-800 ring-1 ring-teal-200 uppercase">
                <DoctorBadgeIcon className="h-3.5 w-3.5" />
                Physician Workstation
              </span>
              <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                {user?.name}
              </h1>
              <p className="mt-1 text-sm text-slate-600">
                Clinical Schedule • IST — manage today&apos;s patient queue and
                issue post-visit prescriptions.
              </p>
            </div>

            <div className="flex items-center gap-4 rounded-2xl border border-teal-200 bg-teal-50/60 px-5 py-3.5">
              <div>
                <p className="text-[11px] font-semibold tracking-wide text-teal-800 uppercase">
                  Today&apos;s Queue
                </p>
                <p className="mt-0.5 font-mono text-xs text-teal-700">
                  {todayIst} IST
                </p>
              </div>
              <span className="font-display text-3xl font-bold text-teal-900 tabular-nums">
                {loading ? '—' : todayAppointments.length}
              </span>
            </div>
          </div>

          <div className="relative z-10 mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
            <Link
              to="/doctor/appointments"
              className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition-all hover:border-teal-300 hover:bg-teal-50/40"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-100 text-teal-800">
                <CareCalendarIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 group-hover:text-teal-800">
                  All Consultations
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  View upcoming, completed, and cancelled visits or write
                  clinical records.
                </p>
                <span className="mt-2 inline-block text-xs font-semibold text-teal-700">
                  Manage appointments →
                </span>
              </div>
            </Link>

            <Link
              to="/notifications"
              className="group flex items-start gap-4 rounded-2xl border border-slate-200 bg-slate-50/70 p-4 transition-all hover:border-sky-300 hover:bg-sky-50/40"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-sky-100 text-sky-800">
                <DoctorBadgeIcon className="h-5 w-5" />
              </span>
              <div>
                <h2 className="font-display text-base font-bold text-slate-900 group-hover:text-sky-800">
                  Clinical Alerts
                </h2>
                <p className="mt-0.5 text-xs leading-relaxed text-slate-600">
                  Review new booking alerts and patient cancellation updates.
                </p>
                <span className="mt-2 inline-block text-xs font-semibold text-sky-700">
                  View notifications →
                </span>
              </div>
            </Link>
          </div>
        </section>

        <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 pb-4">
            <div>
              <h2 className="font-display text-lg font-bold text-slate-900">
                Today&apos;s Patient Queue
              </h2>
              <p className="font-mono text-xs text-slate-500">
                {todayIst} • Asia/Kolkata
              </p>
            </div>
            <Link
              to="/doctor/appointments"
              className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
            >
              View full schedule →
            </Link>
          </div>

          {completedApptId && (
            <div
              role="status"
              className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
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
            <div className="mt-5 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
              Loading today&apos;s patient queue...
            </div>
          )}

          {!loading && error && (
            <div
              role="alert"
              className="mt-5 rounded-xl border border-rose-200 bg-rose-50 p-4 text-sm text-rose-800"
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

          {!loading && !error && todayAppointments.length === 0 && (
            <div className="mt-5 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-600">
              No upcoming appointments scheduled for today.
            </div>
          )}

          {!loading && !error && todayAppointments.length > 0 && (
            <div className="mt-5 space-y-4">
              {todayAppointments.map((appt) => {
                const isConfirming = confirmCompleteId === appt.id;
                const isCompleting = completingId === appt.id;

                return (
                  <article
                    key={appt.id}
                    className="relative rounded-2xl border border-slate-200 bg-slate-50/50 p-5 pl-6 transition-colors hover:border-teal-300"
                  >
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-4 left-2 w-1 rounded-full bg-teal-600"
                    />
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <div>
                        <div className="flex flex-wrap items-center gap-2.5">
                          <span className="rounded-lg bg-teal-50 px-2.5 py-1 font-mono text-xs font-semibold text-teal-800 ring-1 ring-teal-200">
                            {appt.timeSlot} IST
                          </span>
                          <h3 className="font-display text-base font-bold text-slate-900">
                            {appt.patientName}
                          </h3>
                        </div>
                        <p className="mt-1.5 text-xs font-medium text-slate-500">
                          {appt.departmentName} • Appointment #{appt.id}
                        </p>
                      </div>
                      <span className="inline-block rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
                        {appt.status}
                      </span>
                    </div>

                    {appt.reason && (
                      <div className="mt-3 rounded-xl border border-slate-200 bg-white px-3.5 py-2.5 text-sm text-slate-700">
                        <span className="text-xs font-semibold tracking-wide text-slate-500 uppercase">
                          Visit Reason:{' '}
                        </span>
                        <span>{appt.reason}</span>
                      </div>
                    )}

                    <div className="mt-4 border-t border-slate-200 pt-3">
                      {isConfirming ? (
                        <div className="flex flex-wrap items-center gap-2">
                          <span className="text-xs font-semibold text-slate-700">
                            Mark consultation as completed?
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
