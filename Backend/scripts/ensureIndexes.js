// Creates the indexes the models declare and the database lacks (never drops one).
// Production does this in the daily cron; run it by hand to have them sooner.
//   npm run ensure-indexes
import "../config/env.js";
import { readdir } from "fs/promises";
import mongoose from "mongoose";
import connectDB, { ensureIndexes } from "../config/db.js";

try {
  const dir = new URL("../models/", import.meta.url);
  for (const f of await readdir(dir)) if (f.endsWith(".js")) await import(new URL(f, dir));
  await connectDB();
  console.log("Indexes:", JSON.stringify(await ensureIndexes()));
} catch (err) {
  console.error("Failed:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
