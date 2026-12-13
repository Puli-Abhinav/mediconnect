import { useId } from 'react';

export function BrandPulseMark({ className = 'h-9 w-9' }) {
  const gradId = useId();

  return (
    <svg
      viewBox="0 0 40 40"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      className={className}
      aria-hidden="true"
    >
      <defs>
        <linearGradient
          id={gradId}
          x1="5"
          y1="3"
          x2="35"
          y2="37"
          gradientUnits="userSpaceOnUse"
        >
          <stop offset="0%" stopColor="#0F766E" />
          <stop offset="100%" stopColor="#0D9488" />
        </linearGradient>
      </defs>
      <path
        d="M20 2.5C20 2.5 33 5.2 35.2 8.2C36.3 9.7 36.5 16.4 36.5 19.5C36.5 28.4 29.5 35.1 20 38C10.5 35.1 3.5 28.4 3.5 19.5C3.5 16.4 3.7 9.7 4.8 8.2C7 5.2 20 2.5 20 2.5Z"
        fill={`url(#${gradId})`}
        stroke="#0D9488"
        strokeWidth="1.2"
        strokeLinejoin="round"
      />
      <rect
        x="17.5"
        y="9"
        width="5"
        height="22"
        rx="2.5"
        fill="#FFFFFF"
        fillOpacity="0.32"
      />
      <rect
        x="9"
        y="17.5"
        width="22"
        height="5"
        rx="2.5"
        fill="#FFFFFF"
        fillOpacity="0.32"
      />
      <path
        d="M7.5 20.5H12.8L15.8 12.5L19.6 28.5L23.5 15.5L26.3 20.5H32.5"
        stroke="#FFFFFF"
        strokeWidth="2.8"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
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
