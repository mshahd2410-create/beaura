"use client";

type MetaEventParams = Record<string, string | number | boolean>;

declare global {
  interface Window {
    fbq?: (...args: unknown[]) => void;
    _fbq?: (...args: unknown[]) => void;
    __beauraMetaEvents?: Array<{ event: string; params?: MetaEventParams }>;
  }
}

const CONSENT_KEY = "beaura_marketing_cookie_consent";

export function trackMetaEvent(event: string, params?: MetaEventParams) {
  if (typeof window === "undefined") return false;
  if (window.localStorage.getItem(CONSENT_KEY) !== "accepted") return false;

  if (typeof window.fbq === "function") {
    window.fbq("track", event, params);
  } else {
    (window.__beauraMetaEvents ??= []).push({ event, params });
  }
  return true;
}

export function trackMetaEventOnce(
  event: string,
  dedupeKey: string,
  params?: MetaEventParams
) {
  if (typeof window === "undefined") return false;
  if (window.localStorage.getItem(CONSENT_KEY) !== "accepted") return false;

  const storageKey = `beaura_meta_event_${dedupeKey}`;
  if (window.localStorage.getItem(storageKey) === "sent") return false;

  const queued = trackMetaEvent(event, params);
  if (queued) window.localStorage.setItem(storageKey, "sent");
  return queued;
}
