"use client";

import { useActionState, useRef, useState } from "react";
import { AMENITIES } from "@/lib/amenities";
import { compressImage, videoStills, type ImageResult } from "@/lib/compress-image";
import { MAX_VIDEO_BYTES, compressVideo } from "@/lib/compress-video";
import { FUT_HOMES_WHATSAPP, whatsappLink } from "@/lib/contact";
import { LOCATIONS } from "@/lib/locations";
import { ROOM_TYPES, photoUrl } from "@/lib/options";
import { createClient } from "@/lib/supabase/client";
import { itUploadUrls, submitItApplication, type ItFormState } from "@/app/(site)/it-rooms/actions";

const MAX_PHOTOS = 8;
const initial: ItFormState = { error: null };
const input =
  "h-12 rounded-md border border-control-border bg-white px-3 text-base font-normal w-full";
const label = "flex flex-col gap-2 text-sm font-semibold";
const hint = "text-xs font-normal text-muted";

// One complete application: everything FUT Homes needs, in one go.
// Photos are shrunk in the browser, then uploaded with one-time signed
// URLs the server issues — storage itself stays admin-only.
export default function ItRoomForm() {
  const [state, formAction, pending] = useActionState(submitItApplication, initial);
  const form = useRef<HTMLFormElement>(null);
  const [photoPaths, setPhotoPaths] = useState<string[]>([]);
  const [videoPath, setVideoPath] = useState("");
  const [videoSeconds, setVideoSeconds] = useState(0);
  const [uploadStatus, setUploadStatus] = useState<string | null>(null);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const uploading = uploadStatus !== null;

  async function uploadOne(
    bucket: "photos" | "videos",
    blob: Blob,
    contentType: string,
    extension: string,
  ): Promise<string> {
    const signed = await itUploadUrls([{ bucket, extension }]);
    if ("error" in signed) throw new Error(signed.error);
    const supabase = createClient();
    const { error } = await supabase.storage
      .from(bucket)
      .uploadToSignedUrl(signed[0].path, signed[0].token, blob, { contentType });
    if (error) throw new Error(error.message);
    return signed[0].path;
  }

  async function handleFiles(event: React.ChangeEvent<HTMLInputElement>) {
    const el = event.currentTarget;
    const files = Array.from(el.files ?? []);
    el.value = "";
    if (!files.length) return;
    setUploadError(null);
    const problems: string[] = [];
    let room = MAX_PHOTOS - photoPaths.length;

    try {
      // Photos first, shrunk in the browser like the admin upload.
      const photoFiles = files.filter((f) => !f.type.startsWith("video/")).slice(0, Math.max(0, room));
      if (photoFiles.length) {
        setUploadStatus("Uploading photos…");
        const results = await Promise.allSettled(
          photoFiles.map(async (file) => {
            const image: ImageResult = await compressImage(file);
            return uploadOne("photos", image.blob, image.contentType, image.extension);
          }),
        );
        const ok = results.filter((r) => r.status === "fulfilled").map((r) => (r as PromiseFulfilledResult<string>).value);
        room -= ok.length;
        setPhotoPaths((cur) => [...cur, ...ok].slice(0, MAX_PHOTOS));
        if (ok.length < photoFiles.length) {
          problems.push("Some photos did not upload. Check your connection, or use JPG/PNG instead of HEIC.");
        }
      }

      // One video: stills become photos, the video itself is shrunk.
      const videoFile = files.find((f) => f.type.startsWith("video/"));
      if (videoFile) {
        setUploadStatus("Pulling photos from your video…");
        let seconds: number | null = null;
        try {
          const stills = await videoStills(videoFile, room > 0 ? Math.min(6, room) : 0);
          seconds = stills.seconds;
          if (stills.stills.length) {
            setUploadStatus("Uploading photos…");
            const results = await Promise.allSettled(
              stills.stills.map((s) => uploadOne("photos", s.blob, s.contentType, s.extension)),
            );
            const ok = results
              .filter((r) => r.status === "fulfilled")
              .map((r) => (r as PromiseFulfilledResult<string>).value);
            setPhotoPaths((cur) => [...cur, ...ok].slice(0, MAX_PHOTOS));
          }
        } catch {
          problems.push("We could not read that video on this device. Try the MP4 from WhatsApp, or add photos instead.");
        }
        if (seconds !== null) {
          setUploadStatus("Shrinking and uploading your video… keep this tab open");
          const result = await compressVideo(videoFile, undefined, seconds);
          if (result.blob.size > MAX_VIDEO_BYTES) {
            problems.push("The video is too big (over 25MB). Your photos were added; a shorter video works better.");
          } else {
            const path = await uploadOne("videos", result.blob, result.contentType, result.extension);
            setVideoPath(path);
            setVideoSeconds(seconds);
          }
        }
      }
    } catch (e) {
      problems.push(e instanceof Error ? e.message : "Upload failed. Check your connection and try again.");
    }
    setUploadError(problems.length ? problems.join(" ") : null);
    setUploadStatus(null);
  }

  if (state.done) {
    return (
      <div className="sticker flex flex-col gap-3 rounded-[18px] bg-sticker-mint p-5">
        <h2 className="text-[22px] leading-7 font-extrabold">Application received. Thank you.</h2>
        <p className="text-slate">
          We have everything we need. FUT Homes will review your room and message you on WhatsApp and by email.
          Please do not rent the room to anyone else until you hear from us.
        </p>
        <a
          href={whatsappLink(FUT_HOMES_WHATSAPP, "Hello FUT Homes, I just applied to rent out my room while I am on IT.")}
          className="flex h-[52px] items-center justify-center rounded-md bg-whatsapp font-semibold text-white active:bg-whatsapp-pressed"
        >
          Message us on WhatsApp
        </a>
      </div>
    );
  }

  return (
    <form ref={form} action={formAction} className="flex flex-col gap-5">
      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-lg font-extrabold">About you</legend>
        <label className={label}>
          Full name
          <input name="full_name" required autoComplete="name" placeholder="e.g. Amina Bello" className={input} />
        </label>
        <label className={label}>
          WhatsApp number
          <input name="whatsapp" required inputMode="tel" autoComplete="tel" placeholder="0803 123 4567" className={input} />
          <span className={hint}>We will message you on this number about your room.</span>
        </label>
        <label className={label}>
          Email address
          <input name="email" type="email" required autoComplete="email" placeholder="e.g. amina@gmail.com" className={input} />
          <span className={hint}>We email you when we receive your application, when your room is listed, and when someone pays.</span>
        </label>
        <label className={label}>
          Level and department (optional)
          <input name="level_department" placeholder="e.g. 400L Computer Science" className={input} />
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-lg font-extrabold">The room</legend>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Room type
            <select name="room_type" required defaultValue="" className={input}>
              <option value="" disabled>Choose</option>
              {Object.entries(ROOM_TYPES).map(([value, text]) => (
                <option key={value} value={value}>{text}</option>
              ))}
            </select>
          </label>
          <label className={label}>
            Location
            <select name="location" required defaultValue="" className={input}>
              <option value="" disabled>Choose</option>
              {Object.entries(LOCATIONS).map(([value, loc]) => (
                <option key={value} value={value}>{loc.full}</option>
              ))}
            </select>
          </label>
        </div>
        <label className={label}>
          Area
          <input name="area" required placeholder="e.g. Talba Road" className={input} />
        </label>
        <label className={label}>
          Lodge name (optional)
          <input name="lodge_name" placeholder="e.g. Peace Lodge" className={input} />
        </label>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">What is inside? Tick all that apply</legend>
          <div className="grid grid-cols-2 gap-2">
            {Object.entries(AMENITIES).map(([value, text]) => (
              <label
                key={value}
                className="flex min-h-11 cursor-pointer items-center gap-2 rounded-md border border-control-border bg-white px-3 text-sm has-[:checked]:border-[1.5px] has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50"
              >
                <input type="checkbox" name="amenities" value={value} className="h-4 w-4 accent-brand-700" />
                {text}
              </label>
            ))}
          </div>
        </fieldset>
      </fieldset>

      <fieldset className="flex flex-col gap-4">
        <legend className="mb-1 text-lg font-extrabold">The deal</legend>
        <label className={label}>
          Your price for the 6 months (₦)
          <input name="price_6_months" required inputMode="numeric" placeholder="e.g. 150,000" className={input} />
          <span className={hint}>This is what you want to receive. FUT Homes adds its own fee on top for the student.</span>
        </label>
        <div className="grid grid-cols-2 gap-3">
          <label className={label}>
            Available from
            <input name="available_from" type="date" required className={input} />
          </label>
          <label className={label}>
            Available till
            <input name="available_till" type="date" required className={input} />
          </label>
        </div>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Has your caretaker or landlord agreed?</legend>
          {[
            ["yes", "Yes, they have agreed"],
            ["not_yet", "Not yet — I will ask"],
          ].map(([value, text]) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-control-border bg-white px-3 has-[:checked]:border-[1.5px] has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50"
            >
              <input type="radio" name="caretaker_permission" value={value} required className="h-4 w-4 accent-brand-700" />
              {text}
            </label>
          ))}
        </fieldset>
        <fieldset className="flex flex-col gap-2">
          <legend className="mb-1 text-sm font-semibold">Your belongings</legend>
          {[
            ["moved_out", "I will move everything out"],
            ["locked_corner", "Some things stay in a locked corner"],
          ].map(([value, text]) => (
            <label
              key={value}
              className="flex min-h-12 cursor-pointer items-center gap-3 rounded-md border border-control-border bg-white px-3 has-[:checked]:border-[1.5px] has-[:checked]:border-brand-700 has-[:checked]:bg-brand-50"
            >
              <input type="radio" name="belongings" value={value} required className="h-4 w-4 accent-brand-700" />
              {text}
            </label>
          ))}
        </fieldset>
        <label className={label}>
          Anything else we should know? (optional)
          <textarea
            name="notes"
            rows={3}
            placeholder="e.g. Bed and wardrobe stay. Light is good. Room is on the ground floor."
            className="w-full rounded-md border border-control-border bg-white px-3 py-2 text-base font-normal"
          />
        </label>
      </fieldset>

      <fieldset className="flex flex-col gap-3">
        <legend className="mb-1 text-lg font-extrabold">Photos and video</legend>
        <p className="text-sm text-muted">
          Add clear photos of the room, or one video and we will pull photos from it. Up to {MAX_PHOTOS} photos.
          The first photo becomes the cover.
        </p>
        {photoPaths.length > 0 && (
          <ul className="grid grid-cols-3 gap-2 sm:grid-cols-4">
            {photoPaths.map((path, i) => (
              <li key={path} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img src={photoUrl(path)} alt={`Room photo ${i + 1}`} className="aspect-square w-full rounded-md object-cover" />
                {i === 0 && (
                  <span className="absolute top-1 left-1 rounded bg-black/70 px-1.5 py-0.5 text-xs text-white">Cover</span>
                )}
                <button
                  type="button"
                  onClick={() => setPhotoPaths((cur) => cur.filter((p) => p !== path))}
                  className="absolute top-1 right-1 rounded bg-white/90 px-1.5 py-0.5 text-xs"
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        )}
        {videoPath && <p className="text-sm font-semibold text-whatsapp">Video added ✓</p>}
        <label className="cursor-pointer rounded-md border border-dashed border-control-border bg-white px-3 py-4 text-center text-sm font-semibold">
          {uploadStatus ?? (photoPaths.length ? "Add more photos or a video" : "Choose photos or a video")}
          <input
            type="file"
            accept="image/*,video/*"
            multiple
            disabled={uploading}
            onChange={handleFiles}
            className="sr-only"
          />
        </label>
        {uploadError && (
          <p role="alert" className="text-sm text-red-600">{uploadError}</p>
        )}
      </fieldset>

      <input type="hidden" name="photo_paths" value={JSON.stringify(photoPaths)} />
      <input type="hidden" name="video_path" value={videoPath} />
      <input type="hidden" name="video_seconds" value={videoPath ? String(videoSeconds) : ""} />

      {state.error && (
        <p role="alert" className="rounded-md bg-red-50 p-3 text-sm font-semibold text-red-800">{state.error}</p>
      )}

      <button
        type="submit"
        disabled={pending || uploading}
        className="flex h-[52px] items-center justify-center rounded-md bg-brand-700 font-semibold text-white disabled:opacity-60"
      >
        {uploading ? "Wait for uploads to finish…" : pending ? "Sending…" : "Send my application"}
      </button>
      <p className="text-sm text-muted">
        Sending is free. FUT Homes reviews every room before it is listed, and payment from the student
        goes through FUT Homes — never pay or accept money outside FUT Homes for this room.
      </p>
    </form>
  );
}
