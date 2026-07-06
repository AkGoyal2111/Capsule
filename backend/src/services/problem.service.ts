import { Problem } from "../models/Problem.js";
import { TestCase } from "../models/TestCase.js";
import { HttpError } from "../middleware/error.js";
import type { CreateProblemInput } from "../validation/schemas.js";

export async function listProblems() {
  const problems = await Problem.find().sort({ createdAt: 1 }).lean();
  return problems.map((p) => ({
    slug: p.slug,
    title: p.title,
    difficulty: p.difficulty,
    tags: p.tags,
  }));
}

/** Public problem view — includes sample test cases only. */
export async function getProblemBySlug(slug: string) {
  const problem = await Problem.findOne({ slug }).lean();
  if (!problem) throw new HttpError(404, "Problem not found");

  const samples = await TestCase.find({ problem: problem._id, sample: true })
    .sort({ order: 1, _id: 1 })
    .lean();

  return {
    slug: problem.slug,
    title: problem.title,
    statement: problem.statement,
    difficulty: problem.difficulty,
    tags: problem.tags,
    timeLimitMs: problem.timeLimitMs,
    memoryLimitMb: problem.memoryLimitMb,
    samples: samples.map((s) => ({ input: s.input, expectedOutput: s.expectedOutput })),
  };
}

export async function createProblem(input: CreateProblemInput) {
  const exists = await Problem.findOne({ slug: input.slug }).lean();
  if (exists) throw new HttpError(409, `Problem '${input.slug}' already exists`);

  const problem = await Problem.create({
    slug: input.slug,
    title: input.title,
    statement: input.statement,
    difficulty: input.difficulty ?? "Easy",
    tags: input.tags ?? [],
    timeLimitMs: input.timeLimitMs ?? 2000,
    memoryLimitMb: input.memoryLimitMb ?? 256,
  });

  // Roll back the problem if test-case insertion fails, so we never leave an
  // orphaned problem with zero test cases (which would make every submission
  // to it fail with "Problem has no test cases").
  try {
    await TestCase.insertMany(
      input.testCases.map((tc, order) => ({
        problem: problem._id,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        sample: tc.sample ?? false,
        order,
      }))
    );
  } catch (err) {
    await Problem.deleteOne({ _id: problem._id });
    throw new HttpError(400, `Failed to create test cases: ${err instanceof Error ? err.message : String(err)}`);
  }

  return { slug: problem.slug, id: String(problem._id) };
}
