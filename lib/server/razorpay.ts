import "server-only";
import crypto from "node:crypto";
import Razorpay from "razorpay";

/**
 * Razorpay on the server. Keys come only from the environment (.env.local
 * locally, project env vars on Vercel); the secret never leaves the server.
 */

let client: Razorpay | null = null;

export function razorpay(): Razorpay | null {
  const key_id = process.env.RAZORPAY_KEY_ID;
  const key_secret = process.env.RAZORPAY_KEY_SECRET;
  if (!key_id || !key_secret) return null;
  client ??= new Razorpay({ key_id, key_secret });
  return client;
}

/** HMAC-SHA256(order_id + "|" + payment_id, key_secret), compared in constant time. */
export function signatureMatches(orderId: string, paymentId: string, signature: string): boolean {
  const secret = process.env.RAZORPAY_KEY_SECRET;
  if (!secret) return false;
  const expected = crypto.createHmac("sha256", secret).update(`${orderId}|${paymentId}`).digest("hex");
  const a = Buffer.from(expected, "utf8");
  const b = Buffer.from(signature, "utf8");
  return a.length === b.length && crypto.timingSafeEqual(a, b);
}

/** Razorpay's SDK rejects with { statusCode, error: { code, description } }. */
export function razorpayErrorStatus(err: unknown): number {
  const status = (err as { statusCode?: number })?.statusCode;
  return status === 401 ? 401 : 500;
}
