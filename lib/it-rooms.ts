// IT rooms: students away on industrial training rent out their rooms
// for about 6 months. Shared shape for the public form and admin review.

export type ItApplicationStatus = "new" | "approved" | "rejected" | "listed";

export type ItApplication = {
  id: string;
  full_name: string;
  whatsapp: string;
  level_department: string | null;
  room_type: string;
  location: string;
  area: string;
  lodge_name: string | null;
  price_6_months: number;
  available_from: string;
  available_till: string;
  amenities: string[];
  caretaker_permission: "yes" | "not_yet";
  belongings: "moved_out" | "locked_corner";
  notes: string | null;
  photo_paths: string[];
  video_path: string | null;
  video_seconds: number | null;
  status: ItApplicationStatus;
  listing_id: string | null;
  created_at: string;
};

export const CARETAKER_LABEL = {
  yes: "Caretaker/landlord has agreed",
  not_yet: "Caretaker/landlord not asked yet",
} as const;

export const BELONGINGS_LABEL = {
  moved_out: "Belongings moved out",
  locked_corner: "Belongings in a locked corner",
} as const;

export const IT_STATUS_LABEL: Record<ItApplicationStatus, string> = {
  new: "New",
  approved: "Approved",
  rejected: "Rejected",
  listed: "Listed",
};

// "1 Mar 2027"
export function formatItDate(iso: string): string {
  const d = new Date(`${iso}T00:00:00`);
  if (Number.isNaN(d.getTime())) return iso;
  return d.toLocaleDateString("en-NG", { day: "numeric", month: "short", year: "numeric" });
}
