import React, { useEffect, useState, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Megaphone, Send, Trash2, Eye } from "lucide-react";
import API from "../api";
import { useToast } from "../components/ui/Toast.jsx";
import Card from "../components/ui/Card.jsx";
import PageHeader from "../components/ui/PageHeader.jsx";
import Modal from "../components/ui/Modal.jsx";
import Skeleton from "../components/ui/Skeleton.jsx";
import OwnerAnnouncementCard from "../components/OwnerAnnouncementCard.jsx";
import { container, item } from "../components/ui/motion.js";
import { timeAgo } from "../utils/ui.js";
import { EmojiText, PtEmojiButton } from "../components/PtEmoji.jsx";
import { insertAtCursor } from "../utils/ptEmojis.js";

// The owner's announcements: pinned at the top of every student's dashboard until they tap "Got it"
export default function OwnerAnnouncements() {
  const toast = useToast();
  const [list, setList] = useState(null);
  const [students, setStudents] = useState(0);
  const [title, setTitle] = useState("");
  const [message, setMessage] = useState("");
  const titleRef = useRef(null);
  const messageRef = useRef(null);
  const [posting, setPosting] = useState(false);
  const [confirm, setConfirm] = useState(null);
  const [deleting, setDeleting] = useState(false);

  useEffect(() => {
    API.get("/owner/announcements")
      .then(({ data }) => {
        setList(data.announcements);
        setStudents(data.students);
      })
      .catch(() => {
        setList([]);
        toast({ type: "error", title: "Couldn't load your announcements" });
      });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  const publish = async (e) => {
    e.preventDefault();
    if (!title.trim() || !message.trim()) return;
    setPosting(true);
    try {
      const { data } = await API.post("/owner/announcements", { title, message });
      setList((l) => [data, ...(l || [])]);
      setTitle("");
      setMessage("");
      toast({ title: "Announcement published", description: "It's pinned on every student's dashboard now." });
    } catch (err) {
      toast({ type: "error", title: err.response?.data?.message || "Couldn't publish it" });
    } finally {
      setPosting(false);
    }
  };

  const remove = async () => {
    setDeleting(true);
    try {
      await API.delete(`/owner/announcements/${confirm._id}`);
      setList((l) => l.filter((a) => a._id !== confirm._id));
      toast({ type: "info", title: "Announcement removed" });
      setConfirm(null);
    } catch (err) {
      toast({ type: "error", title: err.response?.data?.message || "Couldn't remove it" });
    } finally {
      setDeleting(false);
    }
  };

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      <PageHeader title="Announcements" subtitle="Pinned at the top of every student's dashboard until they tap Got it." />

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr,1fr]">
        <Card variants={item} className="p-5">
          <form onSubmit={publish} className="space-y-4">
            <div className="section-title text-base">
              <Megaphone size={16} className="text-accent" /> New announcement
            </div>
            <div>
              <div className="flex items-end justify-between gap-2">
                <label className="label" htmlFor="oa-title">Title</label>
                <PtEmojiButton className="mb-1.5" onPick={(code) => setTitle(insertAtCursor(titleRef.current, title, code).slice(0, 100))} />
              </div>
              <input
                ref={titleRef}
                id="oa-title"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                maxLength={100}
                placeholder="Mid-term timetable is out"
                className="input"
              />
            </div>
            <div>
              <div className="flex items-end justify-between gap-2">
                <label className="label" htmlFor="oa-message">Message</label>
                <PtEmojiButton className="mb-1.5" onPick={(code) => setMessage(insertAtCursor(messageRef.current, message, code).slice(0, 1000))} />
              </div>
              <textarea
                ref={messageRef}
                id="oa-message"
                value={message}
                onChange={(e) => setMessage(e.target.value)}
                maxLength={1000}
                placeholder="What should every student know?"
                className="input min-h-32 resize-y"
              />
              <div className="mt-1 text-right text-[11px] text-zinc-500">{message.length}/1000</div>
            </div>
            <button type="submit" disabled={!title.trim() || !message.trim() || posting} className="btn-primary w-full sm:w-auto">
              <Send size={16} /> {posting ? "Publishing…" : "Publish to students"}
            </button>
          </form>
        </Card>

        <motion.div variants={item}>
          <div className="label">Preview on the student dashboard</div>
          <OwnerAnnouncementCard
            note={{ title: title.trim() || "Your title", message: message.trim() || "Your message shows here.", createdAt: new Date() }}
            onDismiss={() => {}}
          />
          <p className="mt-2 text-xs text-zinc-500">
            Students see it above everything else, and it also appears in their notification bell. Got it hides it for that student only.
          </p>
        </motion.div>
      </div>

      <Card variants={item} className="p-0" spotlight={false}>
        <div className="border-b border-white/[0.06] px-5 py-4">
          <div className="section-title text-base">Published</div>
        </div>
        {!list ? (
          <div className="space-y-2 p-5">
            <Skeleton className="h-16" />
            <Skeleton className="h-16" />
          </div>
        ) : list.length === 0 ? (
          <p className="px-5 py-8 text-center text-sm text-zinc-400">Nothing published yet. Your first announcement will show here.</p>
        ) : (
          <ul>
            <AnimatePresence initial={false}>
              {list.map((a) => (
                <motion.li
                  key={a._id}
                  layout
                  exit={{ opacity: 0, height: 0 }}
                  className="flex items-start gap-3 border-t border-white/[0.06] px-5 py-4 first:border-t-0"
                >
                  <div className="min-w-0 flex-1">
                    <div className="font-semibold text-white"><EmojiText text={a.title} size={18} big={false} /></div>
                    <p className="mt-0.5 line-clamp-2 whitespace-pre-line text-sm text-zinc-400"><EmojiText text={a.message} size={18} big={false} /></p>
                    <div className="mt-1.5 flex flex-wrap items-center gap-x-3 text-xs text-zinc-500">
                      <span>{timeAgo(a.createdAt)}</span>
                      <span className="inline-flex items-center gap-1">
                        <Eye size={12} /> {a.seen} of {students} student{students === 1 ? "" : "s"} tapped Got it
                      </span>
                    </div>
                  </div>
                  <button
                    onClick={() => setConfirm(a)}
                    className="btn-ghost !min-h-[34px] !px-3 !py-1.5 text-xs text-rose-300 hover:bg-rose-500/10"
                    aria-label={`Remove ${a.title}`}
                  >
                    <Trash2 size={14} /> <span className="hidden sm:inline">Remove</span>
                  </button>
                </motion.li>
              ))}
            </AnimatePresence>
          </ul>
        )}
      </Card>

      <Modal
        open={!!confirm}
        onClose={() => !deleting && setConfirm(null)}
        title="Remove this announcement?"
        subtitle="It disappears from every student's dashboard and notification bell. This can't be undone."
        width="max-w-md"
      >
        <div className="mb-4 rounded-xl bg-white/[0.04] px-3 py-2 text-sm font-semibold text-zinc-200">{confirm?.title}</div>
        <div className="flex justify-end gap-2">
          <button onClick={() => setConfirm(null)} disabled={deleting} className="btn-ghost">Keep</button>
          <button onClick={remove} disabled={deleting} className="btn-danger">
            <Trash2 size={15} /> {deleting ? "Removing…" : "Remove"}
          </button>
        </div>
      </Modal>
    </motion.div>
  );
}
