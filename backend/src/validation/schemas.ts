import { z } from "zod";
import { SUPPORTED_LANGUAGE_IDS } from "../config/languages.js";

export const createSubmissionSchema = z.object({
  problemSlug: z.string().min(1),
  language: z.enum(SUPPORTED_LANGUAGE_IDS as [string, ...string[]]),
  source: z.string().min(1).max(64 * 1024, "Source too large (64 KB max)"),
});
export type CreateSubmissionInput = z.infer<typeof createSubmissionSchema>;

const testCaseSchema = z.object({
  input: z.string(),
  expectedOutput: z.string(),
  sample: z.boolean().optional(),
});

export const createProblemSchema = z.object({
  slug: z
    .string()
    .min(1)
    .max(80)
    .regex(/^[a-z0-9-]+$/, "slug must be lowercase alphanumeric with dashes"),
  title: z.string().min(1).max(200),
  statement: z.string().min(1),
  difficulty: z.enum(["Easy", "Medium", "Hard"]).optional(),
  tags: z.array(z.string()).optional(),
  timeLimitMs: z.number().int().min(100).max(15000).optional(),
  memoryLimitMb: z.number().int().min(16).max(1024).optional(),
  testCases: z.array(testCaseSchema).min(1, "at least one test case is required"),
});
export type CreateProblemInput = z.infer<typeof createProblemSchema>;
