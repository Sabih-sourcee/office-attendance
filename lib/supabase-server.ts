const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
const anon = process.env.NEXT_PUBLIC_SUPABASE_ANON_KEY;

export function supabaseConfigured(): boolean {
  return Boolean(url && anon);
}

export async function rpc(
  fn: string,
  args: Record<string, unknown>,
): Promise<{ data: unknown; error: string | null }> {
  if (!url || !anon) {
    return { data: null, error: "Cloud sync is not configured." };
  }

  const res = await fetch(`${url}/rest/v1/rpc/${fn}`, {
    method: "POST",
    headers: {
      "Content-Type": "application/json",
      apikey: anon,
      Authorization: `Bearer ${anon}`,
    },
    body: JSON.stringify(args),
  });

  const text = await res.text();
  let json: unknown = null;
  try {
    json = text ? JSON.parse(text) : null;
  } catch {
    json = text;
  }

  if (!res.ok) {
    const msg =
      typeof json === "object" &&
      json &&
      "message" in json &&
      typeof (json as { message: unknown }).message === "string"
        ? (json as { message: string }).message
        : text || `RPC ${fn} failed`;
    return { data: null, error: msg };
  }

  return { data: json, error: null };
}

export function mapRpcError(message: string): string {
  const m = message.toLowerCase();
  if (m.includes("account_exists")) return "That account ID is already taken.";
  if (m.includes("invalid_account_id")) {
    return "Account ID must be 3–24 characters: letters, numbers, underscore.";
  }
  if (m.includes("invalid_pin")) return "Passcode must be 4–8 digits.";
  if (m.includes("not_found")) return "Account not found.";
  if (m.includes("bad_pin")) return "Wrong passcode.";
  if (m.includes("invalid_payload")) return "Invalid data payload.";
  return message || "Something went wrong.";
}
