import { APP_NAME } from "@/lib/brand";
export class ApiFailure extends Error {
  constructor(message: string, readonly status: number, readonly data: unknown = null) {
    super(message);
  }
}

/** JSON request to our own API. Throws ApiFailure with a message that is safe to show. */
export async function api<T>(path: string, options: { method?: string; body?: unknown; signal?: AbortSignal } = {}): Promise<T> {
  let response: Response;
  try {
    response = await fetch(path, {
      method: options.method ?? (options.body === undefined ? "GET" : "POST"),
      headers: options.body === undefined ? undefined : { "Content-Type": "application/json" },
      body: options.body === undefined ? undefined : JSON.stringify(options.body),
      signal: options.signal,
    });
  } catch (error) {
    if (options.signal?.aborted) throw error;
    throw new ApiFailure(`We couldn’t reach ${APP_NAME}. Check your connection and try again.`, 0);
  }
  const data = await response.json().catch(() => null);
  if (!response.ok || data === null || data.ok === false) {
    throw new ApiFailure(data?.error || "That didn’t work. Try again in a moment.", response.status, data);
  }
  return data as T;
}

export const messageOf = (error: unknown) =>
  error instanceof ApiFailure ? error.message : "Something went wrong. Try again.";

/** Skills are stored as one comma-separated text. */
export const toSkills = (text?: string | null) => [
  ...new Set((text ?? "").split(",").map((part) => part.trim()).filter(Boolean)),
];
