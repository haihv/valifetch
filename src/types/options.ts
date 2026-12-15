import type { StandardSchemaV1 } from '../validation/standard-schema';
import type { Hooks } from './hooks';
import type { ResponseType } from './instance';
import type { ExtractPathParams, PathParamsRecord } from './params';

/**
 * HTTP methods supported by valifetch
 */
export type HttpMethod =
  'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE' | 'HEAD' | 'OPTIONS';

/**
 * Raw request body accepted by the `body` option. Sent as-is: no validation and
 * no `Content-Type` inference.
 */
export type RawBody =
  string | Blob | ArrayBuffer | ArrayBufferView | ReadableStream<Uint8Array>;

/**
 * Search params can be various formats
 */
export type SearchParamsInit =
  | string
  | URLSearchParams
  | Record<string, string | number | boolean | undefined | null>
  | Array<[string, string | number | boolean | undefined | null]>;

/**
 * Context passed to `RetryOptions.shouldRetry` — the failure that may be retried.
 * Exactly one of `response` / `error` is set, discriminated by `reason`.
 */
export type RetryContext = {
  /** The request that failed (the template that will be re-sent) */
  request: Request;
  /** 1-based number of the retry being considered (`1` = first retry) */
  retryCount: number;
} & (
  | {
      /** Retryable-by-status candidate */
      reason: 'status';
      /** The response received */
      response: Response;
      /** Never set when `reason` is `'status'` */
      error?: undefined;
    }
  | {
      /** Network-level failure */
      reason: 'network';
      /** The error thrown by fetch */
      error: Error;
      /** Never set when `reason` is `'network'` */
      response?: undefined;
    }
);

/**
 * Retry configuration. A per-request or child-instance `retry` value replaces
 * the instance `retry` object entirely (fields, including `maxRetryAfter`, are
 * not merged with the parent's); unset fields take the built-in defaults.
 */
export type RetryOptions = {
  /** Max retry attempts (default: 2) */
  limit?: number;
  /** Methods to retry (default: GET, PUT, HEAD, DELETE, OPTIONS) */
  methods?: HttpMethod[];
  /** Status codes to retry (default: 408, 413, 429, 500, 502, 503, 504) */
  statusCodes?: number[];
  /**
   * Custom delay function returning the milliseconds to wait before the next
   * attempt. `attemptCount` is 0-based, so `delay(0)` precedes the first retry.
   *
   * @default (attemptCount) => 0.3 * 2 ** attemptCount seconds, plus up to 20% jitter, capped at 30 s
   */
  delay?: (attemptCount: number) => number;
  /**
   * Longest server-sent `Retry-After` delay, in milliseconds, the client is
   * willing to wait. When a retryable response asks for longer (integer seconds
   * or HTTP-date), the request is NOT retried: the response is handled as if
   * retries were exhausted (an `HTTP_ERROR` through `beforeError`, or returned
   * as-is with `throwHttpErrors: false`). The check runs after `shouldRetry`
   * says "retry" and before `beforeRetry`, so no `beforeRetry` hook or `retry`
   * debug event fires for it. `Infinity` honours any value (the wait itself is
   * still clamped to the ~24.8-day `setTimeout` limit); a non-number, `NaN` or
   * negative value falls back to the default. A malformed `Retry-After` (not
   * all-digit seconds, not an HTTP-date) is ignored in favour of `delay`.
   *
   * A per-request or child-instance `retry` value replaces the instance `retry`
   * object entirely (fields are not merged), so restate `maxRetryAfter` there
   * if you changed it.
   *
   * @default 60000
   */
  maxRetryAfter?: number;
  /**
   * Custom retry predicate. Return `true` to retry even when `statusCodes`/`methods`
   * would not, `false` to never retry this failure, or `undefined` to defer to the
   * built-in status-code + method check. Always bounded by `limit`. Runs before
   * `beforeRetry` hooks and only for failed responses (`response.ok === false`)
   * or network errors. May be async (e.g. inspect `response.clone().json()`).
   * A throwing predicate aborts the request with that error.
   */
  shouldRetry?: (
    context: RetryContext
  ) => boolean | undefined | Promise<boolean | undefined>;
};

/**
 * Error codes for ValifetchError
 */
export type ErrorCode =
  | 'NETWORK_ERROR'
  | 'TIMEOUT_ERROR'
  | 'VALIDATION_ERROR'
  | 'HTTP_ERROR'
  | 'ABORT_ERROR'
  | 'PARSE_ERROR';

/**
 * Validation target types
 */
export type ValidationTarget = 'response' | 'body' | 'params' | 'search';

/**
 * A structured event emitted during the request lifecycle when `debug` is enabled.
 * Each variant carries the data relevant to that stage of the pipeline.
 */
