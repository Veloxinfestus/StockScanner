import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Scanner",
  description: "Adaptive day-trade scanner",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
