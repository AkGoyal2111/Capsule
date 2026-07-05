import { Router } from "express";
import { asyncHandler } from "../middleware/error.js";
import * as problems from "../controllers/problem.controller.js";
import * as submissions from "../controllers/submission.controller.js";
import { SUPPORTED_LANGUAGE_IDS } from "../config/languages.js";

export const router = Router();

router.get("/health", (_req, res) => {
  res.json({ status: "ok", languages: SUPPORTED_LANGUAGE_IDS });
});

router.get("/problems", asyncHandler(problems.list));
router.post("/problems", asyncHandler(problems.create));
router.get("/problems/:slug", asyncHandler(problems.getBySlug));

router.post("/submissions", asyncHandler(submissions.create));
router.get("/submissions/:id", asyncHandler(submissions.getById));
