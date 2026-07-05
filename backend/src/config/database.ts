import mongoose from "mongoose";
import { env } from "./env.js";
import { logger } from "../utils/logger.js";

mongoose.set("strictQuery", true);

export async function connectDatabase(uri: string = env.mongoUri): Promise<typeof mongoose> {
  if (mongoose.connection.readyState === 1) return mongoose;
  await mongoose.connect(uri);
  logger.info("MongoDB connected", { uri: redact(uri) });
  return mongoose;
}

export async function disconnectDatabase(): Promise<void> {
  await mongoose.disconnect();
  logger.info("MongoDB disconnected");
}

/** Hide credentials if a connection string ever contains them. */
function redact(uri: string): string {
  return uri.replace(/\/\/([^@]+)@/, "//***@");
}
