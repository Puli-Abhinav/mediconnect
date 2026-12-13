import dayjs from 'dayjs';
import { Link } from 'react-router-dom';
import {
  CareCalendarIcon,
  DoctorBadgeIcon,
  EcgPulseLine,
  RxEmblemIcon,
} from '../components/MedicalIllustrations';
import { useAuth } from '../hooks/useAuth';
import { getTodayIst, HOSPITAL_TIMEZONE } from '../utils/istDate';

function formatReadableIstDate(dateStr) {
  const parsed = dayjs.tz(dateStr, 'YYYY-MM-DD', HOSPITAL_TIMEZONE);
  return parsed.isValid() ? parsed.format('dddd, DD MMM YYYY') : dateStr;
}

export default function PatientDashboard() {
  const { user } = useAuth();
  const todayIst = getTodayIst();

  const journeyCards = [
    {
      title: 'Find a Specialist',
      description:
        'Search doctors by name or clinical department and book an available IST time slot.',
      cta: 'Browse directory',
      to: '/patient/doctors',
      Icon: DoctorBadgeIcon,
      iconWrapClass: 'bg-teal-50 text-teal-700 ring-teal-200',
      ctaClass: 'text-teal-700 group-hover:text-teal-800',
    },
    {
      title: 'My Appointments',
      description:
        'Review upcoming and past consultations or cancel eligible bookings ahead of the 2-hour cutoff.',
      cta: 'View appointments',
      to: '/patient/appointments',
      Icon: CareCalendarIcon,
      iconWrapClass: 'bg-sky-50 text-sky-700 ring-sky-200',
      ctaClass: 'text-sky-700 group-hover:text-sky-800',
    },
    {
      title: 'My Medical Records',
      description:
        'Access verified clinical notes and print A4 prescriptions from completed visits.',
      cta: 'View records',
      to: '/patient/records',
      Icon: RxEmblemIcon,
      iconWrapClass: 'bg-emerald-50 text-emerald-700 ring-emerald-200',
      ctaClass: 'text-emerald-700 group-hover:text-emerald-800',
    },
  ];

  return (
    <main className="mx-auto flex w-full max-w-6xl flex-1 flex-col px-4 py-6 sm:py-8">
      <div className="space-y-6">
        <section className="relative overflow-hidden rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="print:hidden pointer-events-none absolute right-0 bottom-0 w-72 text-teal-600/10 sm:w-96">
            <EcgPulseLine className="h-16 w-full" />
          </div>

          <div className="relative z-10 flex flex-col gap-4 sm:flex-row sm:items-center sm:justify-between">
            <div>
              <span className="inline-flex items-center rounded-full bg-sky-50 px-3 py-1 text-xs font-semibold tracking-wide text-sky-800 ring-1 ring-sky-200 uppercase">
                Patient Care Portal
              </span>
              <h1 className="mt-3 font-display text-2xl font-bold tracking-tight text-slate-900 sm:text-3xl">
                Welcome back, {user?.name}
              </h1>
              <p className="mt-1.5 text-sm text-slate-600">
                Manage your specialist consultations, upcoming visits, and
                verified prescriptions in one place.
              </p>
            </div>

            <div className="shrink-0 rounded-xl border border-slate-200 bg-slate-50/80 px-4 py-3 text-left sm:text-right">
              <p className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
                Hospital Date (IST)
              </p>
              <p className="mt-0.5 text-sm font-semibold text-slate-900">
                {formatReadableIstDate(todayIst)}
              </p>
              <p className="mt-0.5 font-mono text-xs text-teal-700">
                {todayIst} • Asia/Kolkata
              </p>
            </div>
          </div>
        </section>

        <section aria-label="Patient care actions">
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {journeyCards.map((card) => {
              const IconComponent = card.Icon;
              return (
                <Link
                  key={card.to}
                  to={card.to}
                  className="group flex flex-col justify-between rounded-2xl border border-slate-200 bg-white p-6 shadow-sm transition-all hover:-translate-y-0.5 hover:border-teal-300 hover:shadow-md"
                >
                  <div>
                    <div
                      className={`inline-flex h-11 w-11 items-center justify-center rounded-xl ring-1 ${card.iconWrapClass}`}
                    >
                      <IconComponent className="h-6 w-6" />
                    </div>
                    <h2 className="mt-4 font-display text-lg font-bold text-slate-900 group-hover:text-teal-800">
                      {card.title}
                    </h2>
                    <p className="mt-1.5 text-sm leading-relaxed text-slate-600">
                      {card.description}
                    </p>
                  </div>
                  <span
                    className={`mt-5 inline-flex items-center gap-1 text-sm font-semibold ${card.ctaClass}`}
                  >
                    <span>{card.cta}</span>
                    <span
                      aria-hidden="true"
                      className="transition-transform group-hover:translate-x-0.5"
                    >
                      →
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </main>
  );
}
