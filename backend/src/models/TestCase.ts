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
    input: { type: String, required: true },
    expectedOutput: { type: String, required: true },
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
