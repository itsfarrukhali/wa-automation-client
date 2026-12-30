// src/lib/api.ts
// Production browser requests stay on the frontend origin and are proxied by
// Next.js. This keeps the httpOnly refresh cookie first-party even when the
// API itself is hosted on a different provider.
export const API_BASE_URL =
  process.env.NODE_ENV === "production"
    ? "/api/v1"
    : (process.env.NEXT_PUBLIC_API_BASE_URL ?? "http://localhost:5000/api/v1");

type ApiOptions = RequestInit & {
  token?: string | null;
  skipSessionRecovery?: boolean;
};

import type { SessionController } from "./session-controller";

let sessionController: SessionController | null = null;
export function configureSessionRecovery(controller: SessionController | null) {
  sessionController = controller;
}

export type ApiFieldError = { field: string; message: string };

export class ApiError extends Error {
  statusCode: number;
  details?: ApiFieldError[];
  constructor(message: string, statusCode: number, details?: ApiFieldError[]) {
    super(message);
    this.statusCode = statusCode;
    this.details = details;
  }
}

export async function apiRequest<T>(
  path: string,
  { token, headers, skipSessionRecovery, ...options }: ApiOptions = {},
): Promise<T> {
  // Credential validation failures (e.g. wrong current password) are not an
  // expired access session and must not replay the auth operation.
  const recoverable = !path.startsWith("/auth/") || /^\/auth\/(me|sessions)(\?|$)/.test(path);
  const controller = skipSessionRecovery || !recoverable ? null : sessionController;
  const requestToken = token ? controller?.requestToken(token) ?? token : token;
  let response: Response;
  try {
    response = await fetch(`${API_BASE_URL}${path}`, {
      ...options,
      headers: {
        "Content-Type": "application/json",
        ...(requestToken ? { Authorization: `Bearer ${requestToken}` } : {}),
        ...headers,
      },
      credentials: "include",
    });
  } catch {
    // fetch() throws a raw TypeError for CORS-blocked/network failures —
    // no status code, no body. Normalize it so callers get a real message
    // instead of silently getting undefined data.
    throw new ApiError(
      "Couldn't reach the server. Check your connection or API configuration.",
      0,
    );
  }

  if (response.status === 401 && requestToken && controller) {
    const renewed = await controller.recover(requestToken);
    if (renewed) {
      try {
        // Only an explicit authentication rejection is replayed, once. Network
        // errors and ordinary application failures never repeat a mutation.
        return await apiRequest<T>(path, { ...options, headers, token: renewed, skipSessionRecovery: true });
      } catch (error) {
        if (error instanceof ApiError && error.statusCode === 401) controller.invalidate(renewed);
        throw error;
      }
    }
  }

  const text = await response.text();
  let payload: { message?: string; error?: unknown } | null = null;

  if (text) {
    try {
      payload = JSON.parse(text) as { message?: string; error?: unknown };
    } catch {
      throw new ApiError(
        "The server returned an invalid response. Please try again.",
        response.status,
      );
    }
  }

  if (!response.ok) {
    const details = Array.isArray(payload?.error) ? payload.error : undefined;
    throw new ApiError(
      payload?.message ?? "Request failed",
      response.status,
      details,
    );
  }

  return payload as T;
}

export function unwrapList<T>(payload: unknown, fallback: T[]): T[] {
  if (Array.isArray(payload)) return payload as T[];
  if (payload && typeof payload === "object") {
    const data = (payload as { data?: unknown }).data;
    if (Array.isArray(data)) return data as T[];
    if (data && typeof data === "object") {
      const nested = data as Record<string, unknown>;
      const list =
        nested.items ??
        nested.docs ??
        nested.results ??
        nested.customers ??
        nested.bookings;
      if (Array.isArray(list)) return list as T[];
    }
  }
  return fallback;
}
