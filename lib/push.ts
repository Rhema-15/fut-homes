import "server-only";
import { sendNotification, setVapidDetails } from "web-push";
import { secretClient } from "@/lib/supabase/admin";

// Web push (phone notifications) for room alerts. Uses the standard
// `web-push` package: VAPID signing + payload encryption by hand is
// error-prone, and this is the one place a library earns its keep.
// Env: NEXT_PUBLIC_VAPID_PUBLIC_KEY (browser), VAPID_PRIVATE_KEY and
// VAPID_SUBJECT (server only). Everything no-ops until they are set
// and SQL 022 has run.

export function pushEnabled(): boolean {
  return !!(
    process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY &&
    process.env.VAPID_PRIVATE_KEY &&
    process.env.VAPID_SUBJECT
  );
}

type StoredSubscription = {
  id: string;
  email: string;
  endpoint: string;
  p256dh: string;
  auth: string;
};

// Buzz every phone a seeker subscribed with. Dead subscriptions
// (404/410 from the push service) are deleted. Never throws.
export async function sendPushToEmails(
  emails: string[],
  payload: { title: string; body: string; url: string; tag?: string },
): Promise<{ sent: number; failed: number }> {
  const result = { sent: 0, failed: 0 };
  if (!pushEnabled() || !emails.length) return result;
  try {
    setVapidDetails(
      process.env.VAPID_SUBJECT!,
      process.env.NEXT_PUBLIC_VAPID_PUBLIC_KEY!,
      process.env.VAPID_PRIVATE_KEY!,
    );
    const db = secretClient();
    const { data, error } = await db
      .from("push_subscriptions")
      .select("id, email, endpoint, p256dh, auth")
      .in("email", [...new Set(emails.map((e) => e.toLowerCase()))]);
    if (error) {
      console.warn("push skipped:", error.code ?? error.message);
      return result;
    }
    const subs = (data ?? []) as StoredSubscription[];
    const body = JSON.stringify(payload);
    for (let i = 0; i < subs.length; i += 10) {
      const batch = subs.slice(i, i + 10);
      const outcomes = await Promise.all(
        batch.map(async (sub) => {
          try {
            await sendNotification(
              { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
              body,
              { TTL: 60 * 60 * 24 },
            );
            return "sent" as const;
          } catch (e) {
            const status = (e as { statusCode?: number }).statusCode;
            if (status === 404 || status === 410) {
              await db.from("push_subscriptions").delete().eq("id", sub.id);
            } else {
              console.warn("push send failed:", status ?? e);
            }
            return "failed" as const;
          }
        }),
      );
      result.sent += outcomes.filter((o) => o === "sent").length;
      result.failed += outcomes.filter((o) => o === "failed").length;
    }
  } catch (e) {
    console.warn("push skipped:", e instanceof Error ? e.message : e);
  }
  return result;
}
