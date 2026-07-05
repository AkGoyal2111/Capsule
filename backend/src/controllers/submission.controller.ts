import type { Request, Response } from "express";
import { createSubmissionSchema } from "../validation/schemas.js";
import * as submissionService from "../services/submission.service.js";

export async function create(req: Request, res: Response) {
  const input = createSubmissionSchema.parse(req.body);
  const result = await submissionService.createSubmission(input);
  res.status(202).json(result);
}

export async function getById(req: Request, res: Response) {
  const submission = await submissionService.getSubmission(req.params.id);
  res.json({ submission });
}
