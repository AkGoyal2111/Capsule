import { Submission } from "../models/Submission.js";
import { Problem } from "../models/Problem.js";
import { HttpError } from "../middleware/error.js";
import { enqueueSubmission } from "../queue/queue.js";
import { toSubmissionUpdate } from "../socket/events.js";
import { Verdict, type LanguageId } from "../types/index.js";
import type { CreateSubmissionInput } from "../validation/schemas.js";

export async function createSubmission(input: CreateSubmissionInput) {
  const problem = await Problem.findOne({ slug: input.problemSlug }).lean();
  if (!problem) throw new HttpError(404, `Problem '${input.problemSlug}' not found`);

  const submission = await Submission.create({
    problem: problem._id,
    language: input.language as LanguageId,
    source: input.source,
    status: Verdict.Pending,
  });

  await enqueueSubmission(String(submission._id));

  return { id: String(submission._id), status: submission.status };
}

export async function getSubmission(id: string) {
  const submission = await Submission.findById(id).catch(() => null);
  if (!submission) throw new HttpError(404, "Submission not found");
  return toSubmissionUpdate(submission);
}
