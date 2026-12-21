// config/db.js
import mongoose from "mongoose";
import { noteDbConnectError } from "../utils/analytics/metrics.js";

// One shared connection. On Vercel each warm function instance reuses it between requests
// instead of opening a new connection every time.
let connecting = null;

const options = () => ({
  serverSelectionTimeoutMS: 10000,
  // By default Mongoose sends a createCollection and every createIndex the moment it connects. In
  // production that put dozens of commands ahead of the first student requests on every cold start,
  // so there the daily cron (or `npm run ensure-indexes`) creates them instead: see ensureIndexes.
  autoCreate: !process.env.VERCEL,
  autoIndex: !process.env.VERCEL,
  // The dashboard opens with several requests at once: let more than the default 2 sockets connect together
  maxConnecting: 5,
  maxPoolSize: 10,
  // A paused function's idle sockets are silently dropped by the network after about 6 minutes.
  // Replace them before that rather than sending a request down a dead one.
  maxIdleTimeMS: 4 * 60 * 1000,
});

const connectDB = async () => {
  if (mongoose.connection.readyState === 1) return mongoose.connection;
  if (!connecting) {
    if (!process.env.MONGO_URI) throw new Error("MONGO_URI is not set");
    connecting = mongoose
      .connect(process.env.MONGO_URI, options())
      .then((m) => {
        console.log("✅ MongoDB Connected");
        return m.connection;
      })
      .catch((err) => {
        connecting = null; // let the next request try again
        noteDbConnectError(); // counted for Technical health once the database is back
        console.error("❌ MongoDB Connection Failed", err.message);
        throw err;
      });
  }
  return connecting;
};

// Create any index the models declare that the database doesn't have yet. Existing ones are left
// alone and nothing is ever dropped, so it is safe to run at any time.
export async function ensureIndexes() {
  const out = { models: 0, failed: [] };
  for (const model of Object.values(mongoose.models)) {
    try {
      await model.createIndexes();
      out.models++;
    } catch (err) {
      out.failed.push(model.modelName);
      console.error(`Index creation failed for ${model.modelName}:`, err.message);
    }
  }
  return out;
}

export default connectDB;
