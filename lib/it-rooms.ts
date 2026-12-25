// IT rooms: students away on industrial training rent out their rooms
// for about 6 months. Shared shape for the public form and admin review.

export type ItApplicationStatus = "new" | "approved" | "rejected" | "listed";

export type ItApplication = {
  id: string;
  full_name: string;
  whatsapp: string;
  email?: string | null;
  emailed_received_at?: string | null;
  emailed_listed_at?: string | null;
  emailed_paid_at?: string | null;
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


// One-tap WhatsApp messages to the room owner (no WhatsApp Business API
// yet, so Rhema taps send). Clean English, company tone.
export function itWhatsappMessage(
  app: Pick<ItApplication, "full_name" | "area" | "price_6_months">,
  stage: "received" | "listed" | "paid",
  roomLink?: string,
): string {
  const first = app.full_name.split(" ")[0];
  if (stage === "received") {
    return `Hello ${first}, this is FUT Homes. We have received your application to rent out your room in ${app.area} while you are on IT. We will review it and message you here. Please do not rent the room to anyone else until you hear from us.`;
  }
  if (stage === "listed") {
    return `Hello ${first}, this is FUT Homes. Good news: your room in ${app.area} is now listed for students who need a place for about 6 months.${roomLink ? ` See it here: ${roomLink}` : ""} We will message you as soon as someone pays. Please keep the room available and tell us at once if anything changes.`;
  }
  return `Hello ${first}, this is FUT Homes. Someone has paid for your room in ${app.area} through FUT Homes. You will receive your price for the 6 months. We will message you here to arrange keys and move-in. Please do not rent the room to anyone else.`;
}
