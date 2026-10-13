import type { Store } from "./storage";
import type { Session } from "./session";

type ApiOk = {
  ok: true;
  accountId: string;
  payload: Store;
};

type ApiErr = {
  ok: false;
  error: string;
};

async function post(
  path: string,
  body: Record<string, unknown>,
): Promise<ApiOk | ApiErr> {
  const res = await fetch(path, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify(body),
  });
  const data = (await res.json()) as ApiOk | ApiErr;
  if (!res.ok || !data.ok) {
    return {
      ok: false,
      error: "error" in data ? data.error : "Request failed",
    };
  }
  return data;
}

export function registerAccount(accountId: string, passcode: string, payload: Store) {
  return post("/api/auth/register", { accountId, passcode, payload });
}

export function loginAccount(accountId: string, passcode: string) {
  return post("/api/auth/login", { accountId, passcode });
}

export function pushStore(session: Session, payload: Store) {
  return post("/api/sync", {
    accountId: session.accountId,
    passcode: session.passcode,
    payload,
  });
}

export function pullStore(session: Session) {
  return post("/api/auth/login", {
    accountId: session.accountId,
    passcode: session.passcode,
  });
}
