---
description: "valifetch vs up-fetch: both are typed fetch wrappers with Standard Schema validation. Features, bundle size, speed and when to pick each."
---

# valifetch vs up-fetch

[up-fetch](https://github.com/L-Blondy/up-fetch) and valifetch solve the same core problem: call `fetch`, get parsed, typed and validated data back. Both accept any [Standard Schema](https://standardschema.dev) library (Valibot, Zod, ArkType, ...). This page shows where they differ, so you can pick the right one. Compared against up-fetch 2.6.

## At a glance

| | valifetch | up-fetch |
|---|---|---|
| Bundle size (min + gzip) | 6.4 KB | **1.7 KB** |
| Speed, GET + schema validation | **1.55x faster** | baseline |
| Response validation | Yes | Yes |
| Request validation (body, path params, search params) | **Yes** | No |
| Typed `:param` path segments | **Yes** | No |
| Retries by default | 2 retries on `408, 413, 429, 500–504` | Off (`attempts: 0`) |
| Honours `Retry-After` | **Yes**, with a `maxRetryAfter` cap | No |
| Parsed Server-Sent Events | **Yes** (`responseType: 'sse'`) | No (raw chunks via `onResponseStreaming`) |
| Request deduplication | **Yes** (`dedupe`) | No |
| Auth helpers (bearer, basic, JWT refresh) | **Yes** (`valifetch/auth`) | No |
| Test mock without patching `fetch` | **Yes** (`valifetch/mock`) | No |
| Cancel from the promise | **Yes** (`.cancel()`) | No (use `signal`) |
| Upload progress | No | **Yes** (`onRequestStreaming`) |
| Custom param / body serializers | Not yet | **Yes** (`serializeParams`, `serializeBody`) |
| Custom error parsing | No (`responseBody` is parsed for you) | **Yes** (`parseRejected`) |
| Defaults computed per request | Via a `beforeRequest` hook | **Yes** (`up(fetch, (input, options) => defaults)`) |

Sizes are measured the same way for both: each package bundled with esbuild, minified, peer dependencies external, gzip level 9. Speed numbers come from the [performance benchmarks](/guide/performance).

## Pick up-fetch if

- **Every kilobyte counts.** up-fetch is about a quarter of valifetch's size. On a page where the HTTP client is a meaningful share of the bundle, that matters.
- **You need upload progress.** up-fetch reports it through request streaming. valifetch does not (see [File upload](/recipes/file-upload) for why).
- **You want to own serialization and error parsing** with `serializeParams`, `serializeBody` and `parseRejected`.

## Pick valifetch if

- **You want both directions validated.** valifetch validates what you send (`bodySchema`, `paramsSchema`, `searchSchema`) as well as what you get back, and reports which one failed (`error.validation.target`).
- **You call APIs with path parameters.** `'/users/:id'` types `params` as `{ id: string | number }`, and values are encoded and checked so they can't escape the path.
- **You want production behaviour out of the box.** Retries with backoff, jitter and `Retry-After` handling are on by default, and a `Retry-After` longer than `maxRetryAfter` is not waited out.
- **You stream AI or event responses.** `responseType: 'sse'` gives you parsed `MessageEvent`s (`type`, `data`, `lastEventId`) as an async iterator, with a size limit per event.
- **You write tests.** `createMock()` intercepts requests through a hook, so nothing global is patched and tests can run in parallel.
- **Throughput matters.** valifetch handles about 1.5x more requests per second than up-fetch on GET and POST benchmarks. up-fetch is faster on the 4xx error path (1.28x).

## The same request in both

::: code-group

```ts [up-fetch]
import { up } from 'up-fetch';
import * as v from 'valibot';

const upfetch = up(fetch, () => ({
  baseUrl: 'https://api.example.com',
  timeout: 10_000,
}));

const user = await upfetch('/users/1', {
  schema: v.object({ id: v.number(), name: v.string() }),
});
```

```ts [valifetch]
import valifetch from 'valifetch';
import * as v from 'valibot';

const api = valifetch.create({
  prefixUrl: 'https://api.example.com',
  timeout: 10_000,
});

const user = await api.get('/users/:id', {
  params: { id: 1 },
  responseSchema: v.object({ id: v.number(), name: v.string() }),
});
```

:::

Moving an existing codebase over? See [Migrating from up-fetch](/migration/from-up-fetch).
