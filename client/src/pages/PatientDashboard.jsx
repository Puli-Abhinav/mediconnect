import { Link } from 'react-router-dom';
import { useAuth } from '../hooks/useAuth';

export default function PatientDashboard() {
  const { user, logout } = useAuth();

  return (
    <main className="mx-auto flex w-full max-w-4xl flex-1 flex-col justify-center px-4 py-8 sm:py-10">
      <div className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <span className="inline-block rounded-full bg-sky-100 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 uppercase">
            Patient
          </span>
          <button
            type="button"
            onClick={() => logout()}
            className="rounded-lg bg-slate-900 px-4 py-2 text-sm font-medium text-white hover:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-slate-500 focus:ring-offset-2"
          >
            Logout
          </button>
        </div>

        <h1 className="mt-3 text-2xl font-bold text-slate-900">
          Patient Dashboard
        </h1>
        <p className="mt-2 text-base text-slate-700">
          Welcome, {user?.name}
        </p>

        <div className="mt-6 grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          <Link
            to="/patient/doctors"
            className="group rounded-xl border border-slate-200 bg-slate-50/60 p-5 transition-colors hover:border-sky-400 hover:bg-sky-50/60"
          >
            <h2 className="text-base font-semibold text-slate-900 group-hover:text-sky-700">
              Find a Doctor
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Search doctors by name or department and book an available IST time slot.
            </p>
            <span className="mt-3 inline-block text-sm font-medium text-sky-600">
              Browse directory →
            </span>
          </Link>

          <Link
            to="/patient/appointments"
            className="group rounded-xl border border-slate-200 bg-slate-50/60 p-5 transition-colors hover:border-sky-400 hover:bg-sky-50/60"
          >
            <h2 className="text-base font-semibold text-slate-900 group-hover:text-sky-700">
              My Appointments
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              Check upcoming and past consultations or cancel eligible bookings.
            </p>
            <span className="mt-3 inline-block text-sm font-medium text-sky-600">
              View appointments →
            </span>
          </Link>

          <Link
            to="/patient/records"
            className="group rounded-xl border border-slate-200 bg-slate-50/60 p-5 transition-colors hover:border-sky-400 hover:bg-sky-50/60"
          >
            <h2 className="text-base font-semibold text-slate-900 group-hover:text-sky-700">
              My Records
            </h2>
            <p className="mt-1 text-sm text-slate-600">
              View clinical notes and print prescriptions from completed visits.
            </p>
            <span className="mt-3 inline-block text-sm font-medium text-sky-600">
              View records →
            </span>
          </Link>
        </div>
      </div>
    </main>
  );
}
