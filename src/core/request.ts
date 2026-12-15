import type {
  Hooks,
  HttpMethod,
  NormalizedOptions,
  RawBody,
  ResponseType,
  SearchParamsInit,
  ValifetchBaseOptions,
  ValifetchInstanceOptions,
} from '../types';
import { buildUrl, mergeSearchParams } from '../url/builder';
import type { StandardSchemaV1 } from '../validation/standard-schema';
import { validate } from '../validation/validate';
import { supportsRequestStreams } from './stream-support';

/**
 * `RequestInit` plus `duplex`, which the DOM lib typings still omit but the
 * runtime requires for `ReadableStream` bodies. `body` is widened to `RawBody`
 * because the lib's `BodyInit` rejects views over a `SharedArrayBuffer` that
 * the runtime accepts.
 */
type FetchInit = Omit<RequestInit, 'body'> & {
  body?: BodyInit | RawBody;
  duplex?: 'half';
};

/**
 * Per-request options as seen by the internals: the public per-call surface
 * (base options + schemas + bodies + path params) plus the two fields the
 * dispatcher injects (`method`, `responseType`).
 * Internal — not re-exported from the package entry point.
 */
export type RequestOptions = ValifetchBaseOptions & {
  /** Schema used to validate the response body */
  responseSchema?: StandardSchemaV1;
  /** Schema used to validate the request body */
  bodySchema?: StandardSchemaV1;
  /** Schema used to validate path params */
  paramsSchema?: StandardSchemaV1;
  /** Schema used to validate search params */
  searchSchema?: StandardSchemaV1;
  /** JSON request body */
  json?: unknown;
  /** Form request body */
  form?: FormData | URLSearchParams | Record<string, string>;
  /** Raw request body, sent as-is */
  body?: RawBody;
  /** Path parameter values */
  params?: Record<string, string | number>;
  /** Requested response format */
  responseType?: ResponseType;
  /** HTTP method, when the caller picks one explicitly */
  method?: HttpMethod;
};

/**
 * Merge headers from instance and request options
 * Request headers take precedence over instance headers
 */
function mergeHeaders(
  instanceHeaders?: HeadersInit,
  requestHeaders?: HeadersInit
): Headers {
  if (!instanceHeaders && !requestHeaders) {
    return new Headers();
  }

  if (!instanceHeaders) {
    return new Headers(requestHeaders);
  }

  if (!requestHeaders) {
    return new Headers(instanceHeaders);
  }

  // Both have headers - merge them (instance first, then request overrides)
  const headers = new Headers(instanceHeaders);

  if (requestHeaders instanceof Headers) {
    requestHeaders.forEach((value, key) => headers.set(key, value));
  } else if (Array.isArray(requestHeaders)) {
    for (const [key, value] of requestHeaders) {
      headers.set(key, value);
    }
  } else {
    for (const [key, value] of Object.entries(requestHeaders)) {
      headers.set(key, value);
    }
  }

  return headers;
}

/**
 * Hook keys concatenated when merging instance and request hooks.
 * Internal — not re-exported from the package entry point.
 */
export const HOOK_KEYS = [
  'beforeRequest',
  'afterResponse',
  'afterParseResponse',
  'beforeRetry',
  'beforeError',
] as const satisfies readonly (keyof Hooks)[];

/** Hook keys declared on {@link Hooks} but missing from {@link HOOK_KEYS} */
type MissingHookKeys = Exclude<keyof Hooks, (typeof HOOK_KEYS)[number]>;

// Fails to compile when `Hooks` gains a key that is not listed in HOOK_KEYS.
const hookKeysExhaustive: MissingHookKeys extends never ? true : never = true;
void hookKeysExhaustive;

/**
 * Merge hooks from instance and request options
 * Hooks are concatenated (instance hooks run first, then request hooks)
 */
function mergeHooks(
  instanceHooks?: Hooks,
  requestHooks?: Hooks
): Hooks | undefined {
  if (!instanceHooks && !requestHooks) return undefined;
  if (!instanceHooks) return requestHooks;
  if (!requestHooks) return instanceHooks;

  // Both have hooks - merge them. The accumulator is typed loosely because TS
  // cannot relate `Hooks[K]` element types across a generic key iteration.
  const merged: Record<string, unknown[] | undefined> = {};

  for (const key of HOOK_KEYS) {
    const instanceValue = instanceHooks[key] as unknown[] | undefined;
    const requestValue = requestHooks[key] as unknown[] | undefined;
    merged[key] =
      instanceValue || requestValue
        ? [...(instanceValue ?? []), ...(requestValue ?? [])]
        : undefined;
  }

  return merged as Hooks;
}

/**
 * Merge instance options with request options
 * Request options take precedence over instance options
 */
export function mergeOptions(
  instanceOptions: ValifetchInstanceOptions,
  requestOptions: RequestOptions
): Omit<RequestOptions, 'headers' | 'hooks'> & {
  headers: Headers;
  hooks: Hooks;
} {
  const mergedHooks = mergeHooks(instanceOptions.hooks, requestOptions.hooks);

  return {
    ...instanceOptions,
    ...requestOptions,
    headers: mergeHeaders(instanceOptions.headers, requestOptions.headers),
    hooks: mergedHooks ?? {},
    prefixUrl: requestOptions.prefixUrl ?? instanceOptions.prefixUrl,
    timeout: requestOptions.timeout ?? instanceOptions.timeout,
    validateResponse:
      requestOptions.validateResponse ??
      instanceOptions.validateResponse ??
      true,
    validateRequest:
      requestOptions.validateRequest ?? instanceOptions.validateRequest ?? true,
    throwHttpErrors:
      requestOptions.throwHttpErrors ?? instanceOptions.throwHttpErrors ?? true,
    retry:
      requestOptions.retry !== undefined
        ? requestOptions.retry
        : instanceOptions.retry,
    sseMaxEventSize:
      requestOptions.sseMaxEventSize ?? instanceOptions.sseMaxEventSize,
  };
}

