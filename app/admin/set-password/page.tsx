"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

// Landing page for sub-admin invite (and password recovery) emails.
// Supabase sends the person here with a one-time session in the URL;
// they choose a password, then go straight into the admin panel.
export default function SetPasswordPage() {
  const router = useRouter();
  const [email, setEmail] = useState<string | null>(null);
  const [ready, setReady] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    const supabase = createClient();
    (async () => {
      // PKCE links arrive with ?code=…; invite links with a #access_token
      // hash, which the browser client picks up on its own.
      const code = new URLSearchParams(window.location.search).get("code");
      if (code) {
        const { error } = await supabase.auth.exchangeCodeForSession(code);
        if (error) setError("This link has expired. Ask the owner to invite you again.");
      }
      const { data } = await supabase.auth.getSession();
      setEmail(data.session?.user.email ?? null);
      setReady(true);
    })();
  }, []);

  async function submit(event: React.FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const password = String(form.get("password") ?? "");
    const confirm = String(form.get("confirm") ?? "");
    if (password.length < 8) {
      setError("Use at least 8 characters.");
      return;
    }
    if (password !== confirm) {
      setError("The two passwords don't match.");
      return;
    }
    setSaving(true);
    setError(null);
    const supabase = createClient();
    const { error } = await supabase.auth.updateUser({ password });
    if (error) {
      setError(`Couldn't set your password: ${error.message}`);
      setSaving(false);
      return;
    }
    router.push("/admin");
    router.refresh();
  }

  return (
    <main className="flex flex-1 items-center justify-center px-4 py-12">
      <div className="w-full max-w-sm">
        <h1 className="text-2xl font-semibold">Set your password</h1>
        <p className="mt-1 text-sm text-neutral-500">FUT Homes admin</p>

        {!ready ? (
          <p className="mt-6 text-sm text-neutral-500">Checking your invite link…</p>
        ) : !email ? (
          <p role="alert" className="mt-6 rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">
            {error ?? "This invite link has expired or was already used. Ask the owner to invite you again from Team & access."}
          </p>
        ) : (
          <form onSubmit={submit} className="mt-6 flex flex-col gap-4">
            <p className="text-sm text-neutral-600">
              You&apos;re setting the password for <strong>{email}</strong>.
            </p>
            <label className="flex flex-col gap-1 text-sm">
              New password
              <input
                name="password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="rounded-md border border-neutral-300 px-3 py-2 text-base"
              />
            </label>
            <label className="flex flex-col gap-1 text-sm">
              Repeat password
              <input
                name="confirm"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                className="rounded-md border border-neutral-300 px-3 py-2 text-base"
              />
            </label>
            {error && (
              <p role="alert" className="text-sm text-red-600">
                {error}
              </p>
            )}
            <button
              type="submit"
              disabled={saving}
              className="rounded-md bg-neutral-900 px-4 py-2 font-medium text-white disabled:opacity-60"
            >
              {saving ? "Saving…" : "Set password and open admin"}
            </button>
          </form>
        )}
      </div>
    </main>
  );
}
