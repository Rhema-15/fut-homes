import type { Metadata } from "next";
import ItRoomForm from "@/components/public/it-room-form";

export const metadata: Metadata = {
  title: "Going for IT? Rent out your room",
  description:
    "400L FUTMINNA students going for industrial training: rent out your room for the 6 months you are away through FUT Homes. Apply once with your room details and photos.",
};

const STEPS = [
  {
    bg: "bg-sticker-yellow",
    title: "Apply once, completely",
    text: "Fill the form below with your room details, price, dates and photos. Everything in one go — no back and forth.",
  },
  {
    bg: "bg-sticker-pink",
    title: "We review and list it",
    text: "FUT Homes checks your application and lists your room for students who need a place for about 6 months.",
  },
  {
    bg: "bg-sticker-mint",
    title: "Get paid through FUT Homes",
    text: "The student pays through FUT Homes, so there is a receipt and a record. You get your money, and your room back when IT ends.",
  },
];

export default function ItRoomsPage() {
  return (
    <div className="mx-auto flex w-full max-w-2xl min-[1100px]:max-w-4xl flex-col gap-8 px-4 pt-8 pb-12 min-[820px]:pt-14">
      <section className="flex flex-col gap-3">
        <span className="w-fit rounded-full border-2 border-ink bg-sticker-yellow px-3 py-1 text-xs font-extrabold">
          For 400L students going for IT
        </span>
        <h1 className="text-[32px] leading-[36px] font-extrabold tracking-[-0.02em]">
          Going for IT? Your room can earn while you are away.
        </h1>
        <p className="text-slate">
          You will be away for about 6 months and your rent is already paid. Instead of leaving the
          room empty, rent it to another student for that period through FUT Homes.
        </p>
      </section>

      <ol className="flex flex-col gap-3">
        {STEPS.map((step, i) => (
          <li key={step.title} className={"sticker flex gap-3 rounded-[18px] p-4 " + step.bg}>
            <span className="text-[22px] leading-6 font-extrabold">{i + 1}</span>
            <span className="flex flex-col gap-1">
              <span className="font-extrabold">{step.title}</span>
              <span className="text-sm leading-[19px] font-medium">{step.text}</span>
            </span>
          </li>
        ))}
      </ol>

      <section className="flex flex-col gap-2 text-slate">
        <h2 className="text-lg font-extrabold text-ink">Before you apply</h2>
        <ul className="flex flex-col gap-1.5 [&_li]:ml-5 [&_li]:list-disc">
          <li>Ask your caretaker or landlord first. Some lodges do not allow another student to stay in your room.</li>
          <li>Decide what happens to your belongings: move everything out, or keep some things in a locked corner.</li>
          <li>Price it for 6 months. Around half of a full year&apos;s rent is a fair starting point.</li>
          <li>Take clear photos, or one video walking through the room. Rooms with good photos get taken faster.</li>
        </ul>
        <p>
          FUT Homes adds its fee on top of your price, so the price you enter below is what you want
          to receive. Only pay through FUT Homes — and only accept payment through FUT Homes.
        </p>
      </section>

      <section id="apply" className="flex scroll-mt-20 flex-col gap-4 rounded-lg border border-line bg-white p-4">
        <h2 className="text-[22px] leading-7 font-extrabold tracking-[-0.01em]">Apply to rent out your room</h2>
        <ItRoomForm />
      </section>
    </div>
  );
}
