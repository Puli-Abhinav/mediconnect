import { useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import apiClient from '../api/client';
import {
  DoctorBadgeIcon,
  RxEmblemIcon,
} from '../components/MedicalIllustrations';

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
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-800 ring-1 ring-teal-200 uppercase">
            <DoctorBadgeIcon className="h-3.5 w-3.5" />
            Clinical Chart
          </span>
          <Link
            to="/doctor"
            className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
          >
            Back to dashboard
          </Link>
        </div>

        <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900">
          Add Medical Record &amp; Prescription
        </h1>
        <p className="mt-1 text-sm text-slate-600">
          Consultation{' '}
          <span className="font-mono font-semibold text-slate-800">
            #{appointmentId}
          </span>{' '}
          — document clinical findings and issue the patient&apos;s prescription.
        </p>

        {createdRecord && (
          <div
            role="status"
            className="mt-5 rounded-2xl border border-emerald-200 bg-emerald-50 p-5 text-sm text-emerald-900"
          >
            <p className="font-display text-base font-bold">
              Medical record saved successfully.
            </p>
            <p className="mt-1 text-xs text-emerald-800">
              Record{' '}
              <span className="font-mono font-semibold">
                #{createdRecord.id}
              </span>{' '}
              is now available to the patient for review and A4 printing.
            </p>
            <div className="mt-4 flex flex-wrap gap-3">
              <Link
                to={`/records/${createdRecord.id}`}
                className="inline-block rounded-xl bg-emerald-700 px-4 py-2 text-xs font-semibold text-white hover:bg-emerald-800"
              >
                View / Print Prescription
              </Link>
              <Link
                to="/doctor"
                className="inline-block rounded-xl border border-emerald-300 bg-white px-4 py-2 text-xs font-semibold text-emerald-900 hover:bg-emerald-100"
              >
                Back to Dashboard
              </Link>
            </div>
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

        <form onSubmit={handleSubmit} className="mt-6 space-y-6" noValidate>
          <section className="rounded-2xl border border-slate-200 bg-slate-50/60 p-4 sm:p-5">
            <label
              htmlFor="record-notes"
              className="block font-display text-sm font-bold text-slate-900"
            >
              Clinical Notes
            </label>
            <p className="mt-0.5 text-xs text-slate-500">
              Observations, vitals, diagnosis, and follow-up guidance.
            </p>
            <textarea
              id="record-notes"
              rows={5}
              required
              maxLength={MAX_TEXT_LENGTH}
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              disabled={Boolean(createdRecord) || submitting}
              placeholder="Clinical observations, diagnosis, and follow-up instructions"
              className="mt-2.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:bg-slate-100 disabled:text-slate-500"
            />
            <p className="mt-1.5 text-right font-mono text-xs text-slate-500">
              {notes.length}/{MAX_TEXT_LENGTH}
            </p>
          </section>

          <section className="rounded-2xl border border-teal-200 bg-teal-50/30 p-4 sm:p-5">
            <div className="flex items-center gap-2">
              <span className="flex h-7 w-7 items-center justify-center rounded-lg bg-teal-700 text-white">
                <RxEmblemIcon className="h-4 w-4" />
              </span>
              <label
                htmlFor="record-prescription"
                className="font-display text-sm font-bold text-slate-900"
              >
                Rx Prescription
              </label>
            </div>
            <p className="mt-1 text-xs text-slate-600">
              Medications, strength, dosage schedule, and duration.
            </p>
            <textarea
              id="record-prescription"
              rows={5}
              required
              maxLength={MAX_TEXT_LENGTH}
              value={prescription}
              onChange={(e) => setPrescription(e.target.value)}
              disabled={Boolean(createdRecord) || submitting}
              placeholder="Medications, dosage, frequency, and duration"
              className="mt-2.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20 disabled:bg-slate-100 disabled:text-slate-500"
            />
            <p className="mt-1.5 text-right font-mono text-xs text-slate-500">
              {prescription.length}/{MAX_TEXT_LENGTH}
            </p>
          </section>

          <button
            type="submit"
            disabled={submitting || Boolean(createdRecord)}
            className="w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
          >
            {submitting ? 'Saving Record...' : 'Save Medical Record'}
          </button>
        </form>
      </div>
    </main>
  );
}
