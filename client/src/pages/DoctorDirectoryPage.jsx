import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';

const PAGE_LIMIT = 10;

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

        <h1 className="mt-3 text-2xl font-bold text-slate-900">Find a Doctor</h1>
        <p className="mt-1 text-sm text-slate-600">
          Search doctors by name or filter by clinical department to book a slot.
        </p>

        <div className="mt-6 grid grid-cols-1 gap-3 sm:grid-cols-2">
          <div>
            <label
              htmlFor="doctor-search"
              className="block text-sm font-medium text-slate-700"
            >
              Search by name
            </label>
            <input
              id="doctor-search"
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="e.g. Rao or Iyer"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
            />
          </div>

          <div>
            <label
              htmlFor="department-filter"
              className="block text-sm font-medium text-slate-700"
            >
              Department
            </label>
            <select
              id="department-filter"
              value={departmentId}
              onChange={handleDepartmentChange}
              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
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

        {departmentsError && (
          <p className="mt-2 text-xs text-amber-700">{departmentsError}</p>
        )}

        {loading && (
          <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            Loading doctors...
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

        {!loading && !error && doctors.length === 0 && (
          <div className="mt-8 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
            No doctors found
          </div>
        )}

        {!loading && !error && doctors.length > 0 && (
          <>
            <div className="mt-6 grid grid-cols-1 gap-4 md:grid-cols-2">
              {doctors.map((doctor) => (
                <article
                  key={doctor.id}
                  className="flex flex-col justify-between rounded-xl border border-slate-200 bg-slate-50/50 p-4"
                >
                  <div>
                    <div className="flex flex-wrap items-start justify-between gap-2">
                      <h2 className="text-base font-semibold text-slate-900">
                        {doctor.name}
                      </h2>
                      <span className="inline-block rounded-full bg-sky-100 px-2.5 py-0.5 text-xs font-medium text-sky-800">
                        {doctor.departmentName}
                      </span>
                    </div>

                    {doctor.qualification && (
                      <p className="mt-2 text-sm text-slate-700">
                        {doctor.qualification}
                      </p>
                    )}

                    {doctor.experienceYears !== null &&
                      doctor.experienceYears !== undefined && (
                        <p className="mt-1 text-xs text-slate-600">
                          {doctor.experienceYears}{' '}
                          {doctor.experienceYears === 1 ? 'year' : 'years'} of
                          experience
                        </p>
                      )}
                  </div>

                  <div className="mt-4 pt-2">
                    <Link
                      to={`/patient/book/${doctor.id}`}
                      state={{ doctor }}
                      className="inline-flex w-full items-center justify-center rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 sm:w-auto"
                    >
                      Book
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
