import { Link } from 'react-router-dom';
import { EcgPulseLine } from '../components/MedicalIllustrations';

export default function NotFoundPage() {
  return (
    <main className="mx-auto flex w-full max-w-md flex-1 flex-col justify-center px-4 py-10 text-center">
      <div className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="mx-auto max-w-[180px] text-teal-600/70">
          <EcgPulseLine className="h-8 w-full" />
        </div>
        <p className="mt-3 font-mono text-xs font-semibold tracking-wider text-slate-500 uppercase">
          404 • Not Found
        </p>
        <h1 className="mt-2 font-display text-2xl font-bold text-slate-900">
          Page not found
        </h1>
        <p className="mt-2 text-sm text-slate-600">
          The page you requested does not exist.
        </p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-block rounded-xl bg-teal-700 px-5 py-2.5 text-sm font-semibold text-white hover:bg-teal-800"
          >
            Back to home
          </Link>
        </div>
      </div>
    </main>
  );
}
