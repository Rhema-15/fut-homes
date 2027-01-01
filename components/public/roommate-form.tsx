"use client";

import { useRef, useState } from "react";
import { LOCATIONS } from "@/lib/locations";
import DatePicker, { formatDate } from "@/components/public/date-picker";
import { MAX_VIDEO_BYTES, compressVideo } from "@/lib/compress-video";
import { createClient } from "@/lib/supabase/client";
// Same signed-upload route the IT rooms form uses (server picks the
// storage path; bucket rules still apply).
import { itUploadUrls as signedUploadUrls } from "@/app/(site)/it-rooms/actions";
import {
  CLEANLINESS_OPTIONS,
  GENDERS,
  LEVELS,
  ROOM_TYPE_PREFS,
  SITUATIONS,
  OCCUPANT_OPTIONS,
  ROOMMATE_MARKUP,
  incomingShare,
  stayEndDate,
  stayLabel,
  SLEEP_OPTIONS,
  SOCIAL_OPTIONS,
  STUDY_OPTIONS,
  type RoommateSituation,
} from "@/lib/roommates";

const input =
  "h-12 w-full rounded-md border border-control-border bg-white px-3 text-base font-normal text-ink";
const label = "flex flex-col gap-1.5 text-sm font-semibold";

function Options({ options }: { options: Record<string, string> }) {
  return (
    <>
      {Object.entries(options).map(([id, text]) => (
        <option key={id} value={id}>
          {text}
        </option>
      ))}
    </>
  );
}

const SITUATION_CARDS: { id: RoommateSituation; title: string; text: string }[] = [
  {
    id: "has_room",
    title: "I have a room",
    text: "I need a roommate to share my room and split the rent.",
  },
  {
    id: "needs_room",
    title: "I need a room",
    text: "I need a room and a roommate to split it with.",
  },
];

// Stay length slider, 1–12 months. Rhema's rule: magnetic points at
// 6 months and 1 year — dragging or tapping near them (within a
// month) snaps onto them, since those are the lengths students
// actually pick. Keyboard arrows do not snap, so every month stays
// reachable without a pointer.
const MAGNET_MONTHS = [6, 12];
const tickLeft = (months: number) => `${((months - 1) / 11) * 100}%`;

function StayLengthSlider({
  id,
  labelText,
  value,
  onChange,
}: {
  id: string;
  labelText: string;
  value: number;
  onChange: (months: number) => void;
}) {
  const pointerActive = useRef(false);

  function handleChange(raw: number) {
    if (pointerActive.current) {
      const magnet = MAGNET_MONTHS.find((m) => Math.abs(raw - m) <= 1);
      if (magnet) {
        onChange(magnet);
        return;
      }
    }
    onChange(raw);
  }

  return (
    <div className="flex flex-col gap-1.5">
      <span className="flex items-center justify-between gap-3">
        <label htmlFor={id} className="text-sm font-semibold">
          {labelText}
        </label>
        <output
          htmlFor={id}
          aria-live="polite"
          className={`rounded-full border-2 border-ink px-2.5 py-0.5 text-sm font-extrabold ${
            MAGNET_MONTHS.includes(value) ? "bg-sticker-yellow" : "bg-brand-50"
          }`}
        >
          {stayLabel(value)}
        </output>
      </span>
      <input
        id={id}
        name="stay_months"
        type="range"
        min={1}
        max={12}
        step={1}
        value={value}
        aria-label={labelText}
        aria-valuetext={stayLabel(value) ?? undefined}
        onChange={(e) => handleChange(Number(e.target.value))}
        onPointerDown={() => {
          pointerActive.current = true;
        }}
        onPointerUp={() => {
          // Let the click's change event land before unsnapping.
          setTimeout(() => {
            pointerActive.current = false;
          }, 0);
        }}
        onPointerCancel={() => {
          pointerActive.current = false;
        }}
        onKeyDown={() => {
          pointerActive.current = false;
        }}
        className="stay-slider"
        style={{ "--fill": tickLeft(value) } as React.CSSProperties}
      />
      <div className="relative h-9 text-xs font-semibold text-muted" aria-hidden="true">
        <span className="absolute top-3.5 left-0">1 month</span>
        {MAGNET_MONTHS.map((m) => (
          <span
            key={m}
            className={`absolute flex flex-col gap-0.5 ${
              m === 12 ? "-translate-x-full items-end" : "-translate-x-1/2 items-center"
            }`}
            style={{ left: tickLeft(m) }}
          >
            <span className={`h-2.5 w-0.5 ${value === m ? "bg-brand-700" : "bg-ink"}`} />
            <span className={value === m ? "font-extrabold text-brand-700" : undefined}>
              {m === 6 ? "6 months" : "1 year"}
            </span>
          </span>
        ))}
      </div>
      <div className="flex flex-wrap gap-2">
        {MAGNET_MONTHS.map((m) => (
          <button
            key={m}
            type="button"
            onClick={() => onChange(m)}
            aria-pressed={value === m}
            className={`rounded-full border-2 border-ink px-3 py-1 text-sm font-extrabold ${
              value === m ? "bg-brand-700 text-white" : "bg-white"
            }`}
          >
            {m === 6 ? "6 months" : "1 year"}
          </button>
        ))}
      </div>
    </div>
  );
}

