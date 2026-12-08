import React, { useEffect, useState, useRef } from "react";
import { Link, useNavigate, useParams } from "react-router-dom";
import { AnimatePresence, motion } from "framer-motion";
import { ArrowLeft, Send, MessageCircle, Smile, Trash2, Pencil, Check } from "lucide-react";
import API from "../api";
import { useAuth } from "../context/AuthContext.jsx";
import Card from "../components/ui/Card.jsx";
import Avatar from "../components/ui/Avatar.jsx";
import EmptyState from "../components/ui/EmptyState.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import Modal from "../components/ui/Modal.jsx";
import { useToast } from "../components/ui/Toast.jsx";
import { container, item } from "../components/ui/motion.js";
import { timeAgo } from "../utils/ui.js";
import AdminBadge, { AdminAvatar } from "../components/ui/AdminBadge.jsx";
import Reactable from "../components/Reactions.jsx";
import TypingIndicator from "../components/TypingIndicator.jsx";
import { applyReaction } from "../utils/reactions.js";
import { EmojiText, PtEmojiButton } from "../components/PtEmoji.jsx";
import { insertAtCursor } from "../utils/ptEmojis.js";

const QUICK_REPLIES = ["Thanks, this helps! 🙏", "Same doubt here 👀", "Can someone share notes?", "Let's form a study group!"];

