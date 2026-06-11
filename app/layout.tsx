import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  title: "LuckyMix — EuroMillions Smart Generator",
  description: "A responsible, aesthetic EuroMillions ticket generator with hot, cold, personal, and hybrid modes.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
