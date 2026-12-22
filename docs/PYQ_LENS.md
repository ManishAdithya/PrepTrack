# PYQ Lens × PrepTrack

Previous-year question paper (PYQ) analysis inside PrepTrack, built on [PYQ Lens](https://github.com/ManishAdithya/pyq-lens).

- **Phase 1** (built, this document's first half): a small "teaser reveal coming soon" hint at the top of the student dashboard; a full teaser the owner reveals later (countdown to **25 January 2027, 12:00 AM IST**, what to expect, a way to contribute PYQs); and an owner-controlled, server-side release switch with teaser analytics. The demo video is kept back until launch.
- **Phase 2** (planned, second half): the real analysis for students. Papers are read on the owner's laptop, the owner checks the results, then they are synced to PrepTrack.

---

## Phase 1: what exists now

### What students see

**The server decides which state students see.** Both pieces load in their own small chunks after the dashboard has rendered: the hint is about 2 KB gzipped, the card about 5 KB. They share one status request.

| State | When | Content |
|---|---|---|
| `hint` (default) | before the launch instant, until the owner turns on **Reveal the full teaser** | A small card near the top of the dashboard, under the 3D board: a sealed 3D chip whose lid keeps lifting and letting light out, "PYQ LENS × PREPTRACK", "Something smarter is coming to your exam prep.", "Teaser reveal coming soon…", and pulses running off along the wires. No features, date, countdown or video. |
| `teaser` | before the launch instant, once revealed | Card under "At a glance": a live 3D scene (question papers drop through a lens into the Intelligence processor; `three/processor.js`), "Coming soon, exclusive to PrepTrack", headline, the "PrepTrack Intelligence · Powered by PYQ Lens" lockup, description, live countdown, tagline, "What to expect" (6 items on one wire), contribution call. **No video.** |
| `launching` | launch instant passed, **not** released (or released and switched off again) | "Launching shortly" card and the contribution call. It re-checks the server when the app returns to the foreground and every 5 minutes. |
| `live` | launch instant passed **and** the owner has released it | "PYQ Lens is here" card with an honest note that analyses appear once verified. The Phase 2 screens go here. |
| `hidden` | the owner turned the teaser off (before release) | nothing |

**Countdown**
- The target is a fixed instant, `Date.UTC(2027, 0, 24, 18, 30)` (25 Jan 2027 00:00 IST).
- The server sends `serverNow`; when the device clock is more than 2 s off, the display uses server time.
- Ticks are aligned to whole seconds and the value never goes negative.
- The timer is cleared on unmount and stops at zero.
- Only the countdown component re-renders each second, and only the digits that changed animate.
- At zero it asks the server for the state. If the server still says `teaser` (clocks a few seconds apart), it shows "launching shortly" and asks again after 5, 10, 15… seconds.
- The date on the device never unlocks anything.

**Demo video** (kept back: not shown in the hint, teaser or launching card; `status.video` is `null` until `live`)
- The default is the real PYQ Lens demo, `demo/pyq-lens-demo.mp4` (1080p, 1:52, about 20 MB), served from the PYQ Lens GitHub repository: `https://raw.githubusercontent.com/ManishAdithya/pyq-lens/main/demo/pyq-lens-demo.mp4`.
- Before the card is near the screen nothing is fetched. Near the screen, only the poster loads: `/pyq-lens/poster.webp`, a real PYQ Lens screenshot, 153 KB.
- `preload="none"` means the video streams only when the student presses play.
- It uses native controls (fullscreen included), `playsInline` and a 16:9 frame.
- With no video configured, or if it fails to load, a placeholder appears.
- The owner can change the source, change the poster, or switch to the placeholder.

**Contribute PYQs** opens the existing Resources upload form at `/resources?upload=1&type=pyq&src=pyq-lens&sem=<current>`, with **PYQs** preselected. There's no new upload system, and XP, moderation and storage are unchanged.

**Design and motion**
- Black and electric-yellow, like the rest of PrepTrack.
- Motion:
  - a faint grid with a slow yellow glow;
  - a light that sweeps the top edge;
  - a slowly turning lens mark;
  - a staggered reveal;
  - digits that roll in;
  - cards that lift on hover.
- All movement stops when the device asks for reduced motion.
- Tested at 375 px and 1280–1440 px wide with no horizontal overflow.

### Owner controls

**Owner dashboard → PYQ Lens tab** (`/owner?tab=pyq-lens`):

- **Students see now:**
  - the state the server is serving right now;
  - the launch instant;
  - **Released to students**, which needs confirmation. It takes effect only from the launch instant, because releasing early does nothing before then.
- **Reveal the full teaser**: off shows the small hint, on shows the full teaser.
- **Show PYQ Lens on student dashboards before launch**, plus a change history (who changed what and when, last 30 changes).
- **Demo video:**
  - video URL and poster URL. Each takes `https://…` or a PrepTrack path; empty means the default.
  - "Show coming soon instead of a video".
- **Teaser analytics** (see below), with CSV export.
- **Preview** of the hint, full teaser, launching and live states exactly as students see them. The owner's views are never counted.

### Analytics

**Events**
- `hint_impression`: the small hint was on screen. Counted at most once per app session.
- `teaser_impression`: the full teaser was on screen. Counted at most once per app session.
- `video_play`: once per page view.
- `video_complete`: once per page view.
- `contribute_click`.
- `contribute_upload`: a PYQ uploaded from the form the teaser opened.
- `launch_view`: the launching or live card was seen.

**What is never an event:** countdown ticks, re-renders and refreshes.

**How they're stored and counted**
- Stored in `FeatureEvent`: one row per feature, event, person and IST day, with a `count`.
- **Unique students** = distinct people. **Total** = the sum of counts.
- Each person can add at most a few of each event per day:
  - teaser_impression, launch_view: 6;
  - plays, completions, clicks: 10;
  - uploads: 20.
- There's also a burst limit of 30 events per minute per server instance.
- Owner accounts are never stored. CRs are included, as in the rest of the owner analytics.

**PYQ uploads**
- These are real `Material` documents with `type: "pyq"`, any status except rejected, with owner accounts excluded.
- Shown all-time and since the first teaser interaction, with the number of distinct contributors.
- Nothing is backfilled or estimated: counting starts when this feature is deployed.

### API

| Method | Path | Who | Notes |
|---|---|---|---|
| GET | `/api/pyq-lens/status` | signed in | `{ state, preview, launchAt, serverNow, video: { src, poster } \| null }`. The owner may add `?preview=hint\|teaser\|launching\|live`; everyone else's `preview` is ignored. `Cache-Control: no-store`. |
| POST | `/api/pyq-lens/events` | signed in | `{ event }`. Always answers 204; unknown events are dropped. |
| GET | `/api/owner/pyq-lens` | owner (404 otherwise) | config, `studentState`, defaults, analytics, contributions, history |
| PUT | `/api/owner/pyq-lens` | owner (404 otherwise) | any of `released`, `teaserVisible`, `teaserRevealed`, `videoDisabled` (booleans), `videoUrl`, `posterUrl` (https or `/path`, at most 500 characters, no quotes, spaces or angle brackets); answers like GET |

The flag is cached for 30 s per server instance, and the cache is cleared on PUT. Another warm Vercel instance can serve the old value for up to 30 s after a change.

### Database changes (additive only)

| Collection | Purpose | Indexes |
|---|---|---|
| `featureflags` | one document per feature (`key: "pyq-lens"`): `released`, `teaserVisible`, `teaserRevealed`, `videoUrl`, `posterUrl`, `videoDisabled`, `releasedAt`, `updatedBy`, `history[]` | `key` unique |
| `featureevents` | per-day interaction counts | `{feature, event, userId, day}` unique, `{feature, day}` |

No existing collection, document or field is changed. The flag document is created the first time the owner saves a setting. Until then the defaults apply: teaser visible, not released, default video.

### Files

- **Backend:**
  - `config/pyqLens.js`
  - `models/FeatureFlag.js`
  - `models/FeatureEvent.js`
  - `utils/pyqLens.js` (state rules, URL check)
  - `controllers/pyqLensController.js`
  - `routes/pyqLensRoutes.js`
  - `routes/ownerRoutes.js` (two routes)
  - `server.js` (mount)
  - `tests/pyqLens.test.js`
- **Frontend:**
  - `components/pyqlens/PyqLensHint.jsx`, `components/pyqlens/Processor.jsx`, `three/processor.js`
  - `components/pyqlens/PyqLensSection.jsx`
  - `components/pyqlens/LaunchCountdown.jsx`
  - `components/pyqlens/DemoVideo.jsx` (not used before launch)
  - `utils/pyqLens.js`
  - `components/owner/PyqLensTab.jsx`
  - `pages/Dashboard.jsx` (lazy mounts: hint near the top, card under "At a glance")
  - `pages/OwnerDashboard.jsx` (tab)
  - `pages/Resources.jsx` (`type=` preselect, teaser upload event)
  - `demo/mockApi.js` (demo routes)
  - `public/pyq-lens/poster.webp`

**Demo mode:** `npm --prefix Frontend run demo`. To try the transitions, set `localStorage["demo:pyqLaunchAt"]` to an ISO time a few seconds ahead.

### Before 25 January 2027

1. Deploy Phase 1 (after review).
2. Optionally re-encode the demo to 720p H.264 at about 1.5 Mbps (about 5–7 MB, `-movflags +faststart`). Then either:
   - commit it as `Frontend/public/pyq-lens/demo.mp4` and set the video to `/pyq-lens/demo.mp4`; or
   - host it anywhere on https.

   This makes it start faster on mobile data and removes the dependency on GitHub's raw file host.
3. Play the video once on an iPhone (Safari) and an Android phone. GitHub's raw host labels the file `application/octet-stream`. Chromium plays it (verified), but Safari is the browser most likely to object.
4. Have at least one verified subject imported (Phase 2) before pressing **Released to students**.
5. Optionally send a push announcement at launch through the existing owner announcements.

---

## Phase 2: plan (not built)

### What PYQ Lens already does (verified in its source, Dec 2026)

PYQ Lens is a FastAPI + SQLite app with a React/TypeScript UI. It runs on one computer and has no accounts or API keys.

| Capability | In PYQ Lens | Notes |
|---|---|---|
| Digital PDFs (text layer) | ✅ | PyMuPDF, about 1 s per page |
| Scanned PDFs and phone photos (OCR) | ✅ | RapidOCR (PP-OCR models, CPU, about 100 MB) or Tesseract; about 5–10 s per page. Rotation fix and diagram crops. |
| Several exams in one PDF, piles of photos | ✅ | `pages.py` reads exam headers (exam name, semester, academic year, year), question numbering and print style; review screen before saving |
| Question splitting with marks | ✅ | `Q1`, `1(a)`, `(i)`, `PART A`, `[10]`, `(5 Marks)`… plus a `context` stem for sub-parts |
| Topic assignment | ✅ | from a pasted syllabus (units → topics with keywords), else automatic clustering (TF-IDF, optional sentence embeddings) |
| Repeated questions | ✅ | groups of near-identical questions across papers (`repeats: [{times, topic, question_ids}]`) |
| Topic priority, trend, "due" | ✅ | `priority = 0.45·appearance rate + 0.35·relative marks share + 0.20·recent rate`; `trend` rising/fading/steady; `due` |
| Unit weightage | ✅ | `units: [{name, count, marks, marks_share}]` |
| Year-by-year heatmap data | ✅ | `per_paper`, `marks_per_paper` per topic, aligned with `papers[]` |
| Question types | ✅ | definition / theory / numerical / derivation / diagram… |
| Manual corrections | ✅ | edit, add or delete questions; analysis recomputes |
| **Mid-sem vs end-sem as data** | ⚠️ partial | headers are recognised ("Mid-Term" / "End-Sem") only to group pages; `Paper` stores free-text `label` and `year`, with **no exam-type field**. Needs a field. |
| **Export / sync of results** | ❌ | no export endpoint or file format. Needs development. |
| **Verification / draft state** | ❌ | everything saved is "live" locally. Needs a review flag per paper and per subject. |
| **Mapping to PrepTrack subjects** | ❌ | PYQ Lens subjects are local (`id`, `name`, `code`). Needs a mapping to PrepTrack `Subject._id`. |
| **Upload dedupe by file hash** | ❌ (not found) | needed for contribution intake |
| Users, bookmarks, checklists | ❌ | PrepTrack's job, not PYQ Lens's |

### Architecture

```
Students ──(upload PYQ via Resources, unchanged)──► PrepTrack (Vercel + MongoDB)
                                                        │
                    owner's laptop pulls the PYQ queue ◄┘ (HTTPS, owner token, outbound only)
                                                        
Owner's laptop: PYQ Lens (local) ── OCR, split, analyse ── owner reviews and fixes
        │
        └─ exports a signed, versioned JSON bundle ──► PrepTrack import API (owner only)
                                                        │
                                   draft ──(owner verifies)──► published (students see it)
```

- **OCR and analysis run only on the owner's laptop.**
  - No Python on Vercel.
  - No paid services.
  - Nothing runs on students' devices.
  - OCR never runs when a student opens a page.
- **PrepTrack stores the finished results** (text and numbers, plus small figure crops if wanted) and serves them from MongoDB. Every student request is a cheap, indexed read.
- **The laptop is never reachable from outside.**
  - It pulls work and pushes results over HTTPS to PrepTrack.
  - There are no inbound ports, no tunnels and no database credentials on the laptop.

### PYQ Lens changes needed (in its repository)

1. `Paper.exam_type`: `"mid" | "end" | "other"`. Fill it from the detected header, and let the review screen edit it.
2. `Paper.verified` and `Subject.verified_at`. The export includes only verified papers.
3. An **Export for PrepTrack** button or CLI command (`python -m app.export --subject <id> --exam end`). It writes the bundle below for one subject and one exam type, using the same `analyze()` output.
4. A subject mapping, `Subject.preptrack_subject_id`, chosen from a list fetched from PrepTrack.
5. Optionally, **a pull worker** (below).

### PrepTrack changes needed

**Models (new collections only)**

| Collection | Key fields |
|---|---|
| `PyqAnalysis` | `subjectId` (ref Subject), `branch`, `batch`, `semester`, `examType: "mid"\|"end"`, `status: "draft"\|"published"\|"archived"`, `version` (int, increments per import), `formatVersion`, `paperCount`, `questionCount`, `years[]`, `mode`, `topics[]`, `units[]`, `repeats[]`, `types`, `importedAt`, `importedBy`, `publishedAt`, `contentHash`. Unique on `{subjectId, examType, version}`; partial-unique "one published" on `{subjectId, examType}` |
| `PyqPaper` | `analysisId`, `year`, `label`, `examType`, `questionCount`, `sourceMaterialIds[]` |
| `PyqQuestion` | `analysisId`, `paperId`, `number`, `text` (plain text), `marks`, `topic`, `unit`, `type`, `section`, `year`, `repeatGroup`. Indexes on `{analysisId, topic}` and `{analysisId, year}`; text index optional |
| `PyqBookmark` | `userId`, `questionId`, `analysisId`, `createdAt`. Unique `{userId, questionId}` |
| `PyqChecklist` | `userId`, `analysisId`, `items: [{topic, done, doneAt}]`. Unique `{userId, analysisId}` |
| `PyqContribution` (optional) | `materialId`, `fileHash` (SHA-256), `status: "queued"\|"processing"\|"used"\|"duplicate"\|"unreadable"`, `analysisId`, `claimedAt`, `processedAt` |

**Student APIs** (auth; class scope via `scopeOf()`; only `published`):
- `GET /api/pyq-lens/subjects` lists the student's current-semester subjects (from `Subject`, never hardcoded), with which exam types have a published analysis.
- `GET /api/pyq-lens/subjects/:id/:examType` returns the overview: topics, units, trends, repeats, summary. It's cached (`ETag` = `contentHash`, `Cache-Control: private, max-age=300`).
- `GET /api/pyq-lens/subjects/:id/:examType/questions?topic=&year=&marks=&cursor=` is the question bank, cursor-paginated with 30 per page.
- `POST` / `DELETE /api/pyq-lens/bookmarks/:questionId`; `GET /api/pyq-lens/bookmarks`.
- `GET` / `PUT /api/pyq-lens/checklist/:analysisId` (idempotent full replace, at most 300 items).

**Owner APIs** (`ownerOnly`):
- `POST /api/owner/pyq-lens/import`
  - Takes a bundle (below) and validates it with a strict schema.
  - Stores it as a **draft**.
  - Is idempotent on `contentHash`: re-sending the same bundle returns the existing draft.
- `GET /api/owner/pyq-lens/analyses` lists drafts and published analyses.
- `POST /api/owner/pyq-lens/analyses/:id/publish` publishes the draft and archives the previous version.
- `POST /api/owner/pyq-lens/analyses/:id/unpublish`.
- `GET /api/owner/pyq-lens/queue?after=&limit=` is for the worker: new PYQ `Material`s with signed short-lived file URLs, read-only.
- `POST /api/owner/pyq-lens/queue/:materialId` records `{ status, fileHash }`.
- Worker token: a separate long random secret (`PYQ_WORKER_TOKEN`, stored hashed). It has only the two queue endpoints and import, can be revoked from the owner dashboard, and is never a student or owner JWT.

**Student UI (the `live` state)**
1. Subject picker for the current semester, with Mid-sem and End-sem tabs kept separate.
2. Overview: "Study these first", "Rising and due", topic priority bars.
3. Repeated questions, with bookmarks.
4. Unit weightage.
5. Year × topic heatmap (trends).
6. Question bank with topic, year and marks filters.
7. "Discuss in forum" on a question. It opens a forum question prefilled with the question text and links back.
8. Personal revision checklist.
9. Contributions: my PYQ uploads and their state (queued / used / duplicate / unreadable).
10. XP reuses the existing `POINTS.pyq` (+15) on approval. Nothing new is awarded per analysis.
11. A push notification ("PYQ Lens: Digital Signal Processing end-sem analysis is ready") through the existing `pushTo`, sent once per publish.

### Bundle format (`preptrack.pyqlens/1`)

One subject, one exam type, verified papers only. UTF-8 JSON, at most 5 MB.

```json
{
  "format": "preptrack.pyqlens",
  "formatVersion": 1,
  "generatedAt": "2027-01-10T14:05:00Z",
  "generator": { "app": "pyq-lens", "version": "<git sha>" },
  "target": {
    "subjectId": "<PrepTrack Subject _id>",
    "subjectName": "Digital Signal Processing",
    "subjectCode": "23EEE302",
    "branch": "EEE",
    "batch": 2024,
    "semester": 6,
    "examType": "end"
  },
  "verification": { "verifiedBy": "owner", "verifiedAt": "2027-01-10T13:58:00Z", "notes": "" },
  "papers": [
    { "ref": "p1", "year": 2023, "label": "End-Sem May 2023", "examType": "end", "pageCount": 3, "ocrUsed": true,
      "sourceMaterialIds": ["<Material _id>"], "fileHashes": ["sha256:…"] }
  ],
  "questions": [
    { "ref": "q1", "paper": "p1", "number": "1(a)", "text": "Define …", "marks": 5, "section": "PART A",
      "topic": "Z-transform", "unit": "Unit 2", "type": "definition" }
  ],
  "analysis": {
    "mode": "syllabus",
    "paperCount": 5,
    "questionCount": 112,
    "marksKnown": 108,
    "topics": [
      { "name": "Z-transform", "unit": "Unit 2", "count": 9, "marks": 52, "marksShare": 0.104,
        "papersAppeared": 5, "appearanceRate": 1, "lastSeen": 2025, "trend": "steady", "due": false,
        "priority": 0.91, "perPaper": [2,1,2,2,2], "marksPerPaper": [10,8,12,10,12],
        "types": { "numerical": 6, "definition": 3 }, "questions": ["q1"] }
    ],
    "units": [ { "name": "Unit 2", "count": 30, "marks": 160, "marksShare": 0.32 } ],
    "repeats": [ { "times": 3, "topic": "Z-transform", "questions": ["q1", "q40", "q77"] } ],
    "types": { "numerical": 48, "theory": 40, "definition": 24 }
  },
  "contentHash": "sha256:<hash of everything above, canonical JSON>"
}
```

**Rules**
- Field names follow PYQ Lens's `Analysis` type in camelCase.
- `perPaper` and `marksPerPaper` follow the order of `papers`, oldest first.
- Questions are referenced by `ref`, never by local database ids.
- Text is plain text. HTML is stripped on import, and the length is capped (question 4,000 characters, names 200).
- Figures are left out of v1. In v2 they could be uploaded as images through the existing Blob upload and referenced by URL.
- The importer rejects a bundle when:
  - the `formatVersion` is unknown;
  - the `subjectId` isn't a real Subject;
  - `examType` is missing;
  - it has unverified papers;
  - `contentHash` doesn't match;
  - its references are inconsistent.
- New versions bump `formatVersion`. The importer keeps accepting the previous one for a semester.

### Local worker (optional, after the manual export works)

A small script on the laptop, run by hand or as a scheduled task:
1. `GET /queue` with the worker token. This lists new PYQ uploads, with short-lived download links.
2. Download each file, hash it, and skip known hashes (`POST /queue/:id {status: "duplicate"}`).
3. Feed new papers to the local PYQ Lens as **drafts**.
4. The owner reviews and verifies them in PYQ Lens and presses Export, which `POST`s `/import`.
5. The owner publishes from the PrepTrack owner dashboard.

Everything goes outbound over HTTPS. Nothing listens on the laptop, and the token can only read the queue and submit drafts. **A human verifies before anything is published.**

### Security and performance

- **Rendering.** Text renders as React text, never `dangerouslySetInnerHTML`. Import strips control characters and HTML and caps lengths.
- **Access.**
  - Auth and class scope are enforced on the server for every read.
  - Drafts are never returned by student endpoints. A query filter on `status: "published"` sits in one shared helper.
- **Abuse.**
  - Bookmark and checklist writes are rate-limited (per user per minute) and size-capped.
  - The checklist PUT is idempotent.
- **Data shape.**
  - The question bank is paginated.
  - The overview is one document read (topics, units and repeats embedded, under 200 KB), cached in memory per instance by `contentHash`.
- **Counting.** Analytics reuse `FeatureEvent` with new event names (subject_open, bookmark, checklist_tick, forum_link), keeping the same unique-versus-total rules.

### Risks

- **OCR quality on poor photos.** Mitigation: owner verification is mandatory, and the review screen exists already.
- **Mixing mid-sem and end-sem.** Mitigation: `examType` is required in the bundle and on every paper.
- **Too few papers for meaningful patterns.** Mitigation: show the paper count and years prominently. Below 3 papers, show "Early analysis" and hide trends and "due".
- **Scope creep before 25 January.** Phase 1 doesn't depend on any of this. The `live` card stays honest until analyses are published.

### Suggested order

1. PYQ Lens: `exam_type`, `verified`, the export command and the bundle schema, with tests.
2. PrepTrack: models, import (draft), publish, student read APIs, with tests.
3. Student `live` UI: overview, repeats, units, heatmap, question bank.
4. Bookmarks, checklist, forum link, notifications.
5. Contribution states and hash dedupe; then the pull worker.
