import { NextRequest, NextResponse } from "next/server";

const UUID_PATTERN = /^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!UUID_PATTERN.test(id)) {
    return NextResponse.json({ error: "Invalid referral link." }, { status: 404 });
  }
  const destination = new URL(`/bride/mua/${id}`, request.url);
  destination.searchParams.set("ref", id);
  return NextResponse.redirect(destination, 307);
}
