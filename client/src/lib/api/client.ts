/**
 * Wraps the network calls of the client.
 */

/**
 * Holds the URL prefix that the callers put before a path.
 *
 * Value: `import.meta.env.VITE_API_URL`, or `'/api/v1'` when that value is
 * missing, `undefined` or `''`. A value of one space is used as it is. The
 * module reads the value once, when it loads.
 *
 * @example
 * // Run with VITE_API_URL unset, then set to 'https://api.example.test/api/v1':
 * // API_BASE // '/api/v1', then 'https://api.example.test/api/v1'
 */
export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

/**
 * Names the response header that `fetchJSON` reads the request id from.
 *
 * The lookup is case-insensitive, so a header `x-request-id` is found as well.
 *
 * @example
 * REQUEST_ID_HEADER; // 'X-Request-Id'
 */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * Describes the shape of a list response that the client expects.
 *
 * - `data`: the rows of one response.
 *
 * The client returns the parsed JSON as it is.
 */
export interface PaginatedResponse<T> {
  data: T[];
  meta: {
    page: number;
    limit: number;
    total: number;
  };
}

/**
 * Carries a response with a status outside 200 to 299, thrown by `fetchJSON`.
 *
 * Fields: `status` is the HTTP status. `code` is the error code, or
 * `'UNKNOWN'`. `requestId` is the request id, or `null`. `message` is the text
 * that `fetchJSON` chose.
 *
 * `String(error)` gives `ApiError: ` and the message. `status`, `code`,
 * `requestId` and `name` are own enumerable properties, so `JSON.stringify`
 * includes them.
 *
 * @example
 * const error = new ApiError(404, 'NOT_FOUND', 'Location not found', 'req-1');
 * String(error); // 'ApiError: Location not found'
 * String(new ApiError(0, '', '', null)); // 'ApiError'
 * error.status; // 404
 * error instanceof ApiError; // true
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly requestId: string | null;

  constructor(status: number, code: string, message: string, requestId: string | null) {
    super(message);
    this.name = 'ApiError';
    this.status = status;
    this.code = code;
    this.requestId = requestId;
  }
}

/**
 * Gets the request id from a thrown value.
 *
 * @param err - Any value, such as the value of a `catch` clause.
 * @returns `err.requestId` when `err` is an `ApiError`, else `null`.
 *
 * @example
 * requestIdOf(new ApiError(500, 'X', 'm', 'req-9')); // 'req-9'
 * requestIdOf(new ApiError(500, 'X', 'm', null)); // null
 * requestIdOf(Object.assign(new Error('x'), { requestId: 'r' })); // null
 */
export function requestIdOf(err: unknown): string | null {
  return err instanceof ApiError ? err.requestId : null;
}

/** Describes the error body that `fetchJSON` looks for. */
interface ApiErrorBody {
  error?: {
    code?: string;
    message?: string;
    requestId?: string;
    details?: Array<{ path: string; message: string }>;
  };
}

