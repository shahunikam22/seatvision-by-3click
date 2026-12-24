export interface ApiErrorPayload {
  error?: string;
  message?: string;
  details?: unknown;
}

export class ApiClientError extends Error {
  public readonly status: number;
  public readonly code: string;
  public readonly details?: unknown;

  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message);
    this.name = "ApiClientError";
    this.status = status;
    this.code = code;
    this.details = details;
  }
}

const API_BASE = `${(import.meta.env.VITE_API_URL ?? "").replace(/\/$/, "")}/api/v1`;

async function rawRequest<T>(path: string, init: RequestInit): Promise<T> {
  const res = await fetch(`${API_BASE}${path}`, {
    ...init,
    credentials: "include",
    headers: {
      "Content-Type": "application/json",
      ...(init.headers ?? {}),
    },
  });

  if (res.status === 204) {
    return undefined as T;
  }

  let data: unknown = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }

  if (!res.ok) {
    const payload = (data ?? {}) as ApiErrorPayload;
    throw new ApiClientError(
      res.status,
      payload.error ?? "REQUEST_FAILED",
      payload.message ?? "Unable to complete request. Please try again.",
      payload.details,
    );
  }

  return data as T;
}

export async function apiRequest<T>(path: string, init: RequestInit = {}): Promise<T> {
  try {
    return await rawRequest<T>(path, init);
  } catch (err) {
    const isAuthRefreshPath = path.startsWith("/auth/refresh") || path.includes("/login");
    if (err instanceof ApiClientError && err.status === 401 && !isAuthRefreshPath) {
      try {
        await rawRequest("/auth/refresh", { method: "POST" });
        return await rawRequest<T>(path, init);
      } catch {
        throw err;
      }
    }
    throw err;
  }
}
