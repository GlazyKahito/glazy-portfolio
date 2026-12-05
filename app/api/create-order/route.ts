import { NextResponse } from "next/server";
import { razorpay, razorpayErrorStatus } from "@/lib/server/razorpay";

/**
 * POST /api/create-order — creates a Razorpay order for the /pay page.
 * Body: { amount: number (paise), note?: string }. Returns { order_id, amount, currency }.
 * Limits: ₹1 to ₹5,00,000, and 10 orders a minute per visitor.
 */

export const runtime = "nodejs";

const MIN_PAISE = 100;
const MAX_PAISE = 50_000_000;
const WINDOW_MS = 60_000;
const MAX_PER_WINDOW = 10;
const hits = new Map<string, number[]>();

function limited(ip: string) {
  const now = Date.now();
  const recent = (hits.get(ip) ?? []).filter((t) => now - t < WINDOW_MS);
  recent.push(now);
  hits.set(ip, recent);
  if (hits.size > 5000) hits.clear();
  return recent.length > MAX_PER_WINDOW;
}

export async function POST(req: Request) {
  const ip = req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() || "local";
  if (limited(ip)) return NextResponse.json({ error: "Too many tries. Wait a minute." }, { status: 429 });

  let body: { amount?: unknown; note?: unknown };
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: "Bad request." }, { status: 400 });
  }

  const amount = Number(body.amount);
  if (!Number.isInteger(amount) || amount < MIN_PAISE || amount > MAX_PAISE) {
    return NextResponse.json({ error: "Amount must be between ₹1 and ₹5,00,000." }, { status: 400 });
  }
  const note = typeof body.note === "string" ? body.note.trim().slice(0, 200) : "";

  const rzp = razorpay();
  if (!rzp) return NextResponse.json({ error: "Payments are not set up yet." }, { status: 503 });

  try {
    const order = await rzp.orders.create({
      amount,
      currency: "INR",
      receipt: `glazy_${Date.now()}`,
      notes: note ? { note } : {},
    });
    return NextResponse.json({ order_id: order.id, amount: order.amount, currency: order.currency });
  } catch (err) {
    const status = razorpayErrorStatus(err);
    return NextResponse.json(
      { error: status === 401 ? "Payment keys were rejected." : "Could not start the payment. Try again." },
      { status },
    );
  }
}
