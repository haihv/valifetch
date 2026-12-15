import { runInNewContext } from 'node:vm';
import * as v from 'valibot';
import { describe, expect, it } from 'vitest';
import { ValifetchError } from '../../src/errors/ValifetchError';
import { safeValidate, validate } from '../../src/validation/validate';

describe('validation/validate', () => {
  describe('validate', () => {
    describe('successful validation', () => {
      it('should return validated data for valid input', async () => {
        // Arrange
        const schema = v.object({
          id: v.number(),
          name: v.string(),
        });
        const data = { id: 1, name: 'John' };

        // Act
        const result = await validate({
          schema,
          data,
          target: 'response',
        });

        // Assert
        expect(result).toEqual({ id: 1, name: 'John' });
      });

      it('should transform data according to schema', async () => {
        // Arrange
        const schema = v.object({
          id: v.pipe(v.string(), v.transform(Number)),
        });
        const data = { id: '123' };

        // Act
        const result = await validate({
          schema,
          data,
          target: 'body',
        });

        // Assert
        expect(result).toEqual({ id: 123 });
      });

      it('should handle nested objects', async () => {
        // Arrange
        const schema = v.object({
          user: v.object({
            profile: v.object({
              name: v.string(),
            }),
          }),
        });
        const data = { user: { profile: { name: 'Jane' } } };

        // Act
        const result = await validate({
          schema,
          data,
          target: 'response',
        });

        // Assert
        expect(result).toEqual({ user: { profile: { name: 'Jane' } } });
      });

      it('should handle arrays', async () => {
        // Arrange
        const schema = v.array(v.number());
        const data = [1, 2, 3];

        // Act
        const result = await validate({
          schema,
          data,
          target: 'response',
        });

        // Assert
        expect(result).toEqual([1, 2, 3]);
      });

      it('should handle optional fields', async () => {
        // Arrange
        const schema = v.object({
          id: v.number(),
          name: v.optional(v.string()),
        });
        const data = { id: 1 };

        // Act
        const result = await validate({
          schema,
          data,
          target: 'response',
        });

        // Assert
        expect(result).toEqual({ id: 1 });
      });
    });

    describe('validation failures', () => {
      it('should throw ValifetchError for invalid data', async () => {
        // Arrange
        const schema = v.object({
          id: v.number(),
        });
        const data = { id: 'not-a-number' };

        // Act & Assert
        await expect(
          validate({
            schema,
            data,
            target: 'response',
          })
        ).rejects.toThrow(ValifetchError);
      });

      it('should include target in error', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'invalid' };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'body' });
          expect.fail('Should have thrown');
        } catch (error) {
          expect(error).toBeInstanceOf(ValifetchError);
          expect((error as ValifetchError).code).toBe('VALIDATION_ERROR');
          expect((error as ValifetchError).validation?.target).toBe('body');
        }
      });

      it('should include issues in error', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'invalid' };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'params' });
          expect.fail('Should have thrown');
        } catch (error) {
          expect(error).toBeInstanceOf(ValifetchError);
          expect(
            (error as ValifetchError).validation?.issues.length
          ).toBeGreaterThan(0);
        }
      });

      it('should include input in error', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'invalid' };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'search' });
          expect.fail('Should have thrown');
        } catch (error) {
          expect(error).toBeInstanceOf(ValifetchError);
          expect((error as ValifetchError).validation?.input).toEqual(data);
        }
      });

      it('should include request in error when provided', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'invalid' };
        const request = new Request('https://api.example.com');

        // Act & Assert
        try {
          await validate({ schema, data, target: 'response', request });
          expect.fail('Should have thrown');
        } catch (error) {
          expect(error).toBeInstanceOf(ValifetchError);
          expect((error as ValifetchError).request).toBe(request);
        }
      });

      it('should include response in error when provided', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'invalid' };
        const response = new Response('{}', { status: 200 });

        // Act & Assert
        try {
          await validate({ schema, data, target: 'response', response });
          expect.fail('Should have thrown');
        } catch (error) {
          expect(error).toBeInstanceOf(ValifetchError);
          expect((error as ValifetchError).response).toBe(response);
        }
      });

      it('should have proper error message', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'invalid' };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'response' });
          expect.fail('Should have thrown');
        } catch (error) {
          expect(error).toBeInstanceOf(ValifetchError);
          expect((error as ValifetchError).message).toBe(
            'Validation failed for response'
          );
        }
      });
    });

    describe('different validation targets', () => {
      it('should validate response target', async () => {
        // Arrange
        const schema = v.object({ data: v.string() });
        const data = { data: 123 };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'response' });
        } catch (error) {
          expect((error as ValifetchError).validation?.target).toBe('response');
        }
      });

      it('should validate body target', async () => {
        // Arrange
        const schema = v.object({ data: v.string() });
        const data = { data: 123 };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'body' });
        } catch (error) {
          expect((error as ValifetchError).validation?.target).toBe('body');
        }
      });

      it('should validate params target', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'abc' };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'params' });
        } catch (error) {
          expect((error as ValifetchError).validation?.target).toBe('params');
        }
      });

      it('should validate search target', async () => {
        // Arrange
        const schema = v.object({ page: v.number() });
        const data = { page: 'one' };

        // Act & Assert
        try {
          await validate({ schema, data, target: 'search' });
        } catch (error) {
          expect((error as ValifetchError).validation?.target).toBe('search');
        }
      });
    });
  });

  describe('Standard Schema boundary', () => {
    it('rejects a value that is not a Standard Schema with a clear TypeError', async () => {
      const notASchema = {} as never;
      await expect(
        validate({ schema: notASchema, data: 1, target: 'response' })
      ).rejects.toThrow(
        new TypeError(
          'responseSchema is not a Standard Schema v1 schema (supported: Valibot >= 1.0, Zod >= 3.24, ArkType, ...)'
        )
      );
      await expect(safeValidate(notASchema, 1)).rejects.toThrow(
        /^schema is not a Standard Schema v1 schema/
      );
      await expect(safeValidate(null as never, 1)).rejects.toBeInstanceOf(
        TypeError
      );
    });

    it('awaits a promise from another realm instead of treating it as a result', async () => {
      const foreign = runInNewContext(
        '({ "~standard": { version: 1, vendor: "x", validate: () => Promise.resolve({ issues: [{ message: "bad" }] }) } })'
      );
      const result = foreign['~standard'].validate(1);
      expect(result instanceof Promise).toBe(false);

      await expect(
        validate({ schema: foreign, data: 1, target: 'body' })
      ).rejects.toBeInstanceOf(ValifetchError);
      await expect(safeValidate(foreign, 1)).resolves.toEqual({
        success: false,
        issues: [{ message: 'bad' }],
      });
    });
  });

  describe('safeValidate', () => {
    it('awaits an async schema', async () => {
      const schema = v.pipeAsync(
        v.string(),
        v.checkAsync(async (s) => s.length > 2, 'too short')
      );

      await expect(safeValidate(schema, 'abc')).resolves.toEqual({
        success: true,
        data: 'abc',
      });
      const failed = await safeValidate(schema, 'a');
      expect(failed.success).toBe(false);
    });

    describe('successful validation', () => {
      it('should return success result for valid data', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 123 };

        // Act
        const result = await safeValidate(schema, data);

        // Assert
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toEqual({ id: 123 });
        }
      });

      it('should transform data in success result', async () => {
        // Arrange
        const schema = v.pipe(
          v.string(),
          v.transform((s) => s.toUpperCase())
        );
        const data = 'hello';

        // Act
        const result = await safeValidate(schema, data);

        // Assert
        expect(result.success).toBe(true);
        if (result.success) {
          expect(result.data).toBe('HELLO');
        }
      });
    });

    describe('validation failures', () => {
      it('should return failure result for invalid data', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'not-a-number' };

        // Act
        const result = await safeValidate(schema, data);

        // Assert
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.issues.length).toBeGreaterThan(0);
        }
      });

      it('should not throw error', async () => {
        // Arrange
        const schema = v.object({ id: v.number() });
        const data = { id: 'invalid' };

        // Act & Assert
        await expect(safeValidate(schema, data)).resolves.toBeDefined();
      });

      it('should include issues in failure result', async () => {
        // Arrange
        const schema = v.object({
          id: v.number(),
          name: v.string(),
        });
        const data = { id: 'bad', name: 123 };

        // Act
        const result = await safeValidate(schema, data);

        // Assert
        expect(result.success).toBe(false);
        if (!result.success) {
          expect(result.issues.length).toBeGreaterThanOrEqual(2);
        }
      });
    });
  });
});
