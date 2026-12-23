"use client";

import { useActionState, useMemo, useState } from "react";
import Link from "next/link";
import { parsePost } from "@/lib/parse-post";
import { formatNaira } from "@/lib/options";
import { type BulkResult, bulkCreateDrafts } from "./actions";

export default function BulkForm({ agents }: { agents: { id: string; name: string }[] }) {
  const [state, action, pending] = useActionState<BulkResult, FormData>(bulkCreateDrafts, {
    created: 0,
    error: null,
  });
  const [text, setText] = useState("");

  const previews = useMemo(
    () =>
      text
        .split(/^\s*-{3,}\s*$/m)
        .map((p) => p.trim())
        .filter((p) => p.length > 10)
        .slice(0, 30)
        .map((p) => parsePost(p)),
    [text],
  );

  return (
    <form action={action} className="flex flex-col gap-4">
      <label className="flex flex-col gap-1 text-sm font-medium">
        Agent (used when a post has no matching number)
        <select name="agent_id" className="h-11 rounded-md border border-neutral-300 bg-white px-3">
          <option value="">No agent yet</option>
          {agents.map((a) => (
            <option key={a.id} value={a.id}>
              {a.name}
            </option>
          ))}
        </select>
      </label>

      <label className="flex flex-col gap-1 text-sm font-medium">
        Agents&apos; posts
        <textarea
          name="posts"
          value={text}
          onChange={(e) => setText(e.target.value)}
          rows={14}
          placeholder={"Paste posts here, separated by a line of ---\n\nCLASSY Selfcon at Talba, 500k, POP, running water\n---\nSingle room at Bosso, 180k..."}
          className="rounded-md border border-neutral-300 bg-white px-3 py-2 text-base font-normal"
        />
        <span className="text-xs font-normal text-neutral-500">
          Each post becomes a hidden draft. Add photos/video and publish from Listings when ready.
        </span>
      </label>

      {previews.length > 0 && (
        <div className="rounded-lg border border-neutral-200 p-3">
          <p className="text-sm font-semibold">
            {previews.length} room{previews.length === 1 ? "" : "s"} detected
          </p>
          <ul className="mt-2 flex flex-col gap-1 text-sm text-neutral-600">
            {previews.map((p, i) => (
              <li key={i}>
                {p.title || p.roomType?.replace(/_/g, " ") || "Room"}
                {p.area ? ` · ${p.area}` : ""}
                {p.price ? ` · ${formatNaira(p.price)}` : " · no price found"}
              </li>
            ))}
          </ul>
        </div>
      )}

      {state.error && (
        <p role="alert" className="rounded-md border border-red-300 bg-red-50 px-3 py-2 text-sm text-red-800">
          {state.error}
        </p>
      )}
      {state.created > 0 && !state.error && (
        <p className="rounded-md border border-green-300 bg-green-50 px-3 py-2 text-sm text-green-800">
          {state.created} draft{state.created === 1 ? "" : "s"} created.{" "}
          <Link href="/admin/listings" className="font-semibold underline">
            Open Listings
          </Link>{" "}
          to add photos and publish.
        </p>
      )}

      <button
        type="submit"
        disabled={pending || previews.length === 0}
        className="flex h-12 items-center justify-center rounded-md bg-neutral-900 font-medium text-white disabled:opacity-60"
      >
        {pending ? "Creating drafts…" : `Create ${previews.length || ""} draft${previews.length === 1 ? "" : "s"}`}
      </button>
    </form>
  );
}
