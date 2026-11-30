import Link from "next/link";
import TopBookedArtists from "@/components/TopBookedArtists";
import LandingMoodboards from "@/components/LandingMoodboards";

export default function HomePage() {
  return (
    <main className="min-h-screen overflow-hidden bg-[#fffafc] text-[#171018]">
      <style>{`
        @keyframes marquee {
          from { transform: translateX(0); }
          to { transform: translateX(-50%); }
        }

        @keyframes floatSlow {
          0%, 100% { transform: translateY(0) rotate(-1deg); }
          50% { transform: translateY(-14px) rotate(1deg); }
        }

        @keyframes floatSoft {
          0%, 100% { transform: translateY(0) rotate(2deg); }
          50% { transform: translateY(-10px) rotate(-2deg); }
        }

        .marquee-track {
          animation: marquee 24s linear infinite;
        }

        .float-slow {
          animation: floatSlow 5s ease-in-out infinite;
        }

        .float-soft {
          animation: floatSoft 6s ease-in-out infinite;
        }
      `}</style>

      <div className="overflow-hidden bg-white text-black" aria-label="Beaura official launch announcement">
        <div className="marquee-track flex w-max items-center gap-10 whitespace-nowrap py-2.5 text-[10px] font-semibold uppercase tracking-[0.16em] sm:text-xs">
          <span>Official launch · 1 January 2027</span><span aria-hidden="true">✦</span><span>Sign up now and enjoy 10% off</span><span aria-hidden="true">✦</span>
          <span>Official launch · 1 January 2027</span><span aria-hidden="true">✦</span><span>Sign up now and enjoy 10% off</span><span aria-hidden="true">✦</span>
        </div>
      </div>

      <header className="sticky top-0 z-50 border-b border-[#eadff5] bg-[#fffafc]/95 backdrop-blur-xl">
        <div className="mx-auto flex h-[68px] max-w-7xl items-center justify-between gap-2 px-4 sm:h-[76px] sm:px-8">
          <Link href="/" className="shrink-0 text-[2rem] font-light tracking-[-0.09em] text-[#171018] sm:text-4xl">Beaura<span className="text-purple-600">.</span></Link>
          <nav aria-label="Main navigation" className="hidden items-center gap-8 text-sm text-[#6f6077] md:flex">
            <a href="#artists" className="transition hover:text-purple-700">Makeup artists</a>
            <a href="/inspiration" className="transition hover:text-purple-700">Inspiration</a>
            <a href="#occasions" className="transition hover:text-purple-700">Services</a>
            <a href="#how-it-works" className="transition hover:text-purple-700">How it works</a>
            <Link href="/about" className="transition hover:text-purple-700">About Beaura</Link>
          </nav>
          <div className="flex shrink-0 items-center gap-2 sm:gap-3">
            <details className="relative order-3 md:hidden">
              <summary aria-label="Open navigation menu" className="flex h-10 w-10 cursor-pointer list-none items-center justify-center rounded-full border border-[#eadff5] text-xl text-[#171018] focus-visible:outline focus-visible:outline-2 focus-visible:outline-purple-600">
                <span aria-hidden="true">☰</span>
              </summary>
              <nav aria-label="Mobile navigation" className="absolute right-0 top-12 z-50 flex w-56 flex-col gap-1 rounded-2xl border border-[#eadff5] bg-white p-3 text-sm text-[#6f6077] shadow-xl">
                <a href="#artists" className="rounded-xl px-3 py-3 hover:bg-[#f7efff]">Makeup artists</a>
                <a href="/inspiration" className="rounded-xl px-3 py-3 hover:bg-[#f7efff]">Inspiration</a>
                <a href="#occasions" className="rounded-xl px-3 py-3 hover:bg-[#f7efff]">Services</a>
                <a href="#how-it-works" className="rounded-xl px-3 py-3 hover:bg-[#f7efff]">How it works</a>
                <Link href="/about" className="rounded-xl px-3 py-3 hover:bg-[#f7efff]">About Beaura</Link>
              </nav>
            </details>
            <Link href="/login" className="order-1 hidden rounded-full px-2.5 py-2.5 text-xs text-[#171018] transition hover:bg-[#f1e5ff] md:inline-flex md:px-4 md:text-sm">Log in</Link>
            <Link href="/register" className="order-2 whitespace-nowrap rounded-full bg-[#171018] px-3.5 py-2.5 text-[11px] text-white transition hover:bg-purple-700 sm:px-5 sm:text-sm">Create account</Link>
          </div>
        </div>
      </header>

      <section className="relative overflow-hidden bg-[#fffafc] px-5 py-12 sm:px-8 sm:py-20 lg:py-24">
        <div className="mx-auto grid max-w-7xl items-center gap-10 lg:grid-cols-[0.9fr_1.1fr] lg:gap-16">
          <div className="relative z-10">
            <p className="mb-6 flex items-center gap-3 text-[10px] font-medium uppercase tracking-[0.28em] text-purple-700 sm:text-xs"><span className="h-px w-8 bg-purple-500" />The beauty edit · Egypt</p>
            <h1 className="max-w-2xl text-[clamp(3.25rem,11vw,7.75rem)] font-light leading-[0.88] tracking-[-0.065em]">Good makeup is <span className="text-purple-600">personal.</span></h1>
            <p className="mt-7 max-w-lg text-base leading-7 text-[#655968] sm:mt-9 sm:text-lg sm:leading-8">Your face. Your taste. Your artist. Discover makeup artists across Egypt, explore their real work and find the one who gets your look.</p>
            <div className="mt-8 flex flex-wrap items-center gap-x-7 gap-y-4">
              <Link href="/register/bride" className="inline-flex items-center gap-3 border-b border-purple-600 pb-2 text-sm font-medium text-purple-700 transition hover:gap-5">Find your artist <span aria-hidden="true">↗</span></Link>
              <Link href="/register/mua" className="text-sm text-[#6f6077] transition hover:text-purple-700">Are you a makeup artist?</Link>
            </div>
            <p className="mt-12 text-[10px] uppercase tracking-[0.2em] text-[#9a8ca2] sm:mt-16">Real artists · Real portfolios · Your kind of beauty</p>
          </div>
          <div className="relative mx-auto w-full max-w-[620px] pb-12 pl-5 sm:pl-10">
            <div className="absolute bottom-0 left-0 h-[42%] w-[48%] bg-[#eadcff]" />
            <div className="relative z-10 ml-auto w-[88%] overflow-hidden"><img src="/Landing/hero-bride.jpg" alt="Bridal makeup look from the Beaura beauty edit" className="aspect-[4/5] w-full object-cover" /></div>
            <div className="absolute bottom-0 left-0 z-20 w-[42%] overflow-hidden border-[6px] border-[#fffafc] sm:border-[10px]"><img src="/Landing/artist.jpg" alt="Makeup artist at work" className="aspect-[4/5] w-full object-cover" /></div>
            <p className="absolute right-0 top-4 z-20 [writing-mode:vertical-rl] text-[9px] uppercase tracking-[0.24em] text-purple-700 sm:right-1 sm:top-8">Beauty, by your rules</p>
            <p className="absolute bottom-1 right-[13%] z-20 text-[10px] uppercase tracking-[0.16em] text-[#6f6077]">01 / The Beaura edit</p>
          </div>
        </div>
      </section>

      <section className="border-y border-[#eadff5] bg-white px-5 py-7 sm:px-8">
        <div className="mx-auto grid max-w-7xl gap-6 sm:grid-cols-3">
          <div className="border-l-2 border-purple-300 pl-4"><p className="text-[10px] uppercase tracking-[0.2em] text-purple-700">01</p><p className="mt-2 text-sm font-medium text-[#171018]">Browse artist portfolios</p><p className="mt-1 text-xs text-[#827587]">See the work, not just the words</p></div>
          <div className="border-l-2 border-[#e9b8d0] pl-4"><p className="text-[10px] uppercase tracking-[0.2em] text-[#a44c78]">02</p><p className="mt-2 text-sm font-medium text-[#171018]">Compare the details</p><p className="mt-1 text-xs text-[#827587]">Services, prices and locations</p></div>
          <div className="border-l-2 border-purple-300 pl-4"><p className="text-[10px] uppercase tracking-[0.2em] text-purple-700">03</p><p className="mt-2 text-sm font-medium text-[#171018]">Make your move</p><p className="mt-1 text-xs text-[#827587]">Send a booking request on Beaura</p></div>
        </div>
      </section>

      <section id="artists" className="scroll-mt-28 px-5 py-24 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="mb-10 flex min-w-0 flex-col justify-between gap-6 md:flex-row md:items-end">
            <div>
              <p className="text-xs uppercase tracking-[0.22em] text-purple-700">The artists</p>
              <h2 className="mt-4 max-w-3xl text-[clamp(2.5rem,7vw,4.5rem)] font-light leading-[0.95] tracking-[-0.075em]">Meet your next makeup artist.</h2>
              <p className="mt-5 max-w-2xl text-sm leading-7 text-[#6f6077]">Different hands, different styles. Find the work that feels like you.</p>
            </div>
            <Link href="/bride/home" className="inline-flex w-fit items-center gap-3 rounded-full bg-[#171018] px-6 py-3.5 text-sm text-white transition hover:bg-purple-700">Browse all artists <svg aria-hidden="true" viewBox="0 0 16 16" className="h-4 w-4 text-purple-300" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 13 13 3M5 3h8v8" /></svg></Link>
          </div>
          <TopBookedArtists />
        </div>
      </section>

      <LandingMoodboards />

      <section id="occasions" className="scroll-mt-28 bg-[#f1e5ff] px-5 py-20 sm:px-8 sm:py-24">
        <div className="mx-auto max-w-7xl">
          <div className="mb-12 max-w-2xl">
            <p className="text-xs uppercase tracking-[0.22em] text-purple-700">The occasion edit</p>
            <h2 className="mt-4 text-[clamp(2.4rem,7vw,3.75rem)] font-light leading-[0.95] tracking-[-0.075em]">What are we getting ready for?</h2>
            <p className="mt-5 text-sm leading-7 text-[#655968]">A few moments, a few different looks. Start with what’s coming up.</p>
          </div>
          <div className="grid grid-cols-2 gap-3 sm:gap-5 lg:grid-cols-4">
            {[
              {title:"Bridal makeup",desc:"For your wedding day and bridal trials.",image:"/Landing/bridal.jpg"},
              {title:"Engagement makeup",desc:"For your engagement and katb ketab.",image:"/Landing/engagement.jpg"},
              {title:"Soirée makeup",desc:"For parties, dinners and celebrations.",image:"/Landing/soiree.jpg"},
              {title:"Photoshoot makeup",desc:"For professional photos and special shoots.",image:"/Landing/photoshoot.jpg"}
            ].map((item,index)=>(
              <Link key={item.title} href="/bride/home" className="group flex h-full flex-col">
                <div className="relative overflow-hidden">
                  <img src={item.image} alt={item.title} className="aspect-[4/5] w-full object-cover transition duration-700 group-hover:scale-[1.03]"/>
                  <span className="absolute left-3 top-3 bg-white px-2.5 py-1.5 text-[9px] uppercase tracking-[0.16em] text-purple-700">0{index+1}</span>
                </div>
                <div className="flex flex-1 flex-col border-b border-[#d9cbe6] px-1 pb-4 pt-4 sm:px-2 sm:pb-5">
                  <h3 className="text-sm font-medium leading-tight tracking-[-0.03em] text-[#171018] sm:text-xl sm:font-light sm:tracking-[-0.045em]">{item.title}</h3>
                  <p className="mt-2 text-[10px] leading-4 text-[#6f6077] sm:text-xs sm:leading-5">{item.desc}</p>
                  <span className="mt-3 inline-flex items-center gap-1 text-[10px] font-medium text-purple-700 sm:gap-2 sm:text-xs">Explore artists <svg aria-hidden="true" viewBox="0 0 16 16" className="h-3.5 w-3.5 text-purple-700" fill="none" stroke="currentColor" strokeWidth="1.7" strokeLinecap="round" strokeLinejoin="round"><path d="M3 13 13 3M5 3h8v8" /></svg></span>
                </div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      <section id="how-it-works" className="scroll-mt-28 px-5 py-24 sm:px-8">
        <div className="mx-auto grid max-w-7xl gap-12 lg:grid-cols-[0.85fr_1.15fr] lg:items-center">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-purple-700">How booking works</p>
            <h2 className="mt-4 text-[clamp(2.4rem,7vw,3.75rem)] font-light leading-[0.95] tracking-[-0.075em]">The right artist is closer than you think.</h2>
            <p className="mt-6 max-w-lg text-sm leading-7 text-[#6f6077]">Find a style you love, check the details, and send your booking request. No endless searching through DMs.</p>
            <Link href="/bride/home" className="mt-8 inline-flex rounded-full border border-[#d9cbe6] bg-white px-6 py-3.5 text-sm text-[#171018] transition hover:border-purple-400 hover:text-purple-700">Start exploring</Link>
          </div>
          <div className="divide-y divide-[#eadff5] border-y border-[#eadff5]">
            {[
              ["01","Choose your artist","Browse portfolios, locations, services and prices."],
              ["02","Choose your service and date","Review the details and send your booking request."],
              ["03","Track your booking","See updates, communicate with your artist and follow your booking status."]
            ].map(([number,title,desc])=>(
              <div key={number} className="flex gap-5 py-6 sm:py-8">
                <span className="pt-1 text-xs tracking-[0.18em] text-purple-700">{number}</span>
                <div><h3 className="text-xl font-medium tracking-[-0.03em]">{title}</h3><p className="mt-2 text-sm leading-6 text-[#6f6077]">{desc}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="px-5 pb-24 sm:px-8">
        <div className="mx-auto grid max-w-7xl overflow-hidden bg-[#171018] text-white md:grid-cols-[1fr_0.8fr]">
          <div className="p-8 sm:p-12 lg:p-16">
            <p className="text-xs uppercase tracking-[0.22em] text-[#d8b9f5]">For makeup artists</p>
            <h2 className="mt-5 max-w-xl text-5xl font-light leading-[0.95] tracking-[-0.07em] md:text-6xl">Showcase your work. Reach new clients.</h2>
            <p className="mt-6 max-w-lg text-sm leading-7 text-white/65">Create your Beaura profile, add your portfolio and services, set your prices, and manage booking requests in one place.</p>
            <Link href="/register/mua" className="mt-8 inline-flex rounded-full bg-white px-7 py-3.5 text-sm text-[#171018] transition hover:bg-[#f1e5ff]">Join Beaura as an artist</Link>
          </div>
          <div className="relative min-h-[320px]">
            <img src="/Landing/artist.jpg" alt="Makeup artist at work" className="absolute inset-0 h-full w-full object-cover"/>
            <div className="absolute inset-0 bg-gradient-to-t from-[#171018]/50 to-transparent"/>
            <div className="absolute bottom-6 left-6 border-l-2 border-purple-500 bg-white/90 px-5 py-4 text-[#171018] backdrop-blur">
              <p className="text-xs uppercase tracking-[0.16em] text-purple-700">Your space on Beaura</p>
              <p className="mt-1 text-lg">Portfolio · Services · Bookings</p>
            </div>
          </div>
        </div>
      </section>

      <section className="bg-white px-5 py-20 sm:px-8">
        <div className="mx-auto flex max-w-7xl flex-col items-center justify-between gap-8 border-y border-[#eadff5] px-2 py-12 text-center md:flex-row md:text-left lg:px-4">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-purple-700">Your next look</p>
            <h2 className="mt-3 text-4xl font-light tracking-[-0.06em] md:text-5xl">Seen a look that feels like you?</h2>
            <p className="mt-3 text-sm leading-6 text-[#655968]">Explore the artist’s work, check their details and reach out when you’re ready.</p>
          </div>
          <Link href="/bride/home" className="shrink-0 rounded-full bg-[#171018] px-8 py-4 text-sm text-white transition hover:bg-purple-700">Find an artist</Link>
        </div>
      </section>

      <footer className="border-t border-[#eadff5] bg-white px-5 py-12 sm:px-8">
        <div className="mx-auto max-w-7xl">
          <div className="grid gap-10 sm:grid-cols-2 lg:grid-cols-[1.3fr_1fr_1fr]">
            <div><Link href="/" className="text-4xl font-light tracking-[-0.09em]">Beaura<span className="text-purple-600">.</span></Link><p className="mt-4 max-w-sm text-sm leading-7 text-[#6f6077]">A better way to find the artist behind the look.</p></div>
            <div><p className="text-xs uppercase tracking-[0.18em] text-purple-700">Explore</p><div className="mt-4 flex flex-col gap-3 text-sm text-[#6f6077]"><a href="#artists" className="hover:text-purple-700">Makeup artists</a><a href="#occasions" className="hover:text-purple-700">Services</a><a href="#how-it-works" className="hover:text-purple-700">How it works</a><Link href="/register/mua" className="hover:text-purple-700">Join as an artist</Link></div></div>
            <div><p className="text-xs uppercase tracking-[0.18em] text-purple-700">Beaura</p><div className="mt-4 flex flex-col gap-3 text-sm text-[#6f6077]"><Link href="/about" className="hover:text-purple-700">About us</Link><Link href="/contact" className="hover:text-purple-700">Contact</Link><Link href="/faqs" className="hover:text-purple-700">FAQs</Link><Link href="/privacy" className="hover:text-purple-700">Privacy</Link><Link href="/terms" className="hover:text-purple-700">Terms</Link></div></div>
          </div>
          <div className="mt-10 border-t border-[#eadff5] pt-6 text-xs text-[#8a7d91]">© {new Date().getFullYear()} Beaura Egypt. All rights reserved.</div>
        </div>
      </footer>
    </main>
  );
}
