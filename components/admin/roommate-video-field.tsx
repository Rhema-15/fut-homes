"use client";

import { useState } from "react";
import { itUploadUrls as signedUploadUrls } from "@/app/(site)/it-rooms/actions";
import { MAX_VIDEO_BYTES, compressVideo } from "@/lib/compress-video";
import { videoUrl } from "@/lib/options";
import { createClient } from "@/lib/supabase/client";

// Admin video add / replace / remove for a roommate card. The student
// often sends the video on WhatsApp after applying, so admin must be
// able to attach it later — same signed-upload route as the public
// form, same compression (sound dropped on heavy files).
export default function RoommateVideoField({ initialPath }: { initialPath?: string | null }) {
  const [videoPath, setVideoPath] = useState(initialPath ?? "");
  const [status, setStatus] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  async function onPick(file: File | undefined) {
    if (!file) return;
    setBusy(true);
    setError(null);
    setStatus("Preparing and uploading video… keep this tab open");
    try {
      const result = await compressVideo(file);
      if (result.blob.size > MAX_VIDEO_BYTES) {
        setError("That video is too big (over 25MB). Use a shorter one.");
        setStatus(null);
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
      setStatus("Video uploaded. Press Save changes below to attach it to this card.");
    } catch (e) {
      setError(e instanceof Error ? e.message : "The video could not upload. Try again.");
      setStatus(null);
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="flex flex-col gap-2 rounded-md border border-neutral-300 bg-white p-3">
      <input type="hidden" name="video_path" value={videoPath} />
      <p className="font-semibold">Room video</p>
      {videoPath ? (
        <p className="text-neutral-700">
          <a className="font-semibold underline" href={videoUrl(videoPath)} target="_blank" rel="noopener noreferrer">
            Watch current video
          </a>{" "}
          · card shows “Video with FUT Homes” and a listing draft can be made.
        </p>
      ) : (
        <p className="font-semibold text-amber-800">
          No video yet — card shows “No video yet” and no listing draft can be made.
        </p>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex min-h-11 cursor-pointer items-center rounded-md bg-neutral-900 px-3 py-2 font-medium text-white">
          {busy ? "Uploading…" : videoPath ? "Replace video" : "Add video"}
          <input
            type="file"
            accept="video/*"
            className="sr-only"
            disabled={busy}
            onChange={(e) => {
              void onPick(e.target.files?.[0]);
              e.target.value = "";
            }}
          />
        </label>
        {videoPath && (
          <button
            type="button"
            disabled={busy}
            onClick={() => {
              setVideoPath("");
              setStatus("Video will be removed when you press Save changes below.");
              setError(null);
            }}
            className="min-h-11 rounded-md border border-neutral-300 px-3 py-2 font-medium text-red-700"
          >
            Remove video
          </button>
        )}
      </div>
      {status && <p className="text-neutral-700">{status}</p>}
      {error && (
        <p role="alert" className="font-semibold text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
