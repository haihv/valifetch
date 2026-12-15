import { ValifetchError } from '../errors/ValifetchError';
import type { ValidationTarget } from '../types';
import type { StandardSchemaV1 } from './standard-schema';

/** Options for validating data against a Standard Schema (Valibot, Zod, ArkType, ...) */
export type ValidateOptions<T extends StandardSchemaV1> = {
  /** Schema to validate against */
  schema: T;
  /** Data to validate */
  data: unknown;
  /** Which part of the request/response is being validated */
  target: ValidationTarget;
  /** Originating request (included in thrown error) */
  request?: Request;
  /** Associated response (included in thrown error) */
  response?: Response;
};

/**
 * Run a schema's Standard Schema `validate`. Being async, this adopts any
 * thenable the schema returns, including a promise from another realm, which
 * an `instanceof Promise` check would miss and treat as a successful result.
 * @param label - Option name used in the error when `schema` is not a schema.
 */
async function run<T extends StandardSchemaV1>(
  schema: T,
  data: unknown,
  label: string
): Promise<StandardSchemaV1.Result<StandardSchemaV1.InferOutput<T>>> {
  // Boundary check: JS callers, or libraries predating Standard Schema
  // (Valibot 0.x, Zod < 3.24), would otherwise fail with an opaque TypeError.
  const props = (schema as { '~standard'?: Partial<StandardSchemaV1.Props> })?.[
    '~standard'
  ];
  if (typeof props?.validate !== 'function') {
    throw new TypeError(
      `${label} is not a Standard Schema v1 schema (supported: Valibot >= 1.0, Zod >= 3.24, ArkType, ...)`
    );
  }
  return props.validate(data) as StandardSchemaV1.Result<
    StandardSchemaV1.InferOutput<T>
  >;
}

/**
 * Validate data against a schema.
 * Throws `ValifetchError` (code `VALIDATION_ERROR`) on validation failure.
 * @param options - Schema, data, target, and optional request/response context.
 * @returns The validated, schema-inferred output.
 */
export async function validate<T extends StandardSchemaV1>(
  options: ValidateOptions<T>
): Promise<StandardSchemaV1.InferOutput<T>> {
  const { schema, data, target, request, response } = options;

  const result = await run(schema, data, `${target}Schema`);

  if (result.issues) {
    throw new ValifetchError({
      message: `Validation failed for ${target}`,
      code: 'VALIDATION_ERROR',
      request,
      response,
      validation: {
        target,
        issues: [...result.issues],
        input: data,
      },
    });
  }

  return result.value;
}

/**
 * Validate data against a schema without throwing.
 * @param schema - Schema to validate against.
 * @param data - Data to validate.
 * @returns A discriminated result: `{ success: true, data }` or `{ success: false, issues }`.
 */
export async function safeValidate<T extends StandardSchemaV1>(
  schema: T,
  data: unknown
): Promise<
  | { success: true; data: StandardSchemaV1.InferOutput<T> }
  | { success: false; issues: StandardSchemaV1.Issue[] }
> {
  const result = await run(schema, data, 'schema');

  if (result.issues) {
    return { success: false, issues: [...result.issues] };
  }

  return { success: true, data: result.value };
}
