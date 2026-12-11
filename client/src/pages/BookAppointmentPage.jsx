import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate, useParams } from 'react-router-dom';
import apiClient from '../api/client';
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
    <main className="mx-auto w-full max-w-3xl flex-1 px-4 py-6 sm:py-8">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
            Book Appointment
          </span>
          <Link
            to="/patient/doctors"
            className="text-sm font-medium text-sky-600 hover:text-sky-700 hover:underline"
          >
            Back to doctors
          </Link>
        </div>

        {doctorLoading && (
          <p className="mt-6 text-sm text-slate-600">
            Loading doctor details...
          </p>
        )}

        {!doctorLoading && doctorError && (
          <div
            role="alert"
            className="mt-6 rounded-lg border border-red-200 bg-red-50 p-4 text-sm text-red-700"
          >
            <p>{doctorError}</p>
            <Link
              to="/patient/doctors"
              className="mt-3 inline-block rounded-lg bg-sky-600 px-4 py-2 text-xs font-medium text-white hover:bg-sky-700"
            >
              Browse Doctors
            </Link>
          </div>
        )}

        {!doctorLoading && !doctorError && doctor && (
          <>
            <section className="mt-4 rounded-xl border border-slate-200 bg-slate-50 p-4">
              <div className="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h1 className="text-xl font-bold text-slate-900 sm:text-2xl">
                    {doctor.name}
                  </h1>
                  {doctor.qualification && (
                    <p className="mt-1 text-sm text-slate-700">
                      {doctor.qualification}
                    </p>
                  )}
                  {doctor.experienceYears !== null &&
                    doctor.experienceYears !== undefined && (
                      <p className="mt-0.5 text-xs text-slate-600">
                        {doctor.experienceYears}{' '}
                        {doctor.experienceYears === 1 ? 'year' : 'years'} of
                        experience
                      </p>
                    )}
                </div>
                <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold text-sky-800">
                  {doctor.departmentName}
                </span>
              </div>
            </section>

            <form onSubmit={handleConfirmBooking} className="mt-6 space-y-6">
              <div>
                <label
                  htmlFor="appointment-date"
                  className="block text-sm font-medium text-slate-700"
                >
                  Appointment Date <span className="text-slate-500">(IST)</span>
                </label>
                <input
                  id="appointment-date"
                  type="date"
                  value={date}
                  min={minDate}
                  required
                  onChange={handleDateChange}
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20 sm:max-w-xs"
                />
                <p className="mt-1 text-xs text-slate-500">
                  Bookings must be for tomorrow or a future date in IST.
                </p>
              </div>

              <div>
                <div className="flex items-center justify-between gap-2">
                  <h2 className="text-sm font-medium text-slate-700">
                    Available Time Slots (10:00 – 16:30 IST)
                  </h2>
                </div>

                {slotsLoading && (
                  <div className="mt-3 rounded-lg border border-slate-200 bg-slate-50 px-4 py-6 text-center text-sm text-slate-600">
                    Loading slots...
                  </div>
                )}

                {!slotsLoading && slotsError && (
                  <div
                    role="alert"
                    className="mt-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                  >
                    {slotsError}
                  </div>
                )}

                {!slotsLoading && !slotsError && slots.length > 0 && (
                  <div className="mt-3 grid grid-cols-2 gap-2.5 sm:grid-cols-3 md:grid-cols-4">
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
                            className="flex flex-col items-center justify-center rounded-lg border border-slate-200 bg-slate-100 px-3 py-2.5 text-center text-slate-400 cursor-not-allowed"
                          >
                            <span className="text-sm font-semibold">
                              {slot.time}
                            </span>
                            <span className="text-[11px] font-medium">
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
                          className={`flex flex-col items-center justify-center rounded-lg border px-3 py-2.5 text-center transition-colors focus:outline-none focus:ring-2 focus:ring-sky-500 ${
                            isSelected
                              ? 'border-sky-600 bg-sky-600 text-white'
                              : 'border-slate-300 bg-white text-slate-900 hover:border-sky-500 hover:bg-sky-50'
                          }`}
                        >
                          <span className="text-sm font-semibold">
                            {slot.time}
                          </span>
                          <span
                            className={`text-[11px] font-medium ${
                              isSelected ? 'text-sky-100' : 'text-emerald-700'
                            }`}
                          >
                            Available
                          </span>
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>

              <div>
                <label
                  htmlFor="visit-reason"
                  className="block text-sm font-medium text-slate-700"
                >
                  Reason for visit{' '}
                  <span className="text-slate-400">(optional)</span>
                </label>
                <textarea
                  id="visit-reason"
                  rows={3}
                  maxLength={500}
                  value={reason}
                  onChange={(e) => setReason(e.target.value)}
                  placeholder="Briefly describe your symptoms or reason for consultation"
                  className="mt-1 block w-full rounded-lg border border-slate-300 px-3 py-2 text-sm text-slate-900 placeholder-slate-400 focus:border-sky-500 focus:outline-none focus:ring-2 focus:ring-sky-500/20"
                />
                <p className="mt-1 text-right text-xs text-slate-500">
                  {reason.length}/500
                </p>
              </div>

              <section className="rounded-xl border border-slate-200 bg-slate-50 p-4">
                <h2 className="text-sm font-semibold text-slate-900">
                  Booking Summary
                </h2>
                <dl className="mt-2 grid grid-cols-1 gap-x-4 gap-y-1.5 text-sm sm:grid-cols-2">
                  <div>
                    <dt className="inline text-slate-500">Doctor: </dt>
                    <dd className="inline font-medium text-slate-900">
                      {doctor.name}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-500">Department: </dt>
                    <dd className="inline font-medium text-slate-900">
                      {doctor.departmentName}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-500">Date: </dt>
                    <dd className="inline font-medium text-slate-900">
                      {date || '—'}
                    </dd>
                  </div>
                  <div>
                    <dt className="inline text-slate-500">Time Slot: </dt>
                    <dd className="inline font-medium text-slate-900">
                      {selectedSlot ? `${selectedSlot} IST` : 'Not selected'}
                    </dd>
                  </div>
                </dl>
              </section>

              {bookingError && (
                <div
                  role="alert"
                  className="rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"
                >
                  {bookingError}
                </div>
              )}

              {bookingSuccess && (
                <div
                  role="status"
                  className="rounded-lg border border-emerald-200 bg-emerald-50 px-4 py-3 text-sm text-emerald-800"
                >
                  {bookingSuccess}
                </div>
              )}

              <button
                type="submit"
                disabled={!selectedSlot || !date || submitting || Boolean(bookingSuccess)}
                className="w-full rounded-lg bg-sky-600 px-4 py-2.5 text-sm font-semibold text-white hover:bg-sky-700 focus:outline-none focus:ring-2 focus:ring-sky-500 focus:ring-offset-2 disabled:cursor-not-allowed disabled:opacity-50"
              >
                {submitting ? 'Confirming Booking...' : 'Confirm Booking'}
              </button>
            </form>
          </>
        )}
      </div>
    </main>
  );
}
