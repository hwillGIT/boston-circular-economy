/**
 * Network call wrapper.
 *
 * `fetchJSON` is the one function that the `lib/api` modules use to call the API. It sends the
 * request, returns the parsed JSON, and turns a failed response into an `ApiError`.
 *
 * Token: each call reads `bce_token` from `localStorage` and sends it as a bearer token when the
 * value is truthy. Nothing in this module writes or removes the token.
 *
 * Invariants: the module keeps no state apart from the two constants, which are fixed when it
 * loads. It sets no timeout, makes no retry, and writes nothing to storage. A caller that needs any
 * of these adds it around the call.
 *
 * Limits: no code here checks a response against a type. The class `ApiError` in
 * `client/src/api/client.ts` is a different class and has no contract here.
 */

/**
 * The URL prefix that the callers put before a path.
 *
 * Value: `import.meta.env.VITE_API_URL`, or `'/api/v1'` when that value is missing, `undefined` or
 * `''`. A value of one space is used as it is. The value is read once, when the module loads, and a
 * later change to the environment does not change it.
 *
 * Users: `locations.ts`, `feedback.ts`, `registrations.ts` and `activities.ts` in `lib/api` build
 * their URLs from it. `healthCheck` uses it too.
 *
 * @example
 * // Run with VITE_API_URL unset, then set to 'https://api.example.test/api/v1':
 * // API_BASE // '/api/v1', then 'https://api.example.test/api/v1'
 */
export const API_BASE = import.meta.env.VITE_API_URL || '/api/v1';

/**
 * The name of the response header that `fetchJSON` reads the request id from.
 *
 * Its value is `'X-Request-Id'`. Only `fetchJSON` reads it. The lookup is case-insensitive, so a
 * header `x-request-id` is found as well. Nothing in this module sends the header on a request.
 *
 * @example
 * REQUEST_ID_HEADER; // 'X-Request-Id'
 */
export const REQUEST_ID_HEADER = 'X-Request-Id';

/**
 * The shape of a list response that the client expects.
 *
 * - `data`: the rows of one response.
 * - `meta.page`, `meta.limit` and `meta.total`: three numbers that the client expects. The server
 *   in this branch defines no `/locations` route and sends no `meta`.
 *
 * Nothing in this module checks a response against this type. A response without `meta` is
 * returned as it is, and the type then states a field that is not there. `getLocations` in
 * `locations.ts` uses the type, and `pages/search.tsx` reads `meta.total` from its result.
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
 * The error that `fetchJSON` throws for a response with a status outside 200 to 299.
 *
 * Fields: `status` is the HTTP status. `code` is the error code, or `'UNKNOWN'`. `requestId` is the
 * request id, or `null`. `name` is `'ApiError'`. `message` is the text that `fetchJSON` chose, and
 * the constructor does not change it.
 *
 * The constructor checks nothing and has no defaults: `new ApiError(0, '', '', null)` is valid.
 * An instance is an `Error` and an `ApiError`, and has a `stack` string. The contents of the
 * `stack` and its property descriptor are not contracted. `String(error)` gives `ApiError: ` and the
 * message. It gives `ApiError`, with no colon, when the message is `''`. `status`, `code`, `requestId` and `name` are own enumerable
 * properties, so `JSON.stringify` includes them and leaves out `message`.
 *
 * Limits: `client/src/api/client.ts` declares another class named `ApiError`, with `status` and
 * `body`. The two are separate declarations. `instanceof` on one
 * class is not true for an instance of the other. `api/queryClient.ts` tests the other class.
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
 * @returns `err.requestId` when `err` is an `ApiError`. That is a string, which can be `''`, or
 *   `null`. For every other value it returns `null`: an `Error`, an `Error` or an object that has
 *   a `requestId` property, a string, `null` and `undefined`.
 * @remarks It does not throw and does not change `err`. It reads nothing but `err`. The only user
 *   is `hooks/useExploreLocations.ts`.
 *
 * @example
 * requestIdOf(new ApiError(500, 'X', 'm', 'req-9')); // 'req-9'
 * requestIdOf(new ApiError(500, 'X', 'm', null)); // null
 * requestIdOf(Object.assign(new Error('x'), { requestId: 'r' })); // null
 */
export function requestIdOf(err: unknown): string | null {
  return err instanceof ApiError ? err.requestId : null;
}

