import { Schema, model, type InferSchemaType, Types } from "mongoose";

/**
 * A single input/expected-output pair for a problem.
 *
 * `hidden` test cases are used for judging but never exposed through the public
 * API — only `sample` cases are returned to clients so they can see examples.
 */
const testCaseSchema = new Schema(
  {
    problem: { type: Schema.Types.ObjectId, ref: "Problem", required: true, index: true },
    // `required: true` on a String rejects "" — but empty stdin (a program that
    // reads no input) and empty expected output are both legitimate, so default
    // to "" instead. Presence is already enforced at the API layer by Zod.
    input: { type: String, default: "" },
    expectedOutput: { type: String, default: "" },
    /** Sample cases are shown to users; non-sample cases are hidden. */
    sample: { type: Boolean, default: false },
    /** Ordering within the problem. */
    order: { type: Number, default: 0 },
  },
  { timestamps: true }
);

testCaseSchema.index({ problem: 1, order: 1 });

export type TestCaseDoc = InferSchemaType<typeof testCaseSchema> & { _id: Types.ObjectId };

export const TestCase = model("TestCase", testCaseSchema);
