import { connectDatabase, disconnectDatabase } from "../config/database.js";
import { Problem } from "../models/Problem.js";
import { TestCase } from "../models/TestCase.js";
import { logger } from "../utils/logger.js";

interface SeedProblem {
  slug: string;
  title: string;
  statement: string;
  difficulty: "Easy" | "Medium" | "Hard";
  tags: string[];
  timeLimitMs?: number;
  memoryLimitMb?: number;
  testCases: Array<{ input: string; expectedOutput: string; sample?: boolean }>;
}

const problems: SeedProblem[] = [
  {
    slug: "sum-two-numbers",
    title: "Sum of Two Numbers",
    statement:
      "Read two space-separated integers `a` and `b` from standard input and print their sum.",
    difficulty: "Easy",
    tags: ["math", "io"],
    testCases: [
      { input: "2 3\n", expectedOutput: "5\n", sample: true },
      { input: "10 20\n", expectedOutput: "30\n", sample: true },
      { input: "-5 5\n", expectedOutput: "0\n" },
      { input: "1000000 2000000\n", expectedOutput: "3000000\n" },
    ],
  },
  {
    slug: "reverse-string",
    title: "Reverse a String",
    statement: "Read a single line and print it reversed.",
    difficulty: "Easy",
    tags: ["strings"],
    testCases: [
      { input: "hello\n", expectedOutput: "olleh\n", sample: true },
      { input: "capsule\n", expectedOutput: "eluspac\n" },
      { input: "a\n", expectedOutput: "a\n" },
    ],
  },
  {
    slug: "fibonacci",
    title: "Nth Fibonacci Number",
    statement:
      "Read an integer `n` (0-indexed) and print the nth Fibonacci number, where F(0)=0 and F(1)=1.",
    difficulty: "Medium",
    tags: ["dp", "math"],
    timeLimitMs: 2000,
    testCases: [
      { input: "0\n", expectedOutput: "0\n", sample: true },
      { input: "1\n", expectedOutput: "1\n", sample: true },
      { input: "10\n", expectedOutput: "55\n" },
      { input: "20\n", expectedOutput: "6765\n" },
    ],
  },
];

async function seed() {
  await connectDatabase();

  for (const p of problems) {
    await Problem.deleteOne({ slug: p.slug });
    const problem = await Problem.create({
      slug: p.slug,
      title: p.title,
      statement: p.statement,
      difficulty: p.difficulty,
      tags: p.tags,
      timeLimitMs: p.timeLimitMs ?? 2000,
      memoryLimitMb: p.memoryLimitMb ?? 256,
    });
    await TestCase.deleteMany({ problem: problem._id });
    await TestCase.insertMany(
      p.testCases.map((tc, order) => ({
        problem: problem._id,
        input: tc.input,
        expectedOutput: tc.expectedOutput,
        sample: tc.sample ?? false,
        order,
      }))
    );
    logger.info("Seeded problem", { slug: p.slug, testCases: p.testCases.length });
  }

  await disconnectDatabase();
  logger.info("Seeding complete", { problems: problems.length });
}

seed().catch((err) => {
  logger.error("Seeding failed", { err: String(err) });
  process.exit(1);
});