export type DebugEvent =
  | {
      /** Fired before each request attempt, including retries and hook-intercepted requests */
      type: 'request';
      /** The outgoing request */
      request: Request;
    }
  | {
      /** Fired after `fetch()` resolves with a response */
      type: 'response';
      /** The originating request */
      request: Request;
      /** The raw response received */
      response: Response;
      /** Which attempt number this response came from (1-based) */
      attempt: number;
    }
  | {
      /** Fired when a retry is about to be scheduled */
      type: 'retry';
      /** The originating request */
      request: Request;
      /** 1-based number of the retry about to be performed (`1` = first retry, i.e. second attempt) */
      attempt: number;
      /** Delay in milliseconds before the next attempt */
      delay: number;
      /** Why the retry was triggered */
      reason: 'status' | 'network';
    }
  | {
      /** Fired when the request is cancelled via `.cancel()` or an AbortController */
      type: 'cancel';
      /** The request that was cancelled */
      request: Request;
    };

/**
 * Controls structured debug logging of request lifecycle events.
 * - `true` — logs a plain summary of each event via `console.debug('[valifetch]', summary)`:
 *   `type`, `method`, `url`, request `headers`, plus `attempt`/`status`/`responseHeaders`
 *   (response) or `attempt`/`delay`/`reason` (retry). Values of headers, and of URL
 *   query parameters, whose name matches `auth`, `cookie`, `token`, `secret`, `key`,
 *   `session`, `pass`, `credential`, `sig`, `jwt`, `dpop`, `csrf`, `xsrf`, `otp`,
 *   `bearer` or `code` (case-insensitive substring) are replaced with `'[REDACTED]'`.
 *   Matching is deliberately broad, so some harmless names are redacted too. The URL
 *   path and fragment are logged as-is.
 * - function — receives each `DebugEvent` directly, with the live `Request`/`Response`
 *   (headers unredacted); redacting secrets is then the function's responsibility
 */
export type DebugOption = true | ((event: DebugEvent) => void);

/**
 * Progress event fired during response body download
 */
export type DownloadProgressEvent = {
  /** Bytes received so far */
  loaded: number;
  /** Total bytes expected (undefined when no Content-Length header is present) */
  total: number | undefined;
  /** Download percentage 0–100 (undefined when total is unknown) */
  percent: number | undefined;
};

/**
 * Base options without schemas (for internal use)
 */
export type ValifetchBaseOptions = Omit<
  RequestInit,
  'body' | 'method' | 'window'
> & {
  /**
   * Base URL prefix for all requests. Resolved request paths must stay under it
   * (a `..` escape throws a `TypeError`). Must not contain a query string or
   * fragment (`?`/`#` throws a `TypeError`); use `searchParams` for defaults.
   */
  prefixUrl?: string;
  /**
   * Request timeout in milliseconds.
   *
   * @default undefined — requests never time out; `0` also disables the timeout
   */
  timeout?: number;
  /**
   * Search/query parameters.
   *
   * Instance-level values act as defaults: per-request params are merged on top,
   * and a key present in both is taken from the request (all instance-level
   * entries for that key are dropped). A request key explicitly set to
   * `undefined`/`null` removes the instance default for that key entirely,
   * rather than leaving it in place.
   */
  searchParams?: SearchParamsInit;
  /** Enable/disable response schema validation (default: true) */
  validateResponse?: boolean;
  /** Enable/disable request body/params/search validation (default: true) */
  validateRequest?: boolean;
  /** Throw on non-2xx status codes (default: true) */
  throwHttpErrors?: boolean;
  /** Retry configuration or limit number */
  retry?: RetryOptions | number | false;
  /** Hooks for request lifecycle */
  hooks?: Hooks;
  /**
   * Deduplicate concurrent identical requests. The dedupe key is `method` plus
   * the fully-resolved URL — `prefixUrl` + path params + merged search params,
   * computed from the raw pre-validation values — scoped per instance
   * (including instances created via `create()` with no arguments, each of
   * which gets its own cache). The key deliberately excludes headers, the
   * request body, and schemas, so two calls that differ only by header or body
   * are treated as identical and collapsed into one in-flight request — avoid
   * enabling `dedupe` for such calls, and avoid it on non-idempotent methods
   * (POST, PATCH, DELETE) where collapsing distinct requests would be
   * incorrect. Calling `.cancel()` on a deduplicated promise aborts the shared
   * request for every caller awaiting it.
   *
   * @default false
   */
  dedupe?: boolean;
  /**
   * Callback fired as response body bytes are received.
   * Not called when `responseType` is `'stream'`, `'raw'` or `'sse'` — the caller
   * owns the stream in those modes.
   */
  onDownloadProgress?: (event: DownloadProgressEvent) => void;
  /**
   * Enable structured debug logging of request lifecycle events.
   * Pass `true` to emit via `console.debug`, or a function to handle events directly.
   */
  debug?: DebugOption;
  /**
   * Largest single Server-Sent Event the `responseType: 'sse'` parser buffers,
   * in UTF-16 code units (one per ASCII character). A pending event that grows
   * past it cancels the stream and throws a `PARSE_ERROR`, bounding memory
   * against a server that never sends an event boundary. `Infinity` disables
   * the cap; a non-number, `NaN` or negative value falls back to the default.
   * Allowed at instance level (merged by `create`/`extend`) and per call; the
   * per-call value wins. Ignored for every other `responseType`.
   *
   * @default 16777216 (16 MiB)
   */
  sseMaxEventSize?: number;
};

