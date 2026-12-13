---
description: "valifetch benchmark results against ky, ofetch and axios on Node.js 24, and the cost of schema validation."
---

# Performance

Benchmarked with Vitest's [benchmark API](https://vitest.dev/guide/benchmarking) on Node.js 24, with `fetch` mocked to eliminate network variance. Run `npm run bench` in the repository to reproduce on your machine.

::: tip Why is ofetch faster on the baseline?
ofetch is a minimal wrapper with no built-in retry, hook system or schema validation. valifetch bundles all of that, so the gap reflects features, not inefficiency. Schema validation itself adds roughly 5-15% overhead over valifetch's own baseline.
:::

## GET + JSON parse (no schema)

| Library | ops/sec | vs valifetch |
|---|---|---|
| ofetch | 231,798 | 2.11× faster |
| **valifetch** | **109,919** | baseline |
| up-fetch | 70,380 | 1.56× slower |
| ky | 48,685 | 2.26× slower |
| axios (fetch adapter) | 28,814 | 3.81× slower |

## GET + JSON parse + schema validation

Only valifetch and up-fetch support schema validation natively. ky, ofetch and axios would require a manual parse step on top of their baseline cost.

| Library | ops/sec | vs valifetch |
|---|---|---|
| **valifetch + valibot** | **104,546** | baseline |
| up-fetch + valibot | 67,300 | 1.55× slower |

## POST with JSON body

| Library | ops/sec | vs valifetch |
|---|---|---|
| ofetch | 169,410 | 1.88× faster |
| **valifetch** | **90,257** | baseline |
| up-fetch | 56,594 | 1.59× slower |
| ky | 31,769 | 2.84× slower |
| axios (fetch adapter) | 23,947 | 3.77× slower |

## 4xx error path

| Library | ops/sec | vs valifetch |
|---|---|---|
| ofetch | 82,104 | 1.51× faster |
| up-fetch | 69,671 | 1.28× faster |
| **valifetch** | **54,269** | baseline |
| ky | 34,026 | 1.59× slower |
| axios (fetch adapter) | 12,868 | 4.22× slower |

axios constructs a full `AxiosError` with a deep copy of the request config on every error, which explains the roughly 4× gap.

Coming from another client? See the migration guides for [ky](/migration/from-ky) and [axios](/migration/from-axios).
