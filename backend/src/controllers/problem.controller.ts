import type { Request, Response } from "express";
import { createProblemSchema } from "../validation/schemas.js";
import * as problemService from "../services/problem.service.js";

export async function list(_req: Request, res: Response) {
  const problems = await problemService.listProblems();
  res.json({ problems });
}

export async function getBySlug(req: Request, res: Response) {
  const problem = await problemService.getProblemBySlug(req.params.slug);
  res.json({ problem });
}

export async function create(req: Request, res: Response) {
  const input = createProblemSchema.parse(req.body);
  const result = await problemService.createProblem(input);
  res.status(201).json(result);
}
