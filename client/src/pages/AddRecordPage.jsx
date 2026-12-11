import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import apiClient from '../api/client';

const MAX_TEXT_LENGTH = 5000;

const ERROR_CODE_MESSAGES = {
  APPOINTMENT_NOT_COMPLETED: 'Mark the appointment as completed first.',
  RECORD_ALREADY_EXISTS: 'A record already exists for this appointment.',
  FORBIDDEN: 'This is not your appointment.',
  APPOINTMENT_NOT_FOUND: 'Appointment not found.',
};

export default function AddRecordPage() {
  const { appointmentId } = useParams();

  const [notes, setNotes] = useState('');
  const [prescription, setPrescription] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [createdRecord, setCreatedRecord] = useState(null);

  async function handleSubmit(event) {
    event.preventDefault();
    if (submitting || createdRecord) return;

    const trimmedNotes = notes.trim();
    const trimmedPrescription = prescription.trim();

    if (!trimmedNotes) {
      setError('Clinical notes are required.');
      return;
    }
    if (!trimmedPrescription) {
      setError('Prescription is required.');
      return;
    }

    setError('');
    setSubmitting(true);

    try {
      const response = await apiClient.post('/records', {
        appointmentId: Number(appointmentId),
        notes: trimmedNotes,
        prescription: trimmedPrescription,
      });

      setCreatedRecord(response.data?.record || null);
    } catch (err) {
      const apiError = err?.response?.data?.error;
      const mappedMessage = apiError?.code
        ? ERROR_CODE_MESSAGES[apiError.code]
        : null;

      if (mappedMessage) {
        setError(mappedMessage);
      } else if (apiError?.details?.length) {
        setError(apiError.details[0].message);
      } else if (apiError?.message) {
        setError(apiError.message);
      } else {
        setError('Unable to save medical record. Please try again.');
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-2xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
            Doctor
          </span>
          <Link
            to="/doctor"
            className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Add Medical Record
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Appointment #{appointmentId} — enter clinical notes and prescription
          details.
        </p>

        {createdRecord && (
          <div
            role="status"
            className="mt-5 rounded-lg border border-emerald-200 bg-emerald-50 p-4 text-sm text-emerald-900"
          >
            <p className="font-semibold">Medical record saved successfully.</p>
            <div className="mt-3 flex flex-wrap gap-3">
              <Link
                to={`/records/${createdRecord.id}`}
                className="inline-block rounded-lg bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                View / Print Prescription
              </Link>
              <Link
                to="/doctor"
                className="inline-block rounded-lg border border-emerald-300 bg-white px-4 py-2 text-xs font-medium text-emerald-900 hover:bg-emerald-100"
              >
                Back to Dashboard
              </Link>
            </div>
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

        <form onSubmit={handleSubmit} className="mt-6 space-y-5" noValidate>
          <div>
            <label
              htmlFor="record-notes"
              className="block text-sm font-medium text-slate-700"
            >
              Notes
            </label>
            <textarea
              id="record-notes"
              rows={5}
              required
              maxLength={MAX_TEXT_LENGTH}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={Boolean(createdRecord) || submitting}
              placeholder="Clinical observations, diagnosis, and follow-up instructions"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:bg-slate-50 disabled:text-slate-500"
            />
            <p className="mt-1 text-right text-xs text-slate-500">
              {notes.length}/{MAX_TEXT_LENGTH}
            </p>
          </div>

          <div>
            <label
              htmlFor="record-prescription"
              className="block text-sm font-medium text-slate-700"
            >
              Prescription
            </label>
            <textarea
              id="record-prescription"
              rows={5}
              required
              maxLength={MAX_TEXT_LENGTH}
              value={prescription}
              onChange={(e) => setPrescription(e.target.value)}
              disabled={Boolean(createdRecord) || submitting}
              placeholder="Medications, dosage, frequency, and duration"
              className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 disabled:bg-slate-50 disabled:text-slate-500"
            />
            <p className="mt-1 text-right text-xs text-slate-500">
              {prescription.length}/{MAX_TEXT_LENGTH}
            </p>
          </div>

          <button
            type="submit"
            disabled={submitting || Boolean(createdRecord)}
            className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Saving Record...' : 'Save Medical Record'}
          </button>
        </form>
      </div>
    </main>
  );
}
