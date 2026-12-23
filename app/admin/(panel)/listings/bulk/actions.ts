"use server";

import { createClient } from "@/lib/supabase/server";
import { parsePost } from "@/lib/parse-post";

export type BulkResult = { created: number; error: string | null };

// Paste several agents' posts separated by a line of ---. Each becomes a
// hidden draft listing (no photos yet), ready to open, add video/photos
// and publish. Drafts never show to students.
export async function bulkCreateDrafts(
  _prev: BulkResult,
  formData: FormData,
): Promise<BulkResult> {
  const text = String(formData.get("posts") ?? "");
  const agentId = String(formData.get("agent_id") ?? "") || null;
  const posts = text
    .split(/^\s*-{3,}\s*$/m)
    .map((p) => p.trim())
    .filter((p) => p.length > 10)
    .slice(0, 30);
  if (posts.length === 0) {
    return { created: 0, error: "Paste at least one agent post. Separate posts with a line of ---" };
  }

  const supabase = await createClient();
  const { data: agents } = await supabase.from("agents").select("id, name, whatsapp");
  const { data: areaRows } = await supabase.from("listings").select("area").not("area", "is", null).limit(500);
  const knownAreas = [...new Set((areaRows ?? []).map((r) => r.area as string))];

  let created = 0;
  for (const post of posts) {
    const p = parsePost(post, { knownAreas, agents: agents ?? [] });
    const title =
      p.title ||
      [p.roomType ? p.roomType.replace(/_/g, " ") : "Room", p.area ? `in ${p.area}` : ""].filter(Boolean).join(" ");
    const { error } = await supabase.from("listings").insert({
      agent_id: p.agentId ?? agentId,
      title,
      room_type: p.roomType ?? null,
      campus: p.campus ?? null,
      area: p.area ?? null,
      price: p.price ?? null,
      agent_fee: p.agentFee ?? null,
      caution_fee: p.cautionFee ?? null,
      inspection_fee: p.inspectionFee ?? null,
      fees_note: p.feesNote ?? null,
      amenities: p.amenities,
      description: p.description ?? null,
      is_published: false,
      admin_note: "Bulk added — add photos/video, check details, then publish.",
    });
    if (error) {
      return {
        created,
        error: `Stopped after ${created} draft${created === 1 ? "" : "s"}: ${error.message}`,
      };
    }
    created += 1;
  }
  return { created, error: null };
}