/** Result of {@link buildRequest} containing the constructed `Request` and derived options */
export type BuildRequestResult = {
  request: Request;
  normalizedOptions: NormalizedOptions;
  responseSchema?: StandardSchemaV1;
  validateResponse: boolean;
  throwHttpErrors: boolean;
};

/**
 * Build a Request object from URL, method, and options
 */
export async function buildRequest(
  url: string,
  method: HttpMethod,
  options: RequestOptions,
  instanceOptions: ValifetchInstanceOptions
): Promise<BuildRequestResult> {
  const merged = mergeOptions(instanceOptions, options);
  const shouldValidateRequest = merged.validateRequest !== false;

  // Validate path params if schema provided
  let validatedParams = options.params;
  if (options.paramsSchema && options.params && shouldValidateRequest) {
    validatedParams = (await validate({
      schema: options.paramsSchema,
      data: options.params,
      target: 'params',
    })) as Record<string, string | number>;
  }

  // Validate search params if schema provided. Only the request-level params are
  // validated: instance-level ones are defaults the caller did not pass here.
  let validatedSearch = options.searchParams;
  if (options.searchSchema && options.searchParams && shouldValidateRequest) {
    validatedSearch = (await validate({
      schema: options.searchSchema,
      data: options.searchParams,
      target: 'search',
    })) as SearchParamsInit;
  }

  const searchParams = mergeSearchParams(
    instanceOptions.searchParams,
    validatedSearch
  );

  // Build the final URL
  const finalUrl = buildUrl({
    prefixUrl: merged.prefixUrl,
    path: url,
    params: validatedParams,
    searchParams,
  });

  const headers = merged.headers;

  // Handle request body (json, form or raw — mutually exclusive)
  const bodyKindCount =
    (options.json !== undefined ? 1 : 0) +
    (options.form !== undefined ? 1 : 0) +
    (options.body !== undefined ? 1 : 0);
  if (bodyKindCount > 1) {
    throw new TypeError(
      'Only one of `json`, `form`, or `body` may be set on a request'
    );
  }

  let body: BodyInit | RawBody | undefined;
  if (options.json !== undefined) {
    let jsonData: unknown = options.json;

    // Validate body if schema provided
    if (options.bodySchema && shouldValidateRequest) {
      jsonData = await validate({
        schema: options.bodySchema,
        data: options.json,
        target: 'body',
      });
    }

    body = JSON.stringify(jsonData as object);

    // Set default headers for JSON
    if (!headers.has('Content-Type')) {
      headers.set('Content-Type', 'application/json');
    }
    if (!headers.has('Accept')) {
      headers.set('Accept', 'application/json');
    }
  } else if (options.form !== undefined) {
    if (options.form instanceof FormData) {
      // Let the browser set Content-Type with the correct multipart boundary
      body = options.form;
    } else {
      body =
        options.form instanceof URLSearchParams
          ? options.form
          : new URLSearchParams(options.form);
      if (!headers.has('Content-Type')) {
        headers.set('Content-Type', 'application/x-www-form-urlencoded');
      }
    }
  } else if (options.body !== undefined) {
    // Raw escape hatch: sent verbatim, no validation and no Content-Type inference.
    body = options.body;
  }

  // `executeRequest` always supplies a composed signal; the fallback only
  // matters when `buildRequest` is driven directly.
  const signal = options.signal ?? new AbortController().signal;

  // Build fetch options (use merged to include instance-level options)
  const fetchOptions: FetchInit = {
    method,
    headers,
    body,
    signal,
    priority: merged.priority,
    credentials: merged.credentials,
    cache: merged.cache,
    redirect: merged.redirect,
    referrer: merged.referrer,
    referrerPolicy: merged.referrerPolicy,
    integrity: merged.integrity,
    keepalive: merged.keepalive,
    mode: merged.mode,
  };

  // Streaming bodies require `duplex: 'half'`; `new Request` throws without it.
  if (options.body instanceof ReadableStream) {
    // Unsupporting engines would silently send "[object ReadableStream]".
    if (!supportsRequestStreams()) {
      throw new TypeError(
        'This runtime does not support streaming request bodies (ReadableStream); pass a Blob, ArrayBuffer or string instead'
      );
    }
    fetchOptions.duplex = 'half';
  }

  // `FetchInit` widens `body` (views over a `SharedArrayBuffer`) and adds
  // `duplex`; both are accepted by the real `Request` constructor.
  const request = new Request(finalUrl.toString(), fetchOptions as RequestInit);

  const normalizedOptions: NormalizedOptions = {
    ...merged,
    method,
    headers,
    signal,
    hooks: merged.hooks,
    searchParams,
    params: validatedParams,
    validateRequest: shouldValidateRequest,
    validateResponse: merged.validateResponse !== false,
    throwHttpErrors: merged.throwHttpErrors !== false,
  };

  return {
    request,
    normalizedOptions,
    responseSchema: options.responseSchema,
    validateResponse: merged.validateResponse !== false,
    throwHttpErrors: merged.throwHttpErrors !== false,
  };
}
