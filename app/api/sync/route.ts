import { NextResponse } from "next/server";
import { mapRpcError, rpc, supabaseConfigured } from "@/lib/supabase-server";

export async function POST(req: Request) {
  if (!supabaseConfigured()) {
    return NextResponse.json(
      { ok: false, error: "Cloud sync is not configured on the server." },
      { status: 503 },
    );
  }

  const body = (await req.json()) as {
    accountId?: string;
    passcode?: string;
    payload?: unknown;
  };

  const accountId = String(body.accountId ?? "").trim();
  const passcode = String(body.passcode ?? "").trim();
  const payload = body.payload;

  if (!payload || typeof payload !== "object") {
    return NextResponse.json({ ok: false, error: "Missing payload." }, { status: 400 });
  }

  const { data, error } = await rpc("deskshift_push", {
    p_account_id: accountId,
    p_pin: passcode,
    p_payload: payload,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: mapRpcError(error) }, { status: 400 });
  }

  const result = data as { ok?: boolean; accountId?: string; payload?: unknown };
  return NextResponse.json({
    ok: true,
    accountId: result.accountId ?? accountId.toLowerCase(),
    payload: result.payload ?? payload,
  });
}
