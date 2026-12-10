import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';

const INITIAL_FORM = {
  name: '',
  email: '',
  password: '',
  departmentId: '',
  qualification: '',
  experienceYears: '',
};

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

function validateForm(form) {
  const trimmedName = form.name.trim();
  if (trimmedName.length < 1 || trimmedName.length > 100) {
    return 'Name must be between 1 and 100 characters.';
  }

  const trimmedEmail = form.email.trim();
  if (!trimmedEmail || !EMAIL_REGEX.test(trimmedEmail)) {
    return 'Please enter a valid email address.';
  }

  if (form.password.length < 8 || form.password.length > 72) {
    return 'Password must be between 8 and 72 characters.';
  }

  const deptId = Number(form.departmentId);
  if (!form.departmentId || !Number.isInteger(deptId) || deptId <= 0) {
    return 'Please select a department.';
  }

  const trimmedQual = form.qualification.trim();
  if (trimmedQual.length < 2 || trimmedQual.length > 100) {
    return 'Qualification must be between 2 and 100 characters.';
  }

  if (form.experienceYears !== '') {
    const years = Number(form.experienceYears);
    if (!Number.isInteger(years) || years < 0 || years > 60) {
      return 'Years of experience must be a whole number between 0 and 60.';
    }
  }

  return '';
}

export default function AddDoctorPage() {
  const [departments, setDepartments] = useState([]);
  const [loadingDepartments, setLoadingDepartments] = useState(true);
  const [loadError, setLoadError] = useState('');

  const [form, setForm] = useState(INITIAL_FORM);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdDoctor, setCreatedDoctor] = useState(null);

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
        setLoadError('Unable to load departments. Please try again.');
      })
      .finally(() => {
        if (!cancelled) {
          setLoadingDepartments(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, []);

  function handleChange(event) {
    const { name, value } = event.target;
    setForm((prev) => ({ ...prev, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    setError('');
    setCreatedDoctor(null);

    const validationError = validateForm(form);
    if (validationError) {
      setError(validationError);
      return;
    }

    setSubmitting(true);

    try {
      const payload = {
        name: form.name.trim(),
        email: form.email.trim(),
        password: form.password,
        departmentId: Number(form.departmentId),
        qualification: form.qualification.trim(),
      };

      if (form.experienceYears !== '') {
        payload.experienceYears = Number(form.experienceYears);
      }

      const response = await apiClient.post('/doctors', payload);
      setCreatedDoctor(response.data?.doctor || null);
      setForm(INITIAL_FORM);
    } catch (err) {
      const apiError = err?.response?.data?.error;
      if (apiError?.details?.length) {
        setError(apiError.details.map((d) => d.message).join(' '));
      } else if (apiError?.message) {
        setError(apiError.message);
      } else {
        setError('Unable to create doctor account. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto flex w-full max-w-2xl flex-1 flex-col justify-center px-4 py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
            Admin
          </span>
          <Link
            to="/admin"
            className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <h1 className="mt-3 text-2xl font-bold text-slate-900">Add Doctor</h1>
        <p className="mt-1 text-sm text-slate-600">
          Create a doctor account linked to a clinical department.
        </p>

        {loadingDepartments && (
          <p className="mt-6 text-sm text-slate-600">Loading departments...</p>
        )}

        {!loadingDepartments && loadError && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
          >
            {loadError}
          </div>
        )}

        {!loadingDepartments && !loadError && departments.length === 0 && (
          <div className="mt-6 rounded-lg border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-medium">No departments available yet.</p>
            <p className="mt-1 text-amber-800">
              Please create at least one department before adding a doctor.
            </p>
            <Link
              to="/admin/departments"
              className="mt-3 inline-block rounded-lg bg-sky-600 px-4 py-2 text-sm font-medium text-white hover:bg-sky-700"
            >
              Go to Departments
            </Link>
          </div>
        )}

        {!loadingDepartments && !loadError && departments.length > 0 && (
          <>
            {createdDoctor && (
              <div
                role="status"
                className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
              >
                Doctor account created for{' '}
                <span className="font-semibold">{createdDoctor.name}</span> in{' '}
                <span className="font-semibold">{createdDoctor.departmentName}</span>.
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div>
                <label
                  htmlFor="name"
                  className="block text-sm font-medium text-slate-700"
                >
                  Full Name
                </label>
                <input
                  id="name"
                  name="name"
                  type="text"
                  required
                  value={form.name}
                  onChange={handleChange}
                  placeholder="Dr. Vikram Rao"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="email"
                  className="block text-sm font-medium text-slate-700"
                >
                  Email
                </label>
                <input
                  id="email"
                  name="email"
                  type="email"
                  required
                  value={form.email}
                  onChange={handleChange}
                  placeholder="dr.rao@mediconnect.demo"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="password"
                  className="block text-sm font-medium text-slate-700"
                >
                  Password
                </label>
                <input
                  id="password"
                  name="password"
                  type="password"
                  required
                  value={form.password}
                  onChange={handleChange}
                  placeholder="Minimum 8 characters"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="departmentId"
                  className="block text-sm font-medium text-slate-700"
                >
                  Department
                </label>
                <select
                  id="departmentId"
                  name="departmentId"
                  required
                  value={form.departmentId}
                  onChange={handleChange}
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                >
                  <option value="">Select a department</option>
                  {departments.map((dept) => (
                    <option key={dept.id} value={dept.id}>
                      {dept.name}
                    </option>
                  ))}
                </select>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div>
                  <label
                    htmlFor="qualification"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Qualification
                  </label>
                  <input
                    id="qualification"
                    name="qualification"
                    type="text"
                    required
                    value={form.qualification}
                    onChange={handleChange}
                    placeholder="MD, DM Cardiology"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="experienceYears"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Years of Experience <span className="text-slate-400">(optional)</span>
                  </label>
                  <input
                    id="experienceYears"
                    name="experienceYears"
                    type="number"
                    min={0}
                    max={60}
                    step={1}
                    value={form.experienceYears}
                    onChange={handleChange}
                    placeholder="0–60"
                    className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
              >
                {submitting ? 'Creating doctor...' : 'Create Doctor'}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