/**
 * The error body that `fetchJSON` looks for. Only `error.message`, `error.code` and
 * `error.requestId` decide anything, and only when they are strings. `details` is declared and
 * never read.
 */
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
 * Request: it calls `fetch(url, init)` once. `init` holds every property of `options`, with
 * `headers` replaced by a plain object. The properties `method`, `body`, `signal` and `credentials`
 * pass through as the same values. `url` passes through as it is. It adds no base URL and no
 * method, so a call without `options` is a `GET`.
 *
 * Headers: the plain object holds, in this order, `Content-Type: application/json`, then
 * `Authorization: Bearer <token>` when the token is sent, then the caller headers. A caller header
 * with the same key replaces the earlier value. `Content-Type` and `Authorization` can be replaced
 * this way.
 *
 * Key case: the key match is case-sensitive. A caller key `authorization` or `content-type` is a
 * second key. `fetch` then joins both values with a comma, as in `Bearer tok, Basic zzz`.
 *
 * Header forms: a `Headers` instance adds nothing, because it has no own properties. An array of
 * pairs adds the keys `'0'`, `'1'` and so on, and `fetch` sends them as headers with those names.
 * Pass the caller headers as a plain object.
 *
 * Token: it reads `localStorage.getItem('bce_token')` before any network call. The test is
 * truthiness. The values `null`, `''`, `0`, `false` and `NaN` send no `Authorization` header. A
 * stand-in that returns `7`, `true` or `{}` sends `Bearer 7`, `Bearer true` and
 * `Bearer [object Object]`. The string `'0'` is sent.
 *
 * Token read errors: when the read throws, no request is sent and the returned promise rejects with
 * that error. When `localStorage` is not defined, it rejects with `ReferenceError`.
 *
 * @param url - The full URL.
 * @param options - Request options, passed to `fetch` as described above. Not mutated. Optional.
 * @returns A promise of the result, by response:
 *   - Status 204 gives `undefined`, and the body is not read.
 *   - Any other status from 200 to 299 gives `await res.json()`. A JSON `null`, `[1,2]` or string
 *     is returned as it is.
 * @throws A promise rejection, by cause. Each case below was run.
 *   - A status outside 200 to 299, which includes 301 and 304, rejects with `ApiError`.
 *   - A status from 200 to 299 other than 204 with a body that is empty or not JSON rejects with
 *     `SyntaxError`. This includes 202 and 205 with no body. The error is not an `ApiError`.
 *   - `fetch` rejecting, as for a network failure, rejects with the error that `fetch` raised. A network
 *     failure is a `TypeError`, and an abort through `signal` is a `DOMException` named
 *     `AbortError`. Neither is an `ApiError`, so `requestIdOf` gives `null` for both.
 *
 * Error cases: `ApiError.status` is the response status. The code reads the body text with
 * `res.text()`. When that read rejects, the text is `''` and the call still throws `ApiError`. When
 * the read throws at once, that error reaches the caller. The text is parsed as JSON. Text that is
 * empty or invalid, and JSON that is `null`, a number, a string or an array, counts as no body.
 *
 * - The body is used when `error` is truthy and `error.message` is a string, which can be `''`.
 *   The `message` is `error.message`. `code` is `error.code` when it is a string, else
 *   `'UNKNOWN'`. `requestId` is `error.requestId` when it is a string, else the header
 *   `X-Request-Id`, else `null`. A string `requestId` of `''` in the body wins over the header.
 * - In every other case `code` is `'UNKNOWN'` and `requestId` is the header value or `null`. The
 *   message is `API <status>: <statusText> — <text>`.
 *
 * The second case covers a plain text body, an empty body and a body of `{"detail": "..."}`. It
 * covers an `error` that is a string, a number, an array or `null`. It covers a non-string
 * `error.message`. For status 500 with an empty body and no status text, the message is
 * `API 500:  — ` with two spaces. The dash is an em dash.
 *
 * @remarks Failure residue: a failed call leaves the token and `localStorage` as they were. It
 *   makes one `get` call on `bce_token` and no write. It sets no module state and makes no retry:
 *   `fetch` is called once. The returned error is the only result.
 *
 *   Overlap: calls run independently. They share no state and use no lock. Each call reads the
 *   token when it starts, so a token change between two calls shows in the second call only. The
 *   promises settle in the order of the responses, not the order of the calls.
 *
 *   Limits: runs used a mock `fetch`, Node `Response` objects and a stand-in `localStorage`. No
 *   run used a real server or a browser. Browser `fetch` behavior for a `Headers` instance, a
 *   status 205 body and a duplicate header key was not run.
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
 * // Mock fetch answers 200 with {"a":1}: the result is { a: 1 }.
 * // Mock fetch answers 204: the result is undefined.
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

/**
 * Asks the API server root whether it answers.
 *
 * @returns A promise of `true` when `fetchJSON` returns for the root URL, and `false` for any
 *   rejection. It never rejects. The result is `true` for a status 204 and for a status from 200 to
 *   299 with a JSON body.
 *
 *   The result is `false` for a status outside 200 to 299 and for a body that is empty or not JSON.
 *   It is `false` for a failed `fetch`. It is `false` for a throwing token read and for an
 *   undefined `localStorage`, and these two give `false` before any request.
 * @remarks Request: it calls `fetchJSON` with no options, so it is a `GET` that sends the token
 *   and the JSON content type. The URL is `API_BASE` with its first `/api/v1` removed, then `/`.
 *   Only the first match is removed, wherever it is. The table shows the URLs that were run.
 *
 *   | `API_BASE` | URL |
 *   | --- | --- |
 *   | `/api/v1` (default) | `/` |
 *   | `https://api.example.test/api/v1` | `https://api.example.test/` |
 *   | `https://api.example.test/v2` | `https://api.example.test/v2/` |
 *   | `https://api.example.test/api/v1/` | `https://api.example.test//` |
 *   | `/api/v1/api/v1` | `/api/v1/` |
 *   | `https://api.example.test/api/v1/extra` | `https://api.example.test/extra/` |
 *   | `/api/v1x` | `x/` |
 *
 *   Failure residue and overlap are those of `fetchJSON`. The failure reason is lost. No code
 *   calls this function today.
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
