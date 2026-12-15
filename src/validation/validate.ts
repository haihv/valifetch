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
 * Run a schema's Standard Schema `validate`, awaiting only when the schema
 * returns a promise (async refinements), so sync schemas stay on the fast path.
 */
function run<T extends StandardSchemaV1>(
  schema: T,
  data: unknown
):
  | StandardSchemaV1.Result<StandardSchemaV1.InferOutput<T>>
  | Promise<StandardSchemaV1.Result<StandardSchemaV1.InferOutput<T>>> {
  return schema['~standard'].validate(data) as
    | StandardSchemaV1.Result<StandardSchemaV1.InferOutput<T>>
    | Promise<StandardSchemaV1.Result<StandardSchemaV1.InferOutput<T>>>;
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

  let result = run(schema, data);
  if (result instanceof Promise) result = await result;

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
  let result = run(schema, data);
  if (result instanceof Promise) result = await result;

  if (result.issues) {
    return { success: false, issues: [...result.issues] };
  }

  return { success: true, data: result.value };
}
