import type { Metadata } from "next";
import RefundForm from "@/components/public/refund-form";

export const metadata: Metadata = {
  title: "Refund policy",
  description:
    "FUT Homes refund policy: full refunds when the fault is ours, how change-of-mind refunds work, and how to request one.",
};

const SECTIONS: { title: string; body: React.ReactNode }[] = [
  {
    title: "1. If the room is no longer available",
    body: (
      <>
        <p>
          Our website can receive payment at any time, but a room can be taken before we update the listing. Before paying for a room, message
          FUT Homes on WhatsApp and wait for us to confirm that exact room is still available.
        </p>
        <ul>
          <li>
            <strong>If FUT Homes confirmed the room for you</strong> and it later becomes unavailable, you will receive a{" "}
            <strong>full refund of everything you paid</strong>, including all fees.
          </li>
          <li>
            <strong>If you pay without our confirmation</strong> and the room is no longer available, you will be refunded the amount you paid
            minus a <strong>₦3,000 processing and administration fee</strong>.
          </li>
        </ul>
        <p>
          You will also receive a full refund if the room is materially different from how it was listed on our website, you were charged twice
          for the same payment, or you paid for a room that could not be provided because of a fault by FUT Homes or our agent.
        </p>
      </>
    ),
  },
  {
    title: "2. Change of mind — refund minus ₦3,000",
    body: (
      <>
        <p>If you change your mind after paying for a room, before keys have been handed over:</p>
        <ul>
          <li>
            <strong>Within 48 hours of payment:</strong> you will be refunded the amount you paid, minus a ₦3,000
            processing and administration fee.
          </li>
          <li>
            <strong>After 48 hours:</strong> your refund (minus the ₦3,000 fee) will be processed once the room has
            been taken by another student. This is because the room was held for you and turned away from other
            students during that time.
          </li>
        </ul>
      </>
    ),
  },
  {
    title: "3. No refund",
    body: (
      <>
        <p>Refunds are not available:</p>
        <ul>
          <li>
            After keys have been handed over or you have moved in. From that point, your tenancy is between you and
            the landlord/caretaker, though FUT Homes will still help you communicate with them where we can.
          </li>
          <li>For an inspection that has already taken place.</li>
          <li>If you miss a scheduled inspection without telling us in advance.</li>
        </ul>
      </>
    ),
  },
  {
    title: "4. Inspection fees",
    body: (
      <ul>
        <li>
          If our agent does not show up, the room does not exist, or the room is not as described, you may choose a{" "}
          <strong>full refund of your inspection fee</strong> or a <strong>free inspection of another room</strong>.
        </li>
        <li>
          If you cancel an inspection at least 2 hours before the scheduled time, you may reschedule once at no
          extra cost.
        </li>
        <li>If you do not show up and did not cancel in advance, the inspection fee is not refundable.</li>
      </ul>
    ),
  },
  {
    title: "5. Wrong amount paid",
    body: (
      <ul>
        <li>
          If you transfer <strong>less</strong> than the amount shown, your payment will not be confirmed until the
          balance is paid.
        </li>
        <li>
          If you transfer <strong>more</strong> than the amount shown, the excess will be refunded to you, minus any
          bank charges.
        </li>
      </ul>
    ),
  },
  {
    title: "6. How to request a refund",
    body: (
      <ol>
        <li>Use the refund request form below, or message us on WhatsApp with your receipt reference (it starts with &ldquo;FH-&rdquo;).</li>
        <li>Tell us the reason for your request.</li>
        <li>
          Provide bank details <strong>in the same name as the person who made the payment</strong>. For your
          security, we do not refund to third-party accounts.
        </li>
      </ol>
    ),
  },
  {
    title: "7. How long refunds take",
    body: (
      <p>
        Approved refunds are processed within <strong>3–5 working days</strong> to the bank account you provided. We
        will message you on WhatsApp once your refund has been sent.
      </p>
    ),
  },
  {
    title: "8. Our promise",
    body: (
      <p>
        If something goes wrong because of us or our agents, we will make it right — including a full refund where
        this policy provides for one. Agents whose listings repeatedly cause refunds are removed from FUT Homes.
      </p>
    ),
  },
];

export default function RefundsPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl min-[1100px]:max-w-4xl flex-col gap-8 px-4 pt-8 pb-12 min-[820px]:pt-14">
      <section className="flex flex-col gap-3">
        <h1 className="text-[28px] leading-[34px] font-extrabold tracking-[-0.01em]">Refund policy</h1>
        <p className="text-sm text-muted">Last updated: 1 January 2027</p>
        <p className="text-slate">
          At FUT Homes, every payment made through our website is protected. This policy explains when you can get a
          refund, how much you will receive, and how to request one.
        </p>
      </section>

      {SECTIONS.map((s) => (
        <section key={s.title} className="flex flex-col gap-2 [&_li]:ml-5 [&_li]:list-disc [&_ol_li]:list-decimal [&_p]:text-slate [&_ul]:flex [&_ul]:flex-col [&_ul]:gap-1.5 [&_ul]:text-slate [&_ol]:flex [&_ol]:flex-col [&_ol]:gap-1.5 [&_ol]:text-slate">
          <h2 className="text-lg leading-6 font-extrabold">{s.title}</h2>
          {s.body}
        </section>
      ))}

      <section id="request" className="flex scroll-mt-20 flex-col gap-4 rounded-lg border border-line bg-white p-4">
        <h2 className="text-[22px] leading-7 font-extrabold tracking-[-0.01em]">Request a refund</h2>
        <RefundForm />
      </section>
    </div>
  );
}
