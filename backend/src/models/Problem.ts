import { Schema, model, type InferSchemaType, Types } from "mongoose";

/**
 * A judged problem. Time/memory limits here override the engine defaults for
 * every submission to this problem.
 */
const problemSchema = new Schema(
  {
    slug: { type: String, required: true, unique: true, index: true },
    title: { type: String, required: true },
    statement: { type: String, required: true },
    difficulty: {
      type: String,
      enum: ["Easy", "Medium", "Hard"],
      default: "Easy",
    },
    tags: { type: [String], default: [] },
    /** Per-problem wall-clock limit in milliseconds. */
    timeLimitMs: { type: Number, default: 2000, min: 100, max: 15000 },
    /** Per-problem memory limit in megabytes. */
    memoryLimitMb: { type: Number, default: 256, min: 16, max: 1024 },
  },
  { timestamps: true }
);

export type ProblemDoc = InferSchemaType<typeof problemSchema> & { _id: Types.ObjectId };

export const Problem = model("Problem", problemSchema);
