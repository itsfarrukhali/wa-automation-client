import type { AuthPayload } from "./auth";

type Dependencies = {
  renew: () => Promise<AuthPayload>;
  changed: (session: AuthPayload | null) => void;
  terminal: (error: unknown) => boolean;
};

// One rotation per tab at a time. The provider additionally serializes cookie
// use across tabs with Web Locks. A generation prevents late responses from
// restoring a session after logout or replacing a newer account.
export function createSessionController(deps: Dependencies) {
  let session: AuthPayload | null = null;
  let generation = 0;
  let issued = new Set<string>();
  let pending: { generation: number; promise: Promise<AuthPayload> } | null = null;

  function clear() {
    generation++;
    session = null;
    issued.clear();
    deps.changed(null);
  }

  function set(next: AuthPayload) {
    generation++;
    issued = new Set([next.accessToken]);
    session = next;
    deps.changed(next);
  }

  function restore(): Promise<AuthPayload> {
    if (pending?.generation === generation) return pending.promise;
    const started = generation;
    const previousUser = session?.user.id;
    const promise = deps.renew().then((next) => {
      if (started !== generation) throw new Error("Session changed during renewal");
      if (previousUser && next.user.id !== previousUser) {
        clear();
        throw new Error("Account changed. Please sign in again.");
      }
      session = next;
      issued.add(next.accessToken);
      deps.changed(next);
      return next;
    }).catch((error) => {
      if (started === generation && deps.terminal(error)) clear();
      throw error;
    }).finally(() => {
      if (pending?.promise === promise) pending = null;
    });
    pending = { generation: started, promise };
    return promise;
  }

  return {
    set, clear, restore,
    updateUser(user: AuthPayload["user"]) {
      if (!session || session.user.id !== user.id) return;
      session = { ...session, user };
      deps.changed(session);
    },
    get: () => session,
    requestToken: (token: string) => issued.has(token) ? session?.accessToken ?? token : token,
    async recover(token: string) {
      if (!session || !issued.has(token)) return null;
      if (token !== session.accessToken) return session.accessToken;
      return (await restore()).accessToken;
    },
    invalidate(token: string) {
      if (issued.has(token)) clear();
    },
  };
}

export type SessionController = ReturnType<typeof createSessionController>;

// Decode only the expiry for scheduling. The API verifies the actual token.
export function sessionNeedsRenewal(token: string, now = Date.now()) {
  try {
    const payload = JSON.parse(atob(token.split(".")[1].replace(/-/g, "+").replace(/_/g, "/")));
    return typeof payload.exp !== "number" || payload.exp * 1000 <= now + 60_000;
  } catch { return true; }
}
