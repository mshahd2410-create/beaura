import { NextResponse } from "next/server";
import { createClient } from "@supabase/supabase-js";

function normalizeWhatsAppNumber(value: string) {
  let digits = value.replace(/\D/g, "");
  if (digits.length === 11 && digits.startsWith("0")) digits = `20${digits.slice(1)}`;
  return digits;
}

function egyptToday() {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "Africa/Cairo",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(new Date());
}

export async function POST(request: Request) {
  try {
    const authorization = request.headers.get("authorization") || "";
    const token = authorization.startsWith("Bearer ") ? authorization.slice(7) : "";
    if (!token) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const supabase = createClient(
      process.env.NEXT_PUBLIC_SUPABASE_URL!,
      process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY!,
      {
        auth: { persistSession: false, autoRefreshToken: false },
        global: { headers: { Authorization: `Bearer ${token}` } },
      }
    );

    const { data: { user }, error: authError } = await supabase.auth.getUser(token);
    if (authError || !user) return NextResponse.json({ error: "Authentication required." }, { status: 401 });

    const { data: admin } = await supabase
      .from("admins")
      .select("user_id")
      .eq("user_id", user.id)
      .maybeSingle();
    if (!admin) return NextResponse.json({ error: "Admin access required." }, { status: 403 });

    const body = await request.json().catch(() => null);
    const bookingId = typeof body?.bookingId === "string" ? body.bookingId : "";
    if (!bookingId) return NextResponse.json({ error: "Booking ID is required." }, { status: 400 });

    const { data: booking, error: bookingError } = await supabase
      .from("bookings")
      .select("id, bride_id, mua_id, booking_date, status")
      .eq("id", bookingId)
      .maybeSingle();

    if (bookingError || !booking) return NextResponse.json({ error: "Booking not found." }, { status: 404 });
    if (String(booking.status || "").toLowerCase() !== "confirmed") {
      return NextResponse.json({ error: "Reminders are only available for confirmed bookings." }, { status: 409 });
    }
    if (booking.booking_date !== egyptToday()) {
      return NextResponse.json({ error: "Reminders can only be prepared on the booking's event day in Egypt." }, { status: 409 });
    }

    const [contactsResult, muaPrivateResult] = await Promise.all([
      supabase.rpc("get_booking_notification_contacts", { p_booking_id: bookingId }),
      supabase.from("mua_private").select("phone").eq("id", booking.mua_id).maybeSingle(),
    ]);

    if (contactsResult.error || muaPrivateResult.error) {
      console.error("Could not load event-day reminder contacts:", contactsResult.error || muaPrivateResult.error);
      return NextResponse.json({ error: "Could not load booking contact details." }, { status: 500 });
    }

    const contacts = contactsResult.data?.[0] || {};
    const brideName = [contacts.bride_first_name, contacts.bride_last_name].filter(Boolean).join(" ") || "there";
    const muaName = [contacts.mua_first_name, contacts.mua_last_name].filter(Boolean).join(" ") || "there";
    const bridePhone = normalizeWhatsAppNumber(String(contacts.bride_phone || ""));
    const muaPhone = normalizeWhatsAppNumber(String(muaPrivateResult.data?.phone || ""));

    if (!bridePhone || bridePhone.length < 10) {
      return NextResponse.json({ error: "Bride WhatsApp number is missing or invalid in her profile." }, { status: 409 });
    }
    if (!muaPhone || muaPhone.length < 10) {
      return NextResponse.json({ error: "Makeup artist WhatsApp number is missing or invalid in her private profile." }, { status: 409 });
    }

    const brideMessage = `Hi ${brideName}! 💖 We hope you're loving your Beaura makeup experience. When you're ready, please visit Beaura to confirm your makeup is complete and leave your artist a review. Thank you for choosing Beaura! ✨`;
    const muaMessage = `Hi ${muaName}! 💖 Just a reminder that your Beaura appointment with ${brideName} is scheduled for today. Please visit your Beaura dashboard to confirm the booking is completed. Thank you! ✨`;

    const brideUrl = `https://wa.me/${bridePhone}?text=${encodeURIComponent(brideMessage)}`;
    const muaUrl = `https://wa.me/${muaPhone}?text=${encodeURIComponent(muaMessage)}`;

    return NextResponse.json({ success: true, brideUrl, muaUrl });
  } catch (error) {
    console.error("Event-day WhatsApp reminder preparation failed:", error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : "Could not prepare WhatsApp reminders." },
      { status: 500 }
    );
  }
}
