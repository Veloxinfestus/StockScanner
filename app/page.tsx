import Link from "next/link";

export default function HomePage() {
  return (
    <main className="mx-auto flex min-h-[calc(100vh-5.5rem)] w-full max-w-3xl flex-col items-center justify-center px-6 py-10">
      <div className="w-full rounded-3xl border border-white/[0.08] bg-slate-900/70 p-10 text-center">
        <h1 className="text-4xl font-semibold tracking-tight text-slate-50 sm:text-5xl">
          Stock Scanner
        </h1>
        <p className="mt-3 text-sm text-slate-400">
          Starter confluence scanner with R:R setups and feature logging.
        </p>
        <div className="mt-6">
          <Link
            href="/basic"
            className="inline-flex rounded-xl bg-cyan-500 px-5 py-2.5 text-sm font-semibold text-slate-950 transition hover:bg-cyan-400"
          >
            Open basic scanner
          </Link>
        </div>
      </div>
    </main>
  );
}
