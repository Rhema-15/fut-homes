import type { Metadata } from "next";
import { connection } from "next/server";
import { ListingGrid } from "@/components/public/listing-card";
import RoommateForm from "@/components/public/roommate-form";
import { SafetyWarning } from "@/components/public/site-chrome";
import { searchListings } from "@/lib/public-data";
import { secretClient } from "@/lib/supabase/admin";

export const instant = false;

export const metadata: Metadata = {
  title: "Find a roommate · FUT Homes",
  description:
    "A room you can afford alone near FUTMINNA is hard. Tell FUT Homes your budget and area, and we match you by hand with another student to split a room with.",
};

const STEPS = [
  {
    bg: "bg-sticker-yellow",
    title: "Tell us: have a room, or need one?",
    text: "Fill the form below once. Already have a room? Tell us the lodge and share price. Need a room? Tell us your budget and preferred area. Then how you live — sleep, study, cleanliness.",
  },
  {
    bg: "bg-sticker-pink",
    title: "We match you by hand",
    text: "Real people at FUT Homes read every application. No fake algorithm. We pair students who have a room with students who need one first, then check area, budget and habits.",
  },
  {
    bg: "bg-sticker-mint",
    title: "Meet on WhatsApp, see rooms together",
    text: "We introduce you both on WhatsApp and show you shared rooms that fit both budgets. You decide together — nobody is forced into a match.",
  },
];

// Honest live count of students currently looking. Aggregate number
// only — names and numbers are never public, so this is read
// server-side with the secret key. 0 before migration 023 is run.
async function lookingCount(): Promise<number> {
  try {
    const { count, error } = await secretClient()
      .from("roommate_applications")
      .select("id", { count: "exact", head: true })
      .eq("status", "new");
    if (error) return 0;
    return count ?? 0;
  } catch {
    return 0;
  }
}

export default async function RoommatesPage() {
  await connection();
  const [sharedRooms, looking] = await Promise.all([
    searchListings({ campus: null, area: null, type: "shared", max: null, sort: "price" }, 12)
      .then((rooms) => rooms.filter((r) => r.status === "available").slice(0, 6))
      .catch((e) => {
        console.error(e);
        return [];
      }),
    lookingCount(),
  ]);

  return (
    <div className="mx-auto flex w-full max-w-5xl min-[1100px]:max-w-6xl flex-col gap-8 px-[18px] pt-8 pb-12 min-[820px]:pt-14">
      <section className="flex max-w-2xl flex-col gap-3">
        <span className="w-fit rounded-full border-2 border-ink bg-sticker-yellow px-3 py-1 text-xs font-extrabold">
          Roommate matching
        </span>
        <h1 className="text-[32px] leading-[36px] font-extrabold tracking-[-0.02em]">
          A room you can afford alone is hard. Split it with the right person.
        </h1>
        <p className="text-slate">
          Tell us your budget and preferred area. FUT Homes matches you by hand with another
          student — same area, budgets that add up to a real room, habits that fit — then
          introduces you both on WhatsApp and shows you shared rooms that fit both budgets.
        </p>
        {looking >= 3 && (
          <span className="inline-flex w-fit items-center gap-2 rounded-full border-2 border-ink bg-white px-3.5 py-1.5 text-sm font-extrabold shadow-sticker">
            <span className="h-2.5 w-2.5 rounded-full bg-success" aria-hidden="true" />
            {looking} students are looking for a roommate right now
          </span>
        )}
      </section>

      <ol className="grid grid-cols-1 gap-3 min-[820px]:grid-cols-3">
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

      <section className="flex max-w-2xl flex-col gap-2 text-slate">
        <h2 className="text-lg font-extrabold text-ink">Your privacy</h2>
        <p>
          Your details are never public — there is no list of students for anyone to browse. We
          only share your name and WhatsApp number with a matched student after you both agree to
          the introduction. Matching is same-gender by default.
        </p>
      </section>

      <section id="apply" className="flex max-w-2xl scroll-mt-20 flex-col gap-4 rounded-lg border border-line bg-white p-4">
        <h2 className="text-[22px] leading-7 font-extrabold tracking-[-0.01em]">Find me a roommate</h2>
        <RoommateForm />
      </section>

      {sharedRooms.length > 0 && (
        <section className="flex flex-col gap-3" aria-labelledby="shared-title">
          <h2 id="shared-title" className="text-[22px] leading-[26px] font-extrabold tracking-[-0.03em]">
            Shared rooms open now
          </h2>
          <ListingGrid listings={sharedRooms} />
        </section>
      )}

      <div className="max-w-2xl">
        <SafetyWarning />
      </div>
    </div>
  );
}
