import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import apiClient from '../api/client';
import { useAuth } from '../hooks/useAuth';

export default function RecordDetailPage() {
  const { id } = useParams();
  const { user } = useAuth();

  const [record, setRecord] = useState(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get(`/records/${id}`)
      .then((response) => {
        if (cancelled) return;
        setRecord(response.data?.record || null);
        setError('');
      })
      .catch((err) => {
        if (cancelled) return;
        const status = err?.response?.status;
        if (status === 403) {
          setError('You are not allowed to view this record');
        } else if (status === 404) {
          setError('Record not found');
        } else {
          const apiMessage = err?.response?.data?.error?.message;
          setError(apiMessage || 'Unable to load medical record.');
        }
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [id]);

  const backPath = user?.role === 'DOCTOR' ? '/doctor' : '/patient/records';
  const backLabel =
    user?.role === 'DOCTOR' ? 'Back to dashboard' : 'Back to my records';

  return (
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-8 print:max-w-none print:p-0">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-3 print:hidden">
        <Link
          to={backPath}
          className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
        >
          {backLabel}
        </Link>
        {!loading && !error && record && (
          <button
            type="button"
            onClick={() => window.print()}
            className="rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2"
          >
            Print
          </button>
        )}
      </div>

      {loading && (
        <div className="rounded-xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600 shadow-sm">
          Loading prescription...
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="rounded-xl border border-red-200 bg-red-50 p-6 text-sm text-red-700 shadow-sm print:hidden"
        >
          <p className="font-medium">{error}</p>
          <Link
            to={backPath}
            className="mt-4 inline-block rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
          >
            {backLabel}
          </Link>
        </div>
      )}

      {!loading && !error && record && (
        <article className="rounded-xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-10 print:rounded-none print:border-0 print:p-0 print:text-black print:shadow-none">
          <header className="border-b border-slate-300 pb-4 print:border-black">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h1 className="text-2xl font-bold tracking-tight text-slate-900 print:text-black">
                MediConnect Hospital
              </h1>
              <span className="text-xs font-medium text-slate-600 print:text-black">
                Demo – synthetic data only
              </span>
            </div>
            <p className="mt-1 text-xs text-slate-500 print:text-black">
              Official Consultation Record &amp; Prescription • Record #{record.id}
            </p>
          </header>

          <section className="mt-6 grid grid-cols-1 gap-4 rounded-lg border border-slate-200 bg-slate-50/70 p-4 text-sm sm:grid-cols-2 print:rounded-none print:border-slate-400 print:bg-white">
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase print:text-black">
                Patient
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 print:text-black">
                {record.patientName}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase print:text-black">
                Consultation Date &amp; Time
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 print:text-black">
                {record.date} • {record.timeSlot} IST
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase print:text-black">
                Attending Doctor
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 print:text-black">
                {record.doctorName}
              </p>
            </div>
            <div>
              <p className="text-xs font-medium text-slate-500 uppercase print:text-black">
                Department
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 print:text-black">
                {record.departmentName}
              </p>
            </div>
          </section>

          <section className="mt-6">
            <h2 className="text-sm font-bold tracking-wide text-slate-800 uppercase print:text-black">
              Clinical Notes
            </h2>
            <div className="mt-2 rounded-lg border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-800 whitespace-pre-wrap print:rounded-none print:border-slate-400 print:text-black">
              {record.notes}
            </div>
          </section>

          <section className="mt-6">
            <h2 className="text-sm font-bold tracking-wide text-slate-800 uppercase print:text-black">
              Prescription
            </h2>
            <div className="mt-2 rounded-lg border border-slate-200 bg-white p-4 text-sm leading-relaxed text-slate-900 whitespace-pre-wrap print:rounded-none print:border-slate-400 print:text-black">
              {record.prescription}
            </div>
          </section>

          <footer className="mt-8 border-t border-slate-200 pt-4 text-xs text-slate-500 print:border-slate-400 print:text-black">
            <p>
              Appointment ID: #{record.appointmentId} • MediConnect Hospital
              (Demo – synthetic data only)
            </p>
          </footer>
        </article>
      )}
    </main>
  );
}
