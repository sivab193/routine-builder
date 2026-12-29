import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "Routine Builder · A little better, every day",
  description:
    "Your routines, workouts, meals and everyday life. One thoughtful place.",
  manifest: "/manifest.webmanifest",
};
export default function Layout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>{children}</body>
    </html>
  );
}
