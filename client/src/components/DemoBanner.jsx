export default function DemoBanner() {
  return (
    <div
      role="banner"
      className="print:hidden border-b border-teal-900/60 bg-teal-950 px-4 py-1.5 text-center text-xs font-medium text-teal-100"
    >
      <span className="inline-flex items-center gap-2">
        <span
          className="h-1.5 w-1.5 rounded-full bg-teal-400"
          aria-hidden="true"
        />
        <span>
          Demo project, synthetic data only • Hospital timezone: IST (Asia/Kolkata)
        </span>
      </span>
    </div>
  );
}
