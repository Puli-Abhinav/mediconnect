import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { DoctorBadgeIcon } from '../components/MedicalIllustrations';

const PAGE_LIMIT = 10;

function getDoctorInitials(name) {
  if (!name) return 'DR';
  const cleaned = name.replace(/^dr\.?\s+/i, '').trim();
  const parts = cleaned.split(/\s+/).filter(Boolean);
  if (parts.length === 0) return 'DR';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export default function DoctorDirectoryPage() {
  const [departments, setDepartments] = useState([]);
  const [departmentsError, setDepartmentsError] = useState('');

  const [searchInput, setSearchInput] = useState('');
  const [debouncedSearch, setDebouncedSearch] = useState('');
  const [departmentId, setDepartmentId] = useState('');
  const [page, setPage] = useState(1);
  const [reloadNonce, setReloadNonce] = useState(0);

  const [doctors, setDoctors] = useState([]);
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
      .get('/departments')
      .then((response) => {
        if (cancelled) return;
        setDepartments(response.data?.departments || []);
      })
      .catch(() => {
        if (cancelled) return;
        setDepartmentsError('Unable to load department filter options.');
      });

    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    const trimmed = searchInput.trim();
    if (trimmed === debouncedSearch) {
      return undefined;
    }

    const timerId = window.setTimeout(() => {
      setLoading(true);
      setError('');
      setPage(1);
      setDebouncedSearch(trimmed);
    }, 300);

    return () => {
      window.clearTimeout(timerId);
    };
  }, [searchInput, debouncedSearch]);

  useEffect(() => {
    let cancelled = false;

    const params = {
      page,
      limit: PAGE_LIMIT,
    };
    if (debouncedSearch) {
      params.search = debouncedSearch;
    }
    if (departmentId) {
      params.departmentId = departmentId;
    }

    apiClient
      .get('/doctors', { params })
      .then((response) => {
        if (cancelled) return;
        setDoctors(response.data?.doctors || []);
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
        setError(apiMessage || 'Unable to load doctors. Please try again.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [debouncedSearch, departmentId, page, reloadNonce]);

  function handleDepartmentChange(event) {
    setLoading(true);
    setError('');
    setPage(1);
    setDepartmentId(event.target.value);
  }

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
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-800 ring-1 ring-teal-200 uppercase">
            <DoctorBadgeIcon className="h-3.5 w-3.5" />
            Specialist Directory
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
          Find a Specialist
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Search doctors by name or filter by clinical department to schedule an
          IST consultation.
        </p>

        <div className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label
                htmlFor="doctor-search"
                className="block text-xs font-semibold tracking-wide text-slate-600 uppercase"
              >
                Search by specialist name
              </label>
              <input
                id="doctor-search"
                type="search"
                value={searchInput}
                onChange={(e) => setSearchInput(e.target.value)}
                placeholder="e.g. Rao, Iyer, or Mehta"
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              />
            </div>

            <div>
              <label
                htmlFor="department-filter"
                className="block text-xs font-semibold tracking-wide text-slate-600 uppercase"
              >
                Clinical Department
              </label>
              <select
                id="department-filter"
                value={departmentId}
                onChange={handleDepartmentChange}
                className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
              >
                <option value="">All Departments</option>
                {departments.map((dept) => (
                  <option key={dept.id} value={String(dept.id)}>
                    {dept.name}
                  </option>
                ))}
              </select>
            </div>
          </div>
        </div>

        {departmentsError && (
          <p className="mt-2 text-xs text-amber-700">{departmentsError}</p>
        )}

        {loading && (
          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
            Loading specialists...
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

        {!loading && !error && doctors.length === 0 && (
          <div className="mt-8 rounded-xl border border-slate-200 bg-slate-50 px-4 py-10 text-center text-sm text-slate-600">
            No doctors found
          </div>
        )}

        {!loading && !error && doctors.length > 0 && (
          <>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              {doctors.map((doctor) => (
                <article
                  key={doctor.id}
                  className="flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-5 shadow-xs transition-all hover:border-teal-300 hover:shadow-md"
                >
                  <div className="flex items-start gap-4">
                    <div
                      aria-hidden="true"
                      className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl bg-teal-50 font-display text-sm font-bold text-teal-800 ring-1 ring-teal-200"
                    >
                      {getDoctorInitials(doctor.name)}
                    </div>

                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <h2 className="font-display text-base font-bold text-slate-900">
                          {doctor.name}
                        </h2>
                        <span className="inline-block rounded-full bg-sky-50 px-2.5 py-0.5 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
                          {doctor.departmentName}
                        </span>
                      </div>

                      {doctor.qualification && (
                        <p className="mt-1.5 text-sm font-medium text-slate-700">
                          {doctor.qualification}
                        </p>
                      )}

                      {doctor.experienceYears !== null &&
                        doctor.experienceYears !== undefined && (
                          <p className="mt-1.5 inline-flex items-center gap-1.5 rounded-md bg-slate-100 px-2 py-0.5 text-xs font-medium text-slate-700">
                            <span>
                              {doctor.experienceYears}{' '}
                              {doctor.experienceYears === 1 ? 'year' : 'years'}{' '}
                              experience
                            </span>
                          </p>
                        )}
                    </div>
                  </div>

                  <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-4">
                    <span className="font-mono text-[11px] text-slate-500">
                      10:00–16:30 IST
                    </span>
                    <Link
                      to={`/patient/book/${doctor.id}`}
                      state={{ doctor }}
                      className="inline-flex items-center justify-center rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 sm:text-sm"
                    >
                      Book Consultation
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
