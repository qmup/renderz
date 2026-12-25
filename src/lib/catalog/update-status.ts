import { z } from "zod";

const catalogUpdatePhaseSchema = z.enum([
  "idle",
  "syncing",
  "ingesting",
  "done",
  "error",
]);

export const catalogUpdateStatusSchema = z.object({
  running: z.boolean(),
  phase: catalogUpdatePhaseSchema,
  discovered: z.number().int().nonnegative(),
  processed: z.number().int().nonnegative(),
  succeeded: z.number().int().nonnegative(),
  remaining: z.number().int().nonnegative(),
  total: z.number().int().nonnegative(),
  message: z.string().optional(),
  error: z.string().optional(),
});
export type CatalogUpdateStatus = z.infer<typeof catalogUpdateStatusSchema>;

export const idleCatalogUpdateStatus: CatalogUpdateStatus = {
  running: false,
  phase: "idle",
  discovered: 0,
  processed: 0,
  succeeded: 0,
  remaining: 0,
  total: 0,
};