/**
 * Fully resolved request options as seen by hooks, after instance and per-request
 * options have been merged and defaults applied.
 *
 * `retry` is carried through unnormalized (still `RetryOptions | number | false |
 * undefined`); the retry loop normalizes it internally.
 */
export type NormalizedOptions = Omit<ValifetchBaseOptions, 'signal'> & {
  /** HTTP method for the request */
  method: HttpMethod;
  /** Resolved headers object, instance headers overridden by request headers */
  headers: Headers;
  /**
   * The composed abort signal actually passed to `fetch` — the caller's signal
   * combined with the controller behind `.cancel()`, not the caller's raw signal.
   */
  signal: AbortSignal;
  /** Concatenated instance and request hooks (instance hooks run first) */
  hooks: Hooks;
  /** Resolved request validation flag */
  validateRequest: boolean;
  /** Resolved response validation flag */
  validateResponse: boolean;
  /** Resolved flag controlling whether non-2xx statuses throw */
  throwHttpErrors: boolean;
  /** Requested response format (per-call only; `undefined` means `'json'`) */
  responseType?: ResponseType;
  /** Schema used to validate the response body, when provided */
  responseSchema?: StandardSchemaV1;
  /** Schema used to validate the request body, when provided */
  bodySchema?: StandardSchemaV1;
  /** Schema used to validate path params, when provided */
  paramsSchema?: StandardSchemaV1;
  /** Schema used to validate search params, when provided */
  searchSchema?: StandardSchemaV1;
  /** The JSON body of the request, when provided */
  json?: unknown;
  /** The form body of the request, when provided */
  form?: FormData | URLSearchParams | Record<string, string>;
  /** The raw body of the request, when provided */
  body?: RawBody;
  /** Path parameter values interpolated into the URL */
  params?: Record<string, string | number>;
};

/**
 * Schema-aware options with full type inference
 */
export type ValifetchOptions<
  TPath extends string = string,
  TResponseSchema extends StandardSchemaV1 | undefined = undefined,
  TBodySchema extends StandardSchemaV1 | undefined = undefined,
  TParamsSchema extends StandardSchemaV1 | undefined = undefined,
  TSearchSchema extends StandardSchemaV1 | undefined = undefined,
> = ValifetchBaseOptions & {
  /**
   * Form body — `FormData` sends `multipart/form-data`; `URLSearchParams` or a
   * plain object sends `application/x-www-form-urlencoded`. Mutually exclusive
   * with `json`, and accepted per request only (never at instance level).
   */
  form?: FormData | URLSearchParams | Record<string, string>;
  /**
   * Raw body sent exactly as given (string, `Blob`, `ArrayBuffer`, typed array,
   * or `ReadableStream`). Set `Content-Type` yourself — valifetch never infers
   * one (the `Request` constructor's own default still applies to `string` and
   * `Blob` bodies). Mutually exclusive with `json` and `form`, and accepted per
   * request only (never at instance level). `ReadableStream` bodies get
   * `duplex: 'half'` automatically.
   */
  body?: RawBody;
  /** Schema to validate response body */
  responseSchema?: TResponseSchema;
  /** Schema to validate request body */
  bodySchema?: TBodySchema;
  /** Schema to validate URL path params */
  paramsSchema?: TParamsSchema;
  /** Schema to validate search/query params */
  searchSchema?: TSearchSchema;
  /** JSON body - validated against bodySchema if provided */
  json?: TBodySchema extends StandardSchemaV1
    ? StandardSchemaV1.InferInput<TBodySchema>
    : unknown;
  /** URL path parameters */
  params?: TParamsSchema extends StandardSchemaV1
    ? StandardSchemaV1.InferInput<TParamsSchema>
    : ExtractPathParams<TPath> extends never
      ? undefined
      : PathParamsRecord<TPath>;
};

/**
 * Instance options for create/extend
 */
export type ValifetchInstanceOptions = Omit<ValifetchBaseOptions, 'signal'> & {
  /** Default headers for all requests */
  headers?: HeadersInit;
};

/**
 * Infer response type from schema or fallback to unknown
 */
export type InferResponseType<TSchema> = TSchema extends StandardSchemaV1
  ? StandardSchemaV1.InferOutput<TSchema>
  : unknown;
