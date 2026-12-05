"use client";

import Script from "next/script";
import { useId, useState, type FormEvent } from "react";
import { MagneticButton, ArrowIcon } from "@/components/ui/MagneticButton";

/**
 * Razorpay Standard Checkout: create an order on our server, open Razorpay's
 * modal, then have the server verify the signature before calling it paid.
 * Only the public key id reaches the browser; the secret stays server-side.
 */

type Phase = "idle" | "starting" | "open" | "verifying" | "paid" | "failed" | "cancelled";

interface CheckoutResponse {
  razorpay_payment_id: string;
  razorpay_order_id: string;
  razorpay_signature: string;
}

interface RazorpayInstance {
  open: () => void;
  on: (event: "payment.failed", cb: (r: { error?: { description?: string } }) => void) => void;
}

declare global {
  interface Window {
    Razorpay?: new (options: Record<string, unknown>) => RazorpayInstance;
  }
}

const CHECKOUT_SRC = "https://checkout.razorpay.com/v1/checkout.js";

function loadCheckout(): Promise<boolean> {
  if (window.Razorpay) return Promise.resolve(true);
  return new Promise((resolve) => {
    const s = document.createElement("script");
    s.src = CHECKOUT_SRC;
    s.onload = () => resolve(Boolean(window.Razorpay));
    s.onerror = () => resolve(false);
    document.body.appendChild(s);
  });
}

export function PayForm() {
  const amountId = useId();
  const noteId = useId();
  const [amount, setAmount] = useState("");
  const [note, setNote] = useState("");
  const [phase, setPhase] = useState<Phase>("idle");
  const [message, setMessage] = useState("");
  const [paymentId, setPaymentId] = useState("");

  const busy = phase === "starting" || phase === "open" || phase === "verifying";

  async function verify(resp: CheckoutResponse) {
    setPhase("verifying");
    setMessage("Confirming your payment…");
    try {
      const res = await fetch("/api/verify-payment", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(resp),
      });
      const data = (await res.json()) as { verified?: boolean; error?: string };
      if (res.ok && data.verified) {
        setPhase("paid");
        setPaymentId(resp.razorpay_payment_id);
        setMessage("Payment received. Thank you.");
      } else {
        setPhase("failed");
        setMessage(data.error ?? "We could not verify this payment. Keep your payment id and contact us.");
      }
    } catch {
      setPhase("failed");
      setMessage("We could not reach the server to confirm. Keep your payment id and contact us.");
    }
  }

  async function onSubmit(e: FormEvent) {
    e.preventDefault();
    if (busy) return;

    const rupees = Number(amount);
    const paise = Math.round(rupees * 100);
    if (!Number.isFinite(rupees) || paise < 100) {
      setPhase("failed");
      setMessage("Enter an amount of at least ₹1.");
      return;
    }

    const key = process.env.NEXT_PUBLIC_RAZORPAY_KEY_ID;
    if (!key) {
      setPhase("failed");
      setMessage("Payments are not set up yet.");
      return;
    }

    setPhase("starting");
    setMessage("Opening Razorpay…");
    setPaymentId("");

    const [ready, orderRes] = await Promise.all([
      loadCheckout(),
      fetch("/api/create-order", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ amount: paise, note }),
      }).catch(() => null),
    ]);

    if (!ready || !window.Razorpay) {
      setPhase("failed");
      setMessage("Razorpay could not load. Check your connection or ad blocker and try again.");
      return;
    }
    if (!orderRes) {
      setPhase("failed");
      setMessage("Could not reach the server. Try again.");
      return;
    }
    const order = (await orderRes.json()) as { order_id?: string; amount?: number; currency?: string; error?: string };
    if (!orderRes.ok || !order.order_id) {
      setPhase("failed");
      setMessage(order.error ?? "Could not start the payment. Try again.");
      return;
    }

    const rzp = new window.Razorpay({
      key,
      amount: order.amount,
      currency: order.currency,
      order_id: order.order_id,
      name: "GLAZY",
      description: note || "Invoice payment",
      theme: { color: "#ff6a33" },
      handler: (resp: CheckoutResponse) => void verify(resp),
      modal: {
        ondismiss: () => {
          setPhase((p) => (p === "open" ? "cancelled" : p));
          setMessage((m) => (m === "" || m.startsWith("Opening") ? "Payment cancelled. Nothing was charged." : m));
        },
      },
    });
    rzp.on("payment.failed", (r) => {
      setPhase("failed");
      setMessage(r.error?.description ? `Payment failed: ${r.error.description}` : "Payment failed. Try again.");
    });
    setPhase("open");
    setMessage("");
    rzp.open();
  }

  return (
    <>
      <Script src={CHECKOUT_SRC} strategy="lazyOnload" />
      <form onSubmit={onSubmit} className="mt-10 flex max-w-md flex-col gap-6" noValidate>
        <label htmlFor={amountId} className="flex flex-col gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-bone-2">Amount (₹)</span>
          <input
            id={amountId}
            inputMode="decimal"
            autoComplete="off"
            placeholder="6999"
            value={amount}
            onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ""))}
            disabled={busy}
            className="rounded-xl border border-line bg-ink-2 px-4 py-3 text-lg text-bone outline-none transition-colors placeholder:text-bone-3 focus-visible:border-glaze disabled:opacity-60"
          />
        </label>
        <label htmlFor={noteId} className="flex flex-col gap-2">
          <span className="font-mono text-[11px] uppercase tracking-[0.2em] text-bone-2">Invoice or name (optional)</span>
          <input
            id={noteId}
            autoComplete="off"
            maxLength={200}
            placeholder="INV-001 · Your name"
            value={note}
            onChange={(e) => setNote(e.target.value)}
            disabled={busy}
            className="rounded-xl border border-line bg-ink-2 px-4 py-3 text-bone outline-none transition-colors placeholder:text-bone-3 focus-visible:border-glaze disabled:opacity-60"
          />
        </label>
        <div>
          <MagneticButton type="submit" variant="glaze" icon={<ArrowIcon />}>
            {busy ? "Please wait…" : "Pay now"}
          </MagneticButton>
        </div>
        <p
          role="status"
          aria-live="polite"
          className={phase === "failed" ? "text-glaze" : phase === "paid" ? "text-peach" : "text-bone-2"}
        >
          {message}
          {paymentId && <span className="mt-1 block font-mono text-xs text-bone-3">Payment id: {paymentId}</span>}
        </p>
      </form>
    </>
  );
}
