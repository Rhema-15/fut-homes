import type { Metadata } from "next";
import { connection } from "next/server";
import { createClient } from "@/lib/supabase/server";
import BulkForm from "./bulk-form";

export const instant = false;
export const metadata: Metadata = { title: "Bulk add · FUT Homes admin", robots: { index: false } };

export default async function BulkPage() {
  await connection();
  const supabase = await createClient();
  const { data: agents } = await supabase.from("agents").select("id, name").order("name");
  return (
    <div className="max-w-xl">
      <h1 className="text-2xl font-semibold">Bulk add rooms</h1>
      <p className="mt-1 text-sm text-neutral-500">
        Paste several agents&apos; WhatsApp posts at once. Each becomes a hidden draft you can finish later — no
        photos needed now.
      </p>
      <div className="mt-5">
        <BulkForm agents={agents ?? []} />
      </div>
    </div>
  );
}
