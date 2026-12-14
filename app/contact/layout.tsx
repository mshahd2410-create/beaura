import type { Metadata } from "next";

export const metadata: Metadata = {
  title: "Contact Beaura | Get in Touch",
  description: "Contact the Beaura team for help with makeup artist bookings, artist registration, partnerships and general enquiries in Egypt.",
  alternates: { canonical: "/contact" },
};

export default function ContactLayout({ children }: { children: React.ReactNode }) {
  return children;
}
