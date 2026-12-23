import mongoose from "mongoose";
import Discussion, { isEmoji } from "../models/Discussion.js";
import Typing from "../models/Typing.js";
import { scopeOf, openClasses, inClasses } from "../config/community.js";
import { pushTo, pushToClass, pushToUser } from "../utils/push.js";
import { runInBackground } from "../utils/background.js";

// Which discussions a user can see: their own branch + batch. The owner is the main admin
// over the class rather than a member of it, so they see the forum of every class the site is open to.
const forumScope = (user) => (user.isOwner ? inClasses(openClasses()) : scopeOf(user));

// A discussion the user can see, or null.
// Other batches' discussions answer "not found" so their existence isn't revealed.
const findInScope = (id, user) =>
  mongoose.isValidObjectId(id) ? Discussion.findOne({ _id: id, ...forumScope(user) }) : null;

// The owner posts as "Admin": their real name is never stored on new posts, and
// older posts that still carry it are relabelled before they leave the server.
const ADMIN_NAME = "Admin";
const authorName = (user) => (user.isOwner ? ADMIN_NAME : user.name);
const shown = (doc) => {
  const d = typeof doc.toObject === "function" ? doc.toObject() : doc;
  if (d.byOwner) d.author = ADMIN_NAME;
  d.comments = (d.comments || []).map((c) => (c.byOwner ? { ...c, author: ADMIN_NAME } : c));
  return d;
};

// Where a new thread goes: the author's class, or for the owner, the class they picked
// (the only open class when there is just one).
function postClass(user, wanted) {
  if (!user.isOwner) return scopeOf(user);
  const classes = openClasses();
  const pick = classes.find((c) => wanted && c.branch === wanted.branch && Number(c.batch) === Number(wanted.batch));
  return pick || classes[0] || null;
}

// What a card in the forum list shows. The question's details and the replies themselves are only
// needed on the thread page, which loads its own thread.
const LIST_FIELDS = "title author byOwner tags commentsCount createdAt comments.author comments.byOwner comments.removed";
const LIST_FACES = 3; // small pictures of who replied

const listItem = (doc) => {
  const { comments, ...d } = shown(doc);
  const names = [...new Set(comments.filter((c) => !c.removed).map((c) => c.author))].slice(0, LIST_FACES);
  return { ...d, comments: names.map((author) => ({ author })) };
};

// GET all discussions of the user's batch, for the list
export const getDiscussions = async (req, res) => {
  try {
    const discussions = await Discussion.find(forumScope(req.user)).select(LIST_FIELDS).sort({ createdAt: -1 }).lean();
    res.status(200).json(discussions.map(listItem));
  } catch (err) {
    console.error("Get Discussions Error:", err);
    res.status(500).json({ message: "Error fetching discussions" });
  }
};

// GET single discussion
export const getDiscussionById = async (req, res) => {
  try {
    const discussion = await findInScope(req.params.id, req.user);
    if (!discussion) {
      return res.status(404).json({ message: "Discussion not found" });
    }
    res.status(200).json(shown(discussion));
  } catch (err) {
    console.error("Get Discussion Error:", err);
    res.status(500).json({ message: "Error fetching discussion" });
  }
};

// CREATE discussion
// New questions within this window are shown as one notification ("3 new questions in the forum")
const GROUP_MINUTES = 30;

// Tell the class (and the site owner) that a question was posted. Questions posted close together
// share one notification on each device: the newest replaces the earlier one without buzzing again.
async function notifyNewQuestion(d, user) {
  try {
    const cls = { branch: d.branch, batch: d.batch };
    const recent = await Discussion.countDocuments({ ...cls, createdAt: { $gte: new Date(Date.now() - GROUP_MINUTES * 60000) } });
    const who = authorName(user);
    const payload =
      recent > 1
        ? { title: `${recent} new questions in the forum`, body: `Latest: ${d.title}`, url: "/discussions", quiet: true }
        : {
            title: d.byOwner ? "Admin posted in the forum" : "New question in the forum",
            body: d.byOwner ? d.title : `${who}: ${d.title}`,
            url: `/discussions/${d._id}`,
          };
    const tag = `forum-${d.branch}-${d.batch}`;
    await Promise.all([
      pushToClass(cls, { ...payload, tag }, { exceptUserId: user.id }),
      // the owner reads every class's forum from the owner pages
      pushTo(
        { isOwner: true },
        { ...payload, tag: `${tag}-owner`, url: recent > 1 ? "/owner/forum" : `/owner/forum/${d._id}`, title: `${payload.title} · ${d.branch} ${d.batch}` },
        { exceptUserId: user.id }
      ),
    ]);
  } catch (err) {
    console.error("Forum notification failed:", err.message);
  }
}

