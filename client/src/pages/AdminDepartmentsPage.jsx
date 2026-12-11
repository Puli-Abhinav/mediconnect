import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import apiClient from '../api/client';
import { formatIstTimestamp } from '../utils/istDate';

function validateDepartmentInput(name) {
  const trimmed = name.trim();
  if (trimmed.length < 2 || trimmed.length > 100) {
    return 'Department name must be between 2 and 100 characters.';
  }
  return '';
}

function extractApiErrorMessage(err, fallbackMessage) {
  const apiError = err?.response?.data?.error;
  if (apiError?.code === 'DUPLICATE_DEPARTMENT' || err?.response?.status === 409) {
    return apiError?.message || 'A department with this name already exists.';
  }
  if (apiError?.details?.length) {
    return apiError.details.map((d) => d.message).join(' ');
  }
  if (apiError?.message) {
    return apiError.message;
  }
  return fallbackMessage;
}

function sortDepartments(list) {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, undefined, { sensitivity: 'base' })
  );
}

export default function AdminDepartmentsPage() {
  const [departments, setDepartments] = useState([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState('');
  const [reloadNonce, setReloadNonce] = useState(0);

  const [createName, setCreateName] = useState('');
  const [createDescription, setCreateDescription] = useState('');
  const [creating, setCreating] = useState(false);
  const [createError, setCreateError] = useState('');
  const [statusMessage, setStatusMessage] = useState('');

  const [editingId, setEditingId] = useState(null);
  const [editName, setEditName] = useState('');
  const [editDescription, setEditDescription] = useState('');
  const [savingEdit, setSavingEdit] = useState(false);
  const [editError, setEditError] = useState('');

  useEffect(() => {
    let cancelled = false;

    apiClient
      .get('/departments')
      .then((response) => {
        if (cancelled) return;
        setDepartments(sortDepartments(response.data?.departments || []));
        setLoadError('');
      })
      .catch((err) => {
        if (cancelled) return;
        setLoadError(
          extractApiErrorMessage(
            err,
            'Unable to load departments. Please try again.'
          )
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
  }, [reloadNonce]);

  function handleRetry() {
    setLoading(true);
    setLoadError('');
    setReloadNonce((n) => n + 1);
  }

  async function handleCreateSubmit(event) {
    event.preventDefault();
    setCreateError('');
    setStatusMessage('');

    const validationError = validateDepartmentInput(createName);
    if (validationError) {
      setCreateError(validationError);
      return;
    }

    setCreating(true);
    try {
      const trimmedName = createName.trim();
      const trimmedDesc = createDescription.trim();
      const payload = {
        name: trimmedName,
        ...(trimmedDesc ? { description: trimmedDesc } : {}),
      };

      const response = await apiClient.post('/departments', payload);
      const created = response.data?.department;
      if (created) {
        setDepartments((prev) => sortDepartments([...prev, created]));
        setStatusMessage(`Department "${created.name}" created.`);
      }
      setCreateName('');
      setCreateDescription('');
    } catch (err) {
      setCreateError(
        extractApiErrorMessage(
          err,
          'Unable to create department. Please try again.'
        )
      );
    } finally {
      setCreating(false);
    }
  }

  function startEditing(dept) {
    setEditingId(dept.id);
    setEditName(dept.name || '');
    setEditDescription(dept.description || '');
    setEditError('');
    setStatusMessage('');
  }

  function cancelEditing() {
    setEditingId(null);
    setEditName('');
    setEditDescription('');
    setEditError('');
  }

  async function handleEditSubmit(event, departmentId) {
    event.preventDefault();
    setEditError('');
    setStatusMessage('');

    const validationError = validateDepartmentInput(editName);
    if (validationError) {
      setEditError(validationError);
      return;
    }

    setSavingEdit(true);
    try {
      const trimmedName = editName.trim();
      const trimmedDesc = editDescription.trim();
      const response = await apiClient.patch(`/departments/${departmentId}`, {
        name: trimmedName,
        description: trimmedDesc || null,
      });

      const updated = response.data?.department;
      if (updated) {
        setDepartments((prev) =>
          sortDepartments(
            prev.map((item) => (item.id === departmentId ? updated : item))
          )
        );
        setStatusMessage(`Department "${updated.name}" updated.`);
      }
      cancelEditing();
    } catch (err) {
      setEditError(
        extractApiErrorMessage(
          err,
          'Unable to update department. Please try again.'
        )
      );
    } finally {
      setSavingEdit(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-4xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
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

        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Hospital Departments
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Create and manage clinical departments available for doctor profiles and appointment booking.
        </p>

        {statusMessage && (
          <div
            role="status"
            className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
          >
            {statusMessage}
          </div>
        )}

        <section
          aria-labelledby="create-department-heading"
          className="mt-6 rounded-xl border border-slate-200 bg-slate-50/70 p-4 sm:p-5"
        >
          <h2
            id="create-department-heading"
            className="text-base font-semibold text-slate-900"
          >
            Add New Department
          </h2>

          {createError && (
            <div
              role="alert"
              className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
            >
              {createError}
            </div>
          )}

          <form
            onSubmit={handleCreateSubmit}
            className="mt-4 space-y-4"
            noValidate
          >
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
              <div>
                <label
                  htmlFor="create-dept-name"
                  className="block text-sm font-medium text-slate-700"
                >
                  Department Name
                </label>
                <input
                  id="create-dept-name"
                  name="name"
                  type="text"
                  required
                  value={createName}
                  onChange={(e) => setCreateName(e.target.value)}
                  placeholder="e.g., Cardiology"
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>

              <div>
                <label
                  htmlFor="create-dept-description"
                  className="block text-sm font-medium text-slate-700"
                >
                  Description{' '}
                  <span className="text-slate-400">(optional)</span>
                </label>
                <input
                  id="create-dept-description"
                  name="description"
                  type="text"
                  value={createDescription}
                  onChange={(e) => setCreateDescription(e.target.value)}
                  placeholder="Heart and vascular care"
                  className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
              </div>
            </div>

            <div className="flex justify-end">
              <button
                type="submit"
                disabled={creating}
                className="w-full rounded-lg bg-sky-600 px-4 py-2 text-sm font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-60 sm:w-auto"
              >
                {creating ? 'Creating...' : 'Create Department'}
              </button>
            </div>
          </form>
        </section>

        <section
          aria-labelledby="departments-list-heading"
          className="mt-8"
        >
          <div className="flex items-center justify-between gap-2">
            <h2
              id="departments-list-heading"
              className="text-base font-semibold text-slate-900"
            >
              Existing Departments
            </h2>
            {!loading && !loadError && (
              <span className="text-xs font-medium text-slate-500">
                {departments.length}{' '}
                {departments.length === 1 ? 'department' : 'departments'}
              </span>
            )}
          </div>

          {loading && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
              Loading departments...
            </div>
          )}

          {!loading && loadError && (
            <div
              role="alert"
              className="mt-4 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
            >
              <p>{loadError}</p>
              <button
                type="button"
                onClick={handleRetry}
                className="mt-3 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-medium text-white hover:bg-red-700"
              >
                Try again
              </button>
            </div>
          )}

          {!loading && !loadError && departments.length === 0 && (
            <div className="mt-4 rounded-lg border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
              No departments found. Use the form above to add your first hospital department.
            </div>
          )}

          {!loading && !loadError && departments.length > 0 && (
            <ul className="mt-4 divide-y divide-slate-200 rounded-xl border border-slate-200">
              {departments.map((dept) => {
                const isEditing = editingId === dept.id;

                return (
                  <li key={dept.id} className="p-4 sm:p-5">
                    {isEditing ? (
                      <form
                        onSubmit={(e) => handleEditSubmit(e, dept.id)}
                        className="space-y-3"
                        noValidate
                      >
                        {editError && (
                          <div
                            role="alert"
                            className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700"
                          >
                            {editError}
                          </div>
                        )}

                        <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                          <div>
                            <label
                              htmlFor={`edit-dept-name-${dept.id}`}
                              className="block text-xs font-medium text-slate-700"
                            >
                              Department Name
                            </label>
                            <input
                              id={`edit-dept-name-${dept.id}`}
                              type="text"
                              required
                              value={editName}
                              onChange={(e) => setEditName(e.target.value)}
                              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                            />
                          </div>

                          <div>
                            <label
                              htmlFor={`edit-dept-desc-${dept.id}`}
                              className="block text-xs font-medium text-slate-700"
                            >
                              Description
                            </label>
                            <input
                              id={`edit-dept-desc-${dept.id}`}
                              type="text"
                              value={editDescription}
                              onChange={(e) =>
                                setEditDescription(e.target.value)
                              }
                              placeholder="Optional description"
                              className="mt-1 block w-full rounded-lg border border-slate-300 bg-white px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                            />
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={cancelEditing}
                            disabled={savingEdit}
                            className="rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 disabled:opacity-60 sm:text-sm"
                          >
                            Cancel
                          </button>
                          <button
                            type="submit"
                            disabled={savingEdit}
                            className="rounded-lg bg-sky-600 px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-sky-700 disabled:cursor-not-allowed disabled:opacity-60 sm:text-sm"
                          >
                            {savingEdit ? 'Saving...' : 'Save changes'}
                          </button>
                        </div>
                      </form>
                    ) : (
                      <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <div className="min-w-0 flex-1">
                          <h3 className="text-base font-semibold text-slate-900 break-words">
                            {dept.name}
                          </h3>
                          <p className="mt-1 text-sm text-slate-600 break-words">
                            {dept.description || 'No description provided.'}
                          </p>
                          {dept.createdAt && (
                            <p className="mt-1.5 text-xs text-slate-400">
                              Created {formatIstTimestamp(dept.createdAt)}
                            </p>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => startEditing(dept)}
                          className="self-start rounded-lg border border-slate-300 bg-white px-3 py-1.5 text-xs font-medium text-slate-700 hover:bg-slate-50 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 sm:text-sm"
                        >
                          Edit
                        </button>
                      </div>
                    )}
                  </li>
                );
              })}
            </ul>
          )}
        </section>
      </div>
    </main>
  );
}
