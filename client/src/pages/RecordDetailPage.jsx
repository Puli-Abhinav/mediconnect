import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import apiClient from '../api/client';
import {
  BrandPulseMark,
  RxEmblemIcon,
} from '../components/MedicalIllustrations';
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
          className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
        >
          ← {backLabel}
        </Link>
        {!loading && !error && record && (
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-2 rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2"
          >
            Print Prescription
          </button>
        )}
      </div>

      {loading && (
        <div className="rounded-2xl border border-slate-200 bg-white px-6 py-10 text-center text-sm text-slate-600 shadow-sm">
          Loading prescription...
        </div>
      )}

      {!loading && error && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 shadow-sm print:hidden"
        >
          <p className="font-semibold">{error}</p>
          <Link
            to={backPath}
            className="mt-4 inline-block rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            {backLabel}
          </Link>
        </div>
      )}

      {!loading && !error && record && (
        <article className="rounded-2xl border border-slate-200 bg-white p-6 text-slate-900 shadow-sm sm:p-10 print:rounded-none print:border-0 print:p-0 print:text-black print:shadow-none">
          <header className="border-b-2 border-teal-700 pb-5 print:border-black">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div className="flex items-center gap-3">
                <span className="text-teal-700 print:text-black">
                  <BrandPulseMark className="h-10 w-10" />
                </span>
                <div>
                  <h1 className="font-display text-2xl font-bold tracking-tight text-slate-900 print:text-black">
                    MediConnect Hospital
                  </h1>
                  <p className="text-xs font-medium text-slate-500 print:text-black">
                    Official Consultation Record &amp; Prescription
                  </p>
                </div>
              </div>

              <div className="text-left sm:text-right">
                <span className="inline-block rounded-full bg-amber-50 px-2.5 py-0.5 text-[11px] font-semibold text-amber-900 ring-1 ring-amber-200 print:border print:border-black print:bg-white print:text-black print:ring-0">
                  Demo – synthetic data only
                </span>
                <p className="mt-1.5 font-mono text-xs font-semibold text-slate-600 print:text-black">
                  Record #{record.id}
                </p>
              </div>
            </div>
          </header>

          <section className="mt-6 grid grid-cols-1 gap-4 rounded-xl border border-slate-200 bg-slate-50/70 p-4 text-sm sm:grid-cols-2 print:rounded-none print:border-slate-500 print:bg-white">
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase print:text-black">
                Patient Name
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 print:text-black">
                {record.patientName}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase print:text-black">
                Consultation Date &amp; Time
              </p>
              <p className="mt-0.5 font-mono text-sm font-semibold text-slate-900 print:text-black">
                {record.date} • {record.timeSlot} IST
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase print:text-black">
                Attending Physician
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 print:text-black">
                {record.doctorName}
              </p>
            </div>
            <div>
              <p className="text-[11px] font-semibold tracking-wider text-slate-500 uppercase print:text-black">
                Clinical Department
              </p>
              <p className="mt-0.5 font-semibold text-slate-900 print:text-black">
                {record.departmentName}
              </p>
            </div>
          </section>

          <section className="mt-6">
            <h2 className="font-display text-xs font-bold tracking-wider text-slate-700 uppercase print:text-black">
              Clinical Notes
            </h2>
            <div className="mt-2 rounded-xl border border-slate-200 bg-white p-4 text-sm leading-relaxed whitespace-pre-wrap text-slate-800 print:rounded-none print:border-slate-500 print:text-black">
              {record.notes}
            </div>
          </section>

          <section className="mt-6">
            <div className="flex items-center gap-2">
              <span className="text-teal-700 print:text-black">
                <RxEmblemIcon className="h-5 w-5" />
              </span>
              <h2 className="font-display text-xs font-bold tracking-wider text-teal-900 uppercase print:text-black">
                Rx Prescription
              </h2>
            </div>
            <div className="mt-2 rounded-xl border border-teal-200 bg-teal-50/30 p-5 text-sm leading-relaxed whitespace-pre-wrap text-slate-900 print:rounded-none print:border-slate-700 print:bg-white print:text-black">
              {record.prescription}
            </div>
          </section>

          <footer className="mt-8 flex flex-wrap items-center justify-between gap-2 border-t border-slate-200 pt-4 text-xs text-slate-500 print:border-slate-500 print:text-black">
            <p className="font-mono">
              Appointment #{record.appointmentId} • Record #{record.id}
            </p>
            <p>MediConnect Hospital (Demo – synthetic data only)</p>
          </footer>
        </article>
      )}
    </main>
  );
}
