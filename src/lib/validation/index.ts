export * from "./auth";
export * from "./profile";
export * from "./order";

import type { ZodError } from "zod";

/** Turn a Zod error into { field: [messages] } for showing under each input. */
export function fieldErrorsFrom(error: ZodError) {
  return error.flatten().fieldErrors as Record<string, string[] | undefined>;
}
