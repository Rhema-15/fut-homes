import type { Metadata } from "next";
import { connection } from "next/server";
import AgentForm from "../agent-form";
import { createAgent } from "../actions";

export const metadata: Metadata = { title: "Add agent · FUT Homes admin", robots: { index: false } };

export default async function NewAgentPage() {
  await connection();
  return (
    <div className="max-w-md">
      <h1 className="text-2xl font-semibold">Add agent</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Tick only what you&apos;ve actually checked. Students see exactly those checks.
      </p>
      <AgentForm action={createAgent} />
    </div>
  );
}
