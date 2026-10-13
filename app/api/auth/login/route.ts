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
  };

  const accountId = String(body.accountId ?? "").trim();
  const passcode = String(body.passcode ?? "").trim();

  const { data, error } = await rpc("deskshift_pull", {
    p_account_id: accountId,
    p_pin: passcode,
  });

  if (error) {
    return NextResponse.json({ ok: false, error: mapRpcError(error) }, { status: 400 });
  }

  const result = data as { ok?: boolean; accountId?: string; payload?: unknown };
  return NextResponse.json({
    ok: true,
    accountId: result.accountId ?? accountId.toLowerCase(),
    payload: result.payload ?? { records: [], receivedByMonth: {} },
  });
}
