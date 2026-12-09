// Writes docs/owner-report.openapi.json from utils/reporting/openapi.js (no database needed):
//   node scripts/writeOpenApi.js [https://your-domain]
import { writeFileSync } from "node:fs";
import { openApiSpec } from "../utils/reporting/openapi.js";

const origin = process.argv[2] || "https://<your-preptrack-domain>";
const out = new URL("../../docs/owner-report.openapi.json", import.meta.url);
writeFileSync(out, JSON.stringify(openApiSpec(origin), null, 2) + "\n");
console.log("Wrote", out.pathname);
