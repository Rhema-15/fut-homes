import { createHash, createHmac, timingSafeEqual } from "node:crypto";

// BRYT Pay signature helpers (pure functions, so they can be unit-checked
// without the rest of the payment code). See lib/payments.ts for usage.

// Inbound request signing: X-BRYT-Signature is
//   v1=<hex HMAC-SHA256(signing_secret,
//     "{timestamp}.{nonce}.{METHOD}.{normalized_path}.{sha256_hex(raw_body)}")>
// where normalized_path excludes the /api/v1 prefix.
export function brytRequestSignature(
  secret: string,
  timestamp: string,
  nonce: string,
  method: string,
  normalizedPath: string,
  rawBody: string,
): string {
  const bodyHash = createHash("sha256").update(rawBody, "utf8").digest("hex");
  const canonical = `${timestamp}.${nonce}.${method.toUpperCase()}.${normalizedPath}.${bodyHash}`;
  return "v1=" + createHmac("sha256", secret).update(canonical, "utf8").digest("hex");
}

// Outbound webhook verification: X-BRYT-Signature is v1=<hex> (and
// v1_prev=<hex> during secret rotation), HMAC-SHA256 over
// "{timestamp}.{event_id}.{raw_body}" with the endpoint's whsec_ secret.
// Rejects stale timestamps and bodies whose id doesn't match the header.
export function validBrytWebhook(
  rawBody: string,
  headers: { timestamp: string | null; eventId: string | null; signature: string | null },
  secret: string | undefined,
  nowSeconds: number = Math.floor(Date.now() / 1000),
): boolean {
  const { timestamp, eventId, signature } = headers;
  if (!secret || !timestamp || !eventId || !signature) return false;

  const ts = Number(timestamp);
  if (!Number.isInteger(ts) || Math.abs(nowSeconds - ts) > 300) return false;

  const expected = createHmac("sha256", secret).update(`${timestamp}.${eventId}.${rawBody}`, "utf8").digest("hex");
  const expectedBuf = Buffer.from(expected, "utf8");
  const candidates = signature
    .split(",")
    .map((part) => part.trim())
    .filter((part) => part.startsWith("v1=") || part.startsWith("v1_prev="))
    .map((part) => part.slice(part.indexOf("=") + 1).trim());
  const matched = candidates.some((candidate) => {
    const candidateBuf = Buffer.from(candidate, "utf8");
    return candidateBuf.length === expectedBuf.length && timingSafeEqual(candidateBuf, expectedBuf);
  });
  if (!matched) return false;

  try {
    const parsed = JSON.parse(rawBody) as { id?: unknown };
    return String(parsed?.id ?? "") === eventId;
  } catch {
    return false;
  }
}
