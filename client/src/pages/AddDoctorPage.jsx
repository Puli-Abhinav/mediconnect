import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { DoctorBadgeIcon } from '../components/MedicalIllustrations';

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
    <main className="mx-auto flex w-full max-w-3xl flex-1 flex-col justify-center px-4 py-6 sm:py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-indigo-50 px-3 py-1 text-xs font-semibold tracking-wide text-indigo-800 ring-1 ring-indigo-200 uppercase">
            <DoctorBadgeIcon className="h-3.5 w-3.5" />
            Practitioner Onboarding
          </span>
          <Link
            to="/admin"
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          Add Doctor
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Create a verified doctor account linked to a clinical department.
        </p>

        {loadingDepartments && (
          <p className="mt-6 text-sm text-slate-600">Loading departments...</p>
        )}

        {!loadingDepartments && loadError && (
          <div
            role="alert"
            className="mt-6 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
          >
            {loadError}
          </div>
        )}

        {!loadingDepartments && !loadError && departments.length === 0 && (
          <div className="mt-6 rounded-2xl border border-amber-200 bg-amber-50 p-4 text-sm text-amber-900">
            <p className="font-semibold">No departments available yet.</p>
            <p className="mt-1 text-amber-800">
              Please create at least one department before adding a doctor.
            </p>
            <Link
              to="/admin/departments"
              className="mt-3 inline-block rounded-xl bg-teal-700 px-4 py-2 text-sm font-semibold text-white hover:bg-teal-800"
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
                className="mt-5 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-900"
              >
                Doctor account created for{' '}
                <span className="font-semibold">{createdDoctor.name}</span> in{' '}
                <span className="font-semibold">
                  {createdDoctor.departmentName}
                </span>
                .
              </div>
            )}

            {error && (
              <div
                role="alert"
                className="mt-5 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm font-medium text-rose-800"
              >
                {error}
              </div>
            )}

            <form onSubmit={handleSubmit} className="mt-6 space-y-4" noValidate>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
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
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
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
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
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
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2 text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  >
                    <option value="">Select a department</option>
                    {departments.map((dept) => (
                      <option key={dept.id} value={dept.id}>
                        {dept.name}
                      </option>
                    ))}
                  </select>
                </div>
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
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>

                <div>
                  <label
                    htmlFor="experienceYears"
                    className="block text-sm font-medium text-slate-700"
                  >
                    Years of Experience{' '}
                    <span className="text-slate-400">(optional)</span>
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
                    className="mt-1.5 block w-full rounded-xl border border-slate-300 px-3.5 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={submitting}
                className="w-full rounded-xl bg-teal-700 px-4 py-2.5 text-sm font-semibold text-white transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60"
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
