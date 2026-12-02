import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "Bella Casa · Restaurant Automation System",
  description:
    "QR table capture, 14-day unique reward codes, AI chat menu, Google review loop, and automated birthday & retention SMS.",
};

export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="en" className="h-full dark antialiased">
      <body className="dot-grid-bg min-h-full flex flex-col text-zinc-100 selection:bg-violet-500/30">
        {children}
      </body>
    </html>
  );
}
