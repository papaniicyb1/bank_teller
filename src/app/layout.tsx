import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: {
    default: "Ghana Digital Bank | Simulated Banking",
    template: "%s | Ghana Digital Bank",
  },
  description:
    "Explore a simulated digital banking experience. No real money or banking services are provided.",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="en" className="h-full antialiased">
      <body className="min-h-full flex flex-col">{children}</body>
    </html>
  );
}
