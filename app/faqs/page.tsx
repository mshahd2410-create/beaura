"use client";

import { useState } from "react";
import Link from "next/link";

const groups = [
  {
    title: "For clients",
    intro: "Everything you need to know before, during and after your makeup booking.",
    items: [
      ["How do I book a makeup artist?", "Start by browsing artist profiles on Beaura. Open a profile to review the artist's portfolio, services, prices, service area, availability and client reviews. Choose the service you want, select your appointment date and time, provide the requested location and booking details, then send your booking request. Sending a request does not by itself confirm the appointment: the artist must review and accept it. You can follow the request status from your Bookings area."],
      ["When is my booking confirmed?", "After you send a request, the makeup artist reviews the details and can accept or decline it. If the artist needs to add a travel quote, review that quote and accept it before moving to the payment step. Follow the instructions and status shown on your booking page. Your booking is confirmed only when the required confirmation and payment steps displayed in Beaura have been completed."],
      ["How do I know what a service costs?", "Each artist sets the price and description for their own services. Open the artist's profile and select a service to review its price and duration. Some services may have group pricing, and travel fees may be quoted separately after the artist reviews your appointment location. Check the final total, any applicable fees, discount and deposit shown in your booking before paying. If anything is unclear, contact the artist or choose Payment in Need help?."],
      ["How do payments work?", "Your booking page shows the available payment methods and the amount due at each step. Depending on the booking, you may be able to use your Beaura wallet balance or the payment method shown in checkout, such as InstaPay or a mobile wallet. For a bank or wallet transfer, follow the exact payment instructions displayed for your booking and upload proof if the booking asks you to. Keep your payment confirmation until the booking payment has been verified. Never send your password, full card number or security code in a message."],
      ["What should I do if I was charged but my booking is not confirmed?", "First, check the booking status and payment instructions in your Beaura account. Keep your payment receipt or transaction reference. Open Need help? → Payment and choose the option for a payment deducted without booking confirmation. Include the booking reference, amount and approximate payment time in your message, but never include your password or full card details. This issue is automatically marked urgent for the Beaura support team."],
      ["What if I paid twice or the amount looks wrong?", "Do not make another payment until you have checked the booking and payment status. Keep the receipts or transaction references for the payments and note the amount and time of each transaction. Open Need help? → Payment and select the matching issue. The ticket will be prioritised so the team can investigate."],
      ["How do refunds work?", "Refund eligibility and timing depend on the booking status, the reason for cancellation and the payment method used. Review the cancellation information shown for your booking before submitting a cancellation request. If you are expecting a refund or cannot identify a refund transaction, contact support through Need help? → Payment and include your booking reference and a transaction reference if available. Never share your password or full card details."],
      ["Can I message an artist before booking?", "Where messaging is available, use Beaura to ask questions and discuss the service before you make a booking. Keep booking-related communication on Beaura so the details remain connected to your account. A message does not reserve a date or confirm a booking; submit a booking request and wait for the artist's response."],
      ["Can I change my booking date, time or service?", "A change is not automatic and depends on the artist's availability and agreement. Contact the artist through Beaura as soon as possible, explain the change you need and wait for confirmation. Do not assume the booking has changed until the updated details appear in your booking. If you cannot reach the artist or the appointment is approaching, open Need help? → Booking issue."],
      ["Can I cancel a booking?", "Open your booking and review the cancellation option and terms shown there. Any refund or cancellation amount depends on the booking status, timing and applicable cancellation terms. Submit the cancellation through the available booking process and keep the confirmation. If the cancellation option is unavailable or you need help understanding a charge, contact Beaura support through Need help?."],
      ["What happens if the makeup artist cancels or does not arrive?", "Check your booking for the latest status and any message from the artist. If the artist cancels, keep the booking reference and any related payment information. If your appointment is today and the artist has not arrived, open Need help? → Booking issue and select the appointment-today or artist-not-arrived option. These time-sensitive issues are prioritised in the admin support inbox."],
      ["When can I leave a review?", "After the service has taken place, confirm that you received your makeup from the booking in your Beaura account. You can then leave a star rating and, if you wish, a written review about your genuine experience. A review is linked to the booking, and each booking can receive one review from the bride who made it."],
      ["How do I contact Beaura support?", "For the quickest route, use Need help? from your Beaura account and choose the topic that matches your question. General payment and booking questions take you to the relevant FAQs; problems can be submitted as support tickets. Our support team will respond to submitted tickets within 2 hours. Include your booking reference where relevant, and never share your password or full payment card details."],
      ["What should I do if the website is not working?", "Open Need help? → Website technical issue and describe what you were trying to do, what happened instead, which page you were on and any error message you saw. If the issue prevents you from booking or completing a payment, mention that clearly and tell us if your appointment is soon. Do not include passwords, one-time codes or full card details. Our support team will respond within 2 hours."]
    ]
  },
  {
    title: "For makeup artists",
    intro: "How to set up your profile and manage bookings on Beaura.",
    items: [
      ["How do I join Beaura as a makeup artist?", "Create a makeup artist account and complete the information requested in your profile. Add a clear description of your work, service area, portfolio images, services, prices and availability. Keep your details accurate and up to date so clients can understand what you offer before sending a request."],
      ["How do I receive and manage bookings?", "Clients can discover your profile and send booking requests. Check your dashboard and bookings area regularly, review the requested service, date, time and location, then accept or decline the request using the available controls. If a travel quote is required, enter it through the booking workflow and wait for the client to respond. A request should not be treated as confirmed until the required steps shown in Beaura are complete."],
      ["Can I set my own prices?", "Yes. You are responsible for setting clear prices and describing exactly what each service includes. If group pricing is available for a service, keep the group tiers accurate. Make sure clients can understand any extra charges, including travel fees, before they proceed with payment."],
      ["How do payments work?", "The payment steps and amounts for each booking are shown in your Beaura dashboard and the client's booking flow. Clients may use the payment methods made available by Beaura for that booking. Check the booking payment status before treating a payment as received, and use the platform's booking and wallet records when reviewing a transaction. Never ask a client to share their password, full card number or security code."],
      ["What should I do if I cannot attend a booking?", "Contact the client through Beaura as soon as possible and follow the cancellation process in your account. Do not leave a confirmed booking unattended. If the appointment is imminent and you cannot resolve the issue with the client, contact Beaura support through Need help? → Booking issue."],
      ["Can I change my services or availability?", "Manage your service details and availability from your artist account. Update your calendar and service information when something changes. Keep existing clients informed through Beaura if a change affects a booking they have already requested or confirmed."],
      ["How do client reviews work?", "Clients may submit a star rating and optional written review after the service has taken place and they confirm receipt through their booking. Reviews are linked to genuine bookings. Your profile displays the ratings and reviews associated with your completed bookings."],
      ["Can I take a Beaura client off the platform?", "Keep booking arrangements and payments on Beaura. Taking a booking off-platform can leave both parties without the platform's booking record and support process. Use your Beaura account to manage the booking and its related communication."],
      ["What if I need help with a booking or payment?", "Open Need help? in your Beaura account and choose Payment or Booking issue. General questions can be answered in the FAQs; if something has gone wrong, describe the issue and submit a ticket. Our support team will respond to tickets within 2 hours. Include the booking reference where relevant, but never send passwords or full card details."]
    ]
  }
];

