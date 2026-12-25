"use client";

import { useEffect, useState } from "react";
import { savePushSubscription } from "@/app/(site)/rooms/alert-actions";

const VAPID_PUBLIC_KEY = process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY;

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = window.atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

type Status = "checking" | "ready" | "on" | "denied" | "unsupported" | "error";

// "Want a phone buzz too?" — shown after a room alert is set. One tap
// asks permission, subscribes this phone, and saves it against the
// seeker's email. Email alerts keep working whatever happens here.
export default function PushAlertButton({ email }: { email: string }) {
  const [status, setStatus] = useState<Status>("checking");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let cancelled = false;
    (async () => {
      if (!VAPID_PUBLIC_KEY || !("serviceWorker" in navigator) || !("PushManager" in window)) {
        if (!cancelled) setStatus("unsupported");
        return;
      }
      try {
        const registration = await navigator.serviceWorker.register("/sw.js", { scope: "/" });
        const existing = await registration.pushManager.getSubscription();
        if (!cancelled) setStatus(existing ? "on" : Notification.permission === "denied" ? "denied" : "ready");
      } catch {
        if (!cancelled) setStatus("unsupported");
      }
    })();
    return () => {
      cancelled = true;
    };
  }, []);

  async function enable() {
    if (!VAPID_PUBLIC_KEY) return;
    setBusy(true);
    try {
      const permission = await Notification.requestPermission();
      if (permission !== "granted") {
        setStatus(permission === "denied" ? "denied" : "ready");
        return;
      }
      const registration = await navigator.serviceWorker.ready;
      const sub = await registration.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
      });
      const json = sub.toJSON();
      const saved = await savePushSubscription({
        email,
        endpoint: json.endpoint ?? "",
        p256dh: json.keys?.p256dh ?? "",
        auth: json.keys?.auth ?? "",
      });
      setStatus(saved.ok ? "on" : "error");
    } catch {
      setStatus("error");
    } finally {
      setBusy(false);
    }
  }

  if (status === "checking") return null;
  if (status === "on") {
    return (
      <p className="text-sm leading-5 font-semibold">
        🔔 Phone notifications are on. Your phone will buzz when a matching room lists.
      </p>
    );
  }
  if (status === "unsupported") {
    return (
      <p className="text-sm leading-5 font-medium">
        On iPhone, add FUT Homes to your home screen first (Share → Add to Home Screen),
        then phone notifications can be turned on. Email alerts work either way.
      </p>
    );
  }
  if (status === "denied") {
    return (
      <p className="text-sm leading-5 font-medium">
        Notifications are blocked for this site in your browser settings. Email alerts
        will still reach you.
      </p>
    );
  }
  return (
    <div className="flex flex-col gap-2">
      <button
        type="button"
        onClick={enable}
        disabled={busy}
        className="flex h-12 items-center justify-center rounded-md border-2 border-ink bg-white font-extrabold text-ink disabled:opacity-60"
      >
        {busy ? "Turning on…" : "🔔 Want a phone buzz too?"}
      </button>
      {status === "error" && (
        <p className="text-sm leading-5 font-medium">
          That didn&apos;t work just now. Email alerts are on — try the button again later.
        </p>
      )}
    </div>
  );
}
