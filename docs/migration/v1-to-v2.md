---
description: "Upgrade valifetch from 1.x to 2.0: Standard Schema support, Valibot as an optional peer dependency, and the types-only change to validation issues."
---

# Upgrading from v1 to v2

valifetch 2.0 accepts any [Standard Schema](https://standardschema.dev) v1 library (Valibot, Zod 3.24+, ArkType, Effect Schema, ...) in every `*Schema` option. Valibot stays the recommended default and the library used throughout these docs.

**Runtime behaviour does not change.** The only breaking change is in the types of validation issues. Most apps upgrade by bumping the version.

## 1. Bump the version

```bash
npm install valifetch@2
```

`valibot` is now an **optional** peer dependency. Keep it installed if you use it; nothing else is required.

## 2. Validation issues are typed as Standard Schema issues

`ValifetchError.issues` and `error.validation.issues` were typed as Valibot's `BaseIssue<unknown>[]`. In v2 they are typed `StandardSchemaV1.Issue[]`, which only guarantees `message` and `path`.

At runtime nothing changes: with a Valibot schema the array still holds Valibot's full issue objects. Code that only reads `message`, or passes `path` along without looking inside its items, compiles unchanged. Code that reads Valibot-only fields (`kind`, `type`, `expected`, `received`, ...) or passes the array to a Valibot helper needs a cast:

```ts
import * as v from 'valibot';
import { ValifetchError } from 'valifetch';

try {
  await api.post('/users', { json: input, bodySchema: UserSchema });
} catch (error) {
  if (error instanceof ValifetchError && error.code === 'VALIDATION_ERROR') {
    // v1: v.flatten(error.issues)
    const flat = v.flatten(error.issues as [v.BaseIssue<unknown>]);
    console.log(flat.nested);
  }
}
```

Code that reads the items of `path` needs a small change too. A Standard Schema path item is either a plain key or an object with a `key`, so `item.key` alone no longer compiles:

```ts
// v1: issue.path?.map((item) => item.key).join('.')
const path = issue.path
  ?.map((item) => String(typeof item === 'object' ? item.key : item))
  .join('.');
```

## 3. Optional: use another schema library

Any Standard Schema v1 schema works wherever a Valibot schema did, with the same type inference:

```ts
import { z } from 'zod';

const user = await api.get('/users/:id', {
  params: { id: 1 },
  responseSchema: z.object({ id: z.number(), name: z.string() }),
});
```

Schemas that validate asynchronously are awaited. See [Validation](/guide/validation) for details.

## Staying on v1

v1 keeps receiving fixes from the `v1.x` branch, published under the `v1` npm dist-tag:

```bash
npm install valifetch@1
```
