"use client";

import { motion } from "framer-motion";

const items = [
  {
    title: "Carefully Reviewed Artists",
    text:
      "Explore active artist profiles marked as verified, with portfolios and listed services. Check each artist’s details and confirm availability through the booking request.",
  },
  {
    title: "Secure Booking & Payments",
    text:
      "Review the service price, any travel quote, applicable fees and deposit breakdown before proceeding with the payment options shown for your booking.",
  },
  {
    title: "Guaranteed Protection",
    text:
      "Cancellation and refund outcomes depend on the timing and the booking terms. Review the applicable conditions before confirming.",
  },
];

export default function WhyBeaura() {
  return (
    <section className="py-32">
      <div className="max-w-6xl mx-auto px-6">
        <h2 className="text-4xl font-light text-center mb-20">
          Why Beaura
        </h2>

        <div className="grid md:grid-cols-3 gap-8">
          {items.map((i, idx) => (
            <motion.div
              key={idx}
              whileHover={{ y: -6 }}
              className="p-8 rounded-3xl bg-white border border-black/5 shadow-sm"
            >
              <h3 className="text-xl mb-3">{i.title}</h3>
              <p className="text-gray-600 leading-relaxed">{i.text}</p>
            </motion.div>
          ))}
        </div>
      </div>
    </section>
  );
}