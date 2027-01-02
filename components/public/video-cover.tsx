"use client";

import { useRef } from "react";

// Video-only listing cover (roommate spaces). Browsers often paint a
// blank frame for preload="metadata" alone, so seek slightly into the
// video once metadata loads and pause there: a real room frame shows
// as the thumbnail instead of an empty lavender box.
export default function VideoCover({ src, taken = false }: { src: string; taken?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  return (
    <video
      ref={ref}
      src={`${src}#t=0.5`}
      muted
      playsInline
      preload="metadata"
      aria-hidden="true"
      onLoadedMetadata={() => {
        const v = ref.current;
        if (!v) return;
        try {
          if (v.currentTime < 0.4) v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
        } catch {
          // Seeking can fail on some mobile browsers; the dark
          // background + play badge still read as a video cover.
        }
        v.pause();
      }}
      className={"absolute inset-0 h-full w-full bg-ink object-cover " + (taken ? "grayscale" : "")}
    />
  );
}
