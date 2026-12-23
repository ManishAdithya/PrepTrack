import fs from "fs/promises";
import path from "path";
import { fileURLToPath } from "url";
import getBucket from "../config/firebase.js";
import Material from "../models/Material.js";
import mongoose from "mongoose";
import { getRules, scopeOf } from "../config/community.js";
import { awardApprovalPoints, getScore } from "../utils/points.js";
import Subject from "../models/Subject.js";
import Leaderboard from "../models/Leaderboard.js";
import { POINTS } from "../config/community.js";
import { pushToUser } from "../utils/push.js";
import { runInBackground } from "../utils/background.js";

// Only uploads need multer and the Blob SDK. They are loaded when one arrives, so that every other
// request doesn't wait for them when a new server instance starts.
const blob = () => import("@vercel/blob");
const blobClient = () => import("@vercel/blob/client");

// Vercel Blob is used once a Blob store is connected to the project on Vercel.
// The browser then uploads files straight to Blob, so large PDFs aren't limited by Vercel's request size.
// Newer stores connect with BLOB_STORE_ID (signed in through Vercel OIDC) and use presigned uploads;
// older ones connect with BLOB_READ_WRITE_TOKEN and use client tokens.
export const BLOB_FLOW = () =>
  process.env.BLOB_READ_WRITE_TOKEN ? "token" : process.env.BLOB_STORE_ID ? "presigned" : null;
export const BLOB_ENABLED = () => !!BLOB_FLOW();
const MAX_UPLOAD_MB = () => getRules().maxUploadMb;
const ALLOWED_TYPES = [
  "application/pdf",
  "application/vnd.ms-powerpoint",
  "application/vnd.openxmlformats-officedocument.presentationml.presentation",
  "application/msword",
  "application/vnd.openxmlformats-officedocument.wordprocessingml.document",
  "image/*",
  "text/plain",
];
// Each student's files go in their own folder: materials/<batch>/<user id>/<file>.
// The folder is how the server knows whose file it is, so nobody can submit (or delete) a classmate's.
const blobFolder = (user) => `materials/${user.branch}-${user.batch}/${user.id}/`;

// ===============================
// VERCEL BLOB: give the logged-in browser a one-time permission to upload one file
// ===============================
export const getBlobUploadToken = async (req, res) => {
  if (!BLOB_ENABLED()) return res.status(503).json({ message: "File storage isn't set up yet." });
  const limits = { allowedContentTypes: ALLOWED_TYPES, maximumSizeInBytes: MAX_UPLOAD_MB() * 1024 * 1024 };
  const checkPath = (pathname) => {
    if (!pathname.startsWith(blobFolder(req.user)) || pathname.includes("..")) throw new Error("Invalid upload path");
  };
  try {
    if (BLOB_FLOW() === "presigned") {
      // Permission to PUT exactly this one path, for 15 minutes
      const [{ issueSignedToken }, { handleUploadPresigned }] = await Promise.all([blob(), blobClient()]);
      const result = await handleUploadPresigned({
        body: req.body,
        request: req,
        getSignedToken: async (pathname) => {
          checkPath(pathname);
          const token = await issueSignedToken({
            pathname,
            operations: ["put"],
            validUntil: Date.now() + 15 * 60 * 1000,
            ...limits,
          });
          return { token, urlOptions: { ...limits } };
        },
      });
      return res.json(result);
    }

    const { handleUpload } = await blobClient();
    const result = await handleUpload({
      body: req.body,
      request: req,
      onBeforeGenerateToken: async (pathname) => {
        checkPath(pathname);
        return limits;
      },
    });
    res.json(result);
  } catch (err) {
    res.status(400).json({ message: err.message });
  }
};

// A blob URL is accepted only if it's in this student's own folder of OUR Blob store
async function verifyBlobUrl(fileUrl, user) {
  let url, pathname;
  try {
    url = new URL(fileUrl);
    pathname = decodeURIComponent(url.pathname);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || !url.hostname.endsWith(".public.blob.vercel-storage.com")) return false;
  if (!pathname.startsWith("/" + blobFolder(user)) || pathname.includes("..")) return false;
  try {
    const { head } = await blob();
    await head(fileUrl); // fails unless the file exists in the store our token belongs to
    return true;
  } catch {
    return false;
  }
}

