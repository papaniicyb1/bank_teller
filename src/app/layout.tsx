import type { Metadata } from "next";
import type { ReactNode } from "react";
import { siteConfig } from "@/config/site";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: `${siteConfig.brand} | Student Simulation`,
    template: `%s | ${siteConfig.brand}`,
  },
  description: siteConfig.description,
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang={siteConfig.locale} className="h-full antialiased">
      <body className="min-h-full flex flex-col">
        <div
          role="status"
          className="bg-emerald-950 px-4 py-2 text-center text-xs font-medium text-emerald-50"
        >
          {siteConfig.statusBanner}
        </div>
        {children}
      </body>
    </html>
  );
}
