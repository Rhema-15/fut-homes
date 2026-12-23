"use client";

import { useActionState } from "react";
import { inviteSub } from "./actions";

type TeamResult = { error: string | null; done: string | null };

export default function InviteForm() {
  const [state, action, pending] = useActionState<TeamResult, FormData>(inviteSub, { error: null, done: null });
  return (
    <form action={action} className="flex flex-col gap-3">
      <input
        name="label"
        placeholder="Name (e.g. Muse)"
        className="h-11 rounded-md border border-neutral-300 bg-white px-3 text-base"
      />
      <input
        name="email"
        type="email"
        required
        placeholder="Their email"
        className="h-11 rounded-md border border-neutral-300 bg-white px-3 text-base"
      />
      {state.error && <p className="rounded-md bg-red-50 px-3 py-2 text-sm text-red-800">{state.error}</p>}
      {state.done && <p className="rounded-md bg-green-50 px-3 py-2 text-sm text-green-800">{state.done}</p>}
      <button
        type="submit"
        disabled={pending}
        className="flex h-11 items-center justify-center rounded-md bg-neutral-900 font-medium text-white disabled:opacity-60"
      >
        {pending ? "Inviting…" : "Invite as sub-admin"}
      </button>
    </form>
  );
}