/**
 * Calls `fetch` with a JSON content type and the bearer token, and returns the parsed JSON.
 *
 * The steps run in this order:
 *
 * 1. Token. It reads `localStorage.getItem('bce_token')` before any network
 *    call. The test is truthiness. The values `null`, `''`, `0`, `false` and
 *    `NaN` are falsy, so the headers hold `Content-Type` and the caller
 *    headers. When the read throws, the returned promise rejects with that
 *    error before `fetch` runs. When `localStorage` is not defined, it rejects
 *    with `ReferenceError`.
 * 2. Headers. The plain object holds, in this order, `Content-Type:
 *    application/json`, then `Authorization: Bearer <token>` when the token is
 *    sent, then the caller headers. A caller header with the same key replaces
 *    the earlier value. `Content-Type` and `Authorization` can be replaced this
 *    way. The key match is case-sensitive, so a caller key `authorization` or
 *    `content-type` is a second key. The spread copies the own enumerable
 *    properties of the caller headers. An array of pairs adds the keys `'0'`,
 *    `'1'` and so on, and `fetch` sends them as headers with those names.
 * 3. Request. It calls `fetch(url, init)` once. `init` holds every property of
 *    `options`, with `headers` replaced by the plain object. The properties
 *    `method`, `body`, `signal` and `credentials` pass through as the same
 *    values. `url` passes through as it is. A call without `options` is a
 *    `GET`.
 * 4. Error response. A status outside 200 to 299 reads the header
 *    `X-Request-Id`, then the body text with `res.text()`. When that read
 *    rejects, the text is `''` and the call still throws `ApiError`. When the
 *    read throws at once, that error reaches the caller. The text is parsed as
 *    JSON. Text that is empty or invalid, and JSON that is `null`, a number, a
 *    string or an array, counts as no body.
 *    - The body is used when `error` is truthy and `error.message` is a
 *      string, which can be `''`. The `message` is `error.message`. `code` is
 *      `error.code` when it is a string, else `'UNKNOWN'`. `requestId` is
 *      `error.requestId` when it is a string, else the header `X-Request-Id`,
 *      else `null`. A string `requestId` of `''` in the body wins over the
 *      header.
 *    - In every other case `code` is `'UNKNOWN'` and `requestId` is the header
 *      value or `null`. The message is `API <status>: <statusText> — <text>`.
 * 5. Status 204 returns `undefined`.
 * 6. Any other status from 200 to 299 returns `await res.json()`.
 *
 * @param url - The full URL.
 * @param options - Request options, passed to `fetch` as step 3 describes.
 *   `options` stays unchanged.
 * @returns A promise of the result, by response:
 *   - Status 204 gives `undefined`.
 *   - Any other status from 200 to 299 gives `await res.json()`. A JSON `null`, `[1,2]` or string
 *     is returned as it is.
 * @throws A promise rejection, by cause.
 *   - A status outside 200 to 299, which includes 301 and 304, rejects with `ApiError`.
 *   - A status from 200 to 299 other than 204 with a body that is empty or not
 *     JSON rejects with `SyntaxError`.
 *   - `fetch` rejecting, as for a network failure, rejects with the error that
 *     `fetch` raised. A network failure is a `TypeError`, and an abort through
 *     `signal` is a `DOMException` named `AbortError`.
 *
 * @remarks Failure residue: the token and `localStorage` stay unchanged after a
 *   failed call.
 *
 *   The promises settle in the order of the responses.
 *
 * @example
 * // Mock fetch answers 404 with this body and the header X-Request-Id: 'hdr-id':
 * // {"error":{"code":"NOT_FOUND","message":"Location not found","requestId":"req-123"}}
 * // The stand-in localStorage returns the token 'tok-1'.
 * await fetchJSON('/api/v1/locations/9').catch((e) => [e.status, e.code, e.message, e.requestId]);
 * // [404, 'NOT_FOUND', 'Location not found', 'req-123']
 * // The mock fetch received:
 * // ['/api/v1/locations/9', { headers: { 'Content-Type': 'application/json',
 * //   Authorization: 'Bearer tok-1' } }]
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
    // The one error schema: message and id straight from the body.
    // Anything else (an old shape, a plain-text error page) falls back
    // to the status line, so a failed call still throws a readable error.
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
      'UNKNOWN',
      `API ${res.status}: ${res.statusText} — ${text}`,
      requestId,
    );
  }
  if (res.status === 204) {
    return undefined as T;
  }
  return res.json();
}

/** Tells the visitor that the server has no provider list. A page with this message offers no retry. */
export const NO_PROVIDER_LIST = 'This server does not give a provider list yet.';

/** Tells whether the message of a 404 ends in a `detail` body that names a missing record. */
function namesMissingRecord(message: string): boolean {
  const at = message.indexOf(' — ');
  if (at < 0) return false;
  try {
    const body = JSON.parse(message.slice(at + 3)) as { detail?: unknown } | null;
    return body?.detail !== undefined && body.detail !== 'Not Found';
  } catch {
    return false;
  }
}

/**
 * Tells whether a failed call reached a server that lacks the route.
 *
 * @param err - The rejection of a `fetchJSON` call. Any value is accepted.
 * @returns `true` for an {@link ApiError} with status 404, 405, or 501 and without the server error
 *   body, so its message starts with `API `. A 404 whose JSON body holds a `detail` other than
 *   `'Not Found'` names a missing record and gives `false`. So do a network failure and any other
 *   value.
 *
 * @example
 * isServiceMissing(new ApiError(404, 'UNKNOWN', 'API 404: Not Found — {"detail":"Not Found"}', null));
 * // true
 * isServiceMissing(new ApiError(404, 'UNKNOWN', 'API 404: Not Found — {"detail":"No such row"}', null));
 * // false
 * isServiceMissing(new TypeError('Failed to fetch')); // false
 */
export function isServiceMissing(err: unknown): boolean {
  if (!(err instanceof ApiError) || !err.message.startsWith('API ')) return false;
  if (err.status === 404) return !namesMissingRecord(err.message);
  return err.status === 405 || err.status === 501;
}

/**
 * Asks the API server root whether it answers.
 *
 * @returns A promise of `true` when `fetchJSON` returns for the root URL, and
 *   `false` for any rejection.
 * @remarks Request: it calls `fetchJSON` with no options. The URL is `API_BASE`
 *   with its first `/api/v1` removed, then `/`. The first match is removed,
 *   wherever it sits in `API_BASE`.
 *
 *   | `API_BASE` | URL |
 *   | --- | --- |
 *   | `/api/v1` (default) | `/` |
 *   | `https://api.example.test/api/v1` | `https://api.example.test/` |
 *   | `https://api.example.test/v2` | `https://api.example.test/v2/` |
 *   | `https://api.example.test/api/v1/` | `https://api.example.test//` |
 *
 * @example
 * // Mock fetch answers 200 with {"status":"ok"}, API_BASE is '/api/v1':
 * await healthCheck(); // true, and fetch received '/'
 * // Mock fetch answers 204: true. Status 404 or 500: false. fetch rejects: false.
 */
export async function healthCheck(): Promise<boolean> {
  try {
    await fetchJSON(`${API_BASE.replace('/api/v1', '')}/`);
    return true;
  } catch {
    return false;
  }
}
