import express, { type Express } from "express";
import cors from "cors";
import { env } from "./config/env.js";
import { router } from "./routes/index.js";
import { errorHandler, notFound } from "./middleware/error.js";

/** Build the Express app. Separated from server bootstrap so tests can mount it. */
export function createApp(): Express {
  const app = express();

  app.use(cors({ origin: env.corsOrigin }));
  app.use(express.json({ limit: "1mb" }));

  app.use("/api", router);

  app.use(notFound);
  app.use(errorHandler);

  return app;
}