// "Find me a roommate." First question is the SpareRoom split:
// has a room (room for rent) vs needs a room (room wanted) — the
// rest of the form follows from that answer. No account; FUT Homes
// matches by hand and introduces matches on WhatsApp. Details are
// never public.
export default function RoommateForm() {
  const [error, setError] = useState<string | null>(null);
  const [pending, setPending] = useState(false);
  const [done, setDone] = useState(false);
  const [situation, setSituation] = useState<RoommateSituation | "">("");
  const [videoPath, setVideoPath] = useState("");
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const hasRoom = situation === "has_room";
  const today = new Date();
  const todayYmd = `${today.getFullYear()}-${String(today.getMonth() + 1).padStart(2, "0")}-${String(today.getDate()).padStart(2, "0")}`;
  const [budget, setBudget] = useState("");
  const [totalRent, setTotalRent] = useState("");
  const [occupants, setOccupants] = useState(2);
  // Already in the room INCLUDING me (Giftobosss: room of 3, he
  // already has one person with him = 2 already, 1 spot left).
  const [alreadyOccupants, setAlreadyOccupants] = useState(1);
  const spotsLeftCount = occupants - alreadyOccupants;
  const [roomType, setRoomType] = useState("any");
  const [budgetWarned, setBudgetWarned] = useState(false);
  const [moveIn, setMoveIn] = useState(todayYmd);
  const [stayMonths, setStayMonths] = useState(12);
  const [moveInFlexible, setMoveInFlexible] = useState(false);
  const endDate = stayEndDate(moveIn, stayMonths);

  async function handleVideo(event: React.ChangeEvent<HTMLInputElement>) {
    const el = event.currentTarget;
    const file = el.files?.[0];
    el.value = "";
    if (!file) return;
    setUploadError(null);
    try {
      setUploadStatus("Preparing and uploading your video… keep this tab open");
      const result = await compressVideo(file);
      if (result.blob.size > MAX_VIDEO_BYTES) {
        setUploadError("The video is too big (over 25MB). A shorter video works better — or submit without one for now.");
        return;
      }
      const signed = await signedUploadUrls([{ bucket: "videos", extension: result.extension }]);
      if ("error" in signed) throw new Error(signed.error);
      const supabase = createClient();
      const { error: upError } = await supabase.storage
        .from("videos")
        .uploadToSignedUrl(signed[0].path, signed[0].token, result.blob, {
          contentType: result.contentType,
        });
      if (upError) throw new Error(upError.message);
      setVideoPath(signed[0].path);
    } catch (e) {
      setUploadError(
        e instanceof Error
          ? `${e.message} You can still submit without a video and send it on WhatsApp later.`
          : "The video could not upload. You can still submit without one.",
      );
    } finally {
      setUploadStatus(null);
    }
  }

  // Grace warning (2026-12-27): soft validation — a budget far below
  // market for the length/type gets a gentle check-well prompt with
  // Edit / Yes-correct, never a hard block.
  const totalRentNum = Number(totalRent.replace(/[^0-9]/g, ""));
  const shareNum = hasRoom ? incomingShare(totalRentNum, occupants) : 0;
  const budgetNum = hasRoom ? shareNum : Number(budget.replace(/[^0-9]/g, ""));
  const floorPerMonth = roomType === "self_contain" ? 20000 : roomType === "single" ? 15000 : 12000;
  const budgetTooLow = budgetNum > 0 && budgetNum < floorPerMonth * stayMonths;

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!situation) {
      setError("Tell us first: do you have a room, or do you need a room and a roommate?");
      return;
    }
    if (budgetTooLow && !budgetWarned) { setBudgetWarned(true); return; }
    const fd = new FormData(e.currentTarget);
    setPending(true);
    setError(null);
    try {
      const res = await fetch("/api/roommates", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          situation,
          lodge_name: hasRoom ? fd.get("lodge_name") : "",
          video_path: hasRoom ? videoPath : "",
          move_in_date: moveIn,
          move_in_flexible: moveInFlexible,
          stay_months: String(stayMonths),
          listing_permission: hasRoom && fd.get("listing_permission") === "on",
          name: fd.get("name"),
          whatsapp: fd.get("whatsapp"),
          email: fd.get("email"),
          gender: fd.get("gender"),
          level: fd.get("level"),
          budget: hasRoom ? String(shareNum) : fd.get("budget"),
          total_rent: hasRoom ? String(totalRentNum) : "",
          occupants: hasRoom ? String(occupants) : "",
          already_occupants: hasRoom ? String(alreadyOccupants) : "",
          location: fd.get("location"),
          room_type_pref: fd.get("room_type_pref"),
          sleep: fd.get("sleep"),
          study: fd.get("study"),
          cleanliness: fd.get("cleanliness"),
          social: fd.get("social"),
          notes: fd.get("notes"),
          consent: fd.get("consent") === "on",
        }),
      });
      const data = (await res.json().catch(() => ({}))) as { error?: string };
      if (!res.ok) {
        setError(data.error ?? "Your application could not be sent. Check your connection and try again.");
        return;
      }
      setDone(true);
    } catch {
      setError("Your application could not be sent. Check your connection and try again.");
    } finally {
      setPending(false);
    }
  }

  if (done) {
    return (
      <div className="sticker flex flex-col gap-1.5 rounded-[22px] bg-sticker-mint p-[18px]">
        <h2 className="text-[20px] leading-6 font-extrabold tracking-[-0.02em]">You&apos;re on the list. ✅</h2>
        <p className="text-sm leading-5 font-medium">
          {hasRoom
            ? "We match students by hand, so give us a little time. When we find a student who fits your room, budget and lifestyle, we will introduce you both on WhatsApp. Your details stay private until you both agree."
            : "We match students by hand, so give us a little time. When we find someone who fits your budget, area and lifestyle, we will introduce you both on WhatsApp. Your details stay private until you both agree."}
        </p>
      </div>
    );
  }

  return (
    <form onSubmit={onSubmit} className="flex flex-col gap-3">
      <fieldset className="flex flex-col gap-2">
        <legend className="mb-1 text-sm font-semibold">First, which one are you?</legend>
        <div className="grid grid-cols-1 gap-2 min-[520px]:grid-cols-2">
          {SITUATION_CARDS.map((card) => {
            const selected = situation === card.id;
            return (
              <label
                key={card.id}
                className={`flex cursor-pointer flex-col gap-1 rounded-md border-2 p-3 ${
                  selected ? "border-ink bg-brand-50" : "border-control-border bg-white"
                }`}
              >
                <span className="flex items-center gap-2 font-extrabold">
                  <input
                    type="radio"
                    name="situation"
                    value={card.id}
                    required
                    checked={selected}
                    onChange={() => setSituation(card.id)}
                    className="h-5 w-5 flex-none accent-brand-700"
                  />
                  {card.title}
                </span>
                <span className="text-sm leading-5 font-medium text-slate">{card.text}</span>
                <span className="sr-only">{SITUATIONS[card.id]}</span>
              </label>
            );
          })}
        </div>
      </fieldset>

      {situation && (
        <>
          <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
            <label className={label}>
              Your name
              <input name="name" required autoComplete="name" placeholder="e.g. Aisha Bello" className={input} />
            </label>
            <label className={label}>
              WhatsApp number
              <input
                name="whatsapp"
                required
                inputMode="tel"
                autoComplete="tel"
                placeholder="0803 123 4567"
                className={input}
              />
            </label>
          </div>

          {hasRoom && (
            <label className={label}>
              Name of your lodge
              <input
                name="lodge_name"
                required
                maxLength={120}
                placeholder="e.g. Hanifah Phase 1, Talba Road"
                className={input}
              />
            </label>
          )}

          <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
            <label className={label}>
              Email (optional)
              <input
                name="email"
                type="email"
                autoComplete="email"
                placeholder="you@example.com"
                className={input}
              />
            </label>
            {hasRoom ? (
              <div className="flex flex-col gap-2 rounded-md border-2 border-ink bg-brand-50 p-3">
                <label className={label}>
                  Total rent for the whole room (for the period below)
                  <input
                    name="total_rent"
                    required
                    inputMode="numeric"
                    placeholder="e.g. 400000"
                    value={totalRent}
                    onChange={(e) => { setTotalRent(e.target.value); setBudgetWarned(false); }}
                    className={input}
                  />
                </label>
                <div className={label}>
                  <span>Total occupants (plus me)</span>
                  <input type="hidden" name="occupants" value={occupants} />
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Total occupants (plus me)">
                    {OCCUPANT_OPTIONS.map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={occupants === n}
                        onClick={() => {
                          setOccupants(n);
                          // Keep at least one spot open.
                          setAlreadyOccupants((a) => Math.min(a, n - 1));
                        }}
                        className={`h-11 rounded-full border-2 border-ink px-4 text-sm font-extrabold ${
                          occupants === n ? "bg-sticker-yellow" : "bg-white"
                        }`}
                      >
                        {n} total
                      </button>
                    ))}
                  </div>
                  <span className="text-sm font-normal">
                    {occupants} total occupants when the room is full
                  </span>
                </div>
                <div className={label}>
                  <span>Already in the room (including me)</span>
                  <input type="hidden" name="already_occupants" value={alreadyOccupants} />
                  <div className="flex flex-wrap gap-2" role="group" aria-label="Already in the room (including me)">
                    {Array.from({ length: occupants - 1 }, (_, i) => i + 1).map((n) => (
                      <button
                        key={n}
                        type="button"
                        aria-pressed={alreadyOccupants === n}
                        onClick={() => setAlreadyOccupants(n)}
                        className={`h-11 rounded-full border-2 border-ink px-4 text-sm font-extrabold ${
                          alreadyOccupants === n ? "bg-sticker-yellow" : "bg-white"
                        }`}
                      >
                        {n} already{n === 1 ? " — just me" : ` — me + ${n - 1}`}
                      </button>
                    ))}
                  </div>
                  <span className="text-sm font-normal" aria-live="polite">
                    {alreadyOccupants} already in the room · <strong>{spotsLeftCount} spot{spotsLeftCount > 1 ? "s" : ""} left</strong> for incoming roommate{spotsLeftCount > 1 ? "s" : ""}
                  </span>
                </div>
                <p className="text-sm font-semibold" aria-live="polite">
                  {totalRentNum > 0
                    ? <>Each incoming roommate pays: ₦{shareNum.toLocaleString()} share + ₦{ROOMMATE_MARKUP.toLocaleString()} FUT Homes fee = <strong>₦{(shareNum + ROOMMATE_MARKUP).toLocaleString()}</strong> total. You receive ₦{shareNum.toLocaleString()} from each incoming roommate.</>
                    : "Enter the total rent, pick the total occupants (plus me) and how many are already in the room, and we will show the spots left and what each incoming roommate pays."}
                </p>
              </div>
            ) : (
              <label className={label}>
                Maximum you can pay for your own share (total for the period below)
                <input
                  name="budget"
                  required
                  inputMode="numeric"
                  placeholder="e.g. 150000"
                  value={budget}
                  onChange={(e) => { setBudget(e.target.value); setBudgetWarned(false); }}
                  className={input}
                />
              </label>
            )}
          </div>
          <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-3">
            <label className={label}>
              Gender
              <select name="gender" required defaultValue="" className={input}>
                <option value="" disabled>
                  Pick one
                </option>
                <Options options={GENDERS} />
              </select>
            </label>
            <label className={label}>
              Level (optional)
              <select name="level" defaultValue="" className={input}>
                <option value="">Prefer not to say</option>
                {LEVELS.map((l) => (
                  <option key={l} value={l}>
                    {l}
                  </option>
                ))}
              </select>
            </label>
            <label className={label}>
              {hasRoom ? "Area your room is in" : "Preferred area"}
              <select
                name="location"
                required={hasRoom}
                defaultValue={hasRoom ? "" : "anywhere"}
                key={situation}
                className={input}
              >
                {hasRoom ? (
                  <option value="" disabled>
                    Pick the area
                  </option>
                ) : (
                  <option value="anywhere">Anywhere near FUT</option>
                )}
                {Object.entries(LOCATIONS).map(([id, loc]) => (
                  <option key={id} value={id}>
                    {loc.full}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label className={label}>
            {hasRoom ? "Type of room you have" : "Room you want to share"}
            <select
              name="room_type_pref"
              required={hasRoom}
              value={hasRoom && roomType === "any" ? "" : roomType}
              onChange={(e) => { setRoomType(e.target.value); setBudgetWarned(false); }}
              key={situation}
              className={input}
            >
              {hasRoom && (
                <option value="" disabled>
                  Pick the room type
                </option>
              )}
              {Object.entries(ROOM_TYPE_PREFS)
                .filter(([id]) => !hasRoom || id !== "any")
                .map(([id, text]) => (
                  <option key={id} value={id}>
                    {text}
                  </option>
                ))}
            </select>
          </label>

          <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
            <div className={label}>
              {hasRoom ? "Roommate can move in from" : "Earliest you can move in"}
              <DatePicker name="move_in_date" label="Move-in" value={moveIn} onChange={setMoveIn} min={todayYmd} />
              <label className="flex items-start gap-2 text-sm font-semibold">
                <input type="checkbox" checked={moveInFlexible} onChange={(e) => setMoveInFlexible(e.target.checked)} className="mt-0.5 h-5 w-5 shrink-0 accent-green-700" />
                Exact date not known yet — move in on resumption that month
              </label>
            </div>
          </div>
          <StayLengthSlider
            id="stay-months"
            labelText={hasRoom ? "Length the share covers" : "Length you want to stay"}
            value={stayMonths}
            onChange={setStayMonths}
          />
          <p className="rounded-md bg-brand-50 px-3 py-2 text-sm font-semibold" aria-live="polite">
            {moveInFlexible ? <>Move in on resumption that month — exact date to confirm ({stayLabel(stayMonths)}).</> : <>{hasRoom ? "Share period" : "Stay period"}: {formatDate(moveIn)} to {endDate ? formatDate(endDate) : "—"} ({stayLabel(stayMonths)}).</>}
            All amounts above are totals for this whole period, not monthly.
          </p>

          {hasRoom && (
            <div className="flex flex-col gap-1.5">
              <span className="text-sm font-semibold">Video of your room (optional)</span>
              <p className="text-sm leading-5 font-medium text-slate">
                A short video helps a matched student say yes faster. No video yet — for example
                your roommate is still in school? Submit without one and send it on WhatsApp later.
              </p>
              {videoPath ? (
                <p className="text-sm font-semibold text-whatsapp">Video added ✓</p>
              ) : (
                <label className="flex h-12 cursor-pointer items-center justify-center rounded-md border-2 border-ink bg-white px-3 font-extrabold">
                  {uploadStatus ?? "Add a room video"}
                  <input
                    type="file"
                    accept="video/*"
                    className="sr-only"
                    disabled={uploadStatus !== null}
                    onChange={handleVideo}
                  />
                </label>
              )}
              {uploadError && (
                <p role="alert" className="text-sm font-semibold">
                  {uploadError}
                </p>
              )}
            </div>
          )}

          {hasRoom && (
            <label className="flex items-start gap-2.5 text-sm leading-5 font-medium">
              <input name="listing_permission" type="checkbox" className="mt-0.5 h-5 w-5 flex-none accent-brand-700" />
              <span>
                FUT Homes may show a public roommate card for my room on the website and channel
                to find a roommate faster, even without a video. (Area only — your name, number
                and lodge name stay private. FUT Homes checks every card before it shows, and
                students show interest through FUT Homes, not to you directly.)
              </span>
            </label>
          )}

          <div className="grid grid-cols-1 gap-3 min-[520px]:grid-cols-2">
            <label className={label}>
              Sleep
              <select name="sleep" required defaultValue="flexible" className={input}>
                <Options options={SLEEP_OPTIONS} />
              </select>
            </label>
            <label className={label}>
              Study
              <select name="study" required defaultValue="flexible" className={input}>
                <Options options={STUDY_OPTIONS} />
              </select>
            </label>
            <label className={label}>
              Cleanliness
              <select name="cleanliness" required defaultValue="normal" className={input}>
                <Options options={CLEANLINESS_OPTIONS} />
              </select>
            </label>
            <label className={label}>
              Social
              <select name="social" required defaultValue="visitors_ok" className={input}>
                <Options options={SOCIAL_OPTIONS} />
              </select>
            </label>
          </div>
          <label className={label}>
            Anything else? (optional)
            <textarea
              name="notes"
              rows={3}
              maxLength={1000}
              placeholder={
                hasRoom
                  ? "e.g. The room has a wardrobe and a reading table. My roommate leaves at the end of this month."
                  : "e.g. I already have a mattress and a reading table. I need somewhere I can cook."
              }
              className="w-full rounded-md border border-control-border bg-white px-3 py-2.5 text-base font-normal text-ink"
            />
          </label>
          <label className="flex items-start gap-2.5 text-sm leading-5 font-medium">
            <input name="consent" type="checkbox" required className="mt-0.5 h-5 w-5 flex-none accent-brand-700" />
            <span>
              I agree FUT Homes can contact me about roommate matching and introduce me to a matched
              student on WhatsApp.
            </span>
          </label>
        </>
      )}

      {budgetWarned && budgetTooLow && (
        <div role="alert" className="rounded-md border-2 border-ink bg-sticker-yellow px-3 py-2.5 text-sm font-semibold">
          <p>Check well — ₦{budgetNum.toLocaleString()} total for {stayLabel(stayMonths)} is far below what rooms like this usually cost. Did you mean a bigger amount?</p>
          <div className="mt-2 flex flex-wrap gap-2">
            <button type="button" onClick={() => setBudgetWarned(false)} className="rounded-md border-2 border-ink bg-white px-3 py-1.5 font-extrabold">Edit budget</button>
            <button type="submit" className="rounded-md border-2 border-ink bg-brand-700 px-3 py-1.5 font-extrabold text-white">Yes, that is correct</button>
          </div>
        </div>
      )}
      {error && (
        <p role="alert" className="rounded-md border-2 border-ink bg-white px-3 py-2 text-sm font-semibold">
          {error}
        </p>
      )}
      <button
        type="submit"
        disabled={pending || uploadStatus !== null}
        className="flex h-12 items-center justify-center rounded-md border-2 border-ink bg-brand-700 font-extrabold text-white disabled:opacity-60"
      >
        {pending ? "Sending…" : hasRoom ? "Find me a roommate for my room" : "Find me a roommate"}
      </button>
      <p className="text-xs leading-4 font-medium text-muted">
        Your details are never public. They are only shared with a matched student after you both
        agree. Matching is same-gender by default.
      </p>
    </form>
  );
}
