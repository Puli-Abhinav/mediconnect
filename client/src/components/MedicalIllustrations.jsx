export function BrandPulseMark({ className = 'h-9 w-9' }) {
  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect width="40" height="40" rx="11" fill="currentColor" />
      <path
        d="M8 21.5H13.2L16 14.5L19.6 26.5L23.2 17.5L25.8 21.5H32"
        stroke="white"
        strokeWidth="2.4"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="32" cy="21.5" r="2" fill="#99F6E4" />
    </svg>
  );
}

export function StethoscopeWatermark({ className = 'h-72 w-72' }) {
  return (
    <svg
      viewBox="0 0 280 280"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      {/* Earpieces */}
      <circle cx="88" cy="36" r="8" stroke="currentColor" strokeWidth="6" />
      <circle cx="152" cy="36" r="8" stroke="currentColor" strokeWidth="6" />
      {/* Binaural ear tubes */}
      <path
        d="M88 44V84C88 112 104 134 120 134C136 134 152 112 152 84V44"
        stroke="currentColor"
        strokeWidth="8"
        strokeLinecap="round"
      />
      {/* Flexible tubing loop */}
      <path
        d="M120 134V186C120 220 146 244 178 244C210 244 234 220 234 188V148"
        stroke="currentColor"
        strokeWidth="9"
        strokeLinecap="round"
      />
      {/* Chestpiece outer & inner diaphragm */}
      <circle cx="234" cy="126" r="24" stroke="currentColor" strokeWidth="8" />
      <circle cx="234" cy="126" r="10" stroke="currentColor" strokeWidth="5" />
      <circle cx="234" cy="126" r="3.5" fill="currentColor" />
      {/* Acoustic collar detail */}
      <path
        d="M108 134H132"
        stroke="currentColor"
        strokeWidth="6"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function EcgPulseLine({ className = 'h-16 w-full' }) {
  return (
    <svg
      viewBox="0 0 600 80"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      preserveAspectRatio="none"
      aria-hidden="true"
    >
      <path
        d="M0 44H110L128 36L142 44H178L192 14L208 66L224 26L236 44H320L338 35L352 44H390L404 12L420 68L436 28L448 44H600"
        stroke="currentColor"
        strokeWidth="2.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function MedicalCrossShield({ className = 'h-5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M12 2.5L4.5 5.7V11.6C4.5 16.45 7.7 20.9 12 22C16.3 20.9 19.5 16.45 19.5 11.6V5.7L12 2.5Z"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinejoin="round"
      />
      <path
        d="M12 8.2V15.8M8.2 12H15.8"
        stroke="currentColor"
        strokeWidth="1.9"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function DoctorBadgeIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <path
        d="M6.5 3.5V8.5C6.5 11.54 8.96 14 12 14C15.04 14 17.5 11.54 17.5 8.5V3.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12 14V16.5C12 18.71 13.79 20.5 16 20.5C18.21 20.5 20 18.71 20 16.5V14.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <circle cx="20" cy="12.5" r="2" stroke="currentColor" strokeWidth="1.7" />
      <path
        d="M5 3.5H8M16 3.5H19"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function CareCalendarIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="5"
        width="17"
        height="15.5"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M8 3V6.5M16 3V6.5M3.5 9.5H20.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
      <path
        d="M12 12.2V17.4M9.4 14.8H14.6"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function RxEmblemIcon({ className = 'h-5 w-5' }) {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <rect
        x="3.5"
        y="3"
        width="17"
        height="18"
        rx="2.5"
        stroke="currentColor"
        strokeWidth="1.8"
      />
      <path
        d="M7.5 14V7.5H10.5C11.88 7.5 12.8 8.32 12.8 9.55C12.8 10.78 11.88 11.6 10.5 11.6H7.5"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <path
        d="M10.4 11.6L16.2 17M16.2 12.2L11.8 17"
        stroke="currentColor"
        strokeWidth="1.8"
        strokeLinecap="round"
      />
    </svg>
  );
}
