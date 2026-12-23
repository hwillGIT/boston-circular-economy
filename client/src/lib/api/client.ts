/**
 * @fileoverview client.ts
 *
 * Think of this file as the mail room for the newer screens. Every letter to the server goes
 * out from here in the same envelope, and every reply is opened here. When a reply is bad news,
 * this is where the news gets put into words a page can use.
 */

/**
 * The first part of every server address, such as `/api/v1`.
 *
 * The `VITE_API_URL` setting replaces it when the server lives somewhere other than the
 * website.
 */
export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

/**
 * The label on a reply that holds its reference code. The server writes the same code in its log,
 * next to the cause. Pages never show it.
 */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * A long list that the server hands over one page at a time.
 *
 * - `data`: the rows on this page.
 * - `meta`: which page this is, how many rows fit on one, and how many there are in total.
 */
export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}

/** What a failed reply turns into, so the page that asked cannot mistake it for an answer. */
export class ApiError extends Error {
  /** The number the server sent, such as 404 for "not found". */
  readonly status: number;
  /** A short name for the problem, or `UNKNOWN`. */
  readonly code: string;
  /** The reference number of the request, when the server gave one. */
  readonly requestId: string | null;
  /** Facts to fill in, such as the stage of a request, when the server gave some. */
  readonly details: Readonly<Record<string, string>> | null;

  /** Keeps everything the page may want to show or look up later. */
  constructor(
    status: number,
    code: string,
    message: string,
    requestId: string | null,
    details: Readonly<Record<string, string>> | null = null,
  ) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
    this.details = details;
  }
}

/**
 * Gives the reference number of a failed request, or `null` when there is none.
 *
 * A page can catch many kinds of errors, and only an `ApiError` carries a number. This saves
 * each page from checking that itself.
 */
export function requestIdOf(err: unknown): string | null {
  return err instanceof ApiError ? err.requestId : null;
}

/**
 * How the server describes a problem. Every part is optional, because a failing server does not
 * always manage to follow the format.
 *
 * - `error`: the format of our first server.
 * - `code`, `message`, `request_id`, `details`: the format of our server today.
 */
interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
    details?: Array<{ path: string; message: string }>;
  };
  code?: string;
  message?: string;
  request_id?: string | null;
  details?: Record<string, string> | null;
}

/**
 * Sends one request to the server and gives back the answer.
 *
 * It does four things for the page that asks:
 *
 * 1. Says that we speak JSON, and adds the sign-in token when the browser holds one.
 * 2. Sends the request once. It never repeats it, since a second copy could do something twice.
 * 3. Turns a failed reply into an `ApiError` with the clearest sentence it can find.
 * 4. Gives nothing back for a "done, nothing to add" reply (status 204).
 *
 * A lost connection is passed on as the browser reports it.
 */
export async function fetchJSON<T>(url: string, options?: RequestInit): Promise<T> {
  const token = localStorage.getItem('bce_token');
  const res = await fetch(url, {
    ...options,
    headers: {
      'Content-Type': 'application/json',
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
      ...options?.headers,
    },
  });
  if (!res.ok) {
    const requestId = res.headers.get(REQUEST_ID_HEADER);
    const text = await res.text().catch(() => '');
    let body: ApiErrorBody | null = null;
    try {
      body = text ? (JSON.parse(text) as ApiErrorBody) : null;
    } catch {
      body = null;
    }
    // The server usually explains itself. If it does not, for example with a plain error page,
    // we fall back to the status, so there is always something to read.
    if (body?.error && typeof body.error.message === 'string') {
      throw new ApiError(
        res.status,
        typeof body.error.code === 'string' ? body.error.code : 'UNKNOWN',
        body.error.message,
        typeof body.error.requestId === 'string' ? body.error.requestId : requestId,
      );
    }
    throw new ApiError(
      res.status,
      typeof body?.code === 'string' ? body.code : 'UNKNOWN',
      `API ${res.status}: ${res.statusText} — ${text}`,
      typeof body?.request_id === 'string' ? body.request_id : requestId,
      body?.details ?? null,
    );
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json();
}

/**
 * Tells two kinds of "not found" apart: this one thing is missing, or the whole address is.
 *
 * The server names the missing thing in its reply. A server that does not know the address just
 * says "Not Found".
 */
function namesMissingRecord(message: string): boolean {
  const at = message.indexOf(' — ');
  if (at < 0) return false;
  try {
    const body = JSON.parse(message.slice(at + 3)) as { detail?: unknown; message?: unknown } | null;
    // Our server explains itself in `message`. A server without our own answers uses `detail`.
    const explanation = body?.message ?? body?.detail;
    return explanation !== undefined && explanation !== 'Not Found';
  } catch {
    return false;
  }
}

/**
 * Says whether the server lacks the whole feature, rather than one record.
 *
 * Pages use this to choose their words. "This server cannot do that yet" and "that place is
 * gone" call for different advice.
 */
export function isServiceMissing(err: unknown): boolean {
  if (!(err instanceof ApiError) || !err.message.startsWith('API ')) return false;
  if (err.status === 404) return !namesMissingRecord(err.message);
  return err.status === 405 || err.status === 501;
}

/** Knocks on the server's door and says whether anyone answers. */
export async function healthCheck(): Promise<boolean> {
  try {
    await fetchJSON(`${API_BASE.replace('/api/v1', '')}/`);
    return true;
  } catch {
    return false;
  }
}
