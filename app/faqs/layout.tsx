import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "FAQs | Makeup Artist Booking Questions",
  description: "Find answers about discovering makeup artists, booking services, payments, cancellations and using Beaura in Egypt.",
  alternates: { canonical: "/faqs" },
};

export default function FaqsLayout({ children }: { children: React.ReactNode }) {
  return children;
}
