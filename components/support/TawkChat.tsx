"use client";

import { useCallback, useEffect, useState } from "react";
import { MessageCircle, X } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

const DISMISSED_KEY = "beaura_live_chat_dismissed";

declare global {
  interface Window {
    Tawk_API?: any;
    Tawk_LoadStart?: Date;
  }
}

export default function TawkChat() {
  const [dismissed, setDismissed] = useState(true);
  const [ready, setReady] = useState(false);

  const openChat = useCallback(() => {
    window.localStorage.removeItem(DISMISSED_KEY);
    setDismissed(false);
    window.Tawk_API?.showWidget?.();
    window.Tawk_API?.maximize?.();
  }, []);

  useEffect(() => {
    setDismissed(window.localStorage.getItem(DISMISSED_KEY) === "1");

    const handleOpenRequest = () => openChat();
    window.addEventListener("beaura:open-live-chat", handleOpenRequest);

    let cancelled = false;
    let script: HTMLScriptElement | null = null;

    async function loadTawk() {
      const {
        data: { user },
      } = await supabase.auth.getUser();

      if (cancelled) return;

      let name = "Guest";
      let email = "";

      if (user) {
        email = user.email || "";

        const { data: bride } = await supabase
          .from("bride_profiles")
          .select("first_name,last_name,email")
          .eq("id", user.id)
          .maybeSingle();

        const { data: mua } = await supabase
          .from("mua_profiles")
          .select("first_name,last_name")
          .eq("id", user.id)
          .maybeSingle();

        if (bride) {
          name = `${bride.first_name || ""} ${bride.last_name || ""}`.trim();
          email = bride.email || email;
        }

        if (mua) {
          name = `${mua.first_name || ""} ${mua.last_name || ""}`.trim();
        }
      }

      if (cancelled) return;

      window.Tawk_API = window.Tawk_API || {};
      window.Tawk_LoadStart = new Date();
      window.Tawk_API.visitor = { name, email };

      window.Tawk_API.onLoad = () => {
        if (cancelled) return;
        setReady(true);
        window.Tawk_API?.hideWidget?.();
        if (window.localStorage.getItem(DISMISSED_KEY) !== "1") {
          window.Tawk_API?.showWidget?.();
        }
      };

      script = document.createElement("script");
      script.async = true;
      script.src = "https://embed.tawk.to/6a25e143a4e2b61c33fca4ef/1jqhvfs24";
      script.charset = "UTF-8";
      script.setAttribute("crossorigin", "*");
      document.body.appendChild(script);
    }

    void loadTawk();

    return () => {
      cancelled = true;
      window.removeEventListener("beaura:open-live-chat", handleOpenRequest);
      if (script?.parentNode) script.parentNode.removeChild(script);
    };
  }, [openChat]);

  function dismissChat() {
    window.localStorage.setItem(DISMISSED_KEY, "1");
    setDismissed(true);
    window.Tawk_API?.hideWidget?.();
    window.Tawk_API?.minimize?.();
  }

  if (dismissed) return null;

  return (
    <div className="fixed bottom-5 right-5 z-[80] flex items-center gap-1 rounded-full bg-[#171018] p-1.5 pl-4 text-white shadow-xl">
      <button
        type="button"
        onClick={openChat}
        className="inline-flex min-h-10 items-center gap-2 text-sm font-medium"
        aria-label="Open Beaura live chat"
      >
        <MessageCircle size={17} />
        {ready ? "Chat with us" : "Live chat"}
      </button>
      <button
        type="button"
        onClick={dismissChat}
        className="grid h-9 w-9 shrink-0 place-items-center rounded-full text-white/80 transition hover:bg-white/15 hover:text-white"
        aria-label="Hide live chat button"
        title="Hide live chat"
      >
        <X size={17} />
      </button>
    </div>
  );
}
