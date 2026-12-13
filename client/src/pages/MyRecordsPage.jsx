import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { RxEmblemIcon } from '../components/MedicalIllustrations';

const PAGE_LIMIT = 10;

function formatNotesPreview(notes) {
  if (!notes) return '';
  if (notes.length <= 120) return notes;
  return `${notes.slice(0, 120).trimEnd()}...`;
}

export default function MyRecordsPage() {
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [records, setRecords] = useState([]);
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

    apiClient
      .get('/records/my', { params: { page, limit: PAGE_LIMIT } })
      .then((response) => {
        if (cancelled) return;
        setRecords(response.data?.records || []);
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
        setError(apiMessage || 'Unable to load medical records. Please try again.');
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
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-emerald-50 px-3 py-1 text-xs font-semibold tracking-wide text-emerald-800 ring-1 ring-emerald-200 uppercase">
            <RxEmblemIcon className="h-3.5 w-3.5" />
            Prescriptions &amp; Notes
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/patient/appointments"
              className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
            >
              My Appointments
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
          My Medical Records
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review clinical notes and print A4 prescriptions from completed
          consultations.
        </p>

        {loading && (
          <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
            Loading records...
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

        {!loading && !error && records.length === 0 && (
          <div className="mt-6 rounded-2xl border border-dashed border-slate-300 bg-slate-50/70 px-4 py-10 text-center text-sm text-slate-600">
            <p className="font-medium text-slate-700">No records yet</p>
            <Link
              to="/patient/appointments"
              className="mt-4 inline-block rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
            >
              View Appointments
            </Link>
          </div>
        )}

        {!loading && !error && records.length > 0 && (
          <>
            <div className="mt-6 space-y-4">
              {records.map((record) => (
                <article
                  key={record.id}
                  className="rounded-2xl border border-slate-200 bg-slate-50/40 p-5 transition-colors hover:border-teal-300"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-start gap-3">
                      <span className="mt-0.5 flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200">
                        <RxEmblemIcon className="h-5 w-5" />
                      </span>
                      <div>
                        <div className="flex flex-wrap items-center gap-2">
                          <h2 className="font-display text-base font-bold text-slate-900">
                            {record.doctorName}
                          </h2>
                          <span className="rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-medium text-sky-800 ring-1 ring-sky-200">
                            {record.departmentName}
                          </span>
                        </div>
                        <p className="mt-1 font-mono text-xs text-slate-500">
                          Record #{record.id}
                        </p>
                      </div>
                    </div>

                    <div className="rounded-lg bg-white px-2.5 py-1 font-mono text-xs font-medium text-slate-700 ring-1 ring-slate-200">
                      {record.date} • {record.timeSlot} IST
                    </div>
                  </div>

                  <p className="mt-3 rounded-xl bg-white px-3.5 py-2.5 text-sm leading-relaxed text-slate-700 ring-1 ring-slate-200/70">
                    <span className="font-semibold text-slate-900">Notes: </span>
                    {formatNotesPreview(record.notes)}
                  </p>

                  <div className="mt-4 flex justify-end border-t border-slate-200 pt-3">
                    <Link
                      to={`/records/${record.id}`}
                      className="inline-flex w-full items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 sm:w-auto sm:text-sm"
                    >
                      View / Print
                    </Link>
                  </div>
                </article>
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
