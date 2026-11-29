"use client";

import { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import {
  CalendarDays,
  CircleDollarSign,
  Sparkles,
  Clock3,
  ArrowRight,
  Star,
  CheckCircle2,
  Wallet,
  MessageCircle,
} from "lucide-react";
import { supabase } from "@/lib/supabaseClient";
import SupportHelpButton from "@/components/support/SupportHelpButton";

type Booking = {
  id: string;
  bride_id: string;
  booking_date: string | null;
  booking_time: string | null;
  status: string | null;
  total_amount?: number | null;
  total_price?: number | null;
  service_price?: number | null;
  platform_fee?: number | null;
  mua_payout?: number | null;
  completed_by_mua?: boolean | null;
  mua_completed_at?: string | null;
  created_at?: string | null;
  bride_profiles?: {
    first_name?: string | null;
    last_name?: string | null;
  } | null;
};

type MuaProfile = {
  id: string;
  first_name: string | null;
  last_name: string | null;
  bio: string | null;
  instagram: string | null;
  experience: string | null;
  experience_years: number | null;
  cities: string[] | null;
  verified: boolean | null;
  beaura_tier: string | null;
};

type MuaService = {
  id: string;
  name: string;
  price: number | null;
  duration_minutes: number | null;
};

type MuaWallet = {
  id: string;
  user_id: string;
  user_type: string;
  available_balance: number;
  pending_balance: number;
  frozen_balance: number;
  total_earned: number;
  total_withdrawn: number;
  updated_at: string | null;
};
type TierKey = "bronze" | "silver" | "gold" | "elite";
type TierDefinition = {
  tier_key: TierKey; display_name: string; description: string;
  sort_order: number; requirements: Record<string, number | boolean>;
  benefits: string[]; is_active: boolean;
};
type TierReview = { id: string; mua_id: string; rating: number; created_at: string };
type TierHistoryItem = {
  id: string; previous_tier: string | null; new_tier: string;
  action: string; reason: string; created_at: string;
};
const TIER_ORDER: TierKey[] = ["bronze", "silver", "gold", "elite"];
const TIER_BADGE_STYLES: Record<TierKey, string> = {
  bronze: "border-[#e8d4c2] bg-[#f7eee7] text-[#95613d]",
  silver: "border-slate-200 bg-slate-100 text-slate-700",
  gold: "border-amber-200 bg-amber-50 text-amber-800",
  elite: "border-[#d8cce8] bg-[#eeeaf5] text-[#55436f]",
};
function tierMeetsRequirements(tier: TierDefinition, metrics: {
  completed: number; reviews: number; rating: number | null;
  cancellationRate: number | null; profileCompletion: number; verified: boolean;
}) {
  const r = tier.requirements || {};
  if (r.verified === true && !metrics.verified) return false;
  if (metrics.completed < Number(r.completed_bookings || 0)) return false;
  if (metrics.reviews < Number(r.minimum_reviews || 0)) return false;
  if (Number(r.minimum_rating || 0) > 0 && (metrics.rating === null || metrics.rating < Number(r.minimum_rating))) return false;
  if (Number(r.maximum_cancellation_rate ?? 100) < 100 && (metrics.cancellationRate === null || metrics.cancellationRate > Number(r.maximum_cancellation_rate))) return false;
  if (metrics.profileCompletion < Number(r.profile_completion || 0)) return false;
  return true;
}

export default function MuaDashboardPage() {
  const [loading, setLoading] = useState(true);
  const [muaName, setMuaName] = useState("beautiful");
  const [profile, setProfile] = useState<MuaProfile | null>(null);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [services, setServices] = useState<MuaService[]>([]);
  const [profilePhone, setProfilePhone] = useState("");
  const [portfolioCount, setPortfolioCount] = useState(0);
  const [acceptedLocations, setAcceptedLocations] = useState<string[]>([]);
  const [walletData, setWalletData] = useState<MuaWallet | null>(null);
  const [unreadMessagesCount, setUnreadMessagesCount] = useState(0);
  const [tierReviews, setTierReviews] = useState<TierReview[]>([]);
  const [tierDefinitions, setTierDefinitions] = useState<TierDefinition[]>([]);
  const [tierHistory, setTierHistory] = useState<TierHistoryItem[]>([]);
  const [tierLoadError, setTierLoadError] = useState("");

  useEffect(() => {
    loadDashboard();

    const channel = supabase
      .channel("mua-dashboard-page")
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "bookings" },
        () => {
          loadDashboard();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mua_services" },
        () => {
          loadDashboard();
        }
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mua_profiles" },
        () => {
          loadDashboard();
        }
      )
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_reviews" }, () => loadDashboard())
      .on("postgres_changes", { event: "*", schema: "public", table: "mua_tier_history" }, () => loadDashboard())
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mua_portfolio" },
        () => loadDashboard()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mua_service_locations" },
        () => loadDashboard()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "mua_private" },
        () => loadDashboard()
      )
      .on(
        "postgres_changes",
        { event: "*", schema: "public", table: "wallets" },
        () => {
          loadDashboard();
        }
      )
      .subscribe();

    return () => {
      supabase.removeChannel(channel);
    };
  }, []);

  async function loadDashboard() {
    setLoading(true);

    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      setLoading(false);
      return;
    }

    const [
      { data: profileData },
      { data: bookingsData },
      { data: servicesData },
      { data: wallet },
      { data: privateData },
      { count: portfolioRows },
      { data: locationRows },
    ] = await Promise.all([
      supabase
        .from("mua_profiles")
        .select(
          "id, first_name, last_name, bio, instagram, experience, experience_years, cities, verified, beaura_tier"
        )
        .eq("id", user.id)
        .maybeSingle(),

      supabase
        .from("bookings")
        .select(
          `
          id,
          booking_date,
          booking_time,
          status,
          total_amount,
          total_price,
          service_price,
          platform_fee,
          mua_payout,
          completed_by_mua,
          mua_completed_at,
          created_at,
          completed_at,
          cancelled_by,
          cancelled_at,
          bride_id
        `
        )
        .eq("mua_id", user.id)
        .order("booking_date", { ascending: true }),

      supabase
        .from("mua_services")
        .select("id, name, price, duration_minutes")
        .eq("mua_id", user.id),

      supabase
        .from("wallets")
        .select("*")
        .eq("user_id", user.id)
        .eq("user_type", "mua")
        .maybeSingle(),

      supabase
        .from("mua_private")
        .select("phone")
        .eq("id", user.id)
        .maybeSingle(),

      supabase
        .from("mua_portfolio")
        .select("id", { count: "exact", head: true })
        .eq("mua_id", user.id),

      supabase
        .from("mua_service_locations")
        .select("location_type")
        .eq("mua_id", user.id)
        .eq("is_accepted", true),
    ]);

    const bookingRows = (bookingsData || []) as Booking[];
    const brideIds = [...new Set(bookingRows.map((booking) => booking.bride_id).filter(Boolean))];
    const { data: brideNames, error: brideNamesError } = brideIds.length
      ? await supabase.rpc("get_mua_client_names", { p_bride_ids: brideIds })
      : { data: [], error: null };

    if (brideNamesError) {
      console.error("Could not load booking client names:", brideNamesError);
    }

    const { data: conversationsData, error: conversationsError } =
      await supabase.rpc("get_mua_conversations", { mua_user_id: user.id });

    if (conversationsError) {
      console.error("Could not load unread message count:", conversationsError);
      setUnreadMessagesCount(0);
    } else {
      setUnreadMessagesCount(
        (conversationsData || []).reduce(
          (total: number, conversation: { unread_count?: number | null }) =>
            total + Number(conversation.unread_count || 0),
          0
        )
      );
    }

    const tierCutoff = new Date();
    tierCutoff.setFullYear(tierCutoff.getFullYear() - 1);
    const [tierReviewsResult, tierDefinitionsResult, tierHistoryResult] = await Promise.all([
      supabase.from("mua_reviews").select("id, mua_id, rating, created_at")
        .eq("mua_id", user.id).gte("created_at", tierCutoff.toISOString()),
      supabase.from("beaura_tier_definitions")
        .select("tier_key, display_name, description, sort_order, requirements, benefits, is_active")
        .eq("is_active", true).order("sort_order", { ascending: true }),
      supabase.from("mua_tier_history")
        .select("id, previous_tier, new_tier, action, reason, created_at")
        .eq("mua_id", user.id).order("created_at", { ascending: false }).limit(10),
    ]);
    const tierErrors = [tierReviewsResult.error, tierDefinitionsResult.error, tierHistoryResult.error].filter(Boolean);
    setTierLoadError(tierErrors.map((item) => item?.message || "Tier information unavailable").join(" · "));
    setTierReviews((tierReviewsResult.data || []) as TierReview[]);
    setTierDefinitions((tierDefinitionsResult.data || []) as TierDefinition[]);
    setTierHistory((tierHistoryResult.data || []) as TierHistoryItem[]);

    const bookingsWithNames = bookingRows.map((booking) => {
      const bride = brideNames?.find((item: any) => item.bride_id === booking.bride_id);
      return {
        ...booking,
        bride_profiles: bride
          ? { first_name: bride.first_name, last_name: bride.last_name }
          : null,
      };
    });

    setProfile((profileData as MuaProfile) || null);
    setBookings(bookingsWithNames);
    setServices((servicesData as MuaService[]) || []);
    setWalletData((wallet as MuaWallet) || null);
    setProfilePhone(privateData?.phone || "");
    setPortfolioCount(portfolioRows || 0);
    setAcceptedLocations((locationRows || []).map((row: { location_type: string }) => row.location_type));

    if (profileData?.first_name) {
      setMuaName(profileData.first_name);
    }

    setLoading(false);
  }

  const upcomingBookings = useMemo(() => {
    const cairoToday = new Intl.DateTimeFormat("en-CA", {
      timeZone: "Africa/Cairo",
      year: "numeric",
      month: "2-digit",
      day: "2-digit",
    }).format(new Date());

    const activeStatuses = new Set([
      "pending",
      "confirmed",
      "confirmed_payment_pending",
      "paid",
      "accepted",
    ]);

    return bookings.filter((booking) =>
      !!booking.booking_date &&
      booking.booking_date >= cairoToday &&
      activeStatuses.has((booking.status || "").toLowerCase())
    );
  }, [bookings]);

  const pendingBookings = useMemo(() => {
    return bookings.filter((booking) => booking.status === "pending");
  }, [bookings]);

  const paymentPendingBookings = useMemo(() => {
    return bookings.filter(
      (booking) => booking.status === "confirmed_payment_pending"
    );
  }, [bookings]);

  const actionRequiredBookings = useMemo(
    () => [...pendingBookings, ...paymentPendingBookings],
    [pendingBookings, paymentPendingBookings]
  );

  const confirmedBookings = useMemo(() => {
    return bookings.filter((booking) =>
      ["confirmed", "paid", "accepted"].includes(booking.status || "")
    );
  }, [bookings]);

  const popularService = useMemo(() => {
    if (!services.length) return "—";
    return services[0]?.name || "—";
  }, [services]);

  const nextBooking = useMemo(() => {
    return upcomingBookings[0] || null;
  }, [upcomingBookings]);

  const recentBookings = useMemo(
    () =>
      [...bookings].sort((a, b) =>
        (b.created_at || "").localeCompare(a.created_at || "")
      ).slice(0, 5),
    [bookings]
  );

  const incomeByPeriod = useMemo(() => {
    const today = getCairoDateKey(new Date());
    const todayDate = new Date(`${today}T00:00:00.000Z`);
    const monday = new Date(todayDate);
    monday.setUTCDate(monday.getUTCDate() - ((monday.getUTCDay() + 6) % 7));
    const weekStart = monday.toISOString().slice(0, 10);
    const monthStart = today.slice(0, 7);
    const yearStart = today.slice(0, 4);

    const totals = { day: 0, week: 0, month: 0, year: 0 };

    bookings.forEach((booking) => {
      if (!booking.completed_by_mua) return;

      const incomeDate = booking.mua_completed_at
        ? getCairoDateKey(new Date(booking.mua_completed_at))
        : booking.booking_date;
      if (!incomeDate) return;

      const servicePrice = Number(booking.service_price || 0);
      const platformFee =
        booking.platform_fee == null
          ? Math.round(servicePrice * 0.1)
          : Number(booking.platform_fee);
      const income =
        booking.mua_payout == null
          ? Math.max(servicePrice - platformFee, 0)
          : Number(booking.mua_payout);

      if (!Number.isFinite(income) || income <= 0) return;

      if (incomeDate === today) totals.day += income;
      if (incomeDate >= weekStart && incomeDate <= today) totals.week += income;
      if (incomeDate.startsWith(monthStart)) totals.month += income;
      if (incomeDate.startsWith(yearStart)) totals.year += income;
    });

    return totals;
  }, [bookings]);

  const completedBookingCount = useMemo(
    () => bookings.filter((booking) => booking.completed_by_mua === true).length,
    [bookings]
  );

  const tierMetrics = useMemo(() => {
    const cutoff = new Date();
    cutoff.setFullYear(cutoff.getFullYear() - 1);
    const ownBookings = bookings.filter((booking) => new Date(booking.created_at || 0).getTime() >= cutoff.getTime());
    const completed = ownBookings.filter((booking) => String(booking.status || "").toLowerCase() === "completed").length;
    const cancelledByArtist = ownBookings.filter((booking) => {
      const status = String(booking.status || "").toLowerCase();
      const actor = String((booking as Booking & { cancelled_by?: string | null }).cancelled_by || "").toLowerCase();
      return status.startsWith("cancelled") && (actor === profile?.id?.toLowerCase() || actor === "mua" || actor === "artist");
    }).length;
    const confirmedBookings = ownBookings.filter((booking) => {
      const status = String(booking.status || "").toLowerCase();
      return ["confirmed", "completed"].includes(status) || status.startsWith("cancelled");
    }).length;
    const reviewCount = tierReviews.length;
    const rating = reviewCount ? tierReviews.reduce((total, review) => total + Number(review.rating || 0), 0) / reviewCount : null;
    const profileChecks = [!!profilePhone, !!profile?.instagram, !!profile?.bio, !!profile?.experience,
      profile?.experience_years !== null && profile?.experience_years !== undefined, !!profile?.cities?.length];
    return {
      completed, reviews: reviewCount, rating,
      cancellationRate: confirmedBookings ? (cancelledByArtist / confirmedBookings) * 100 : null,
      confirmedBookings,
      profileCompletion: Math.round(profileChecks.filter(Boolean).length / profileChecks.length * 100),
      verified: !!profile?.verified,
    };
  }, [bookings, tierReviews, profile, profilePhone]);

  const currentTierKey = TIER_ORDER.includes(String(profile?.beaura_tier || "").toLowerCase() as TierKey)
    ? (String(profile?.beaura_tier).toLowerCase() as TierKey) : null;
  const currentTierIndex = currentTierKey ? TIER_ORDER.indexOf(currentTierKey) : -1;
  const currentTierDefinition = tierDefinitions.find((tier) => tier.tier_key === currentTierKey) || null;
  const targetTierDefinition = currentTierKey
    ? tierDefinitions.find((tier) => tier.sort_order === currentTierIndex + 2) || null
    : tierDefinitions.find((tier) => tier.tier_key === "bronze") || null;
  const eligibleTierDefinition = [...tierDefinitions]
    .filter((tier) => tierMeetsRequirements(tier, tierMetrics))
    .sort((a, b) => b.sort_order - a.sort_order)[0] || null;

  const tierRequirementChecks = useMemo(() => {
    if (!targetTierDefinition) return [];
    const r = targetTierDefinition.requirements || {};
    const checks: { label: string; current: string; target: string; met: boolean }[] = [];
    if (Number(r.completed_bookings || 0) > 0) checks.push({
      label: "Completed bookings", current: String(tierMetrics.completed),
      target: String(r.completed_bookings), met: tierMetrics.completed >= Number(r.completed_bookings),
    });
    if (Number(r.minimum_rating || 0) > 0) checks.push({
      label: "Average rating", current: tierMetrics.rating === null ? "No reviews yet" : tierMetrics.rating.toFixed(2),
      target: Number(r.minimum_rating).toFixed(1) + "+",
      met: tierMetrics.rating !== null && tierMetrics.rating >= Number(r.minimum_rating),
    });
    if (Number(r.minimum_reviews || 0) > 0) checks.push({
      label: "Reviews", current: String(tierMetrics.reviews), target: String(r.minimum_reviews),
      met: tierMetrics.reviews >= Number(r.minimum_reviews),
    });
    if (Number(r.maximum_cancellation_rate ?? 100) < 100) checks.push({
      label: "Artist cancellation rate",
      current: tierMetrics.cancellationRate === null ? "Not enough booking data" : tierMetrics.cancellationRate.toFixed(1) + "%",
      target: "≤ " + Number(r.maximum_cancellation_rate) + "%",
      met: tierMetrics.cancellationRate !== null && tierMetrics.cancellationRate <= Number(r.maximum_cancellation_rate),
    });
    if (Number(r.profile_completion || 0) > 0) checks.push({
      label: "Profile completion", current: tierMetrics.profileCompletion + "%",
      target: Number(r.profile_completion) + "%",
      met: tierMetrics.profileCompletion >= Number(r.profile_completion),
    });
    if (r.verified === true) checks.push({
      label: "Beaura verification", current: tierMetrics.verified ? "Verified" : "Not verified yet",
      target: "Verified", met: tierMetrics.verified,
    });
    return checks;
  }, [targetTierDefinition, tierMetrics]);

  const profileTasks = useMemo(() => {
    const completeServices = services.some(
      (service) => Number(service.price) > 0 && Number(service.duration_minutes) > 0
    );

    return [
      { label: "Complete your basic details", detail: "Name, bio and Instagram", done: !!(profile?.first_name && profile?.last_name && profile?.bio && profile?.instagram), href: "/dashboard/mua/settings", weight: 20 },
      { label: "Add your experience", detail: "Experience level and years", done: !!profile?.experience && profile?.experience_years != null, href: "/dashboard/mua/settings", weight: 10 },
      { label: "Choose your service areas", detail: "At least one city or governorate", done: !!profile?.cities?.length, href: "/dashboard/mua/settings", weight: 10 },
      { label: "Set up your services", detail: "At least one service with price and duration", done: completeServices, href: "/dashboard/mua/services", weight: 25 },
      { label: "Build your portfolio", detail: "Add at least 5 photos", done: portfolioCount >= 5, href: "/dashboard/mua/portfolio", weight: 20 },
      { label: "Choose where you work", detail: "Home, hotel, venue or your studio", done: acceptedLocations.length > 0, href: "/dashboard/mua/services", weight: 10 },
      { label: "Add your contact number", detail: "A phone number for booking coordination", done: !!profilePhone, href: "/dashboard/mua/settings", weight: 5 },
    ];
  }, [profile, services, portfolioCount, acceptedLocations, profilePhone]);

  const profileCompletion = useMemo(
    () => profileTasks.reduce((total, task) => total + (task.done ? task.weight : 0), 0),
    [profileTasks]
  );

  return (
    <div className="space-y-8 text-[#171018]">
      {/* TOP HERO */}
      <section className="overflow-hidden rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm md:p-8">
        <div className="flex flex-col gap-6 lg:flex-row lg:items-end lg:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.22em] text-purple-700">
              Beaura artist dashboard
            </p>

            <h1 className="mt-3 text-4xl font-light tracking-[-0.06em] md:text-5xl">
              Welcome back, {muaName} ✨
            </h1>

            <p className="mt-3 max-w-2xl text-sm leading-7 text-[#6f6077]">
              Keep track of bookings, wallet balance, earnings, and your profile
              in one place.
            </p>
          </div>

          <div className="flex flex-wrap gap-3">
            <Link
              href="/dashboard/mua/calendar"
              className="rounded-full bg-purple-600 px-5 py-3 text-sm text-white transition hover:bg-purple-700"
            >
              Manage calendar
            </Link>

            <Link
              href="/dashboard/mua/wallet"
              className="rounded-full border border-[#eadff5] bg-[#fffafc] px-5 py-3 text-sm font-medium text-[#171018] transition hover:border-purple-300"
            >
              Open wallet
            </Link>

            <SupportHelpButton userType="mua" />
          </div>
        </div>

        <div className="mt-6 flex flex-wrap gap-3">
          <QuickPill
            label="Pending bookings"
            value={pendingBookings.length.toString()}
          />
          <QuickPill
            label="Confirmed"
            value={confirmedBookings.length.toString()}
          />
          <QuickPill
            label="Unread messages"
            value={unreadMessagesCount.toString()}
          />
          <QuickPill
            label="Wallet available"
            value={formatMoney(walletData?.available_balance)}
          />
          <QuickPill
            label="Profile completion"
            value={`${profileCompletion}%`}
          />
        </div>
      </section>

      {/* STATS */}
      <section className="grid grid-cols-1 gap-4 md:grid-cols-2 xl:grid-cols-4">
        <StatCard
          title="Upcoming bookings"
          value={loading ? "..." : upcomingBookings.length.toString()}
          subtext="All upcoming confirmed or pending appointments"
          icon={<CalendarDays size={18} />}
        />

        <StatCard
          title="Pending confirmations"
          value={loading ? "..." : pendingBookings.length.toString()}
          subtext="Bookings waiting for your response"
          icon={<Clock3 size={18} />}
        />

        <StatCard
          title="Wallet balance"
          value={loading ? "..." : formatMoney(walletData?.available_balance)}
          subtext="Available balance ready for payout request"
          icon={<Wallet size={18} />}
          href="/dashboard/mua/wallet"
        />

        <StatCard
          title="Total earned"
          value={loading ? "..." : formatMoney(walletData?.total_earned)}
          subtext="Recorded earnings in your Beaura wallet"
          icon={<CircleDollarSign size={18} />}
        />
      </section>

      {/* BEAURA TIER */}
      <section className="overflow-hidden rounded-[2rem] border border-[#eadff5] bg-gradient-to-br from-[#fff8fc] via-white to-[#f8f2ff] p-6 shadow-sm md:p-7">
        <div className="flex flex-col gap-5 lg:flex-row lg:items-start lg:justify-between">
          <div className="max-w-2xl">
            <p className="text-xs uppercase tracking-[0.18em] text-purple-700">Beaura Artist Tiers</p>
            <div className="mt-3 flex flex-wrap items-center gap-3">
              <h2 className="text-3xl font-light tracking-[-0.05em] text-[#171018]">
                {currentTierDefinition?.display_name || "Your tier journey"}
              </h2>
              {currentTierKey && (
                <span className={`rounded-full border px-3 py-1 text-xs font-semibold ${TIER_BADGE_STYLES[currentTierKey]}`}>
                  {currentTierDefinition?.display_name || currentTierKey}
                </span>
              )}
            </div>
            <p className="mt-2 text-sm leading-6 text-[#6f6077]">
              {currentTierDefinition?.description ||
                (currentTierKey ? "Your current Beaura artist level." : "Build your profile and performance to qualify for your first Beaura tier.")}
            </p>
            {eligibleTierDefinition && (
              <p className="mt-3 inline-flex rounded-full bg-emerald-50 px-3 py-1.5 text-xs font-medium text-emerald-800">
                {currentTierKey && TIER_ORDER.indexOf(eligibleTierDefinition.tier_key) <= currentTierIndex
                  ? `You currently meet the ${eligibleTierDefinition.display_name} requirements.`
                  : `Eligible for ${eligibleTierDefinition.display_name} — awaiting Beaura admin approval.`}
              </p>
            )}
            {!eligibleTierDefinition && (
              <p className="mt-3 text-xs text-[#897b87]">
                Eligibility is evaluated using your last 12 months of activity. Tier assignments and upgrades require Beaura admin approval.
              </p>
            )}
          </div>
          <div className="grid grid-cols-2 gap-3 sm:grid-cols-4 lg:min-w-[420px]">
            <TierMetric label="Completed" value={tierMetrics.completed} />
            <TierMetric label="Rating" value={tierMetrics.rating === null ? "—" : tierMetrics.rating.toFixed(2)} />
            <TierMetric label="Reviews" value={tierMetrics.reviews} />
            <TierMetric label="Profile" value={`${tierMetrics.profileCompletion}%`} />
          </div>
        </div>

        {tierLoadError ? (
          <p role="status" className="mt-5 rounded-xl border border-amber-200 bg-amber-50 p-3 text-xs leading-5 text-amber-900">
            Some tier details could not be loaded. Please refresh later or contact Beaura support. {tierLoadError}
          </p>
        ) : (
          <>
            <div className="mt-6 grid grid-cols-2 gap-2 sm:grid-cols-4">
              {TIER_ORDER.map((tierKey) => {
                const definition = tierDefinitions.find((tier) => tier.tier_key === tierKey);
                const isCurrent = currentTierKey === tierKey;
                const isReached = currentTierKey ? TIER_ORDER.indexOf(tierKey) <= currentTierIndex : false;
                return (
                  <div key={tierKey} className={`rounded-2xl border p-3 ${isCurrent ? TIER_BADGE_STYLES[tierKey] : isReached ? "border-[#eadff5] bg-white" : "border-[#eee5ec] bg-white/60"}`}>
                    <p className="text-xs font-semibold">{definition?.display_name || tierKey}</p>
                    <p className="mt-1 text-[10px] opacity-75">{definition?.description || "Beaura tier"}</p>
                    {isCurrent && <p className="mt-2 text-[10px] font-semibold uppercase tracking-wide">Current tier</p>}
                  </div>
                );
              })}
            </div>

            {targetTierDefinition ? (
              <div className="mt-6 rounded-[1.5rem] border border-[#eadff5] bg-white/85 p-5">
                <div className="flex flex-col gap-1 sm:flex-row sm:items-end sm:justify-between">
                  <div>
                    <p className="text-xs uppercase tracking-[0.15em] text-purple-700">
                      {currentTierKey ? "Your next milestone" : "Your first milestone"}
                    </p>
                    <h3 className="mt-1 text-xl font-medium text-[#211823]">
                      {targetTierDefinition.display_name} · {targetTierDefinition.description}
                    </h3>
                  </div>
                  <p className="text-xs text-[#897b87]">Requirements · rolling 12 months</p>
                </div>
                <div className="mt-4 grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                  {tierRequirementChecks.map((check) => (
                    <div key={check.label} className="flex items-start gap-2 rounded-xl bg-[#faf7f9] p-3">
                      <span className={`mt-0.5 inline-flex h-5 w-5 shrink-0 items-center justify-center rounded-full text-[11px] ${check.met ? "bg-emerald-100 text-emerald-700" : "bg-[#eee8ef] text-[#887b89]"}`}>
                        {check.met ? "✓" : "•"}
                      </span>
                      <div className="min-w-0">
                        <p className="text-xs font-medium text-[#342a36]">{check.label}</p>
                        <p className="mt-1 text-[11px] text-[#897b87]">{check.current} / {check.target}</p>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            ) : (
              <div className="mt-6 rounded-[1.5rem] border border-[#eadff5] bg-white/85 p-5">
                <p className="text-sm font-medium text-[#211823]">You’re at the highest Beaura tier.</p>
                <p className="mt-1 text-xs text-[#897b87]">Your tier remains subject to the program’s ongoing eligibility review.</p>
              </div>
            )}

            {currentTierDefinition?.benefits?.length ? (
              <div className="mt-5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-purple-700">Your current tier benefits</p>
                <ul className="mt-3 grid gap-2 sm:grid-cols-2">
                  {currentTierDefinition.benefits.map((benefit) => (
                    <li key={benefit} className="flex items-center gap-2 text-sm text-[#6f6077]">
                      <Sparkles size={14} className="shrink-0 text-purple-600" /> {benefit}
                    </li>
                  ))}
                </ul>
              </div>
            ) : (
              <p className="mt-5 text-sm text-[#6f6077]">
                Once Beaura approves your first tier, your badge and tier benefits will appear here.
              </p>
            )}

            {tierHistory.length > 0 && (
              <div className="mt-6 border-t border-[#eee5ec] pt-5">
                <p className="text-xs font-semibold uppercase tracking-[0.14em] text-purple-700">Your tier history</p>
                <div className="mt-3 space-y-2">
                  {tierHistory.slice(0, 3).map((item) => (
                    <div key={item.id} className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="text-[#514653]">{item.previous_tier || "Unassigned"} → {item.new_tier}</span>
                      <span className="text-[#998d9b]">{new Date(item.created_at).toLocaleDateString()}</span>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </>
        )}
      </section>

      {/* REVENUE OVERVIEW */}
      <section className="rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm md:p-7">
        <div className="flex flex-col gap-2 sm:flex-row sm:items-end sm:justify-between">
          <div>
            <p className="text-xs uppercase tracking-[0.18em] text-purple-700">
              Revenue overview
            </p>
            <h2 className="mt-2 text-2xl font-light tracking-[-0.05em] text-[#171018]">
              Your income
            </h2>
            <p className="mt-2 text-sm text-[#6f6077]">
              Earnings from bookings you have marked as complete.
            </p>
          </div>
          <Link
            href="/dashboard/mua/wallet"
            className="text-sm font-medium text-purple-700 hover:underline"
          >
            View wallet activity
          </Link>
        </div>

        <div className="mt-5 grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <IncomeCard label="Today" value={loading ? "..." : formatMoney(incomeByPeriod.day)} />
          <IncomeCard label="This week" value={loading ? "..." : formatMoney(incomeByPeriod.week)} />
          <IncomeCard label="This month" value={loading ? "..." : formatMoney(incomeByPeriod.month)} />
          <IncomeCard label="This year" value={loading ? "..." : formatMoney(incomeByPeriod.year)} />
        </div>
      </section>

      {/* MAIN GRID */}
      <section className="grid grid-cols-1 gap-6 xl:grid-cols-[1.2fr_0.8fr]">
        {/* LEFT COLUMN */}
        <div className="space-y-6">
          {/* NEXT BOOKING */}
          <Card>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-purple-700">
                  Next booking
                </p>
                <h2 className="mt-2 text-2xl font-light tracking-[-0.04em]">
                  {nextBooking ? "Coming up soon" : "No upcoming bookings yet"}
                </h2>
              </div>

              <Link
                href="/dashboard/mua/bookings"
                className="text-sm text-purple-700 hover:underline"
              >
                View all
              </Link>
            </div>

            {nextBooking ? (
              <div className="mt-5 rounded-[1.5rem] border border-[#eadff5] bg-[#faf7ff] p-5">
                <div className="flex flex-col gap-3 md:flex-row md:items-center md:justify-between">
                  <div>
                    <p className="text-lg font-medium text-[#171018]">
                      {nextBooking.bride_profiles?.first_name || "Client"}{" "}
                      {nextBooking.bride_profiles?.last_name || ""}
                    </p>

                    <p className="mt-1 text-sm text-[#6f6077]">
                      {formatDate(nextBooking.booking_date)}
                      {nextBooking.booking_time ? ` · ${nextBooking.booking_time.slice(0, 5)}` : ""}
                      {" · "}{capitalize(nextBooking.status)}
                    </p>
                  </div>

                  <Link
                    href="/dashboard/mua/bookings"
                    className="inline-flex items-center gap-2 text-sm text-purple-700"
                  >
                    Open booking <ArrowRight size={16} />
                  </Link>
                </div>
              </div>
            ) : (
              <EmptyState text="Once a client books you, your next appointment will show up here." />
            )}
          </Card>

          {/* ACTION REQUIRED */}
          <Card>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-purple-700">
                  Needs your attention
                </p>
                <h2 className="mt-2 text-2xl font-light tracking-[-0.04em]">
                  Action required
                </h2>
              </div>
              <Link
                href="/dashboard/mua/bookings"
                className="text-sm text-purple-700 hover:underline"
              >
                Open bookings
              </Link>
            </div>

            <div className="mt-5 space-y-3">
              {actionRequiredBookings.length > 0 && (
                <Link
                  href="/dashboard/mua/bookings"
                  className="flex items-center justify-between gap-4 rounded-[1.3rem] border border-[#eadff5] bg-[#fffafc] p-4 transition hover:border-purple-300"
                >
                  <span>
                    <span className="block text-sm font-medium text-[#171018]">
                      Booking requests
                    </span>
                    <span className="mt-1 block text-xs text-[#6f6077]">
                      {pendingBookings.length} waiting for your response
                      {paymentPendingBookings.length > 0
                        ? ` · ${paymentPendingBookings.length} waiting for bride payment`
                        : ""}
                    </span>
                  </span>
                  <span className="rounded-full bg-[#f7efff] px-3 py-1.5 text-sm font-semibold text-purple-700">
                    {actionRequiredBookings.length}
                  </span>
                </Link>
              )}

              {unreadMessagesCount > 0 && (
                <Link
                  href="/dashboard/mua/messages"
                  className="flex items-center justify-between gap-4 rounded-[1.3rem] border border-[#eadff5] bg-[#fffafc] p-4 transition hover:border-purple-300"
                >
                  <span>
                    <span className="block text-sm font-medium text-[#171018]">
                      Unread messages
                    </span>
                    <span className="mt-1 block text-xs text-[#6f6077]">
                      Brides are waiting for your reply
                    </span>
                  </span>
                  <span className="rounded-full bg-[#f7efff] px-3 py-1.5 text-sm font-semibold text-purple-700">
                    {unreadMessagesCount}
                  </span>
                </Link>
              )}

              {actionRequiredBookings.length === 0 && unreadMessagesCount === 0 && (
                <EmptyState text="You’re all caught up. New booking requests and unread messages will appear here." />
              )}
            </div>
          </Card>

          {/* RECENT BOOKINGS */}
          <Card>
            <div className="flex items-start justify-between gap-4">
              <div>
                <p className="text-xs uppercase tracking-[0.18em] text-purple-700">
                  Recent bookings
                </p>
                <h2 className="mt-2 text-2xl font-light tracking-[-0.04em]">
                  Your latest activity
                </h2>
              </div>

              <Link
                href="/dashboard/mua/bookings"
                className="text-sm text-purple-700 hover:underline"
              >
                See all
              </Link>
            </div>

            <div className="mt-5 space-y-3">
              {recentBookings.length === 0 ? (
                <EmptyState text="No bookings yet — once someone books you, they’ll appear here." />
              ) : (
                recentBookings.map((booking) => (
                  <div
                    key={booking.id}
                    className="flex flex-col gap-3 rounded-[1.4rem] border border-[#eadff5] bg-white p-4 md:flex-row md:items-center md:justify-between"
                  >
                    <div>
                      <p className="font-medium text-[#171018]">
                        {booking.bride_profiles?.first_name || "Client"}{" "}
                        {booking.bride_profiles?.last_name || ""}
                      </p>
                      <p className="mt-1 text-sm text-[#6f6077]">
                        {booking.booking_date
                          ? `${formatDate(booking.booking_date)}${booking.booking_time ? ` · ${booking.booking_time.slice(0, 5)}` : ""}`
                          : "No date yet"}
                      </p>
                    </div>

                    <StatusBadge status={booking.status || "pending"} />
                  </div>
                ))
              )}
            </div>
          </Card>
        </div>

        {/* RIGHT COLUMN */}
        <div className="space-y-6">
          {/* WALLET SNAPSHOT */}
          <Card>
            <p className="text-xs uppercase tracking-[0.18em] text-purple-700">
              Wallet snapshot
            </p>

            <h2 className="mt-2 text-2xl font-light tracking-[-0.04em]">
              Your Beaura earnings
            </h2>

            <div className="mt-5 grid gap-3">
              <WalletRow
                label="Available"
                value={formatMoney(walletData?.available_balance)}
              />
              <WalletRow
                label="Pending"
                value={formatMoney(walletData?.pending_balance)}
              />
              <WalletRow
                label="Frozen"
                value={formatMoney(walletData?.frozen_balance)}
              />
              <WalletRow
                label="Total earned"
                value={formatMoney(walletData?.total_earned)}
              />
            </div>

            <Link
              href="/dashboard/mua/wallet"
              className="mt-6 inline-flex items-center gap-2 text-sm text-purple-700"
            >
              Open wallet <ArrowRight size={16} />
            </Link>
          </Card>

          {/* PROFILE COMPLETION */}
          <Card>
            <p className="text-xs uppercase tracking-[0.18em] text-purple-700">Your profile</p>
            <h2 className="mt-2 text-2xl font-light tracking-[-0.04em]">
              {profileCompletion === 100 ? "Your profile is ready! ✨" : "Complete your profile"}
            </h2>
            <div className="mt-5 flex items-center gap-5">
              <div className="relative h-24 w-24 shrink-0">
                <svg viewBox="0 0 100 100" className="h-24 w-24 -rotate-90">
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#f1e5ff" strokeWidth="9" />
                  <circle cx="50" cy="50" r="42" fill="none" stroke="#9333ea" strokeWidth="9" strokeLinecap="round" strokeDasharray={String(profileCompletion * 2.6389) + " 263.89"} />
                </svg>
                <div className="absolute inset-0 flex items-center justify-center text-xl font-semibold text-[#171018]">{profileCompletion}%</div>
              </div>
              <div>
                <p className="text-sm font-medium text-[#171018]">
                  {profileCompletion === 100 ? "You’ve done it!" : profileTasks.filter((task) => task.done).length + " of " + profileTasks.length + " steps complete"}
                </p>
                <p className="mt-1 text-sm leading-6 text-[#6f6077]">
                  {profileCompletion === 100 ? "Your artist profile has all the essentials clients need to book with confidence." : "Finish these steps to give brides everything they need to discover and book you."}
                </p>
              </div>
            </div>
            <div className="mt-5 space-y-2">
              {profileTasks.map((task) => (
                <Link key={task.label} href={task.href} className="flex items-center gap-3 rounded-[1.2rem] border border-[#eadff5] bg-[#fffafc] px-4 py-3 transition hover:border-purple-300">
                  <span className={"grid h-6 w-6 shrink-0 place-items-center rounded-full " + (task.done ? "bg-green-100 text-green-700" : "bg-[#f1e5ff] text-purple-700")}>
                    {task.done ? <CheckCircle2 size={15} /> : <ArrowRight size={14} />}
                  </span>
                  <span className="min-w-0 flex-1">
                    <span className={"block text-sm " + (task.done ? "text-[#6f6077]" : "font-medium text-[#171018]")}>{task.label}</span>
                    <span className="mt-0.5 block text-xs text-[#8a7d91]">{task.detail}</span>
                  </span>
                  <ArrowRight size={15} className="shrink-0 text-purple-700" />
                </Link>
              ))}
            </div>
          </Card>

          {/* SERVICES SNAPSHOT */}
          <Card>
            <p className="text-xs uppercase tracking-[0.18em] text-purple-700">
              Your services
            </p>

            <h2 className="mt-2 text-2xl font-light tracking-[-0.04em]">
              Current menu
            </h2>

            <div className="mt-5 space-y-3">
              {services.length === 0 ? (
                <EmptyState text="You haven’t added services yet." />
              ) : (
                services.slice(0, 4).map((service) => (
                  <div
                    key={service.id}
                    className="flex items-center justify-between rounded-[1.2rem] border border-[#eadff5] bg-white px-4 py-3"
                  >
                    <span className="text-sm text-[#171018]">
                      {service.name}
                    </span>
                    <span className="text-sm text-[#6f6077]">
                      {service.price ? `EGP ${service.price}` : "—"}
                    </span>
                  </div>
                ))
              )}
            </div>

            <Link
              href="/dashboard/mua/services"
              className="mt-6 inline-flex items-center gap-2 text-sm text-purple-700"
            >
              Manage services <ArrowRight size={16} />
            </Link>
          </Card>
        </div>
      </section>
    </div>
  );
}

/* ---------------- UI ---------------- */

function Card({ children }: { children: React.ReactNode }) {
  return (
    <section className="rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm">
      {children}
    </section>
  );
}

function QuickPill({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-full border border-[#eadff5] bg-[#faf7ff] px-4 py-2">
      <span className="text-xs uppercase tracking-[0.14em] text-[#8a7d91]">
        {label}
      </span>
      <span className="ml-2 text-sm font-medium text-[#171018]">{value}</span>
    </div>
  );
}

function StatCard({
  title,
  value,
  subtext,
  icon,
  href,
}: {
  title: string;
  value: string;
  subtext: string;
  icon: React.ReactNode;
  href?: string;
}) {
  const content = (
    <div className="rounded-[2rem] border border-[#eadff5] bg-white p-6 shadow-sm transition hover:-translate-y-0.5 hover:shadow-md">
      <div className="flex items-center justify-between">
        <p className="text-sm text-[#6f6077]">{title}</p>
        <div className="rounded-full bg-[#f7efff] p-2 text-purple-700">
          {icon}
        </div>
      </div>

      <p className="mt-5 text-3xl font-light tracking-[-0.04em] text-[#171018]">
        {value}
      </p>

      <p className="mt-2 text-sm leading-6 text-[#8a7d91]">{subtext}</p>
    </div>
  );

  if (href) {
    return <Link href={href}>{content}</Link>;
  }

  return content;
}

function WalletRow({ label, value }: { label: string; value: string }) {
  return (
    <div className="flex items-center justify-between rounded-[1.2rem] border border-[#eadff5] bg-[#fffafc] px-4 py-3">
      <span className="text-sm text-[#6f6077]">{label}</span>
      <span className="text-sm font-medium text-[#171018]">{value}</span>
    </div>
  );
}

function StatusBadge({ status }: { status: string }) {
  const styles =
    status === "confirmed"
      ? "bg-green-50 text-green-700 border-green-200"
      : status === "cancelled"
      ? "bg-red-50 text-red-700 border-red-200"
      : "bg-[#f7efff] text-purple-700 border-[#eadff5]";

  return (
    <span
      className={`rounded-full border px-3 py-1.5 text-xs font-medium ${styles}`}
    >
      {capitalize(status)}
    </span>
  );
}

function ChecklistItem({ done, label }: { done: boolean; label: string }) {
  return (
    <div className="flex items-center gap-3 rounded-[1.2rem] border border-[#eadff5] bg-[#fffafc] px-4 py-3">
      <div
        className={`grid h-6 w-6 place-items-center rounded-full ${
          done ? "bg-green-100 text-green-700" : "bg-[#f1e5ff] text-purple-700"
        }`}
      >
        {done ? <CheckCircle2 size={15} /> : <Star size={14} />}
      </div>

      <span className="text-sm text-[#171018]">{label}</span>
    </div>
  );
}

function EmptyState({ text }: { text: string }) {
  return (
    <div className="rounded-[1.5rem] border border-dashed border-[#eadff5] bg-[#fffafc] p-5 text-sm leading-6 text-[#6f6077]">
      {text}
    </div>
  );
}

function formatDate(date: string | null) {
  if (!date) return "No date";

  return new Date(date).toLocaleDateString("en-GB", {
    day: "numeric",
    month: "short",
    year: "numeric",
  });
}

function formatMoney(value: number | string | null | undefined) {
  return `EGP ${Number(value || 0).toLocaleString()}`;
}

function TierMetric({ label, value }: { label: string; value: string | number }) {
  return (
    <div className="rounded-2xl border border-[#eadff5] bg-white/80 px-4 py-3">
      <p className="text-[10px] uppercase tracking-[0.12em] text-[#8a7d91]">{label}</p>
      <p className="mt-1 text-xl font-medium text-[#211823]">{value}</p>
    </div>
  );
}

function getCairoDateKey(date: Date) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(date);
}

function IncomeCard({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-[1.4rem] border border-[#eadff5] bg-[#fffafc] p-4">
      <p className="text-xs uppercase tracking-[0.16em] text-[#8a7d91]">
        {label}
      </p>
      <p className="mt-2 break-words text-2xl font-medium tracking-[-0.04em] text-[#171018]">
        {value}
      </p>
    </div>
  );
}

function capitalize(value: string | null | undefined) {
  if (!value) return "Pending";
  return value.charAt(0).toUpperCase() + value.slice(1);
}