import React, { useEffect, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Bell, BellOff, BellRing, X } from "lucide-react";
import { useToast } from "./ui/Toast.jsx";
import { pushStatus, sendTestPush, turnOffPush, turnOnPush } from "../utils/push.js";

// Phone and laptop notifications: a switch for the account menu, and a one-time card for the dashboard.

const HIDE_KEY = "pt_push_prompt_hidden";

function usePush() {
  const toast = useToast();
  const [status, setStatus] = useState(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    let live = true;
    pushStatus().then((s) => live && setStatus(s));
    return () => {
      live = false;
    };
  }, []);

  const turnOn = async () => {
    setBusy(true);
    try {
      setStatus(await turnOnPush());
      sendTestPush().catch(() => {});
      toast({ title: "Notifications are on", description: "You'll get a test one in a moment." });
    } catch (err) {
      if (err.message === "blocked") {
        setStatus("denied");
        toast({ type: "error", title: "Notifications are blocked", description: "Allow them for PrepTrack in your browser's site settings, then try again." });
      } else if (err.message !== "dismissed") {
        toast({ type: "error", title: "Couldn't turn on notifications", description: err.response?.data?.message || err.message });
      }
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    setBusy(true);
    try {
      setStatus(await turnOffPush());
      toast({ type: "info", title: "Notifications are off on this device" });
    } finally {
      setBusy(false);
    }
  };

  return { status, busy, turnOn, turnOff };
}

// Account menu item: shows whether this device gets notifications, and switches them
export function PushMenuItem({ className = "" }) {
  const { status, busy, turnOn, turnOff } = usePush();
  if (!status || status === "unavailable" || status === "unsupported") return null;

  if (status === "ios-install")
    return (
      <p className="px-3 py-2 text-xs text-zinc-400">
        <Bell size={13} className="mr-1 inline text-accent" />
        For notifications on iPhone, add PrepTrack to your Home Screen first (Share → Add to Home Screen) and open it from there.
      </p>
    );

  if (status === "denied")
    return (
      <p className="px-3 py-2 text-xs text-zinc-400">
        <BellOff size={13} className="mr-1 inline text-rose-300" />
        Notifications are blocked for PrepTrack. Allow them in your browser's site settings.
      </p>
    );

  const on = status === "on";
  return (
    <button onClick={on ? turnOff : turnOn} disabled={busy} className={className} role="menuitemcheckbox" aria-checked={on}>
      {on ? <BellRing size={16} className="text-accent" /> : <Bell size={16} className="text-zinc-500" />}
      <span className="flex-1 text-left">Notifications</span>
      <span className={`rounded-full px-2 py-0.5 text-[10px] font-bold uppercase ${on ? "bg-accent text-black" : "bg-white/10 text-zinc-400"}`}>
        {busy ? "…" : on ? "On" : "Off"}
      </span>
    </button>
  );
}

// Dashboard card, shown until the student turns notifications on or taps "Not now"
export function PushPrompt() {
  const { status, busy, turnOn } = usePush();
  const [hidden, setHidden] = useState(() => {
    try {
      return localStorage.getItem(HIDE_KEY) === "1";
    } catch {
      return false;
    }
  });
  const hide = () => {
    setHidden(true);
    try {
      localStorage.setItem(HIDE_KEY, "1");
    } catch {
      /* storage blocked */
    }
  };

  const show = !hidden && (status === "off" || status === "ios-install");
  return (
    <AnimatePresence initial={false}>
      {show && (
        <motion.div
          initial={{ opacity: 0, y: -8 }}
          animate={{ opacity: 1, y: 0 }}
          exit={{ opacity: 0, height: 0, marginTop: 0 }}
          className="flex items-start gap-3 rounded-xl border border-white/10 bg-ink-800 px-3.5 py-3"
        >
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-accent/15 text-accent">
            <BellRing size={17} aria-hidden="true" />
          </div>
          <div className="min-w-0 flex-1">
            <div className="text-sm font-semibold text-white">Get notified on this device</div>
            <p className="mt-0.5 text-[13px] leading-relaxed text-zinc-400">
              {status === "ios-install"
                ? "On iPhone, add PrepTrack to your Home Screen first (Share → Add to Home Screen), then open it from there to turn notifications on."
                : "New exams, announcements, new forum questions, replies to yours, and when your upload goes live."}
            </p>
            {status === "off" && (
              <div className="mt-2.5 flex items-center gap-2">
                <button onClick={turnOn} disabled={busy} className="rounded-lg bg-accent px-3 py-1.5 text-xs font-bold text-black transition hover:bg-accent-soft">
                  {busy ? "Turning on…" : "Turn on"}
                </button>
                <button onClick={hide} className="rounded-lg px-3 py-1.5 text-xs font-semibold text-zinc-400 hover:text-white">
                  Not now
                </button>
              </div>
            )}
          </div>
          <button onClick={hide} className="shrink-0 rounded-md p-1 text-zinc-500 hover:text-white" aria-label="Hide">
            <X size={15} />
          </button>
        </motion.div>
      )}
    </AnimatePresence>
  );
}
