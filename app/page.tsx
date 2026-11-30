import Link from "next/link";
import TopBookedArtists from "@/components/TopBookedArtists";
import LandingMoodboards from "@/components/LandingMoodboards";
import LandingHeroImage from "@/components/LandingHeroImage";

const steps = [
  { number: "01", title: "Explore artists", copy: "Browse portfolios and find a style you love." },
  { number: "02", title: "Compare the details", copy: "Check services, prices and the areas each artist covers." },
  { number: "03", title: "Send a request", copy: "Choose your service and date, then contact the artist through Beaura." },
];

export default function HomePage() {
  return (
    <main className="min-h-screen bg-white text-[#211a25]">
      <div className="bg-[#261b31] px-4 py-2 text-center text-[11px] font-medium tracking-[0.04em] text-white sm:text-xs">
        Official launch · 1 January 2027 <span className="mx-2 text-[#c9b4e8]">|</span> Sign up now and enjoy 10% off
      </div>

      <header className="sticky top-0 z-50 border-b border-[#eee9f1] bg-white/95 backdrop-blur">
        <div className="mx-auto flex h-[70px] max-w-[1360px] items-center justify-between gap-4 px-5 sm:px-8 lg:h-[82px] lg:px-12">
          <Link href="/" aria-label="Beaura home" className="shrink-0 text-[2rem] font-semibold leading-none tracking-[-0.075em] text-[#24182d] sm:text-[2.25rem]">
            beaura<span className="text-[#8056c7]">.</span>
          </Link>

          <nav aria-label="Main navigation" className="hidden items-center gap-8 text-[13px] font-medium text-[#514858] lg:flex">
            <a href="#artists" className="transition-colors hover:text-[#8056c7]">Find an artist</a>
            <Link href="/inspiration" className="transition-colors hover:text-[#8056c7]">Inspiration</Link>
            <a href="#how-it-works" className="transition-colors hover:text-[#8056c7]">How it works</a>
            <Link href="/about" className="transition-colors hover:text-[#8056c7]">About Beaura</Link>
          </nav>

          <div className="flex shrink-0 items-center gap-2 sm:gap-4">
            <Link href="/login" className="hidden px-2 py-3 text-[13px] font-medium text-[#514858] transition-colors hover:text-[#8056c7] sm:inline-flex">Log in</Link>
            <Link href="/register" className="inline-flex min-h-10 items-center justify-center bg-[#8056c7] px-4 text-[12px] font-semibold text-white transition-colors hover:bg-[#6841ad] sm:px-5 sm:text-[13px]">Create account</Link>
            <details className="relative lg:hidden">
              <summary aria-label="Open navigation menu" className="grid h-10 w-10 cursor-pointer list-none place-items-center border border-[#e7e0eb] text-xl text-[#302637]">☰</summary>
              <nav aria-label="Mobile navigation" className="absolute right-0 top-12 z-50 flex w-60 flex-col border border-[#eee9f1] bg-white p-2 text-sm text-[#514858] shadow-xl">
                <a href="#artists" className="px-4 py-3 hover:bg-[#f7f3fb]">Find an artist</a>
                <Link href="/inspiration" className="px-4 py-3 hover:bg-[#f7f3fb]">Inspiration</Link>
                <a href="#how-it-works" className="px-4 py-3 hover:bg-[#f7f3fb]">How it works</a>
                <Link href="/about" className="px-4 py-3 hover:bg-[#f7f3fb]">About Beaura</Link>
                <Link href="/login" className="px-4 py-3 hover:bg-[#f7f3fb]">Log in</Link>
              </nav>
            </details>
          </div>
        </div>
      </header>

      <section className="border-b border-[#eee9f1]">
        <div className="mx-auto grid max-w-[1360px] items-center gap-12 px-5 py-12 sm:px-8 sm:py-16 lg:grid-cols-[0.95fr_1.05fr] lg:gap-20 lg:px-12 lg:py-20">
          <div className="max-w-[620px]">
            <p className="mb-6 text-[10px] font-semibold uppercase tracking-[0.22em] text-[#8056c7] sm:text-[11px]">Beaura · Makeup artists in Egypt</p>
            <h1 className="font-serif text-[clamp(3.25rem,7.4vw,6.8rem)] font-normal leading-[0.98] tracking-[-0.055em] text-[#261b31]">
              Find the artist behind <span className="italic text-[#8056c7]">your look.</span>
            </h1>
            <p className="mt-7 max-w-[500px] text-[15px] leading-7 text-[#655b6b] sm:text-base sm:leading-8">
              Discover makeup artists across Egypt. Explore their portfolios, compare services and prices, and send a booking request when you find your match.
            </p>
            <div className="mt-8 flex flex-col gap-3 sm:flex-row sm:items-center">
              <Link href="/bride/home" className="inline-flex min-h-12 items-center justify-center bg-[#8056c7] px-7 text-sm font-semibold text-white transition-colors hover:bg-[#6841ad]">
                Explore makeup artists <span aria-hidden="true" className="ml-3 text-base">↗</span>
              </Link>
              <Link href="/register/mua" className="inline-flex min-h-12 items-center justify-center border border-[#d9d0e0] px-7 text-sm font-semibold text-[#34283d] transition-colors hover:border-[#8056c7] hover:text-[#8056c7]">
                I’m a makeup artist
              </Link>
            </div>
            <div className="mt-10 flex flex-wrap gap-x-7 gap-y-3 border-t border-[#eee9f1] pt-5 text-[11px] font-medium text-[#655b6b] sm:text-xs">
              <span>Artist portfolios</span>
              <span>Service & price details</span>
              <span>Booking requests</span>
            </div>
          </div>
          <div className="mx-auto w-full max-w-[590px] lg:ml-auto">
            <LandingHeroImage />
          </div>
        </div>
      </section>

      <section id="artists" className="scroll-mt-24">
        <TopBookedArtists />
      </section>

      <section className="border-y border-[#eee9f1] bg-[#f8f6fa]">
        <div className="mx-auto grid max-w-[1360px] gap-6 px-5 py-9 sm:grid-cols-3 sm:gap-10 sm:px-8 lg:px-12">
          {steps.map((step) => (
            <div key={step.number} className="flex gap-4">
              <span className="pt-0.5 text-[11px] font-semibold tracking-[0.12em] text-[#8056c7]">{step.number}</span>
              <div>
                <h2 className="text-sm font-semibold text-[#302637]">{step.title}</h2>
                <p className="mt-1.5 max-w-xs text-[13px] leading-6 text-[#746b79]">{step.copy}</p>
              </div>
            </div>
          ))}
        </div>
      </section>

      <LandingMoodboards />

      <section id="how-it-works" className="scroll-mt-24 bg-[#261b31] text-white">
        <div className="mx-auto grid max-w-[1360px] gap-10 px-5 py-14 sm:px-8 sm:py-20 lg:grid-cols-[0.9fr_1.1fr] lg:items-center lg:gap-20 lg:px-12">
          <div>
            <p className="text-[10px] font-semibold uppercase tracking-[0.2em] text-[#c9b4e8]">For makeup artists</p>
            <h2 className="mt-5 max-w-xl font-serif text-[clamp(2.6rem,5.5vw,4.6rem)] leading-[1.02] tracking-[-0.04em]">Let your work do the talking.</h2>
            <p className="mt-5 max-w-lg text-sm leading-7 text-white/70">Create your Beaura profile, showcase your portfolio, list your services and prices, and manage booking requests from clients.</p>
            <Link href="/register/mua" className="mt-8 inline-flex min-h-12 items-center bg-white px-7 text-sm font-semibold text-[#261b31] transition-colors hover:bg-[#eee7fb]">Join Beaura as an artist <span aria-hidden="true" className="ml-3">↗</span></Link>
          </div>
          <div className="relative aspect-[16/10] overflow-hidden bg-[#51435d]">
            <img src="/Landing/artist.jpg" alt="A makeup artist working with a client" loading="lazy" className="h-full w-full object-cover object-center" />
          </div>
        </div>
      </section>

      <footer className="bg-white">
        <div className="mx-auto grid max-w-[1360px] gap-10 px-5 py-12 sm:grid-cols-2 sm:px-8 lg:grid-cols-[1.4fr_1fr_1fr] lg:px-12 lg:py-16">
          <div>
            <Link href="/" className="text-[2.25rem] font-semibold leading-none tracking-[-0.075em] text-[#24182d]">beaura<span className="text-[#8056c7]">.</span></Link>
            <p className="mt-4 max-w-sm text-sm leading-7 text-[#746b79]">A simpler way to discover makeup artists and arrange your next appointment.</p>
          </div>
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8056c7]">Explore</h2>
            <div className="mt-5 flex flex-col gap-3 text-sm text-[#655b6b]">
              <a href="#artists" className="hover:text-[#8056c7]">Makeup artists</a>
              <Link href="/inspiration" className="hover:text-[#8056c7]">Inspiration</Link>
              <a href="#how-it-works" className="hover:text-[#8056c7]">For artists</a>
            </div>
          </div>
          <div>
            <h2 className="text-[11px] font-semibold uppercase tracking-[0.16em] text-[#8056c7]">Beaura</h2>
            <div className="mt-5 flex flex-col gap-3 text-sm text-[#655b6b]">
              <Link href="/about" className="hover:text-[#8056c7]">About us</Link>
              <Link href="/contact" className="hover:text-[#8056c7]">Contact</Link>
              <Link href="/faqs" className="hover:text-[#8056c7]">FAQs</Link>
              <Link href="/privacy" className="hover:text-[#8056c7]">Privacy</Link>
              <Link href="/terms" className="hover:text-[#8056c7]">Terms</Link>
            </div>
          </div>
        </div>
        <div className="border-t border-[#eee9f1]">
          <div className="mx-auto flex max-w-[1360px] flex-col gap-2 px-5 py-5 text-[11px] text-[#8b828f] sm:flex-row sm:items-center sm:justify-between sm:px-8 lg:px-12">
            <span>© {new Date().getFullYear()} Beaura Egypt. All rights reserved.</span>
            <span>Made for finding your artist.</span>
          </div>
        </div>
      </footer>
    </main>
  );
}
