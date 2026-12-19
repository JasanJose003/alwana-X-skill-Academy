const BASE = (process.env.NEXT_PUBLIC_API_URL || "/api").replace(/\/$/, "");

export class ApiError extends Error {
  status: number; code: string; details?: unknown;
  constructor(status: number, code: string, message: string, details?: unknown) {
    super(message); this.status = status; this.code = code; this.details = details;
  }
}

function readCookie(name: string) {
  if (typeof document === "undefined") return "";
  const m = document.cookie.match(new RegExp("(?:^|; )" + name + "=([^;]*)"));
  return m ? decodeURIComponent(m[1]) : "";
}

// In cross-site mode the CSRF cookie belongs to the API domain, so we also keep the token from /me in memory.
let csrfMemory = "";
export const setCsrfToken = (t?: string) => { if (t) csrfMemory = t; };

type Handler = (e: ApiError) => void;
let globalHandler: Handler | null = null;
export const onApiError = (h: Handler) => { globalHandler = h; };

export async function api<T = unknown>(
  path: string,
  opts: { method?: "GET" | "POST" | "PUT" | "DELETE"; body?: unknown; query?: Record<string, unknown>; silent?: boolean } = {}
): Promise<{ data: T; meta?: Record<string, number> }> {
  const method = opts.method ?? "GET";
  const qs = opts.query
    ? "?" + new URLSearchParams(Object.entries(opts.query).filter(([, v]) => v !== undefined && v !== "" && v !== null).map(([k, v]) => [k, String(v)])).toString()
    : "";
  const headers: Record<string, string> = {};
  if (opts.body !== undefined) headers["Content-Type"] = "application/json";
  if (method !== "GET") headers["X-CSRF-Token"] = readCookie("lms_csrf") || csrfMemory;

  let res: Response;
  try {
    res = await fetch(`${BASE}${path}${qs}`, {
      method, headers, credentials: "include", cache: "no-store",
      body: opts.body !== undefined ? JSON.stringify(opts.body) : undefined,
    });
  } catch {
    throw new ApiError(0, "NETWORK", "Can't reach the server. Check your connection and try again.");
  }
  let json: { success?: boolean; data?: T; meta?: Record<string, number>; error?: { code: string; message: string; details?: unknown } } = {};
  try { json = await res.json(); } catch { /* non-JSON */ }
  if (!res.ok || json.success === false) {
    const err = new ApiError(res.status, json.error?.code ?? "ERROR", json.error?.message ?? `Request failed (${res.status})`, json.error?.details);
    if (!opts.silent && globalHandler) globalHandler(err);
    throw err;
  }
  return { data: json.data as T, meta: json.meta };
}

/** Downloads a file from an authenticated endpoint (e.g. CSV export) */
export async function download(path: string, filename: string) {
  const res = await fetch(`${BASE}${path}`, { credentials: "include" });
  if (!res.ok) throw new ApiError(res.status, "ERROR", "Download failed");
  const blob = await res.blob();
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url; a.download = filename; a.click();
  URL.revokeObjectURL(url);
}
