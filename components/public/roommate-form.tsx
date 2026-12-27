"use client";

import { useState } from "react";
import { LOCATIONS } from "@/lib/locations";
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

  async function onSubmit(e: React.FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (!situation) {
      setError("Tell us first: do you have a room, or do you need a room and a roommate?");
      return;
    }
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
          name: fd.get("name"),
          whatsapp: fd.get("whatsapp"),
          email: fd.get("email"),
          gender: fd.get("gender"),
          level: fd.get("level"),
          budget: fd.get("budget"),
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
            <label className={label}>
              {hasRoom
                ? "Share price per year (what your roommate pays)"
                : "Your budget per year (your share)"}
              <input
                name="budget"
                required
                inputMode="numeric"
                placeholder="e.g. 150000"
                className={input}
              />
            </label>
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
              defaultValue={hasRoom ? "" : "any"}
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
