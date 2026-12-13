import {
  BrandPulseMark,
  CareCalendarIcon,
  EcgPulseLine,
  MedicalCrossShield,
  RxEmblemIcon,
  StethoscopeWatermark,
} from './MedicalIllustrations';

const FEATURE_HIGHLIGHTS = [
  {
    title: 'Instant IST Appointment Booking',
    description: 'Real-time 30-minute specialist slots (10:00–16:30 IST)',
    Icon: CareCalendarIcon,
  },
  {
    title: 'Verified Digital Prescriptions (Rx)',
    description: 'Structured consultation notes & print-ready A4 records',
    Icon: RxEmblemIcon,
  },
  {
    title: 'Role-Protected Clinical Workflows',
    description: 'Dedicated portals for Patients, Doctors, and Hospital Admins',
    Icon: MedicalCrossShield,
  },
];

export default function AuthShowcasePanel() {
  return (
    <section
      aria-label="MediConnect portal overview"
      className="relative flex flex-col justify-between overflow-hidden rounded-2xl bg-gradient-to-br from-teal-900 via-teal-800 to-cyan-900 p-7 text-white shadow-lg sm:p-10"
    >
      {/* Subtle low-opacity background stethoscope & ECG motifs */}
      <div className="pointer-events-none absolute -right-10 -bottom-10 text-teal-100 opacity-[0.09]">
        <StethoscopeWatermark className="h-72 w-72 sm:h-80 sm:w-80" />
      </div>
      <div className="pointer-events-none absolute inset-x-0 bottom-16 text-teal-200 opacity-[0.12]">
        <EcgPulseLine className="h-16 w-full" />
      </div>

      <div className="relative z-10">
        <div className="inline-flex items-center gap-3">
          <div className="text-teal-600">
            <BrandPulseMark className="h-10 w-10" />
          </div>
          <div>
            <p className="font-display text-lg font-bold tracking-tight text-white">
              MediConnect
            </p>
            <p className="text-xs font-medium tracking-wide text-teal-200 uppercase">
              Clinical Care Network
            </p>
          </div>
        </div>

        <h2 className="mt-7 font-display text-2xl font-bold tracking-tight text-white sm:text-3xl">
          MediConnect Clinical Portal
        </h2>
        <p className="mt-3 max-w-md text-sm leading-relaxed text-teal-100/90">
          Coordinated hospital care in one place—empowering patients to book
          verified specialist consultations, doctors to issue structured digital
          prescriptions, and administrators to oversee clinical operations in IST.
        </p>

        <ul className="mt-8 space-y-4">
          {FEATURE_HIGHLIGHTS.map((item) => {
            const IconComponent = item.Icon;
            return (
              <li
                key={item.title}
                className="flex items-start gap-3.5 rounded-xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xs"
              >
                <span className="mt-0.5 flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-teal-500/20 text-teal-200 ring-1 ring-teal-300/25">
                  <IconComponent className="h-5 w-5" />
                </span>
                <div>
                  <p className="text-sm font-semibold text-white">{item.title}</p>
                  <p className="mt-0.5 text-xs leading-relaxed text-teal-100/80">
                    {item.description}
                  </p>
                </div>
              </li>
            );
          })}
        </ul>
      </div>

      <footer className="relative z-10 mt-8 border-t border-white/15 pt-4 text-xs text-teal-200/90">
        Demo clinical environment • Synthetic patient &amp; practitioner data only
      </footer>
    </section>
  );
}
