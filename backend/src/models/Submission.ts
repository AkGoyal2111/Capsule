import { Schema, model, type InferSchemaType, type HydratedDocument } from "mongoose";
import { Verdict } from "../types/index.js";
import { SUPPORTED_LANGUAGE_IDS } from "../config/languages.js";

const testCaseResultSchema = new Schema(
  {
    index: { type: Number, required: true },
    verdict: { type: String, enum: Object.values(Verdict), required: true },
    timeMs: { type: Number, default: 0 },
    memoryKb: { type: Number, default: 0 },
    message: { type: String },
  },
  { _id: false }
);

const submissionSchema = new Schema(
  {
    problem: { type: Schema.Types.ObjectId, ref: "Problem", required: true, index: true },
    language: { type: String, enum: SUPPORTED_LANGUAGE_IDS, required: true },
    source: { type: String, required: true },
    status: {
      type: String,
      enum: Object.values(Verdict),
      default: Verdict.Pending,
      index: true,
    },
    /** Per-test-case breakdown, filled in as the submission is judged. */
    results: { type: [testCaseResultSchema], default: [] },
    /** Aggregate stats over the test cases that ran. */
    passedCount: { type: Number, default: 0 },
    totalCount: { type: Number, default: 0 },
    maxTimeMs: { type: Number, default: 0 },
    maxMemoryKb: { type: Number, default: 0 },
    /** Compiler/runtime message surfaced to the user for failed submissions. */
    message: { type: String },
    startedAt: { type: Date },
    finishedAt: { type: Date },
  },
  { timestamps: true }
);

export type SubmissionDoc = HydratedDocument<InferSchemaType<typeof submissionSchema>>;

export const Submission = model("Submission", submissionSchema);
