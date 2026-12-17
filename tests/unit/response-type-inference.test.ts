import * as v from 'valibot';
import { describe, expectTypeOf, it } from 'vitest';
import { valifetch } from '../../src/core/valifetch';
import type { ResponseType } from '../../src/types/instance';

// Type-only checks: the closures are never called, `npm run typecheck` checks them.
const url = 'https://api.example.com/x';
const user = v.object({ id: v.number() });

describe('responseType sets the return type', () => {
  it('maps each non-JSON responseType to its runtime value', () => {
    const check = async () => {
      expectTypeOf(
        await valifetch.get(url, { responseType: 'text' })
      ).toEqualTypeOf<string>();
      expectTypeOf(
        await valifetch.get(url, { responseType: 'blob' })
      ).toEqualTypeOf<Blob>();
      expectTypeOf(
        await valifetch.get(url, { responseType: 'arrayBuffer' })
      ).toEqualTypeOf<ArrayBuffer>();
      expectTypeOf(
        await valifetch.post(url, { responseType: 'formData' })
      ).toEqualTypeOf<FormData>();
      expectTypeOf(
        await valifetch.get(url, { responseType: 'stream' })
      ).toEqualTypeOf<ReadableStream<Uint8Array> | null>();
      expectTypeOf(
        await valifetch.delete(url, { responseType: 'raw' })
      ).toEqualTypeOf<Response>();
      expectTypeOf(
        await valifetch.get(url, { responseType: 'sse' })
      ).toEqualTypeOf<AsyncIterable<MessageEvent>>();
    };
    expectTypeOf(check).toBeFunction();
  });

  it('applies to the callable form and every body method', () => {
    const check = async () => {
      const api = valifetch.callable();
      expectTypeOf(
        await api(url, { method: 'POST', responseType: 'raw' })
      ).toEqualTypeOf<Response>();
      expectTypeOf(
        await api.put(url, { responseType: 'text' })
      ).toEqualTypeOf<string>();
      expectTypeOf(
        await valifetch.patch(url, { responseType: 'blob' })
      ).toEqualTypeOf<Blob>();
      expectTypeOf(
        await valifetch.options(url, { responseType: 'raw' })
      ).toEqualTypeOf<Response>();
    };
    expectTypeOf(check).toBeFunction();
  });

  it('keeps the JSON typing for json, omitted and non-literal values', () => {
    const check = async (rt: ResponseType) => {
      expectTypeOf(
        await valifetch.get(url, { responseSchema: user })
      ).toEqualTypeOf<{ id: number }>();
      expectTypeOf(
        await valifetch.get(url, { responseType: 'json', responseSchema: user })
      ).toEqualTypeOf<{ id: number }>();
      expectTypeOf(await valifetch.get(url)).toEqualTypeOf<unknown>();
      expectTypeOf(
        await valifetch.get(url, { responseType: rt })
      ).toEqualTypeOf<unknown>();
    };
    expectTypeOf(check).toBeFunction();
  });

  it('still accepts an explicit generic with responseType', () => {
    const check = async () => {
      expectTypeOf(
        await valifetch.get<Response>(url, { responseType: 'raw' })
      ).toEqualTypeOf<Response>();
      expectTypeOf(
        await valifetch.get<{ a: 1 }>(url, { responseType: 'text' })
      ).toEqualTypeOf<{ a: 1 }>();
    };
    expectTypeOf(check).toBeFunction();
  });
});