// A link a student pasted instead of a file (big scans on Google Drive, OneDrive, …): https only
export function cleanLink(raw) {
  const s = String(raw || "").trim();
  if (!s || s.length > 2000) return null;
  let url;
  try {
    url = new URL(s);
  } catch {
    return null;
  }
  if (url.protocol !== "https:" || !url.hostname.includes(".") || url.username || url.password) return null;
  return url.toString();
}

// A material inside the user's own branch + batch, or null (other batches' uploads answer "not found")
const findInScope = (id, user) =>
  mongoose.isValidObjectId(id) ? Material.findOne({ _id: id, ...scopeOf(user) }) : null;

// Where uploads go when Firebase isn't configured (Backend/storage)
export const LOCAL_STORAGE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "..", "storage");

// A file sent to this server (local development) is kept in memory; anything else passes straight through
export const upload = async (req, res, next) => {
  if (!req.is("multipart/form-data")) return next();
  const { default: multer } = await import("multer");
  multer({ storage: multer.memoryStorage(), limits: { fileSize: MAX_UPLOAD_MB() * 1024 * 1024 } }).single("file")(req, res, (err) => {
    if (err?.code === "LIMIT_FILE_SIZE") return res.status(413).json({ message: `Files must be under ${MAX_UPLOAD_MB()} MB.` });
    next(err);
  });
};

const escapeRegex = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");

// Shape a material for students: counts instead of raw voter lists
const forStudent = (m, userId) => {
  const { upvotes = [], reports = [], ...rest } = m;
  return {
    ...rest,
    upvoteCount: upvotes.length,
    upvoted: upvotes.some((id) => String(id) === String(userId)),
    reported: reports.some((r) => String(r.userId) === String(userId)),
  };
};

// ===============================
// UPLOAD MATERIAL
// ===============================
export const uploadMaterial = async (req, res) => {
  try {
    const { title, type, examDate } = req.body;
    // Always the uploader's own branch + batch (never taken from the request)
    const { branch, batch } = scopeOf(req.user);

    // The material is either a link the student pasted, or a file that arrives as multipart
    // (local development) or as a Vercel Blob URL the browser already uploaded to
    const wantsLink = !req.file && req.body.link !== undefined;
    const linkUrl = wantsLink ? cleanLink(req.body.link) : null;
    if (wantsLink && !linkUrl) {
      return res.status(400).json({ message: "Paste a full link starting with https://" });
    }
    const blobUrl = !req.file && !wantsLink && BLOB_ENABLED() ? req.body.fileUrl : null;
    if (!req.file && !blobUrl && !linkUrl) {
      return res.status(400).json({ message: "No file uploaded" });
    }
    if (blobUrl && !(await verifyBlobUrl(blobUrl, req.user))) {
      return res.status(400).json({ message: "That file upload couldn't be verified. Please upload it again." });
    }
    if (!title || !String(title).trim()) {
      return res.status(400).json({ message: "Please give the material a title." });
    }
    if (!["note", "ppt", "pyq", "other"].includes(type)) {
      return res.status(400).json({ message: "Pick what kind of file it is." });
    }
    // every upload is filed under one of the class's subjects (made by the CR)
    const subject = mongoose.isValidObjectId(req.body.subjectId)
      ? await Subject.findOne({ _id: req.body.subjectId, branch, batch })
      : null;
    if (!subject) {
      return res.status(400).json({ message: "Pick the semester and subject this belongs to." });
    }
    // older semesters take links only, to save storage
    if (!linkUrl && !getRules().fileSemesters.includes(subject.semester)) {
      // don't keep a file we won't list (verifyBlobUrl made sure it's the student's own), unless it is already listed
      if (blobUrl && !(await Material.exists({ fileUrl: blobUrl }))) await blob().then(({ del }) => del(blobUrl)).catch(() => {});
      return res.status(400).json({ message: `S${subject.semester} only takes links. Put the file on Google Drive and share the link.` });
    }

    // block exact duplicates (same title in the same subject)
    const duplicate = await Material.findOne({
      branch,
      batch,
      subjectId: subject._id,
      title: { $regex: `^${escapeRegex(title.trim())}$`, $options: "i" },
      status: { $ne: "rejected" },
    });
    if (duplicate) {
      return res.status(409).json({ message: "A material with this title already exists." });
    }

    const bucket = req.file ? await getBucket() : null;
    const filename = req.file ? `${Date.now()}-${req.file.originalname.replace(/[^\w.-]+/g, "_")}` : null;
    let fileUrl;

    if (linkUrl) {
      fileUrl = linkUrl;
    } else if (blobUrl) {
      fileUrl = blobUrl;
    } else if (process.env.VERCEL) {
      // Vercel has no permanent disk, so local storage isn't an option there
      return res.status(503).json({ message: "File storage isn't set up yet." });
    } else if (bucket) {
      const { v4: uuidv4 } = await import("uuid");
      const file = bucket.file(filename);
      await file.save(req.file.buffer, {
        metadata: {
          contentType: req.file.mimetype,
          metadata: { firebaseStorageDownloadTokens: uuidv4() },
        },
        public: true,
      });
      fileUrl = `https://storage.googleapis.com/${bucket.name}/${filename}`;
    } else {
      // No Firebase configured: keep the file on this computer, served by server.js at /files
      await fs.mkdir(LOCAL_STORAGE_DIR, { recursive: true });
      await fs.writeFile(path.join(LOCAL_STORAGE_DIR, filename), req.file.buffer);
      fileUrl = `${process.env.BACKEND_URL || "http://localhost:5000"}/files/${filename}`;
    }

    // auto release logic
    let releaseDate = new Date();
    if (examDate) {
      const exam = new Date(examDate);
      if (type === "note" || type === "ppt") {
        releaseDate = new Date(exam.getTime() - 7 * 24 * 60 * 60 * 1000);
      } else if (type === "pyq") {
        releaseDate = new Date(exam.getTime() - 2 * 24 * 60 * 60 * 1000);
      }
    }

    // trusted uploaders (enough XP) skip the review queue
    const trusted = (await getScore(req.user.id)) >= getRules().trustedXp;

    const material = new Material({
      title: title.trim(),
      branch,
      batch,
      semester: subject.semester,
      subjectId: subject._id,
      subject: subject.name,
      type,
      uploadedBy: req.user.name,
      uploaderId: req.user.id,
      releaseDate,
      fileUrl,
      isLink: !!linkUrl,
      status: trusted ? "approved" : "pending",
      approvedBy: trusted ? "trusted" : "",
    });

    // points only count once the material is approved
    if (trusted) await awardApprovalPoints(material);
    await material.save();

    res.status(201).json({
      message: trusted ? "Uploaded and published!" : "Uploaded! It goes live once approved.",
      autoApproved: trusted,
      material: forStudent(material.toObject(), req.user.id),
    });

  } catch (err) {
    console.error("Upload Error:", err);
    res.status(500).json({ message: "Error uploading material", error: err.message });
  }
};

