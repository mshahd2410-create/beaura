"use client";

import { useEffect, useState } from "react";
import { Star, Sparkles } from "lucide-react";
import { supabase } from "@/lib/supabaseClient";

type Review = {
  rating: number;
  review_text: string | null;
  comment: string | null;
  created_at: string | null;
  bride_id: string;
};

export default function ReviewsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [reviews, setReviews] = useState<Review[]>([]);

  useEffect(() => {
    loadReviews();
  }, []);

  async function loadReviews() {
    setLoading(true);
    setError("");
    try {
      const { data: { user } } = await supabase.auth.getUser();
      if (!user) {
        setError("Please sign in to view your reviews.");
        return;
      }

      const { data, error: queryError } = await supabase
        .from("mua_reviews")
        .select("rating, review_text, comment, created_at, bride_id")
        .eq("mua_id", user.id)
        .order("created_at", { ascending: false });

      if (queryError) throw queryError;
      setReviews((data || []) as Review[]);
    } catch (err: any) {
      setError(err?.message || "Could not load your reviews.");
    } finally {
      setLoading(false);
    }
  }

  const ratings = reviews
    .map((review) => Number(review.rating))
    .filter((rating) => Number.isFinite(rating) && rating >= 1 && rating <= 5);
  const average = ratings.length
    ? ratings.reduce((sum, rating) => sum + rating, 0) / ratings.length
    : 0;

  return (
    <main className="space-y-6">
      <div className="rounded-[28px] border border-[#eadff5] bg-white p-6 shadow-[0_14px_40px_rgba(17,16,24,0.05)]">
        <p className="text-[11px] font-medium uppercase tracking-[0.24em] text-violet-500">
          reviews
        </p>
        <h1 className="mt-2 text-3xl font-semibold tracking-[-0.03em] text-[#171018]">
          Client reviews
        </h1>
        <p className="mt-2 max-w-2xl text-sm leading-6 text-[#6B6476]">
          Feedback from brides after their completed Beaura bookings.
        </p>
      </div>

      <div className="grid gap-4 sm:grid-cols-2">
        <StatCard
          title="Average rating"
          value={ratings.length ? average.toFixed(1) : "—"}
          subtitle={ratings.length ? "Based on submitted star ratings" : "No ratings yet"}
        />
        <StatCard
          title="Total reviews"
          value={String(ratings.length)}
          subtitle={ratings.length === 1 ? "Bride review" : "Bride reviews"}
        />
      </div>

      {error && (
        <div className="rounded-2xl border border-red-100 bg-red-50 p-4 text-sm text-red-700">
          {error}
        </div>
      )}

      {loading ? (
        <div className="rounded-[28px] border border-[#eadff5] bg-white p-8 text-sm text-[#6B6476]">
          Loading your reviews…
        </div>
      ) : reviews.length === 0 ? (
        <div className="rounded-[28px] border border-[#eadff5] bg-white p-6 shadow-[0_14px_40px_rgba(17,16,24,0.05)] sm:p-8">
          <div className="rounded-[28px] border border-dashed border-gray-200 bg-[#FCFBFF] px-6 py-16 text-center">
            <div className="mx-auto flex h-14 w-14 items-center justify-center rounded-full bg-[#F3EEFF] text-violet-600">
              <Star size={20} />
            </div>
            <h2 className="mt-5 text-xl font-semibold tracking-[-0.02em] text-[#171018]">
              No reviews yet
            </h2>
            <p className="mx-auto mt-2 max-w-md text-sm leading-6 text-[#6B6476]">
              When brides review their completed bookings, their ratings and written feedback will appear here.
            </p>
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          {reviews.map((review, index) => {
            const text = (review.review_text || review.comment || "").trim();
            return (
              <article key={review.bride_id + "-" + index} className="rounded-[24px] border border-[#eadff5] bg-white p-5 shadow-[0_10px_30px_rgba(17,16,24,0.04)]">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div className="flex items-center gap-1" aria-label={`${review.rating} out of 5 stars`}>
                    {Array.from({ length: 5 }, (_, i) => (
                      <Star key={i} size={17} className={i < Number(review.rating) ? "fill-[#d4a843] text-[#d4a843]" : "text-gray-200"} />
                    ))}
                    <span className="ml-2 text-sm font-semibold text-[#171018]">{Number(review.rating).toFixed(1)}</span>
                  </div>
                  <p className="text-xs text-[#8a7d91]">
                    {review.created_at ? new Date(review.created_at).toLocaleDateString("en-EG", { day: "numeric", month: "short", year: "numeric" }) : ""}
                  </p>
                </div>
                {text ? (
                  <p className="mt-4 whitespace-pre-wrap text-sm leading-7 text-[#51465a]">{text}</p>
                ) : (
                  <p className="mt-4 text-sm italic text-[#8a7d91]">Star rating only — no written comment.</p>
                )}
              </article>
            );
          })}
        </div>
      )}

      <div className="flex items-center gap-2 text-xs text-[#8a7d91]">
        <Sparkles size={14} />
        Your public profile rating is calculated from all submitted star ratings.
      </div>
    </main>
  );
}

function StatCard({
  title,
  value,
  subtitle,
}: {
  title: string;
  value: string;
  subtitle: string;
}) {
  return (
    <div className="rounded-[24px] border border-[#eadff5] bg-white p-5 shadow-[0_14px_40px_rgba(17,16,24,0.05)]">
      <p className="text-xs uppercase tracking-[0.18em] text-[#7B7388]">{title}</p>
      <p className="mt-3 text-3xl font-semibold tracking-[-0.03em] text-[#171018]">{value}</p>
      <p className="mt-2 text-sm leading-6 text-[#6B6476]">{subtitle}</p>
    </div>
  );
}
