import "server-only";
import { createClient } from "@supabase/supabase-js";

// Server-only client with the secret key. It skips Row Level Security, so
// use it only for things no logged-in user can do: recording payments that
// Paystack confirmed, and showing a student their own receipt.
// Never import this into a client component.
export function secretClient() {
  const key = process.env.SUPABASE_SECRET_KEY;
  if (!key) throw new Error("SUPABASE_SECRET_KEY is not set in Vercel.");
  return createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, key, {
    auth: { persistSession: false, autoRefreshToken: false },
  });
}
