import { type } from 'arktype';
import * as v from 'valibot';
import {
  afterEach,
  beforeEach,
  describe,
  expect,
  expectTypeOf,
  it,
  type MockInstance,
  vi,
} from 'vitest';
import { z } from 'zod';
import { valifetch } from '../../src/core/valifetch';
import { ValifetchError } from '../../src/errors/ValifetchError';
import type { StandardSchemaV1 } from '../../src/validation/standard-schema';

describe('Standard Schema support', () => {
  let fetchSpy: MockInstance<typeof globalThis.fetch>;

  beforeEach(() => {
    fetchSpy = vi.spyOn(globalThis, 'fetch');
  });

  afterEach(() => {
    fetchSpy.mockRestore();
  });

  const mockFetch = (body: unknown) => {
    fetchSpy.mockImplementation(
      async () =>
        new Response(JSON.stringify(body), {
          status: 200,
          headers: { 'Content-Type': 'application/json' },
        })
    );
  };

  const libraries = {
    valibot: {
      user: v.object({ id: v.number(), name: v.string() }),
      body: v.object({ name: v.pipe(v.string(), v.minLength(1)) }),
      params: v.object({ id: v.pipe(v.number(), v.integer()) }),
      search: v.object({ page: v.number() }),
    },
    zod: {
      user: z.object({ id: z.number(), name: z.string() }),
      body: z.object({ name: z.string().min(1) }),
      params: z.object({ id: z.number().int() }),
      search: z.object({ page: z.number() }),
    },
    arktype: {
      user: type({ id: 'number', name: 'string' }),
      body: type({ name: 'string > 0' }),
      params: type({ id: 'number.integer' }),
      search: type({ page: 'number' }),
    },
  };

  for (const [name, s] of Object.entries(libraries)) {
    describe(name, () => {
      it('validates and types the response', async () => {
        mockFetch({ id: 1, name: 'John' });
        const user = await valifetch.get('https://api.example.com/u', {
          responseSchema: s.user,
        });
        expect(user).toEqual({ id: 1, name: 'John' });
      });

      it('rejects an invalid response with VALIDATION_ERROR and issues', async () => {
        mockFetch({ id: 'x', name: 'John' });
        const error = await valifetch
          .get('https://api.example.com/u', { responseSchema: s.user })
          .catch((e: unknown) => e);
        expect(error).toBeInstanceOf(ValifetchError);
        const err = error as ValifetchError;
        expect(err.code).toBe('VALIDATION_ERROR');
        expect(err.target).toBe('response');
        expect(err.issues.length).toBeGreaterThan(0);
        expect(typeof err.issues[0]?.message).toBe('string');
      });

      it('validates body, path and search params before sending', async () => {
        await expect(
          valifetch.post('https://api.example.com/u', {
            json: { name: '' },
            bodySchema: s.body,
          })
        ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', target: 'body' });

        await expect(
          valifetch.get('https://api.example.com/u/:id', {
            params: { id: 1.5 },
            paramsSchema: s.params,
          })
        ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', target: 'params' });

        await expect(
          valifetch.get('https://api.example.com/u', {
            searchParams: { page: 'one' } as never,
            searchSchema: s.search,
          })
        ).rejects.toMatchObject({ code: 'VALIDATION_ERROR', target: 'search' });

        expect(fetchSpy).not.toHaveBeenCalled();
      });
    });
  }

  it('infers the response type from any Standard Schema', async () => {
    mockFetch({ id: 1, name: 'John' });
    const fromValibot = await valifetch.get('https://api.example.com/u', {
      responseSchema: libraries.valibot.user,
    });
    const fromZod = await valifetch.get('https://api.example.com/u', {
      responseSchema: libraries.zod.user,
    });
    expectTypeOf(fromValibot).toEqualTypeOf<{ id: number; name: string }>();
    expectTypeOf(fromZod).toEqualTypeOf<{ id: number; name: string }>();
  });

  it('keeps Valibot transforms in the output', async () => {
    mockFetch({ createdAt: '2026-01-02T00:00:00.000Z' });
    const result = await valifetch.get('https://api.example.com/u', {
      responseSchema: v.object({
        createdAt: v.pipe(
          v.string(),
          v.transform((s) => new Date(s))
        ),
      }),
    });
    expect(result.createdAt).toBeInstanceOf(Date);
  });

  it('keeps Valibot issue details at runtime', async () => {
    mockFetch({ id: 'x', name: 'John' });
    const error = (await valifetch
      .get('https://api.example.com/u', {
        responseSchema: libraries.valibot.user,
      })
      .catch((e: unknown) => e)) as ValifetchError;
    const issue = error.issues[0] as v.BaseIssue<unknown>;
    expect(issue.kind).toBe('schema');
    expect(
      v.flatten(error.issues as [v.BaseIssue<unknown>]).nested
    ).toHaveProperty('id');
  });

  it('awaits schemas that validate asynchronously', async () => {
    const asyncSchema: StandardSchemaV1<unknown, { ok: true }> = {
      '~standard': {
        version: 1,
        vendor: 'test',
        validate: async (value) =>
          (value as { ok?: unknown })?.ok === true
            ? { value: { ok: true } }
            : { issues: [{ message: 'not ok', path: ['ok'] }] },
      },
    };

    mockFetch({ ok: true });
    await expect(
      valifetch.get('https://api.example.com/u', {
        responseSchema: asyncSchema,
      })
    ).resolves.toEqual({ ok: true });

    mockFetch({ ok: false });
    await expect(
      valifetch.get('https://api.example.com/u', {
        responseSchema: asyncSchema,
      })
    ).rejects.toMatchObject({
      code: 'VALIDATION_ERROR',
      issues: [{ message: 'not ok', path: ['ok'] }],
    });
  });
});
