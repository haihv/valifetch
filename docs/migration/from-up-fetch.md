---
description: "Migrate from up-fetch to valifetch: instance setup, option and callback mapping, errors, retry and what has no equivalent."
---

# Migrating from up-fetch

valifetch and [up-fetch](https://github.com/L-Blondy/up-fetch) both return parsed data and validate it with any [Standard Schema](https://standardschema.dev) library, so most code maps one to one. The main differences: valifetch has one method per HTTP verb, takes the body as `json`, retries by default, and replaces up-fetch's callbacks with hook arrays. Written against up-fetch 2.6. For a feature comparison, see [valifetch vs up-fetch](/guide/vs-up-fetch).

## Creating an instance

::: code-group

```ts [up-fetch]
import { up } from 'up-fetch';

export const upfetch = up(fetch, () => ({
  baseUrl: 'https://api.example.com',
  headers: { Authorization: `Bearer ${getToken()}` },
  timeout: 10_000,
}));
```

```ts [valifetch]
import valifetch from 'valifetch';
import { bearerAuth } from 'valifetch/auth';

export const api = valifetch.create({
  prefixUrl: 'https://api.example.com',
  timeout: 10_000,
  // runs before every request, so the token is read each time
  hooks: { beforeRequest: [bearerAuth(getToken)] },
});
```

:::

up-fetch's defaults are a function that runs before every request. valifetch's instance options are static. Anything that must be computed per request (a token, a header that depends on the URL) goes in a `beforeRequest` hook, which may be async. For async tokens with refresh, use [`jwtRefresh`](/recipes/auth).

If you prefer up-fetch's single-function call style, `api.callable()` returns a function you call as `api(url, options)`.

## The shape of a call

::: code-group

```ts [up-fetch]
const todo = await upfetch('/todos', {
  method: 'POST',
  body: { title: 'New todo' },
  schema: TodoSchema,
});
```

```ts [valifetch]
const todo = await api.post('/todos', {
  json: { title: 'New todo' },
  responseSchema: TodoSchema,
});
```

:::

## Options

| up-fetch | valifetch | Notes |
|---|---|---|
| `up(fetch, getDefaults)` | `valifetch.create(options)` | Defaults are static; per-request logic goes in `beforeRequest` |
| `baseUrl` | `prefixUrl` | Paths always stay under it; a `..` escape throws a `TypeError` |
| `params` | `searchParams` | `params` in valifetch fills `:name` path segments |
| `method` | `api.get` / `post` / `put` / `patch` / `delete` / `head` | Or `method` with `api.callable()` |
| `body` (plain object) | `json` | Optionally validated with `bodySchema` |
| `body` (`FormData`, `URLSearchParams`) | `form` | |
| `body` (string, `Blob`, stream, ...) | `body` | Sent as-is |
| `schema` | `responseSchema` | Same schemas work unchanged |
| (none) | `bodySchema`, `paramsSchema`, `searchSchema` | Validate what you send |
| `timeout` | `timeout` | |
| `headers`, `signal`, other fetch options | same | |
| `parseResponse` | `responseType` | `'json'` (default), `'text'`, `'blob'`, `'arrayBuffer'`, `'formData'`, `'stream'`, `'sse'`, `'raw'` |
| `reject: () => false` | `throwHttpErrors: false` | valifetch does not accept a function |
| `onResponseStreaming` | `onDownloadProgress` | Event is `{ loaded, total, percent }`, without the chunk. For streamed text, use `responseType: 'stream'` or `'sse'` |
| `onRequestStreaming` | none | Upload progress is not supported; see [File upload](/recipes/file-upload) |
| `serializeParams`, `serializeBody` | none yet | Pre-serialize, or send a string through `body` |
| `parseRejected` | none | The error body is already parsed into `error.responseBody`; reshape it in a `beforeError` hook |

## Callbacks become hooks

up-fetch's callbacks are single functions; valifetch's hooks are arrays, and hooks from `extend()` run parent first.

| up-fetch | valifetch |
|---|---|
| `onRequest(request)` | `hooks.beforeRequest: [(request, options) => ...]`. Can return a `Response` to skip `fetch` |
| `onResponse(response, request)` | `hooks.afterResponse: [(request, options, response) => ...]`. Runs on every response, before the status check, and can replace it |
| `onSuccess(data, request)` | `hooks.afterParseResponse: [(data, response, request) => ...]`. Can transform the data |
| `onError(error, request)` | `hooks.beforeError: [(error) => ...]`. Receives `ValifetchError` only and can return a replacement error |
| `onRetry(ctx)` | `hooks.beforeRetry: [(state) => ...]`. Return the exported `stop` to give up |

## Retry

up-fetch does not retry unless you set `attempts`. **valifetch retries twice by default** on `408, 413, 429, 500, 502, 503, 504` for idempotent methods, with exponential backoff, jitter, and `Retry-After` support. Set `retry: 0` to keep up-fetch's behaviour.

| up-fetch `retry` | valifetch `retry` |
|---|---|
| `attempts: 3` | `limit: 3` (or `retry: 3`) |
| `attempts: (ctx) => ...` | `methods` and `shouldRetry` |
| `delay: 1000` | `delay: () => 1000` |
| `delay: (ctx) => ctx.attempt ** 2 * 1000` | `delay: (attempt) => (attempt + 1) ** 2 * 1000` (0-based) |
| `when: (ctx) => ...` | `shouldRetry: (context) => ...`. Return `undefined` to fall back to the built-in status check |

## Errors

| up-fetch | valifetch |
|---|---|
| `isResponseError(error)` | `error instanceof ValifetchError && error.code === 'HTTP_ERROR'` |
| `error.status` | `error.status` |
| `error.data` | `error.responseBody` |
| `isResponseValidationError(error)` | `error instanceof ValifetchError && error.code === 'VALIDATION_ERROR'` |
| `error.issues` | `error.issues`, plus `error.validation.target` (`'response'`, `'body'`, `'params'` or `'search'`) |
| a `TimeoutError` / `AbortError` | `code: 'TIMEOUT_ERROR'` / `'ABORT_ERROR'` |
| a network `TypeError` | `code: 'NETWORK_ERROR'` |

```ts
import { ValifetchError } from 'valifetch';

try {
  await api.get('/todos/1', { responseSchema: TodoSchema });
} catch (error) {
  if (error instanceof ValifetchError) {
    if (error.code === 'HTTP_ERROR') console.log(error.status, error.responseBody);
    if (error.code === 'VALIDATION_ERROR') console.log(error.issues);
  }
}
```

## Error as value

up-fetch's `reject: () => false` with a custom `parseResponse` maps to `throwHttpErrors: false` with `responseType: 'raw'`, then reading the `Response` yourself:

```ts
const response = await api.get('/users/1', {
  throwHttpErrors: false,
  responseType: 'raw',
});
const result = response.ok
  ? { data: await response.json(), error: null }
  : { data: null, error: await response.json() };
```
