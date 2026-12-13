import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import apiClient from '../api/client';
import {
  CareCalendarIcon,
  DoctorBadgeIcon,
} from '../components/MedicalIllustrations';
import { getTomorrowIst } from '../utils/istDate';

async function fetchDoctorById(doctorId) {
  const targetId = Number(doctorId);
  let currentPage = 1;
  let totalPages = 1;

  while (currentPage <= totalPages) {
    const response = await apiClient.get('/doctors', {
      params: { page: currentPage, limit: 50 },
    });
    const list = response.data?.doctors || [];
    const match = list.find((item) => item.id === targetId);
    if (match) {
      return match;
    }
    totalPages = response.data?.pagination?.totalPages || 0;
    currentPage += 1;
  }

  return null;
}

export default function BookAppointmentPage() {
  const { doctorId } = useParams();
  const location = useLocation();
  const navigate = useNavigate();

  const initialDoctor =
    location.state?.doctor &&
    String(location.state.doctor.id) === String(doctorId)
      ? location.state.doctor
      : null;

  const minDate = getTomorrowIst();

  const [doctor, setDoctor] = useState(initialDoctor);
  const [doctorLoading, setDoctorLoading] = useState(!initialDoctor);
  const [doctorError, setDoctorError] = useState('');

  const [date, setDate] = useState(minDate);
  const [slots, setSlots] = useState([]);
  const [slotsLoading, setSlotsLoading] = useState(true);
  const [slotsError, setSlotsError] = useState('');
  const [slotsReloadNonce, setSlotsReloadNonce] = useState(0);

  const [selectedSlot, setSelectedSlot] = useState('');
  const [reason, setReason] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [bookingError, setBookingError] = useState('');
  const [bookingSuccess, setBookingSuccess] = useState('');

  const redirectTimerRef = useRef(null);

  useEffect(() => {
    return () => {
      if (redirectTimerRef.current) {
        window.clearTimeout(redirectTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (initialDoctor) {
      return undefined;
    }

    let cancelled = false;

    fetchDoctorById(doctorId)
      .then((found) => {
        if (cancelled) return;
        if (!found) {
          setDoctorError('Doctor not found.');
        } else {
          setDoctor(found);
        }
      })
      .catch(() => {
        if (cancelled) return;
        setDoctorError('Unable to load doctor details. Please try again.');
      })
      .finally(() => {
        if (!cancelled) {
          setDoctorLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [doctorId, initialDoctor]);

  useEffect(() => {
    if (!date) {
      return undefined;
    }

    let cancelled = false;

    apiClient
      .get(`/doctors/${doctorId}/slots`, { params: { date } })
      .then((response) => {
        if (cancelled) return;
        setSlots(response.data?.slots || []);
        setSlotsError('');
      })
      .catch((err) => {
        if (cancelled) return;
        const apiError = err?.response?.data?.error;
        if (apiError?.code === 'DOCTOR_NOT_FOUND') {
          setDoctorError('Doctor not found.');
          setSlots([]);
        } else {
          setSlotsError(
            apiError?.message || 'Unable to load available slots for this date.'
          );
          setSlots([]);
        }
      })
      .finally(() => {
        if (!cancelled) {
          setSlotsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [doctorId, date, slotsReloadNonce]);

  function handleDateChange(event) {
    const nextDate = event.target.value;
    setDate(nextDate);
    setSelectedSlot('');
    setBookingError('');
    setSlotsError('');
    if (nextDate) {
      setSlotsLoading(true);
    } else {
      setSlots([]);
      setSlotsLoading(false);
    }
  }

  async function handleConfirmBooking(event) {
    event.preventDefault();
    if (!selectedSlot || !date || submitting) {
      return;
    }

    setBookingError('');
    setBookingSuccess('');
    setSubmitting(true);

    try {
      const trimmedReason = reason.trim();
      const payload = {
        doctorId: Number(doctorId),
        date,
        timeSlot: selectedSlot,
      };
      if (trimmedReason) {
        payload.reason = trimmedReason;
      }

      const response = await apiClient.post('/appointments', payload);
      const createdAppointment = response.data?.appointment || null;

      setBookingSuccess(
        'Appointment booked! Redirecting to your appointments...'
      );

      redirectTimerRef.current = window.setTimeout(() => {
        navigate('/patient/appointments', {
          replace: true,
          state: { bookedAppointment: createdAppointment },
        });
      }, 800);
    } catch (err) {
      const status = err?.response?.status;
      const apiError = err?.response?.data?.error;

      if (status === 409) {
        setBookingError(
          'This slot was just booked by someone else. Please choose another.'
        );
        setSelectedSlot('');
        setSlotsLoading(true);
        setSlotsReloadNonce((n) => n + 1);
      } else if (status === 400) {
        const baseMessage = apiError?.message || 'Invalid booking request.';
        const detailMessage = apiError?.details?.[0]?.message;
        setBookingError(
          detailMessage && detailMessage !== baseMessage
            ? `${baseMessage}: ${detailMessage}`
            : baseMessage
        );
      } else {
        setBookingError(
          apiError?.message || 'Unable to book appointment. Please try again.'
        );
      }
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <main className="mx-auto w-full max-w-6xl flex-1 px-4 py-6 sm:py-8">
      <div className="mb-4 flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-teal-50 px-3 py-1 text-xs font-semibold tracking-wide text-teal-800 ring-1 ring-teal-200 uppercase">
          <CareCalendarIcon className="h-3.5 w-3.5" />
          Schedule Consultation
        </span>
        <Link
          to="/patient/doctors"
          className="text-sm font-semibold text-teal-700 hover:text-teal-800 hover:underline"
        >
          ← Back to specialists
        </Link>
      </div>

      {doctorLoading && (
        <div className="rounded-2xl border border-slate-200 bg-white p-8 text-center text-sm text-slate-600 shadow-sm">
          Loading doctor details...
        </div>
      )}

      {!doctorLoading && doctorError && (
        <div
          role="alert"
          className="rounded-2xl border border-rose-200 bg-rose-50 p-6 text-sm text-rose-800 shadow-sm"
        >
          <p className="font-medium">{doctorError}</p>
          <Link
            to="/patient/doctors"
            className="mt-4 inline-block rounded-xl bg-teal-700 px-4 py-2 text-xs font-semibold text-white hover:bg-teal-800"
          >
            Browse Doctors
          </Link>
        </div>
      )}

      {!doctorLoading && !doctorError && doctor && (
        <form
          onSubmit={handleConfirmBooking}
          className="grid grid-cols-1 gap-6 lg:grid-cols-12 lg:items-start"
        >
          {/* Left column: Specialist card, Date selector, Sticky Booking Summary */}
          <div className="space-y-6 lg:sticky lg:top-20 lg:col-span-5">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3.5">
                  <span className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-teal-50 text-teal-700 ring-1 ring-teal-200">
                    <DoctorBadgeIcon className="h-6 w-6" />
                  </span>
                  <div>
                    <h1 className="font-display text-xl font-bold text-slate-900">
                      {doctor.name}
                    </h1>
                    {doctor.qualification && (
                      <p className="mt-1 text-sm font-medium text-slate-700">
                        {doctor.qualification}
                      </p>
                    )}
                    {doctor.experienceYears !== null &&
                      doctor.experienceYears !== undefined && (
                        <p className="mt-1 text-xs text-slate-500">
                          {doctor.experienceYears}{' '}
                          {doctor.experienceYears === 1 ? 'year' : 'years'} of
                          clinical experience
                        </p>
                      )}
                  </div>
                </div>
                <span className="inline-block shrink-0 rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold text-sky-800 ring-1 ring-sky-200">
                  {doctor.departmentName}
                </span>
              </div>

              <div className="mt-6 border-t border-slate-100 pt-5">
                <label
                  htmlFor="appointment-date"
                  className="block text-xs font-semibold tracking-wide text-slate-600 uppercase"
                >
                  Appointment Date (IST)
                </label>
                <input
                  id="appointment-date"
                  type="date"
                  value={date}
                  min={minDate}
                  required
                  onChange={handleDateChange}
                  className="mt-1.5 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 font-mono text-sm text-slate-900 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
                <p className="mt-1.5 text-xs text-slate-500">
                  Bookings must be for tomorrow or a future date in IST.
                </p>
              </div>
            </section>

            <section className="rounded-2xl border border-teal-200 bg-teal-50/40 p-6 shadow-sm">
              <h2 className="font-display text-sm font-bold tracking-wide text-teal-900 uppercase">
                Booking Summary
              </h2>
              <dl className="mt-3 space-y-2 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Specialist</dt>
                  <dd className="font-semibold text-slate-900">{doctor.name}</dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Department</dt>
                  <dd className="font-semibold text-slate-900">
                    {doctor.departmentName}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Date</dt>
                  <dd className="font-mono font-semibold text-slate-900">
                    {date || '—'}
                  </dd>
                </div>
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-600">Time Slot</dt>
                  <dd className="font-mono font-semibold text-teal-800">
                    {selectedSlot ? `${selectedSlot} IST` : 'Not selected'}
                  </dd>
                </div>
              </dl>

              {bookingError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-xs font-medium text-rose-800"
                >
                  {bookingError}
                </div>
              )}

              {bookingSuccess && (
                <div
                  role="status"
                  className="mt-4 rounded-xl border border-emerald-200 bg-emerald-50 px-4 py-3 text-xs font-medium text-emerald-800"
                >
                  {bookingSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={
                  !selectedSlot || !date || submitting || Boolean(bookingSuccess)
                }
                className="mt-5 w-full rounded-xl bg-teal-700 px-4 py-3 text-sm font-semibold text-white shadow-xs transition-colors hover:bg-teal-800 focus:outline-none focus:ring-2 focus:ring-teal-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Confirming Booking...' : 'Confirm Booking'}
              </button>
            </section>
          </div>

          {/* Right column: 14-slot IST Grid + Visit Reason */}
          <div className="space-y-6 lg:col-span-7">
            <section className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-display text-lg font-bold text-slate-900">
                    Available Time Slots
                  </h2>
                  <p className="text-xs text-slate-500">
                    30-minute consultation slots • 10:00 – 16:30 IST
                  </p>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-[11px] font-medium text-slate-600">
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full border border-emerald-500 bg-emerald-50" />
                    Available
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-teal-700" />
                    Selected
                  </span>
                  <span className="inline-flex items-center gap-1.5">
                    <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                    Booked / Past
                  </span>
                </div>
              </div>

              {slotsLoading && (
                <div className="mt-4 rounded-xl border border-slate-200 bg-slate-50 px-4 py-8 text-center text-sm text-slate-600">
                  Loading IST slots...
                </div>
              )}

              {!slotsLoading && slotsError && (
                <div
                  role="alert"
                  className="mt-4 rounded-xl border border-rose-200 bg-rose-50 px-4 py-3 text-sm text-rose-800"
                >
                  {slotsError}
                </div>
              )}

              {!slotsLoading && !slotsError && slots.length > 0 && (
                <div className="mt-4 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
                  {slots.map((slot) => {
                    const isSelected = selectedSlot === slot.time;
                    if (!slot.available) {
                      const statusLabel =
                        slot.reason === 'PAST' ? 'Past' : 'Booked';
                      return (
                        <button
                          key={slot.time}
                          type="button"
                          disabled
                          className="flex cursor-not-allowed flex-col items-center justify-center rounded-xl border border-slate-200 bg-slate-100 px-3 py-3 text-center text-slate-400"
                        >
                          <span className="font-mono text-sm font-semibold">
                            {slot.time}
                          </span>
                          <span className="mt-0.5 text-[11px] font-medium">
                            {statusLabel}
                          </span>
                        </button>
                      );
                    }

                    return (
                      <button
                        key={slot.time}
                        type="button"
                        aria-pressed={isSelected}
                        onClick={() => {
                          setSelectedSlot(slot.time);
                          setBookingError('');
                        }}
                        className={`flex flex-col items-center justify-center rounded-xl border px-3 py-3 text-center transition-all focus:outline-none focus:ring-2 focus:ring-teal-500 ${
                          isSelected
                            ? 'border-teal-700 bg-teal-700 text-white shadow-sm'
                            : 'border-slate-200 bg-white text-slate-900 hover:border-teal-500 hover:bg-teal-50/60'
                        }`}
                      >
                        <span className="font-mono text-sm font-semibold">
                          {slot.time}
                        </span>
                        <span
                          className={`mt-0.5 text-[11px] font-medium ${
                            isSelected ? 'text-teal-100' : 'text-emerald-700'
                          }`}
                        >
                          {isSelected ? 'Selected' : 'Available'}
                        </span>
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-6 border-t border-slate-100 pt-5">
                <label
                  htmlFor="visit-reason"
                  className="block text-sm font-semibold text-slate-800"
                >
                  Reason for visit{' '}
                  <span className="font-normal text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="visit-reason"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Briefly describe your symptoms or reason for consultation"
                  className="mt-2 block w-full rounded-xl border border-slate-300 bg-white px-3.5 py-2.5 text-sm text-slate-900 placeholder-slate-400 focus:border-teal-600 focus:outline-none focus:ring-2 focus:ring-teal-500/20"
                />
                <p className="mt-1 text-right font-mono text-xs text-slate-500">
                  {reason.length}/500
                </p>
              </div>
            </section>
          </div>
        </form>
      )}
    </main>
  );
}
