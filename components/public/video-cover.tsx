"use client";

import { useEffect, useRef, useState } from "react";

// Video-only listing cover (roommate spaces). Browsers often paint a
// blank frame for preload="metadata" alone, so seek slightly into the
// video once metadata loads and pause there: a real room frame shows
// as the thumbnail instead of an empty lavender box.
//
// Hover preview (Rhema, 2027-01-02; YouTube-style inline preview):
// on a mouse device the muted video plays while the card is hovered
// and pauses back to the thumbnail frame when the mouse leaves.
// Touch devices never hover-play (tap opens the room), reduced-motion
// and data-saver users are left alone, and a short hover delay stops
// drive-by mouse passes from downloading video.
export default function VideoCover({
  src,
  taken = false,
  hoverPlay = false,
}: {
  src: string;
  taken?: boolean;
  hoverPlay?: boolean;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [playing, setPlaying] = useState(false);

  useEffect(() => () => {
    if (timer.current) clearTimeout(timer.current);
  }, []);

  function canHoverPlay() {
    if (!hoverPlay || taken) return false;
    if (!window.matchMedia("(hover: hover) and (pointer: fine)").matches) return false;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return false;
    const conn = (navigator as Navigator & { connection?: { saveData?: boolean } }).connection;
    if (conn?.saveData) return false;
    return true;
  }

  function start() {
    if (!canHoverPlay()) return;
    if (timer.current) clearTimeout(timer.current);
    timer.current = setTimeout(() => {
      const v = ref.current;
      if (!v) return;
      v.muted = true;
      v.play().then(() => setPlaying(true)).catch(() => setPlaying(false));
    }, 350);
  }

  function stop() {
    if (timer.current) clearTimeout(timer.current);
    const v = ref.current;
    if (!v) return;
    v.pause();
    setPlaying(false);
    try {
      v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
    } catch {
      // Ignore seek failures; paused frame still shows.
    }
  }

  return (
    <>
      <video
        ref={ref}
        src={`${src}#t=0.5`}
        muted
        loop
        playsInline
        preload="metadata"
        aria-hidden="true"
        onMouseEnter={start}
        onMouseLeave={stop}
        onLoadedMetadata={() => {
          const v = ref.current;
          if (!v) return;
          try {
            if (v.currentTime < 0.4) v.currentTime = Math.min(0.5, (v.duration || 1) / 2);
          } catch {
            // Seeking can fail on some mobile browsers; the dark
            // background + play badge still read as a video cover.
          }
          if (!playing) v.pause();
        }}
        className={"absolute inset-0 h-full w-full bg-ink object-cover " + (taken ? "grayscale" : "")}
      />
      {hoverPlay && !playing && (
        <span className="pointer-events-none absolute inset-0 flex items-center justify-center" aria-hidden="true">
          <span className="flex size-11 items-center justify-center rounded-full border-2 border-ink bg-white/90">
            <svg width="14" height="14" viewBox="0 0 24 24"><polygon points="7 4 20 12 7 20 7 4" fill="#160b33" /></svg>
          </span>
        </span>
      )}
    </>
  );
}
