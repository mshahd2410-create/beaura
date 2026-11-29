"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { supabase } from "@/lib/supabaseClient";
import { ArrowRight, MessageCircle } from "lucide-react";

export default function BrideMessagesPage() {
  const [conversations, setConversations] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let active = true;
    let channel: ReturnType<typeof supabase.channel> | null = null;

    async function init() {
      const { data: { user } } = await supabase.auth.getUser();
      if (!active) return;
      if (!user) {
        setLoading(false);
        return;
      }

      await fetchConversations();
      if (!active) return;

      channel = supabase
        .channel(`bride-inbox-${user.id}`)
        .on("postgres_changes", { event: "*", schema: "public", table: "messages" }, () => {
          if (active) void fetchConversations();
        })
        .on("postgres_changes", { event: "*", schema: "public", table: "conversations", filter: `bride_id=eq.${user.id}` }, () => {
          if (active) void fetchConversations();
        })
        .subscribe();
    }

    void init();
    return () => {
      active = false;
      if (channel) void supabase.removeChannel(channel);
    };
  }, []);

  async function fetchConversations() {
    setLoading(true);
    setLoadError(null);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      return;
    }

    const { data, error } = await supabase
      .from("conversations")
      .select(`
        id,
        created_at,
        bride_id,
        mua_id,
        messages (
          content,
          created_at,
          sender_id,
          is_read
        )
      `)
      .eq("bride_id", user.id)
      .order("created_at", { ascending: false });

    if (error) {
      console.error("Could not load bride conversations:", error);
      setLoadError(error.message || "Your conversations could not be loaded.");
      setLoading(false);
      return;
    }

    if (data) {
      const muaIds = [...new Set(data.map((conv: any) => conv.mua_id).filter(Boolean))];
      let muaProfiles: any[] = [];

      if (muaIds.length > 0) {
        const { data: profileRows, error: profileError } = await supabase
          .from("mua_profiles")
          .select("id, first_name, last_name")
          .in("id", muaIds);

        if (profileError) {
          console.error("Could not load makeup artist names:", profileError);
        } else {
          muaProfiles = profileRows || [];
        }
      }

      const normalized = data.map((conv: any) => ({
        ...conv,
        mua_profiles: muaProfiles.find((profile: any) => profile.id === conv.mua_id) || null,
        messages: (conv.messages || []).sort(
          (a: any, b: any) =>
            new Date(b.created_at).getTime() -
            new Date(a.created_at).getTime()
        ),
      }));

      setConversations(normalized);
    }

    setLoading(false);
  }

  return (
    <main className="min-h-screen overflow-x-hidden bg-[#fffafc] px-4 pb-28 pt-24 text-[#171018] sm:px-6 lg:px-8">
      <section className="mx-auto max-w-4xl space-y-5">
        <div className="rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm sm:p-8">
          <p className="text-xs uppercase tracking-[0.22em] text-purple-700">
            inbox
          </p>

          <h1 className="mt-3 text-5xl font-light leading-[0.9] tracking-[-0.08em] sm:text-7xl">
            Messages
          </h1>

          <p className="mt-4 max-w-xl text-sm leading-7 text-[#6f6077]">
            Chat with your makeup artists, ask questions, and keep all booking details in one cute place.
          </p>
        </div>

        {loading ? (
          <div className="rounded-[2rem] border border-[#eadff5] bg-white p-8 text-center text-sm text-[#6f6077] shadow-sm">
            Loading conversations…
          </div>
        ) : loadError ? (
          <div className="rounded-[2rem] border border-red-200 bg-white p-8 text-center shadow-sm">
            <h2 className="text-xl font-medium text-[#171018]">We couldn’t load your conversations.</h2>
            <p className="mx-auto mt-3 max-w-xl break-words text-sm leading-6 text-red-700">{loadError}</p>
            <button
              type="button"
              onClick={() => void fetchConversations()}
              className="mt-6 rounded-full bg-[#171018] px-6 py-3 text-sm font-medium text-white"
            >
              Try again
            </button>
          </div>
        ) : conversations.length === 0 ? (
          <div className="rounded-[2rem] border border-dashed border-[#eadff5] bg-white p-10 text-center shadow-sm">
            <div className="mx-auto grid h-14 w-14 place-items-center rounded-full bg-[#f7efff] text-purple-700">
              <MessageCircle size={22} />
            </div>

            <h2 className="mt-6 text-2xl font-light tracking-[-0.05em]">
              No messages yet.
            </h2>

            <p className="mx-auto mt-3 max-w-md text-sm leading-7 text-[#6f6077]">
              When you message an artist, your conversation will appear here.
            </p>

            <Link
              href="/bride/home"
              className="mt-7 inline-flex rounded-full bg-[#171018] px-6 py-3 text-sm font-medium text-white"
            >
              Discover artists
            </Link>
          </div>
        ) : (
          <div className="space-y-3">
            {conversations.map((conv) => {
              const lastMessage = conv.messages?.[0];
              const artistName =
                `${conv.mua_profiles?.first_name || ""} ${conv.mua_profiles?.last_name || ""}`.trim() ||
                "Makeup artist";

              const unreadCount = (conv.messages || []).filter(
                (message: any) => !message.is_read && message.sender_id !== conv.bride_id
              ).length;
              const unread = unreadCount > 0;

              return (
                <Link
                  key={conv.id}
                  href={`/bride/messages/${conv.id}`}
                  className="group block rounded-[2rem] border border-[#eadff5] bg-white p-4 shadow-sm transition hover:-translate-y-[1px] hover:shadow-md sm:p-5"
                >
                  <div className="flex items-center justify-between gap-4">
                    <div className="flex min-w-0 items-center gap-4">
                      <div className="grid h-13 w-13 shrink-0 place-items-center rounded-[1.3rem] bg-[#171018] text-sm font-medium text-white">
                        {artistName.charAt(0).toUpperCase()}
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h2 className="truncate text-lg font-medium text-[#171018]">
                            {artistName}
                          </h2>

                          {unread && (
                            <span className="inline-flex min-w-5 items-center justify-center rounded-full bg-purple-600 px-1.5 py-0.5 text-[10px] font-semibold text-white">
                              {unreadCount > 9 ? "9+" : unreadCount}
                            </span>
                          )}
                        </div>

                        <p className="mt-1 max-w-[220px] truncate text-sm text-[#6f6077] sm:max-w-md">
                          {lastMessage?.content || "No messages yet"}
                        </p>

                        <p className="mt-2 text-xs text-[#8a7d91]">
                          Started {new Date(conv.created_at).toLocaleDateString()}
                        </p>
                      </div>
                    </div>

                    <div className="grid h-10 w-10 shrink-0 place-items-center rounded-full border border-[#eadff5] text-[#171018] transition group-hover:border-purple-300 group-hover:text-purple-700">
                      <ArrowRight size={16} />
                    </div>
                  </div>
                </Link>
              );
            })}
          </div>
        )}
      </section>
    </main>
  );
}