"use client";

import { motion } from "framer-motion";

export default function Guarantee() {
  return (
    <section className="py-32">
      <div className="max-w-6xl mx-auto px-6">
        <h2 className="text-4xl font-light text-center mb-20">
          The Beaura Guarantee
        </h2>

        <div className="grid md:grid-cols-2 gap-12">
          <motion.div
            initial={{ opacity: 0, x: -20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="p-10 border border-black/10 rounded-2xl bg-white"
          >
            <h3 className="text-2xl mb-4">For Makeup Artists</h3>
            <p className="text-gray-600 leading-relaxed">
              If a bride cancels less than 7 days before the appointment, the standard policy does not provide a deposit refund. Please review the booking terms for the exact cancellation conditions.
            </p>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            whileInView={{ opacity: 1, x: 0 }}
            viewport={{ once: true }}
            transition={{ duration: 0.5 }}
            className="p-10 border border-black/10 rounded-2xl bg-white"
          >
            <h3 className="text-2xl mb-4">For Brides</h3>
            <p className="text-gray-600 leading-relaxed">
              If your makeup artist cancels 7 days or fewer before the appointment, the standard policy provides a refund of your full deposit, including Beaura fees. Refund processing time depends on the payment method.
            </p>
          </motion.div>
        </div>
      </div>
    </section>
  );
}