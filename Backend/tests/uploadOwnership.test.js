// A student may only submit files from their own Blob folder, so nobody can list or delete a
// classmate's file. Runs against an in-memory MongoDB and a stand-in for the Vercel Blob API.
import { test, before, after, beforeEach } from "node:test";
import assert from "node:assert/strict";
import http from "node:http";
import { MongoMemoryServer } from "mongodb-memory-server";
import mongoose from "mongoose";
import jwt from "jsonwebtoken";

let mongo, server, blobApi, base, Material, s1, s2, t1, linkOnly, takesFiles;
let deleted = [];
const HOST = "https://teststore.public.blob.vercel-storage.com";
const fileOf = (user, name = "a.pdf") => `${HOST}/materials/EEE-2024/${user._id}/${name}`;

const post = async (path, body) => {
  const res = await fetch(base + path, {
    method: "POST",
    headers: { "content-type": "application/json", authorization: `Bearer ${t1}` },
    body: JSON.stringify(body),
  });
  return { status: res.status, body: await res.json() };
};
const submit = (fileUrl, subject, title = "Notes") => post("/upload", { title, type: "note", subjectId: subject._id, fileUrl });

before(async () => {
  blobApi = http.createServer((req, res) => {
    let raw = "";
    req.on("data", (c) => (raw += c));
    req.on("end", () => {
      res.setHeader("content-type", "application/json");
      if (req.method === "POST") {
        deleted.push(...JSON.parse(raw).urls);
        return res.end("null");
      }
      const url = new URL(req.url, "http://x").searchParams.get("url");
      res.end(JSON.stringify({ url, downloadUrl: url, pathname: "x", size: 1, contentType: "application/pdf", contentDisposition: "", cacheControl: "", uploadedAt: new Date().toISOString(), etag: "x" }));
    });
  });
  await new Promise((r) => blobApi.listen(0, "127.0.0.1", r));
  process.env.VERCEL_BLOB_API_URL = `http://127.0.0.1:${blobApi.address().port}`;
  process.env.BLOB_READ_WRITE_TOKEN = "vercel_blob_rw_teststore_fake";
  mongo = await MongoMemoryServer.create();
  process.env.MONGO_URI = mongo.getUri("preptrack-test");
  process.env.JWT_SECRET = "test-secret-for-uploads";
  process.env.VERCEL = "1"; // don't start the normal listener
  process.env.FILE_UPLOAD_SEMESTERS = "6";
  const { default: app } = await import("../server.js");
  const { default: User } = await import("../models/User.js");
  const { default: Subject } = await import("../models/Subject.js");
  ({ default: Material } = await import("../models/Material.js"));
  await mongoose.connect(process.env.MONGO_URI);
  const mk = (n) => User.create({ name: `s${n}`, email: `s${n}@x.test`, rollNumber: `AM.EN.U4EEE2400${n}`, branch: "EEE", batch: 2024, password: "x" });
  s1 = await mk(1);
  s2 = await mk(2);
  t1 = jwt.sign({ id: s1._id }, process.env.JWT_SECRET);
  linkOnly = await Subject.create({ name: "Old", semester: 1, branch: "EEE", batch: 2024 });
  takesFiles = await Subject.create({ name: "New", semester: 6, branch: "EEE", batch: 2024 });
  server = app.listen(0);
  base = `http://127.0.0.1:${server.address().port}/api`;
});

after(async () => {
  server?.close();
  blobApi?.close();
  await mongoose.disconnect();
  await mongo?.stop();
});

beforeEach(async () => {
  deleted = [];
  await Material.deleteMany({});
});

test("a classmate's file can be neither deleted nor listed", async () => {
  const urls = [
    fileOf(s2),
    `${HOST}/materials/EEE-2024/old-layout.pdf`, // uploaded before folders were per student
    `${HOST}/materials/EEE-2024/${s1._id}%2F..%2F${s2._id}%2Fa.pdf`,
    `${HOST}/materials/EEE-2024/${s1._id}/%`,
  ];
  for (const url of urls)
    for (const subject of [linkOnly, takesFiles]) {
      const r = await submit(url, subject);
      assert.equal(r.status, 400, url);
      assert.match(r.body.message, /couldn't be verified/);
    }
  assert.deepEqual(deleted, []);
  assert.equal(await Material.countDocuments(), 0);
});

test("the student's own unlisted file is cleaned up when the semester takes links only", async () => {
  assert.equal((await submit(fileOf(s1), linkOnly)).status, 400);
  assert.deepEqual(deleted, [fileOf(s1)]);
});

test("the student's own file is listed, and a listed file is not cleaned up", async () => {
  assert.equal((await submit(fileOf(s1), takesFiles)).status, 201);
  assert.equal((await submit(fileOf(s1), linkOnly)).status, 400);
  assert.deepEqual(deleted, []);
});

test("upload permission is only given for the student's own folder", async () => {
  const ask = (pathname) => post("/upload/blob-token", { type: "blob.generate-client-token", payload: { pathname, callbackUrl: "", clientPayload: null, multipart: false } });
  assert.equal((await ask(`materials/EEE-2024/${s1._id}/a.pdf`)).status, 200);
  assert.equal((await ask(`materials/EEE-2024/${s2._id}/a.pdf`)).status, 400);
  assert.equal((await ask("materials/EEE-2024/a.pdf")).status, 400);
});
