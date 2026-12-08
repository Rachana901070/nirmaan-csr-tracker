
// One import point for forms and API routes: import { progressUpdateSchema, parseJson } from "@/lib/validation".
import { z } from "zod";

export * from "./common";
export * from "./progress-update";
export * from "./milestone";
export * from "./project";
export * from "./project-donor";
export * from "./donor-update";

export type FieldErrors = Record<string, string[] | undefined>;

/** Thrown by parseJson(); apiError() turns it into a 400 with per-field messages. */
export class ValidationError extends Error {
  constructor(
    public fieldErrors: FieldErrors,
    public formErrors: string[] = [],
  ) {
    super(formErrors[0] ?? Object.values(fieldErrors).flat()[0] ?? "Some details need fixing.");
  }
}

/** Per-field messages in the shape forms use: { note: ["A short note is required."] }. */
export function fieldErrorsOf(error: z.ZodError): { fieldErrors: FieldErrors; formErrors: string[] } {
  const flat = z.flattenError(error);
  return { fieldErrors: flat.fieldErrors as FieldErrors, formErrors: flat.formErrors };
}

/** For API routes: read the JSON body and validate it, or throw ValidationError. */
export async function parseJson<T extends z.ZodType>(request: Request, schema: T): Promise<z.infer<T>> {
  const body = await request.json().catch(() => {
    throw new ValidationError({}, ["The request body must be JSON."]);
  });
  const result = schema.safeParse(body);
  if (!result.success) {
    const { fieldErrors, formErrors } = fieldErrorsOf(result.error);
    throw new ValidationError(fieldErrors, formErrors);
  }
  return result.data;
}

export * from "./donor";
