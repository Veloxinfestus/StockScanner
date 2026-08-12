import type { Metadata } from "next";
import { SiteHeader } from "@/app/ui/SiteHeader";
import "./globals.css";

export const metadata: Metadata = {
  title: "Stock Scanner",
  description: "Starter confluence stock scanner with R:R setups and feature logging.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="flex min-h-full flex-col bg-slate-950 text-slate-100">
        <SiteHeader />
        <div className="flex min-h-0 flex-1 flex-col pt-14">{children}</div>
      </body>
    </html>
  );
}
