// Recover analytics history from records the database already has (sign-ins, activity rows, uploads,
// forum posts, feedback, old push subscription labels). Safe to run any number of times: it only
// adds days that the records prove, and never deletes or changes existing data.
//   npm run backfill-analytics
import "../config/env.js";
import mongoose from "mongoose";
import connectDB from "../config/db.js";
import { backfillAnalytics } from "../utils/analytics/engagement.js";

try {
  await connectDB();
  const result = await backfillAnalytics();
  console.log("Analytics backfill done:", JSON.stringify(result, null, 2));
} catch (err) {
  console.error("Backfill failed:", err.message);
  process.exitCode = 1;
} finally {
  await mongoose.disconnect();
}
