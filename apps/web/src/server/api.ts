import { NextResponse } from "next/server";
import { z } from "zod";

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public retryAfter?: number,
  ) {
    super(message);
  }
}

export function route(handler: (req: Request) => Promise<Response>) {
  return async (req: Request) => {
    try {
      if (
        req.method !== "GET" &&
        req.headers.get("sec-fetch-site") === "cross-site"
      ) {
        throw new ApiError(403, "Please submit from this site.");
      }
      return await handler(req);
    } catch (err) {
      if (err instanceof z.ZodError) {
        const issue = err.issues[0];
        const field = issue.path.join(".");
        return NextResponse.json(
          {
            ok: false,
            error: [field, issue.message].filter(Boolean).join(": "),
          },
          { status: 400 },
        );
      }
      if (err instanceof ApiError) {
        return NextResponse.json(
          { ok: false, error: err.message },
          {
            status: err.status,
            headers: err.retryAfter
              ? { "Retry-After": String(err.retryAfter) }
              : {},
          },
        );
      }
      console.error("Request failed", req.method, new URL(req.url).pathname);
      return NextResponse.json(
        { ok: false, error: "Service unavailable. Please retry." },
        { status: 500 },
      );
    }
  };
}

// Bound the bytes actually read, including requests without a Content-Length.
export async function body<T>(req: Request, schema: z.ZodType<T>): Promise<T> {
  if (
    req.headers.get("content-type")?.split(";")[0].trim().toLowerCase() !==
    "application/json"
  ) {
    throw new ApiError(400, "Send JSON with Content-Type application/json.");
  }
  const reader = req.body?.getReader();
  if (!reader) throw new ApiError(400, "Missing JSON body.");
  const bytes = Buffer.alloc(65536);
  let offset = 0;
  while (true) {
    const { value, done } = await reader.read();
    if (done) break;
    if (offset + value.length > bytes.length) {
      await reader.cancel();
      throw new ApiError(400, "Request exceeds 64 KB.");
    }
    bytes.set(value, offset);
    offset += value.length;
  }
  let data: unknown;
  try {
    data = JSON.parse(
      new TextDecoder("utf-8", { fatal: true }).decode(
        bytes.subarray(0, offset),
      ),
    );
  } catch {
    throw new ApiError(400, "Invalid JSON body.");
  }
  return schema.parse(data);
}

export const pagination = {
  cursor: z.uuid().optional(),
  limit: z.coerce.number().int().min(1).max(50).default(20),
};

export function page(req: Request) {
  return z
    .object(pagination)
    .parse(Object.fromEntries(new URL(req.url).searchParams));
}

export function windowFor({
  cursor,
  limit,
}: {
  cursor?: string;
  limit: number;
}) {
  return {
    take: limit + 1,
    ...(cursor ? { cursor: { id: cursor }, skip: 1 } : {}),
  };
}

export function paginate<T extends { id: string }>(rows: T[], limit: number) {
  return {
    items: rows.slice(0, limit),
    nextCursor: rows.length > limit ? rows[limit - 1].id : null,
  };
}
