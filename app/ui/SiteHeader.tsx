"use client";

import Link from "next/link";
import { usePathname } from "next/navigation";

function navLinkClass(active: boolean) {
  return [
    "rounded-md px-3 py-2 text-sm font-medium transition",
    active
      ? "bg-slate-800 text-slate-100"
      : "text-slate-300 hover:bg-slate-900/60 hover:text-slate-100",
  ].join(" ");
}

export function SiteHeader() {
  const pathname = usePathname();

  return (
    <header
      className="fixed left-0 right-0 top-0 z-[100] border-b border-white/[0.08] bg-slate-950/90 backdrop-blur-xl"
      role="banner"
    >
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-6 px-4 sm:px-6">
        <Link href="/" className="text-sm font-semibold text-slate-100">
          Stock Scanner
        </Link>
        <nav className="flex items-center gap-1" aria-label="Main navigation">
          <Link href="/" className={navLinkClass(pathname === "/")}>
            Home
          </Link>
          <Link href="/basic" className={navLinkClass(pathname === "/basic")}>
            Basic
          </Link>
        </nav>
      </div>
    </header>
  );
}
