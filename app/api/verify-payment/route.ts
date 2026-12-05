import { NextResponse } from "next/server";
import { signatureMatches } from "@/lib/server/razorpay";

/**
 * POST /api/verify-payment — checks Razorpay's signature after Checkout succeeds.
 * Body: { razorpay_order_id, razorpay_payment_id, razorpay_signature }.
 * Only a matching signature counts as paid; nothing is stored.
 */

export const runtime = "nodejs";

const isId = (v: unknown): v is string => typeof v === "string" && /^[A-Za-z0-9_]{6,64}$/.test(v);
const isSig = (v: unknown): v is string => typeof v === "string" && /^[a-f0-9]{64}$/.test(v);

export async function POST(req: Request) {
  let body: Record<string, unknown>;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ verified: false, error: "Bad request." }, { status: 400 });
  }

  const { razorpay_order_id: orderId, razorpay_payment_id: paymentId, razorpay_signature: signature } = body;
  if (!isId(orderId) || !isId(paymentId) || !isSig(signature)) {
    return NextResponse.json({ verified: false, error: "Missing payment details." }, { status: 400 });
  }

  if (!signatureMatches(orderId, paymentId, signature)) {
    return NextResponse.json({ verified: false, error: "Payment could not be verified." }, { status: 400 });
  }
  return NextResponse.json({ verified: true, payment_id: paymentId, order_id: orderId });
}
