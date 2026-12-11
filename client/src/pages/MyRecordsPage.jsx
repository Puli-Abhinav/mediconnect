import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';

const PAGE_LIMIT = 10;

function formatNotesPreview(notes) {
  if (!notes) return '';
  if (notes.length <= 100) return notes;
  return `${notes.slice(0, 100).trimEnd()}...`;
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
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
            Patient
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <Link
              to="/patient/appointments"
              className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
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

        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          My Medical Records
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Review clinical notes and printable prescriptions from completed visits.
        </p>

        {loading && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            Loading records...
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

        {!loading && !error && records.length === 0 && (
          <div className="mt-6 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            <p>No records yet</p>
            <Link
              to="/patient/appointments"
              className="mt-3 inline-block rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700"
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
                  className="rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div>
                      <h2 className="text-base font-semibold text-slate-900">
                        {record.doctorName}
                      </h2>
                      <p className="text-sm text-slate-600">
                        {record.departmentName}
                      </p>
                    </div>
                    <div className="text-sm text-slate-700 sm:text-right">
                      <p className="font-medium">{record.date}</p>
                      <p className="text-xs text-slate-500">
                        {record.timeSlot} IST
                      </p>
                    </div>
                  </div>

                  <p className="mt-3 text-sm text-slate-700">
                    <span className="font-medium text-slate-900">Notes: </span>
                    {formatNotesPreview(record.notes)}
                  </p>

                  <div className="mt-4 border-t border-slate-200 pt-3">
                    <Link
                      to={`/records/${record.id}`}
                      className="inline-flex w-full items-center justify-center rounded-lg bg-sky-600 px-4 py-2 text-xs font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 sm:w-auto"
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