export default function DiscussionDetail() {
  const { id } = useParams();
  const { user } = useAuth();
  const navigate = useNavigate();
  const toast = useToast();
  const [post, setPost] = useState(null);
  // what the confirm box is about to delete: { kind: "thread" } or { kind: "comment", id, text }
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);
  // what the author is fixing: { kind: "thread", title, body } or { kind: "comment", id, text }
  const [editing, setEditing] = useState(null);
  const [savingEdit, setSavingEdit] = useState(false);
  // CRs and the owner (the main admin, who reads the forum from the owner website) can remove posts
  const isCR = user?.role === "admin" || !!user?.isOwner;
  const base = user?.isOwner ? "/owner/forum" : "/discussions";
  const isMine = (authorId) => !!authorId && String(authorId) === String(user?.id);
  const [commentText, setCommentText] = useState("");
  const [loading, setLoading] = useState(true);
  const [sending, setSending] = useState(false);

  const bottomRef = useRef(null);
  const replyRef = useRef(null);
  const listRef = useRef(null);
  // who else is typing in this thread right now, e.g. [{ name: "Divya", byOwner: false }]
  const [typing, setTyping] = useState([]);
  const repliesKey = useRef(null); // the server's "replies" marker last time we looked
  const lastTypingPing = useRef(0);
  const stopTypingTimer = useRef(null);
  // on phones the keyboard's Enter adds a new line; on a laptop Enter sends
  const touchScreen = typeof window !== "undefined" && window.matchMedia?.("(hover: none) and (pointer: coarse)").matches;

  // the reply box grows with each new line (up to about 7 lines, then it scrolls), and shrinks back after sending
  useEffect(() => {
    const el = replyRef.current;
    if (!el) return;
    el.style.height = "auto";
    el.style.height = `${Math.min(el.scrollHeight + 2, 180)}px`;
  }, [commentText]);

  const fetchPost = async () => {
    try {
      const { data } = await API.get(`/discussions/${id}`);
      setPost(data);
      repliesKey.current = `${data.comments.length}-${data.comments.filter((c) => c.removed).length}`;

      setTimeout(() => {
        bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
      }, 100);
    } catch (err) {
      console.error("Error fetching discussion:", err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchPost();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Every few seconds while the thread is on screen: who is typing, and did new replies come in?
  // Faster while someone is typing, slower when the thread is quiet, paused when the app is hidden.
  useEffect(() => {
    let alive = true;
    let timer;
    let quietSince = Date.now();
    const tick = async () => {
      if (!alive) return;
      if (document.visibilityState === "visible") {
        try {
          const { data } = await API.get(`/discussions/${id}/live`);
          if (!alive) return;
          setTyping(data.typing || []);
          if (data.typing?.length) quietSince = Date.now();
          if (repliesKey.current && data.replies !== repliesKey.current) {
            quietSince = Date.now();
            const el = listRef.current;
            const nearBottom = !el || el.scrollHeight - el.scrollTop - el.clientHeight < 120;
            const { data: fresh } = await API.get(`/discussions/${id}`);
            if (!alive) return;
            setPost(fresh);
            repliesKey.current = data.replies;
            if (nearBottom) setTimeout(() => bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" }), 80);
          }
        } catch {
          /* try again next time */
        }
      }
      const wait = Date.now() - quietSince < 60_000 ? 2500 : 7000;
      timer = setTimeout(tick, wait);
    };
    timer = setTimeout(tick, 1500);
    const wake = () => document.visibilityState === "visible" && ((quietSince = Date.now()), clearTimeout(timer), tick());
    document.addEventListener("visibilitychange", wake);
    return () => {
      alive = false;
      clearTimeout(timer);
      document.removeEventListener("visibilitychange", wake);
    };
  }, [id]);

  // keep the "is typing" bubble in view when it appears, if the reader is already at the bottom
  useEffect(() => {
    const el = listRef.current;
    if (typing.length && el && el.scrollHeight - el.scrollTop - el.clientHeight < 160) {
      bottomRef.current?.scrollIntoView({ behavior: "smooth", block: "nearest" });
    }
  }, [typing.length]);

  // Tell the others "I'm typing" (at most every 3 s), and "I stopped" after 5 s without a key or when sent
  const sendTyping = (on) => API.post(`/discussions/${id}/typing`, { typing: on }).catch(() => {});
  const stopTyping = () => {
    clearTimeout(stopTypingTimer.current);
    if (lastTypingPing.current) {
      lastTypingPing.current = 0;
      sendTyping(false);
    }
  };
  const onReplyChange = (text) => {
    setCommentText(text);
    if (!text.trim()) return stopTyping();
    if (Date.now() - lastTypingPing.current > 3000) {
      lastTypingPing.current = Date.now();
      sendTyping(true);
    }
    clearTimeout(stopTypingTimer.current);
    stopTypingTimer.current = setTimeout(stopTyping, 5000);
  };
  // leaving the page counts as stopping
  useEffect(() => () => stopTyping(), []); // eslint-disable-line react-hooks/exhaustive-deps

  const addComment = async (text = commentText) => {
    if (!text.trim()) return;

    setSending(true);
    clearTimeout(stopTypingTimer.current);
    lastTypingPing.current = 0; // the server clears the typing mark when the reply arrives
    try {
      await API.post(`/discussions/${id}/comment`, { text });
      setCommentText("");
      await fetchPost(); // reload comments
    } catch (err) {
      console.error("Error posting comment:", err);
    } finally {
      setSending(false);
    }
  };

  // WhatsApp-style reaction on the question (no commentId) or one reply; shows instantly, then the server's copy
  const react = async (emoji, commentId) => {
    const me = user?.isOwner ? "Admin" : user?.name;
    setPost((p) =>
      commentId
        ? { ...p, comments: p.comments.map((c) => (c._id === commentId ? { ...c, reactions: applyReaction(c.reactions, user?.id, me, emoji) } : c)) }
        : { ...p, reactions: applyReaction(p.reactions, user?.id, me, emoji) }
    );
    try {
      const { data } = await API.post(`/discussions/${id}/react`, { emoji, commentId });
      setPost(data);
    } catch (err) {
      toast({ type: "error", title: err.response?.data?.message || "Couldn't save your reaction" });
      fetchPost();
    }
  };

  // The author fixes their question or reply. It shows as "edited"; nobody is notified again.
  const saveEdit = async () => {
    if (!editing) return;
    const thread = editing.kind === "thread";
    if (!(thread ? editing.title : editing.text).trim()) {
      toast({ type: "error", title: thread ? "The question can't be empty" : "The reply can't be empty" });
      return;
    }
    setSavingEdit(true);
    try {
      const { data } = thread
        ? await API.put(`/discussions/${id}`, { title: editing.title, body: editing.body })
        : await API.put(`/discussions/${id}/comments/${editing.id}`, { text: editing.text });
      setPost(data);
      setEditing(null);
      toast({ title: thread ? "Question updated" : "Reply updated" });
    } catch (err) {
      toast({ type: "error", title: err.response?.data?.message || "Couldn't save the changes" });
    } finally {
      setSavingEdit(false);
    }
  };

  const doDelete = async () => {
    if (!confirm) return;
    setDeleting(true);
    try {
      if (confirm.kind === "thread") {
        await API.delete(`/discussions/${id}`);
        toast({ type: "info", title: "Discussion deleted" });
        navigate(base, { replace: true });
        return;
      }
      const { data } = await API.delete(`/discussions/${id}/comments/${confirm.id}`);
      setPost(data);
      toast({ type: "info", title: "Reply deleted" });
      setConfirm(null);
    } catch (err) {
      toast({ type: "error", title: err.response?.data?.message || "Couldn't delete it" });
    } finally {
      setDeleting(false);
    }
  };

  if (loading)
    return (
      <div className="mx-auto max-w-4xl space-y-4">
        <Skeleton className="h-32" />
        <Skeleton className="h-96" />
      </div>
    );
  if (!post)
    return (
      <EmptyState
        icon={MessageCircle}
        title="Discussion not found"
        text="It may have been removed."
        action={<Link to={base} className="btn-ghost">Back to forum</Link>}
      />
    );

  const replies = post.comments.filter((c) => !c.removed).length;
  const canDeleteThread = isCR || isMine(post.authorId);
  const editingThread = editing?.kind === "thread";
  const editButtons = (
    <div className="mt-2 flex items-center justify-end gap-2">
      <button type="button" onClick={() => setEditing(null)} disabled={savingEdit} className="btn-ghost !min-h-[34px] !px-3 !py-1.5 text-xs">
        Cancel
      </button>
      <button type="button" onClick={saveEdit} disabled={savingEdit} className="btn-primary !min-h-[34px] !px-3 !py-1.5 text-xs">
        <Check size={14} /> {savingEdit ? "Saving…" : "Save"}
      </button>
    </div>
  );

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="mx-auto max-w-4xl space-y-5">
      <motion.div variants={item}>
        <Link to={base} className="inline-flex items-center gap-1.5 text-sm font-semibold text-zinc-400 transition hover:text-white">
          <ArrowLeft size={16} /> Back to forum
        </Link>
      </motion.div>

      {/* Question */}
      <Card className={`p-6 ${post.byOwner ? "admin-glow" : ""}`} glow="rgba(244,114,182,0.12)">
        <div className="absolute inset-0 -z-10 bg-accent/15 " />
        <div className="flex items-center gap-3">
          {post.byOwner ? <AdminAvatar size={44} /> : <Avatar name={post.author} size={44} />}
          <div className="min-w-0 flex-1">
            <div className="flex items-center gap-2 font-semibold text-white">
              {post.byOwner ? <AdminBadge className="!text-xs" /> : post.author}
            </div>
            <div className="text-xs text-zinc-400">
              {post.byOwner ? "posted" : "asked"} {timeAgo(post.createdAt)}
              {post.editedAt && " · edited"}
            </div>
          </div>
          {isMine(post.authorId) && !editingThread && (
            <button
              onClick={() => setEditing({ kind: "thread", title: post.title, body: post.body || "" })}
              className="btn-ghost !min-h-[36px] !px-3 !py-1.5 text-xs"
              aria-label="Edit your question"
            >
              <Pencil size={14} /> <span className="hidden sm:inline">Edit</span>
            </button>
          )}
          {canDeleteThread && (
            <button
              onClick={() => setConfirm({ kind: "thread" })}
              className="btn-ghost !min-h-[36px] !px-3 !py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
              aria-label="Delete this discussion"
            >
              <Trash2 size={14} /> <span className="hidden sm:inline">Delete</span>
            </button>
          )}
        </div>
        {editingThread ? (
          <div className="mt-4 space-y-2">
            <input
              value={editing.title}
              onChange={(e) => setEditing({ ...editing, title: e.target.value })}
              maxLength={200}
              className="input text-base font-semibold"
              aria-label="Your question"
              autoFocus
            />
            <textarea
              value={editing.body}
              onChange={(e) => setEditing({ ...editing, body: e.target.value })}
              maxLength={2000}
              placeholder="Details (optional)"
              className="input h-44 resize-y text-[15px] leading-relaxed"
              aria-label="Details"
            />
            {editButtons}
          </div>
        ) : (
          <>
            <h1 className="mt-4 text-2xl font-bold leading-snug text-white sm:text-3xl"><EmojiText text={post.title} size={30} big={false} /></h1>
            {post.body && <p className="mt-3 whitespace-pre-line text-zinc-300"><EmojiText text={post.body} /></p>}
          </>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          {post.tags.filter(Boolean).map((t, i) => (
            <span key={i} className="chip">#{t}</span>
          ))}
        </div>
        <div className="mt-3">
          <Reactable reactions={post.reactions || []} userId={user?.id} onReact={(e) => react(e)} alwaysShow />
        </div>
      </Card>

      {/* Conversation */}
      <Card className="p-0" spotlight={false}>
        <div className="flex items-center justify-between border-b border-white/[0.06] px-6 py-4">
          <h2 className="section-title text-base">
            <MessageCircle size={17} className="text-accent" /> {replies} {replies === 1 ? "reply" : "replies"}
          </h2>
        </div>

        <div ref={listRef} className="max-h-[480px] space-y-5 overflow-y-auto px-6 py-5">
          {post.comments.length === 0 && !typing.length ? (
            <div className="py-10 text-center">
              <div className="text-4xl">💬</div>
              <p className="mt-2 text-zinc-400">No replies yet. Be the first to help out!</p>
            </div>
          ) : (
            <AnimatePresence initial={false}>
              {post.comments.map((c, i) => {
                const mine = isMine(c.authorId) || (!c.authorId && c.author === user?.name);
                if (c.removed) {
                  return (
                    <div key={c._id || i} className={`flex ${mine ? "justify-end" : ""}`}>
                      <div className="rounded-2xl border border-dashed border-white/10 px-4 py-2 text-xs italic text-zinc-500">Comment removed</div>
                    </div>
                  );
                }
                const canDelete = isCR || isMine(c.authorId);
                const editingThis = editing?.kind === "comment" && editing.id === c._id;
                return (
                  <motion.div
                    key={c._id || i}
                    initial={{ opacity: 0, y: 12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    transition={{ type: "spring", stiffness: 300, damping: 26 }}
                    className={`flex items-end gap-3 ${mine ? "flex-row-reverse" : ""}`}
                  >
                    {c.byOwner ? <AdminAvatar size={34} /> : <Avatar name={c.author} size={34} />}
                    <div className={`${editingThis ? "w-full flex-1" : "max-w-[80%]"} ${mine ? "items-end text-right" : ""} flex flex-col`}>
                      <div className="mb-1 text-xs text-zinc-400">
                        {c.byOwner ? (
                          <>
                            {mine && <span className="mr-1.5 font-semibold text-zinc-200">You</span>}
                            <AdminBadge className="align-middle" />
                          </>
                        ) : (
                          <span className="font-semibold text-zinc-200">{mine ? "You" : c.author}</span>
                        )}{" "}
                        · {timeAgo(c.createdAt)}
                        {c.editedAt && " · edited"}
                        {isMine(c.authorId) && !editingThis && (
                          <button
                            onClick={() => setEditing({ kind: "comment", id: c._id, text: c.text })}
                            className="ml-2 inline-flex items-center gap-1 text-zinc-500 transition hover:text-white"
                            aria-label="Edit your reply"
                          >
                            <Pencil size={12} /> Edit
                          </button>
                        )}
                        {canDelete && (
                          <button
                            onClick={() => setConfirm({ kind: "comment", id: c._id, text: c.text })}
                            className="ml-2 inline-flex items-center gap-1 text-zinc-500 transition hover:text-rose-300"
                            aria-label="Delete this reply"
                          >
                            <Trash2 size={12} /> Delete
                          </button>
                        )}
                      </div>
                      {editingThis ? (
                        <div className="w-full">
                          <textarea
                            value={editing.text}
                            onChange={(e) => setEditing({ ...editing, text: e.target.value })}
                            maxLength={2000}
                            className="input h-40 resize-y text-left text-[15px] leading-relaxed"
                            aria-label="Edit your reply"
                            autoFocus
                          />
                          {editButtons}
                        </div>
                      ) : (
                      <Reactable reactions={c.reactions || []} userId={user?.id} onReact={(e) => react(e, c._id)} align={mine ? "right" : "left"}>
                        <div
                          className={`whitespace-pre-line break-words rounded-2xl px-4 py-2.5 text-left text-sm leading-relaxed ${c.byOwner ? "admin-glow border" : ""} ${
                            mine ? "rounded-br-md bg-ink-600 text-white shadow-glow" : "rounded-bl-md border border-white/10 bg-white/[0.06] text-zinc-200"
                          }`}
                        >
                          <EmojiText text={c.text} />
                        </div>
                      </Reactable>
                      )}
                    </div>
                  </motion.div>
                );
              })}
            </AnimatePresence>
          )}
          <TypingIndicator people={typing} />
          <div ref={bottomRef} />
        </div>

        {/* Composer */}
        <div className="border-t border-white/[0.06] p-4">
          <div className="mb-3 flex flex-wrap gap-1.5">
            {QUICK_REPLIES.map((q) => (
              <button key={q} onClick={() => addComment(q)} disabled={sending} className="chip transition hover:border-accent/30 hover:text-white">
                <Smile size={11} /> {q}
              </button>
            ))}
          </div>
          <form
            onSubmit={(e) => {
              e.preventDefault();
              addComment();
            }}
            className="flex items-end gap-2"
          >
            <PtEmojiButton className="mb-1 self-end" onPick={(code) => onReplyChange(insertAtCursor(replyRef.current, commentText, code))} />
            <textarea
              ref={replyRef}
              rows={1}
              value={commentText}
              onChange={(e) => onReplyChange(e.target.value)}
              onBlur={stopTyping}
              onKeyDown={(e) => {
                // laptop: Enter sends, Shift+Enter starts a new line. Phone: Enter is a new line, tap Send.
                if (e.key === "Enter" && !e.shiftKey && !e.nativeEvent.isComposing && !touchScreen) {
                  e.preventDefault();
                  addComment();
                }
              }}
              placeholder={touchScreen ? "Write a reply…" : "Write a reply… (Enter to send, Shift+Enter for a new line)"}
              className="input flex-1 resize-none overflow-y-auto leading-relaxed"
              style={{ maxHeight: 180 }}
              aria-label="Write a reply"
            />
            <button type="submit" disabled={!commentText.trim() || sending} className="btn-primary self-end">
              <Send size={16} /> <span className="hidden sm:inline">Send</span>
            </button>
          </form>
        </div>
      </Card>

      <Modal
        open={!!confirm}
        onClose={() => !deleting && setConfirm(null)}
        title={confirm?.kind === "thread" ? "Delete this discussion?" : "Delete this reply?"}
        subtitle={confirm?.kind === "thread" ? "The question and all its replies are removed for everyone. This can't be undone." : "It shows as \"Comment removed\" for everyone. This can't be undone."}
        width="max-w-md"
      >
        <div className="mb-4 line-clamp-3 rounded-xl bg-white/[0.04] px-3 py-2 text-sm text-zinc-300">{confirm?.kind === "thread" ? post.title : confirm?.text}</div>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirm(null)} disabled={deleting} className="btn-ghost">Keep</button>
          <button onClick={doDelete} disabled={deleting} className="btn-danger">
            <Trash2 size={15} /> {deleting ? "Deleting…" : "Delete"}
          </button>
        </div>
      </Modal>
    </motion.div>
  );
}