// ===============================
// STUDENT: GET AVAILABLE MATERIALS
// ===============================
export const getAvailableMaterials = async (req, res) => {
  try {
    const materials = await Material.find({
      ...scopeOf(req.user),

      // Students can see ONLY: pending, approved, revision (not rejected or reported)
      status: { $in: ["approved", "pending", "revision"] },

      releaseDate: { $lte: Date.now() },
    })
      .sort({ releaseDate: -1 })
      .lean();

    res.status(200).json(materials.map((m) => forStudent(m, req.user.id)));
  } catch (err) {
    console.error("Fetch Materials Error:", err);
    res.status(500).json({ message: "Error fetching materials" });
  }
};

// The uploader hears when their upload goes live (and what it earned)
const pushLive = (m, how) =>
  runInBackground("Upload notification", () =>
    pushToUser(m.uploaderId, {
      title: "Your upload is live",
      body: `${m.title}: ${how}. +${POINTS[m.type] || 10} XP`,
      url: "/resources",
      tag: `live-${m._id}`,
    })
  );

// ===============================
// STUDENT: TOGGLE UPVOTE
// ===============================
export const toggleUpvote = async (req, res) => {
  try {
    const material = await findInScope(req.params.id, req.user);
    if (!material) return res.status(404).json({ message: "Material not found" });

    if (String(material.uploaderId) === String(req.user.id)) {
      return res.status(400).json({ message: "You can't upvote your own upload." });
    }

    const already = material.upvotes.some((id) => String(id) === String(req.user.id));
    if (already) material.upvotes.pull(req.user.id);
    else material.upvotes.push(req.user.id);

    // enough classmates vouched for it -> it goes live
    let communityApproved = false;
    if (material.status === "pending" && material.upvotes.length >= getRules().approveUpvotes) {
      material.status = "approved";
      material.approvedBy = "community";
      await awardApprovalPoints(material);
      communityApproved = true;
    }

    await material.save();
    if (communityApproved) pushLive(material, `${material.upvotes.length} classmates marked it Helpful`);
    res.json({
      upvoted: !already,
      upvoteCount: material.upvotes.length,
      status: material.status,
      communityApproved,
    });
  } catch (err) {
    console.error("Upvote Error:", err);
    res.status(500).json({ message: "Error updating upvote" });
  }
};