function Accordion({ items }: { items: [string, string][] }) {
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="divide-y divide-[#eadff5]">
      {items.map(([question, answer], index) => (
        <div key={question}>
          <button type="button" aria-expanded={open === index} onClick={() => setOpen(open === index ? null : index)} className="flex w-full items-center justify-between gap-5 py-5 text-left">
            <span className="text-[15px] font-medium text-[#251a2b]">{question}</span>
            <span className={`grid h-8 w-8 shrink-0 place-items-center rounded-full transition ${open === index ? "bg-[#171018] text-white" : "bg-[#f1e5ff] text-purple-700"}`}>{open === index ? "−" : "+"}</span>
          </button>
          {open === index && <p className="max-w-3xl pb-5 pr-10 text-sm leading-7 text-[#6f6077]">{answer}</p>}
        </div>
      ))}
    </div>
  );
}

export default function FAQsPage() {
  return (
    <main className="min-h-screen bg-[#fffafc] text-[#171018]">
      <section className="relative overflow-hidden bg-[#f1e5ff] px-6 py-20 sm:py-28">
        <div className="absolute -right-24 -top-24 h-80 w-80 rounded-full bg-[#ffe3ef] blur-3xl"/>
        <div className="relative mx-auto max-w-6xl">
          <p className="text-xs uppercase tracking-[0.22em] text-purple-700">Beaura help centre</p>
          <h1 className="mt-5 max-w-3xl text-6xl font-light leading-[0.94] tracking-[-0.08em] sm:text-7xl">Good to know.</h1>
          <p className="mt-6 max-w-xl text-sm leading-7 text-[#655968]">Clear, practical answers about finding an artist, making a booking, payments and using Beaura.</p>
          <p className="mt-4 text-sm font-medium text-purple-800">Our support team will respond to submitted tickets within 2 hours.</p>
        </div>
      </section>
      <div className="mx-auto max-w-5xl px-5 py-16 sm:px-8">
        <div className="mb-10 flex flex-wrap gap-3">
          {groups.map((group,index)=><a key={group.title} href={index===0?"#clients":"#artists"} className="rounded-full border border-[#eadff5] bg-white px-5 py-3 text-sm text-[#6f6077] transition hover:border-purple-400 hover:text-purple-700">{group.title}</a>)}
        </div>
        <div className="space-y-12">
          {groups.map((group,index)=>(
            <section id={index===0?"clients":"artists"} key={group.title} className="scroll-mt-24 rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm sm:p-9">
              <p className="text-xs uppercase tracking-[0.2em] text-purple-700">0{index+1} / Help & answers</p>
              <h2 className="mt-3 text-3xl font-light tracking-[-0.06em] sm:text-4xl">{group.title}</h2>
              <p className="mt-2 mb-5 text-sm leading-6 text-[#6f6077]">{group.intro}</p>
              <Accordion items={group.items as [string,string][]}/>
            </section>
          ))}
        </div>
        <section className="mt-12 rounded-[2rem] bg-[#171018] p-8 text-white sm:p-10">
          <p className="text-xs uppercase tracking-[0.2em] text-[#d8b9f5]">Still need help?</p>
          <h2 className="mt-3 text-3xl font-light tracking-[-0.05em]">Talk to the Beaura team.</h2>
          <p className="mt-3 text-sm leading-7 text-white/65">Use Need help? from your account to choose a topic and submit a ticket. Our support team will respond within 2 hours.</p>
          <a href="mailto:beaura.eg@gmail.com" className="mt-6 inline-flex rounded-full bg-white px-6 py-3 text-sm text-[#171018]">Email Beaura support</a>
        </section>
        <div className="mt-8 flex flex-wrap gap-5 text-sm text-[#817487]"><Link href="/" className="hover:text-purple-700">← Back to home</Link><Link href="/privacy" className="hover:text-purple-700">Privacy policy</Link><Link href="/terms" className="hover:text-purple-700">Terms & conditions</Link></div>
      </div>
    </main>
  );
}