export const createDiscussion = async (req, res) => {
  try {
    const { title, tags, body } = req.body;
    const where = postClass(req.user, req.body.class);
    if (!where) return res.status(400).json({ message: "There is no class to post in yet." });

    const discussion = await Discussion.create({
      title,
      body: body || "",
      tags: tags || [],
      author: authorName(req.user),
      authorId: req.user.id,
      byOwner: !!req.user.isOwner,
      branch: where.branch,
      batch: where.batch,
    });

    runInBackground("Forum notification", () => notifyNewQuestion(discussion, req.user));
    res.status(201).json(shown(discussion));
  } catch (err) {
    console.error("Create Discussion Error:", err);
    res.status(500).json({ message: "Error creating discussion" });
  }
};

// ADD COMMENT
export const addComment = async (req, res) => {
  try {
    const { text } = req.body;
    if (!mongoose.isValidObjectId(req.params.id)) {
      return res.status(404).json({ message: "Discussion not found" });
    }

    const updated = await Discussion.findOneAndUpdate(
      { _id: req.params.id, ...forumScope(req.user) },
      {
        $push: {
          comments: {
            author: authorName(req.user),
            authorId: req.user.id,
            byOwner: !!req.user.isOwner,
            text,
          },
        },
        $inc: { commentsCount: 1 },
      },
      { new: true }
    );

    if (!updated) {
      return res.status(404).json({ message: "Discussion not found" });
    }

    Typing.deleteOne({ discussionId: updated._id, userId: req.user.id }).catch(() => {});

    // tell whoever asked, unless they replied to their own thread
    if (updated.authorId && String(updated.authorId) !== String(req.user.id)) {
      runInBackground("Reply notification", () =>
        pushToUser(updated.authorId, {
          title: `New reply: ${updated.title}`,
          body: `${authorName(req.user)}: ${text}`,
          url: updated.byOwner ? `/owner/forum/${updated._id}` : `/discussions/${updated._id}`,
          tag: `thread-${updated._id}`,
        })
      );
    }

    res.status(200).json(shown(updated));
  } catch (err) {
    console.error("Add Comment Error:", err);
    res.status(500).json({ message: "Error adding comment" });
  }
};

// May this user delete something written by authorId? Its author, a CR of the class, or the owner.
const canDelete = (authorId, user) =>
  user.isOwner || user.role === "admin" || (!!authorId && String(authorId) === String(user.id));

// Only the person who wrote something may change its words (a CR or the owner can delete it, not reword it)
const isAuthor = (authorId, user) => !!authorId && String(authorId) === String(user.id);

// PUT /api/discussions/:id — { title, body } the author fixes their question. No notification goes out.
export const updateDiscussion = async (req, res) => {
  try {
    const discussion = await findInScope(req.params.id, req.user);
    if (!discussion) return res.status(404).json({ message: "Discussion not found" });
    if (!isAuthor(discussion.authorId, req.user)) return res.status(403).json({ message: "Only the person who posted this can edit it." });
    const title = String(req.body.title ?? discussion.title).trim();
    const body = String(req.body.body ?? discussion.body ?? "").trim();
    if (!title) return res.status(400).json({ message: "The question can't be empty" });
    if (title.length > 200) return res.status(400).json({ message: "Keep the question under 200 characters" });
    if (body.length > 2000) return res.status(400).json({ message: "Keep the details under 2000 characters" });
    if (title !== discussion.title || body !== (discussion.body || "")) {
      discussion.title = title;
      discussion.body = body;
      discussion.editedAt = new Date();
      await discussion.save();
    }
    res.json(shown(discussion));
  } catch (err) {
    console.error("Update Discussion Error:", err);
    res.status(500).json({ message: "Error updating discussion" });
  }
};

// PUT /api/discussions/:id/comments/:commentId — { text } the author fixes their reply
export const updateComment = async (req, res) => {
  try {
    const discussion = await findInScope(req.params.id, req.user);
    if (!discussion) return res.status(404).json({ message: "Discussion not found" });
    const comment = mongoose.isValidObjectId(req.params.commentId) ? discussion.comments.id(req.params.commentId) : null;
    if (!comment || comment.removed) return res.status(404).json({ message: "Comment not found" });
    if (!isAuthor(comment.authorId, req.user)) return res.status(403).json({ message: "Only the person who wrote this can edit it." });
    const text = String(req.body.text || "").trim();
    if (!text) return res.status(400).json({ message: "The reply can't be empty" });
    if (text.length > 2000) return res.status(400).json({ message: "Keep the reply under 2000 characters" });
    if (text !== comment.text) {
      comment.text = text;
      comment.editedAt = new Date();
      await discussion.save();
    }
    res.json(shown(discussion));
  } catch (err) {
    console.error("Update Comment Error:", err);
    res.status(500).json({ message: "Error updating comment" });
  }
};

// DELETE a whole thread (with its replies): its author or a CR
export const deleteDiscussion = async (req, res) => {
  try {
    const discussion = await findInScope(req.params.id, req.user);
    if (!discussion) return res.status(404).json({ message: "Discussion not found" });
    if (!canDelete(discussion.authorId, req.user)) {
      return res.status(403).json({ message: "Only the person who posted this or a CR can delete it." });
    }
    await discussion.deleteOne();
    res.json({ message: "Discussion deleted" });
  } catch (err) {
    console.error("Delete Discussion Error:", err);
    res.status(500).json({ message: "Error deleting discussion" });
  }
};