// ===============================
// STUDENT: REPORT MATERIAL
// ===============================
export const reportMaterial = async (req, res) => {
  try {
    const reason = String(req.body.reason || "").trim();
    if (!reason) return res.status(400).json({ message: "Please give a reason." });

    const material = await findInScope(req.params.id, req.user);
    if (!material) return res.status(404).json({ message: "Material not found" });

    if (material.reports.some((r) => String(r.userId) === String(req.user.id))) {
      return res.status(400).json({ message: "You already reported this." });
    }

    material.reports.push({ userId: req.user.id, reason });

    // too many reports -> hide it until a moderator looks at it
    if (material.reports.length >= getRules().hideReports && material.status !== "rejected") {
      material.status = "reported";
    }

    await material.save();
    res.json({ reported: true, status: material.status });
  } catch (err) {
    console.error("Report Error:", err);
    res.status(500).json({ message: "Error reporting material" });
  }
};

// ===============================
// ADMIN: GET ALL MATERIALS
// ===============================
export const getAllMaterials = async (req, res) => {
  try {
    // A CR reviews only their own batch's uploads
    const materials = await Material.find(scopeOf(req.user)).sort({ createdAt: -1 }).lean();
    res.status(200).json(
      materials.map(({ upvotes = [], ...m }) => ({ ...m, upvoteCount: upvotes.length }))
    );
  } catch (err) {
    console.error("Get All Materials Error:", err);
    res.status(500).json({ message: "Error fetching all materials" });
  }
};

// ===============================
// ADMIN: UPDATE MATERIAL STATUS
// ===============================
export const updateMaterialStatus = async (req, res) => {
  try {
    const { id } = req.params;
    const { status, reviewNotes } = req.body;

    const allowed = ["pending", "approved", "rejected", "revision", "reported"];
    if (!allowed.includes(status)) {
      return res.status(400).json({ message: "Invalid status" });
    }

    const material = await findInScope(id, req.user);
    if (!material)
      return res.status(404).json({ message: "Material not found" });

    const wasLive = material.status === "approved"; // only a newly approved upload is announced
    material.status = status;
    material.reviewNotes = reviewNotes;

    if (status === "approved") {
      material.approvedBy = "moderator";
      material.reports = []; // a moderator cleared it
      await awardApprovalPoints(material);
    }

    await material.save();
    if (status === "approved" && !wasLive) pushLive(material, "approved by your CR");
    res.status(200).json(material);
  } catch (err) {
    console.error("Update Material Status Error:", err);
    res.status(500).json({ message: "Error updating material status" });
  }
};

// ===============================
// CR: DELETE AN UPLOAD (any time, any status)
// Removes the record and its file, and takes back any XP it earned.
// ===============================
export const deleteMaterial = async (req, res) => {
  try {
    const material = await findInScope(req.params.id, req.user);
    if (!material) return res.status(404).json({ message: "Material not found" });

    if (material.pointsAwarded && material.uploaderId) {
      await Leaderboard.updateOne(
        { studentId: material.uploaderId },
        { $inc: { score: -(POINTS[material.type] || 10), contributions: -1 } }
      );
    }

    // best effort: a missing file must not block removing the listing
    try {
      if (material.isLink) {
        // a pasted link: nothing of ours to delete
      } else if (material.fileUrl.includes(".blob.vercel-storage.com/")) await (await blob()).del(material.fileUrl);
      else if (material.fileUrl.includes("/files/")) {
        await fs.unlink(path.join(LOCAL_STORAGE_DIR, path.basename(material.fileUrl.split("/files/")[1])));
      }
    } catch (e) {
      console.warn("File cleanup skipped:", e.message);
    }

    await material.deleteOne();
    res.json({ message: "Upload removed" });
  } catch (err) {
    console.error("Delete Material Error:", err);
    res.status(500).json({ message: "Error removing upload" });
  }
};
