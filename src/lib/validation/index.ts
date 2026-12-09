export * from "./auth";
export * from "./profile";
export * from "./order";
export * from "./admin";

import { z, type ZodError } from "zod";

/** Turn a Zod error into { field: [messages] } for showing under each input. */
export function fieldErrorsFrom(error: ZodError) {
  return z.flattenError(error).fieldErrors as Record<string, string[] | undefined>;
}