// DELETE one reply: its author or a CR. It stays in place as "Comment removed" so the thread still reads in order.
export const deleteComment = async (req, res) => {
  try {
    const discussion = await findInScope(req.params.id, req.user);
    if (!discussion) return res.status(404).json({ message: "Discussion not found" });
    const comment = mongoose.isValidObjectId(req.params.commentId) ? discussion.comments.id(req.params.commentId) : null;
    if (!comment || comment.removed) return res.status(404).json({ message: "Comment not found" });
    if (!canDelete(comment.authorId, req.user)) {
      return res.status(403).json({ message: "Only the person who wrote this or a CR can delete it." });
    }
    comment.removed = true;
    comment.text = "";
    comment.reactions = [];
    discussion.commentsCount = Math.max(0, (discussion.commentsCount || 0) - 1);
    await discussion.save();
    res.json(shown(discussion));
  } catch (err) {
    console.error("Delete Comment Error:", err);
    res.status(500).json({ message: "Error deleting comment" });
  }
};

// ---- "is typing…" and new replies without a refresh ----
// The thread page sends a typing signal every few seconds while someone types, and asks every few
// seconds who is typing and whether new replies came in. (Vercel can't keep a live connection open,
// so this is short, cheap checks instead.)
const TYPING_FRESH_MS = 6000;

// POST /api/discussions/:id/typing — { typing: true | false }
export const setTyping = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Discussion not found" });
    const discussion = await Discussion.exists({ _id: req.params.id, ...forumScope(req.user) });
    if (!discussion) return res.status(404).json({ message: "Discussion not found" });
    const key = { discussionId: req.params.id, userId: req.user.id };
    if (req.body?.typing === false) await Typing.deleteOne(key);
    else await Typing.updateOne(key, { $set: { name: authorName(req.user), byOwner: !!req.user.isOwner, at: new Date() } }, { upsert: true });
    res.status(204).end();
  } catch (err) {
    console.error("Typing Error:", err);
    res.status(500).json({ message: "Error" });
  }
};

// GET /api/discussions/:id/live — who else is typing, and how many replies there are now
export const getLive = async (req, res) => {
  try {
    if (!mongoose.isValidObjectId(req.params.id)) return res.status(404).json({ message: "Discussion not found" });
    const [d, typing] = await Promise.all([
      Discussion.findOne({ _id: req.params.id, ...forumScope(req.user) }, { comments: { _id: 1, removed: 1 } }).lean(),
      Typing.find({ discussionId: req.params.id, userId: { $ne: req.user.id }, at: { $gte: new Date(Date.now() - TYPING_FRESH_MS) } }, { name: 1, byOwner: 1, _id: 0 })
        .sort({ _id: 1 }) // in the order they started typing, so names don't swap places every few seconds
        .lean(),
    ]);
    if (!d) return res.status(404).json({ message: "Discussion not found" });
    res.set("Cache-Control", "no-store");
    res.json({
      typing: typing.map((t) => ({ name: t.byOwner ? ADMIN_NAME : t.name, byOwner: !!t.byOwner })),
      // changes when a reply is added or removed, so the page knows to reload the thread
      replies: `${d.comments.length}-${d.comments.filter((c) => c.removed).length}`,
    });
  } catch (err) {
    console.error("Live Error:", err);
    res.status(500).json({ message: "Error" });
  }
};

// POST /api/discussions/:id/react — { emoji, commentId? } reacts to the question, or to one reply.
// Like WhatsApp: one reaction per person; the same emoji again removes it, another one replaces it.
export const react = async (req, res) => {
  try {
    const { emoji, commentId } = req.body || {};
    if (!isEmoji(emoji)) return res.status(400).json({ message: "Pick an emoji to react with." });
    const discussion = await findInScope(req.params.id, req.user);
    if (!discussion) return res.status(404).json({ message: "Discussion not found" });
    let target = discussion;
    if (commentId) {
      target = mongoose.isValidObjectId(commentId) ? discussion.comments.id(commentId) : null;
      if (!target || target.removed) return res.status(404).json({ message: "Reply not found" });
    }
    const mine = target.reactions.find((r) => String(r.userId) === String(req.user.id));
    if (mine && mine.emoji === emoji) {
      target.reactions = target.reactions.filter((r) => r !== mine);
    } else if (mine) {
      mine.emoji = emoji;
      mine.at = new Date();
    } else {
      target.reactions.push({ userId: req.user.id, name: authorName(req.user), emoji });
    }
    await discussion.save();
    res.json(shown(discussion));
  } catch (err) {
    console.error("React Error:", err);
    res.status(500).json({ message: "Couldn't save your reaction" });
  }
};
