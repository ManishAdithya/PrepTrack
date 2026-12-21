import { existsSync, readFileSync } from "fs";
import path from "path";
import { fileURLToPath } from "url";

const keyPath = path.join(path.dirname(fileURLToPath(import.meta.url)), "serviceAccountKey.json");

// Firebase is optional: without a service-account key, uploads are stored on this
// computer instead (see uploadController.js) and the bucket is null.
// Its SDK is large, so it is loaded on the first upload that needs it, never at start-up.
let bucket;
export default async function getBucket() {
  if (bucket !== undefined) return bucket;
  if (!existsSync(keyPath)) return (bucket = null);
  const { default: admin } = await import("firebase-admin");
  if (bucket) return bucket; // another upload set it up meanwhile
  admin.initializeApp({
    credential: admin.credential.cert(JSON.parse(readFileSync(keyPath))),
    storageBucket: process.env.FIREBASE_STORAGE_BUCKET || "preptrack-bde72.firebasestorage.app",
  });
  return (bucket = admin.storage().bucket());
}
