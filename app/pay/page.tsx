import type { Metadata } from "next";
import { PayForm } from "@/components/pay/PayForm";

export const metadata: Metadata = {
  title: "Pay",
  description: "Pay a GLAZY invoice securely with Razorpay: UPI, cards, net banking or wallets.",
  alternates: { canonical: "/pay" },
  // An invoice page, not something to rank in search.
  robots: { index: false, follow: false },
};

export default function PayPage() {
  return (
    <section className="container-x flex min-h-[100svh] flex-col justify-center py-32">
      <div className="mx-auto w-full max-w-[1500px]">
        <span className="label-mono">Pay an invoice</span>
        <h1 className="mt-4 font-display text-display-md font-semibold leading-[0.95] tracking-[-0.03em] text-bone">
          Pay <span className="font-serif font-normal italic text-bone-2">GLAZY.</span>
        </h1>
        <p className="mt-6 max-w-md text-bone-2">
          Enter the amount on your invoice. Payment runs through Razorpay: UPI, cards, net banking or wallets.
        </p>
        <PayForm />
      </div>
    </section>
  );
}
