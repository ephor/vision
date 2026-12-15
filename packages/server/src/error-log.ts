import { ValidationError } from 'elysia'

/**
 * Reduces an error to a message and stack without the whole rejected request body.
 *
 * Keeps each validation issue's path and message only: Elysia puts the body in the error's
 * message, stack and issue `summary`. Valibot and Zod 3 enum messages still quote the field value.
 *
 * @param error - Error raised during request handling.
 * @returns Message without the rejected body, plus the stack for ordinary errors.
 */
export function summarizeError(error: unknown): { message: string; stack?: string } {
  if (error instanceof ValidationError) {
    const issues = error.all.map((i) => `${i.path}: ${i.message}`).join('; ')
    return { message: `validation on=${error.type} ${issues}` }
  }
  if (error instanceof Error) return { message: error.message, stack: error.stack }
  return { message: String(error) }
}
