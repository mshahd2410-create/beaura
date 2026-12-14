import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "About Beaura | Makeup Artist Booking in Egypt",
  description: "Learn how Beaura helps clients in Egypt discover makeup artists, explore portfolios and book beauty services with more confidence.",
  alternates: { canonical: "/about" },
};

export default function AboutLayout({ children }: { children: React.ReactNode }) {
  return children;
}
