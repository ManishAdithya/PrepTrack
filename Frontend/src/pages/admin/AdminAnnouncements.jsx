import React, { useEffect, useState, useRef } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Megaphone, Send, Save, Sparkles, Search, Clock, Eye, Pencil } from "lucide-react";
import API from "../../api";
import { useToast } from "../../components/ui/Toast.jsx";
import Card from "../../components/ui/Card.jsx";
import PageHeader from "../../components/ui/PageHeader.jsx";
import EmptyState from "../../components/ui/EmptyState.jsx";
import Skeleton from "../../components/ui/Skeleton.jsx";
import { container } from "../../components/ui/motion.js";
import { celebrate } from "../../utils/confetti.js";
import { readJSON, writeJSON } from "../../utils/gamification.js";
import { timeAgo } from "../../utils/ui.js";
import { EmojiText, PtEmojiButton } from "../../components/PtEmoji.jsx";
import { insertAtCursor } from "../../utils/ptEmojis.js";

// Announcements always go to the CR's whole class (one class, one branch)
const AUDIENCE = "Whole class";


export default function AdminAnnouncements() {
  const toast = useToast();
  const draft = readJSON("pt_announcement_draft", null);

  const [announcements, setAnnouncements] = useState([]);
  const [message, setMessage] = useState(draft?.message || "");
  const composeRef = useRef(null);
  const editRef = useRef(null);
  const [priority, setPriority] = useState(draft?.priority || false);
  const [search, setSearch] = useState("");
  const [loading, setLoading] = useState(true);
  const [publishing, setPublishing] = useState(false);
  const [error, setError] = useState(null);
  const [editing, setEditing] = useState(null); // { id, message, priority } while fixing a published one
  const [saving, setSaving] = useState(false);

  // Fetch all announcements + branch list from backend
  useEffect(() => {
    const fetchAnnouncements = async () => {
      try {
        const { data } = await API.get("/notification");
        // the owner's announcements show on dashboards, not in the CRs' published list
        setAnnouncements(data.filter((n) => !n.fromOwner));
      } catch (err) {
        console.error("Error fetching announcements:", err);
        setError("Failed to load announcements.");
      } finally {
        setLoading(false);
      }
    };
    fetchAnnouncements();
  }, []);

  // Publish new announcement
  const handlePublish = async () => {
    if (!message.trim()) {
      toast({ type: "error", title: "Write a message before publishing" });
      return;
    }
    setPublishing(true);
    try {
      const { data } = await API.post("/notification/create", { message, audience: AUDIENCE, priority });
      setAnnouncements([data, ...announcements]); // Add new one at top
      setMessage("");
      setPriority(false);
      writeJSON("pt_announcement_draft", null);
      celebrate({ particleCount: 60 });
      toast({ title: "Announcement published", description: "Sent to everyone in your class." });
    } catch (err) {
      console.error("Error publishing announcement:", err);
      toast({ type: "error", title: "Failed to publish announcement" });
    } finally {
      setPublishing(false);
    }
  };

  // Fix a published announcement. Students see it marked "edited"; nobody gets notified again.
  const saveEdit = async () => {
    const text = editing.message.trim();
    if (!text) return toast({ type: "error", title: "The announcement can't be empty" });
    setSaving(true);
    try {
      const { data } = await API.put(`/notification/${editing.id}`, { message: text, priority: editing.priority });
      setAnnouncements((list) => list.map((a) => (String(a.id || a._id) === String(editing.id) ? { ...a, ...data } : a)));
      setEditing(null);
      toast({ title: "Announcement updated", description: "Students see the new text, marked as edited." });
    } catch (err) {
      toast({ type: "error", title: "Couldn't save the changes", description: err.response?.data?.message || "Try again." });
    } finally {
      setSaving(false);
    }
  };

  const saveDraft = () => {
    writeJSON("pt_announcement_draft", { message, priority });
    toast({ type: "info", title: "Draft saved on this device" });
  };

  const filtered = announcements.filter((a) => a.message.toLowerCase().includes(search.toLowerCase()));
  const audienceLabel = () => AUDIENCE;

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-6">
      <PageHeader title="Announcements" subtitle="Share news, deadlines and exam updates with the whole class." />

      <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
        {/* Composer */}
        <Card className="p-6" spotlight={false}>
          <div className="mb-4 flex items-center justify-between gap-2">
            <h2 className="section-title">Create a new announcement</h2>
            <PtEmojiButton onPick={(code) => setMessage(insertAtCursor(composeRef.current, message, code).slice(0, 500))} />
          </div>
          <textarea
            ref={composeRef}
            className="input h-36 resize-none"
            placeholder="Compose your announcement here…"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            maxLength={500}
          />
          <div className="mt-1 text-right text-[11px] text-zinc-500">{message.length}/500</div>


          <button type="button" onClick={() => setPriority((p) => !p)} className="mt-4 flex w-full items-center gap-3 rounded-2xl border border-white/[0.08] bg-white/[0.03] p-3 text-left transition hover:bg-white/[0.05]">
            <span className={`relative h-6 w-11 rounded-full border transition ${priority ? "border-rose-400/40 bg-rose-500/40" : "border-white/10 bg-white/10"}`}>
              <motion.span layout transition={{ type: "spring", stiffness: 500, damping: 30 }} className={`absolute top-0.5 h-[18px] w-[18px] rounded-full ${priority ? "right-0.5 bg-rose-200" : "left-0.5 bg-zinc-300"}`} />
            </span>
            <span>
              <span className="block text-sm font-semibold text-white">High priority</span>
              <span className="text-xs text-zinc-400">Highlighted in red on every student's dashboard</span>
            </span>
          </button>

          {/* Live preview */}
          <div className="mt-5">
            <div className="label flex items-center gap-1.5"><Eye size={12} /> Student preview</div>
            <div className={`relative overflow-hidden rounded-2xl border p-4 ${priority ? "border-rose-400/25 bg-rose-500/[0.08]" : "border-white/[0.06] bg-white/[0.03]"}`}>
              {priority && <div className="absolute inset-y-0 left-0 w-1 bg-rose-400 " />}
              <div className="flex items-start gap-2 text-sm text-zinc-200">
                {priority && <Sparkles size={16} className="mt-0.5 shrink-0 text-rose-300" />}
                {message ? <EmojiText text={message} size={18} big={false} /> : <span className="text-zinc-500">Your message will appear here…</span>}
              </div>
              <div className="mt-2 flex items-center gap-2 text-xs text-zinc-500"><Clock size={12} /> just now · {AUDIENCE}</div>
            </div>
          </div>

          <div className="mt-5 flex gap-2">
            <button onClick={handlePublish} disabled={publishing} className="btn-primary flex-1">
              <Send size={16} /> {publishing ? "Publishing…" : "Publish announcement"}
            </button>
            <button onClick={saveDraft} className="btn-ghost">
              <Save size={16} /> Save draft
            </button>
          </div>
        </Card>

        {/* Published */}
        <Card className="p-6" spotlight={false}>
          <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
            <h2 className="section-title">Published <span className="chip">{announcements.length}</span></h2>
            <div className="relative w-full sm:w-60">
              <Search size={15} className="absolute left-3.5 top-1/2 -translate-y-1/2 text-zinc-500" />
              <input placeholder="Search announcements…" value={search} onChange={(e) => setSearch(e.target.value)} className="input !py-2 pl-9" />
            </div>
          </div>

          {loading ? (
            <div className="space-y-3">{[0, 1, 2].map((i) => <Skeleton key={i} className="h-20" />)}</div>
          ) : error ? (
            <p className="text-sm text-rose-300">{error}</p>
          ) : filtered.length === 0 ? (
            <EmptyState icon={Megaphone} title="No announcements found" />
          ) : (
            <div className="fade-edges fade-bottom max-h-[38rem] space-y-3 overflow-y-auto pr-1">
              <AnimatePresence initial={false}>
                {filtered.map((x, idx) => (
                  <motion.div
                    key={x.id || x._id || idx}
                    layout
                    initial={{ opacity: 0, y: -12, scale: 0.98 }}
                    animate={{ opacity: 1, y: 0, scale: 1 }}
                    className={`relative overflow-hidden rounded-2xl border p-4 ${x.priority ? "border-rose-400/25 bg-rose-500/[0.08]" : "border-white/[0.06] bg-white/[0.03]"}`}
                  >
                    {(editing && String(editing.id) === String(x.id || x._id) ? editing.priority : x.priority) && <div className="absolute inset-y-0 left-0 w-1 bg-rose-400 " />}
                    {editing && String(editing.id) === String(x.id || x._id) ? (
                      <div>
                        <textarea
                          ref={editRef}
                          className="input h-28 resize-none"
                          value={editing.message}
                          onChange={(e) => setEditing({ ...editing, message: e.target.value })}
                          maxLength={500}
                          autoFocus
                          aria-label="Edit announcement"
                        />
                        <div className="mt-2 flex flex-wrap items-center gap-2">
                          <PtEmojiButton onPick={(code) => setEditing({ ...editing, message: insertAtCursor(editRef.current, editing.message, code).slice(0, 500) })} />
                          <label className="mr-auto flex cursor-pointer items-center gap-2 text-xs text-zinc-300">
                            <input
                              type="checkbox"
                              checked={editing.priority}
                              onChange={(e) => setEditing({ ...editing, priority: e.target.checked })}
                              className="h-4 w-4 accent-rose-400"
                            />
                            High priority
                          </label>
                          <span className="text-[11px] text-zinc-500">{editing.message.length}/500</span>
                          <button onClick={() => setEditing(null)} disabled={saving} className="btn-ghost !min-h-[34px] !px-3 !py-1.5 text-xs">
                            Cancel
                          </button>
                          <button onClick={saveEdit} disabled={saving} className="btn-primary !min-h-[34px] !px-3 !py-1.5 text-xs">
                            <Save size={14} /> {saving ? "Saving…" : "Save"}
                          </button>
                        </div>
                        <p className="mt-2 text-[11px] text-zinc-500">Students see the new text marked as edited. No new notification is sent.</p>
                      </div>
                    ) : (
                      <>
                        <div className="flex items-start gap-2">
                          <div className="min-w-0 flex-1 whitespace-pre-line text-sm text-zinc-200"><EmojiText text={x.message} size={18} big={false} /></div>
                          <button
                            onClick={() => setEditing({ id: x.id || x._id, message: x.message, priority: !!x.priority })}
                            className="grid h-8 w-8 shrink-0 place-items-center rounded-lg text-zinc-400 transition hover:bg-white/5 hover:text-white"
                            aria-label="Edit announcement"
                            title="Edit"
                          >
                            <Pencil size={15} />
                          </button>
                        </div>
                        <div className="mt-3 flex flex-wrap items-center gap-2 text-xs text-zinc-500">
                          <Clock size={12} /> {timeAgo(x.createdAt)}
                          {x.editedAt && <span>· edited {timeAgo(x.editedAt)}</span>}
                          <span className="chip">{audienceLabel(x.audience)}</span>
                          {x.priority && <span className="chip !border-rose-400/30 !bg-rose-500/10 !text-rose-200">High priority</span>}
                        </div>
                      </>
                    )}
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </Card>
      </div>
    </motion.div>
  );
}
