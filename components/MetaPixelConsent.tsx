"use client";

import { useEffect, useRef, useState } from "react";
import Script from "next/script";
import Link from "next/link";
import { usePathname } from "next/navigation";

const META_PIXEL_ID = "1915443633149278";
const CONSENT_KEY = "beaura_marketing_cookie_consent";
type Consent = "accepted" | "rejected" | null;

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: (...args: unknown[]) => void;
  }
}

export default function MetaPixelConsent() {
  const pathname = usePathname();
  const [consent, setConsent] = useState<Consent>(null);
  const [preferencesOpen, setPreferencesOpen] = useState(false);
  const [preferencesLoaded, setPreferencesLoaded] = useState(false);
  const [pixelReady, setPixelReady] = useState(false);
  const lastTrackedPath = useRef<string | null>(null);

  useEffect(() => {
    const saved = window.localStorage.getItem(CONSENT_KEY);
    if (saved === "accepted" || saved === "rejected") {
      setConsent(saved);
    }
    setPreferencesLoaded(true);
  }, []);

  useEffect(() => {
    if (consent !== "accepted" || !pixelReady || !pathname) return;
    if (lastTrackedPath.current === pathname) return;

    lastTrackedPath.current = pathname;
    window.fbq?.("track", "PageView");
  }, [consent, pathname, pixelReady]);

  function saveConsent(value: Exclude<Consent, null>) {
    window.localStorage.setItem(CONSENT_KEY, value);
    setConsent(value);
    setPreferencesOpen(false);
    if (value === "rejected") setPixelReady(false);
  }

  return (
    <>
      {consent === "accepted" && (
        <>
          <Script id="beaura-meta-pixel-bootstrap" strategy="afterInteractive">
            {`!function(f,b,e,v,n,t,s)
{if(f.fbq)return;n=f.fbq=function(){n.callMethod?
n.callMethod.apply(n,arguments):n.queue.push(arguments)};
if(!f._fbq)f._fbq=n;n.push=n;n.loaded=!0;n.version='2.0';
n.queue=[];t=b.createElement(e);t.async=!0;t.src=v;
s=b.getElementsByTagName(e)[0];s.parentNode.insertBefore(t,s)}
(window, document,'script','https://connect.facebook.net/en_US/fbevents.js');
fbq('init', '${META_PIXEL_ID}');`}
          </Script>
          <Script
            id="beaura-meta-pixel-library"
            src="https://connect.facebook.net/en_US/fbevents.js"
            strategy="afterInteractive"
            onReady={() => setPixelReady(true)}
          />
        </>
      )}

      {preferencesLoaded && (consent === null || preferencesOpen) && (
        <div
          role="dialog"
          aria-modal="false"
          aria-labelledby="beaura-cookie-title"
          className="fixed inset-x-3 bottom-3 z-[100] mx-auto max-w-2xl rounded-2xl border border-[#eadff5] bg-white p-5 shadow-2xl sm:inset-x-auto sm:bottom-5 sm:right-5"
        >
          <h2 id="beaura-cookie-title" className="text-base font-semibold text-[#171018]">
            Your privacy choices
          </h2>
          <p className="mt-2 text-sm leading-6 text-[#6f6077]">
            Beaura uses essential technologies to keep the website working. With your permission,
            we also use Meta Pixel to measure visits and improve our advertising. You can accept or
            reject marketing tracking. You can change this choice at any time.
            {" "}
            <Link href="/privacy" className="underline underline-offset-2">
              Privacy policy
            </Link>
          </p>
          <div className="mt-4 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => saveConsent("accepted")}
              className="rounded-full bg-[#171018] px-5 py-2.5 text-sm font-medium text-white transition hover:opacity-90"
            >
              Accept marketing cookies
            </button>
            <button
              type="button"
              onClick={() => saveConsent("rejected")}
              className="rounded-full border border-[#eadff5] px-5 py-2.5 text-sm font-medium text-[#493b50] transition hover:bg-[#f7efff]"
            >
              Reject non-essential
            </button>
          </div>
        </div>
      )}

      {preferencesLoaded && consent !== null && !preferencesOpen && (
        <button
          type="button"
          onClick={() => setPreferencesOpen(true)}
          className="fixed bottom-3 left-3 z-[90] rounded-full border border-[#eadff5] bg-white/95 px-3 py-2 text-xs text-[#6f6077] shadow-md transition hover:bg-[#f7efff]"
          aria-label="Open cookie preferences"
        >
          Cookie settings
        </button>
      )}
    </>
  );
}
