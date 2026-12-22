import React, { useCallback, useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Camera, Check, Copy, Download, History, KeyRound, Plus, RotateCw, ShieldOff, TriangleAlert } from "lucide-react";
import API from "../../api";
import { container } from "../ui/motion.js";
import Skeleton from "../ui/Skeleton.jsx";
import Segmented from "../ui/Segmented.jsx";
import { useToast } from "../ui/Toast.jsx";
import { ACCENT, STATUS, ago, dateTime } from "./theme.js";
import { EmptyNote, LoadError, Panel, Stat, TabBar } from "./ui.jsx";
import { ScrollTable } from "../ui/ScrollRow.jsx";

// Owner dashboard → External Analytics Integration: a read-only report an authorised assistant
// fetches with its own token (never the owner's sign-in). Tokens are shown once, on creation.

const LOOK = {
  connected: { label: "Connected", color: STATUS.good, note: "An external assistant has read the report." },
  ready: { label: "Ready", color: ACCENT, note: "A credential exists; no external request yet." },
  no_credential: { label: "Not set up", color: STATUS.neutral, note: "Create a credential to let an assistant read the report." },
};
const CRED_LOOK = { active: STATUS.good, expired: STATUS.warning, revoked: STATUS.neutral };
const SNAP_LOOK = { provisional: ACCENT, final: STATUS.good, failed: STATUS.critical, pending: STATUS.neutral };
const EXPIRY = [
  { value: "90", label: "90 days" },
  { value: "365", label: "1 year" },
  { value: "", label: "Never" },
];
const PERIODS = [
  { value: "7d", label: "7 days" },
  { value: "30d", label: "30 days" },
  { value: "all", label: "All" },
];

const Dot = ({ color }) => <span className="inline-block h-2 w-2 shrink-0 rounded-full" style={{ background: color }} aria-hidden="true" />;

function CopyField({ label, value, mono = true }) {
  const [done, setDone] = useState(false);
  const copy = () => {
    navigator.clipboard?.writeText(value).then(() => {
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    });
  };
  return (
    <div>
      <div className="text-xs text-zinc-500">{label}</div>
      <div className="mt-1 flex items-center gap-2 rounded-lg border border-white/[0.08] bg-ink-900 px-3 py-2">
        <code className={`min-w-0 flex-1 break-all text-xs text-zinc-200 ${mono ? "font-mono" : ""}`}>{value}</code>
        <button onClick={copy} className="shrink-0 text-zinc-400 transition hover:text-accent" aria-label={`Copy ${label}`}>
          {done ? <Check size={15} className="text-accent" /> : <Copy size={15} />}
        </button>
      </div>
    </div>
  );
}

function saveFile(name, text, type) {
  const url = URL.createObjectURL(new Blob([text], { type }));
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export default function ReportingTab() {
  const toast = useToast();
  const [d, setD] = useState(null);
  const [error, setError] = useState(null);
  const [loading, setLoading] = useState(false);
  const [busy, setBusy] = useState("");
  const [name, setName] = useState("");
  const [expiry, setExpiry] = useState("90");
  const [secret, setSecret] = useState(null); // { token, prefix } shown once
  const [confirm, setConfirm] = useState(null); // { id, action }
  const [period, setPeriod] = useState("7d");

  const load = useCallback(() => {
    setLoading(true);
    API.get("/owner/reporting")
      .then(({ data }) => {
        setD(data);
        setError(null);
      })
      .catch((e) => setError(e.response?.data?.message || "Couldn't load the integration."))
      .finally(() => setLoading(false));
  }, []);
  useEffect(load, [load]);

  const run = async (key, fn, done) => {
    setBusy(key);
    try {
      await fn();
      if (done) toast({ type: "success", title: done });
      load();
    } catch (e) {
      toast({ type: "error", title: e.response?.data?.message || "Something went wrong" });
    } finally {
      setBusy("");
      setConfirm(null);
    }
  };

  const create = () =>
    run("create", async () => {
      const { data } = await API.post("/owner/reporting/credentials", { name: name.trim() || undefined, expiresInDays: expiry ? Number(expiry) : undefined });
      setSecret({ token: data.token, prefix: data.credential.prefix });
      setName("");
    });
  const rotate = (id) =>
    run("rotate", async () => {
      const { data } = await API.post(`/owner/reporting/credentials/${id}/rotate`);
      setSecret({ token: data.token, prefix: data.credential.prefix, replaced: data.replaced });
    });
  const revoke = (id) => run("revoke", () => API.delete(`/owner/reporting/credentials/${id}`), "Credential revoked");
  const snapshot = () =>
    run("snapshot", async () => {
      const { data } = await API.post("/owner/reporting/snapshot");
      if (data.snapshot?.skipped === "already_final") toast({ type: "info", title: "Today's snapshot is already final" });
      else if (data.snapshot?.skipped) toast({ type: "info", title: "A snapshot is being generated right now" });
      else if (data.snapshot?.error) toast({ type: "error", title: "Snapshot failed — see Last error" });
      else toast({ type: "success", title: "Snapshot saved" });
    });
  const backfill = () => run("backfill", async () => {
    const { data } = await API.post("/owner/reporting/backfill");
    toast({ type: "success", title: data.created ? `Recovered ${data.created} past day${data.created > 1 ? "s" : ""} from stored records` : "No missing days" });
  });
  const downloadJson = () =>
    run("json", async () => {
      const { data } = await API.get(`/owner/reporting/report.json?period=${period}`);
      saveFile(`preptrack-owner-report-${data.metadata?.window?.end_day || "latest"}-${period}.json`, JSON.stringify(data, null, 2), "application/json");
    });
  const downloadCsv = () =>
    run("csv", async () => {
      const { data } = await API.get("/owner/reporting/history.csv?days=90", { responseType: "text" });
      saveFile("preptrack-history-90-days.csv", typeof data === "string" ? data : String(data), "text/csv");
    });

  if (error && !d) return <LoadError error={error} onRetry={load} />;
  if (!d) return <Skeleton className="h-72" />;

  const look = LOOK[d.status] || LOOK.no_credential;
  const active = d.credentials.filter((c) => c.state === "active");
  const s = d.snapshots;

  return (
    <motion.div variants={container} initial="hidden" animate="show" className="space-y-5">
      <TabBar generatedAt={d.generatedAt} loading={loading} onRefresh={load} />

      <Panel
        title="External Analytics Integration"
        sub="A read-only report of these dashboard numbers, for an assistant you authorise. Aggregates only: no names, emails, roll numbers or messages."
        tip="The assistant sends its own token in the Authorization header. That token can only read the report: it can't sign in, open this dashboard or change anything. Revoke it here at any time."
      >
        <div className="flex flex-wrap items-center gap-3 rounded-xl border border-white/[0.06] bg-ink-900 p-3">
          <span className="inline-flex items-center gap-1.5 rounded-[3px] border border-white/10 px-3 py-1 text-sm font-semibold text-white">
            <Dot color={look.color} /> {look.label}
          </span>
          <span className="text-xs text-zinc-400">{look.note}</span>
          <span className="ml-auto text-xs text-zinc-500">
            Last external request:{" "}
            <span className="text-zinc-200">{d.lastExternalRequest ? `${ago(d.lastExternalRequest.at)} · ${d.lastExternalRequest.endpoint.replace(/^GET \/api\/analytics\/owner-report/, "") || "/"}` : "never"}</span>
          </span>
        </div>
        <div className="mt-4 grid gap-3 md:grid-cols-2">
          <CopyField label="Report endpoint (GET)" value={d.endpoint} />
          <CopyField label="MCP endpoint (POST, read-only tools)" value={d.mcpEndpoint} />
        </div>
        <p className="mt-3 flex items-start gap-2 text-xs text-zinc-500">
          <Dot color={d.vercel.configured ? STATUS.good : STATUS.neutral} />
          <span>
            <span className="text-zinc-300">Vercel Web Analytics:</span> {d.vercel.note}
          </span>
        </p>
      </Panel>

      <Panel title="Credentials" sub={`Read-only tokens · up to ${d.maxActiveCredentials} active · ${d.limits.perHour} requests an hour each`}>
        {secret && (
          <div className="mb-4 rounded-xl border border-accent/40 bg-accent/[0.06] p-3">
            <div className="mb-2 flex items-center gap-2 text-sm font-semibold text-white">
              <TriangleAlert size={16} className="text-accent" /> Copy this token now. It won't be shown again.
            </div>
            <CopyField label={secret.replaced ? `New token (replaces ${secret.replaced}…, which no longer works)` : "New token"} value={secret.token} />
            <p className="mt-2 text-[11px] text-zinc-400">Store it only in the assistant's secret settings. Never paste it into a URL, a chat message or a file in the repository.</p>
            <button onClick={() => setSecret(null)} className="btn-ghost mt-2 !min-h-[30px] !px-3 !py-1 text-xs">
              <Check size={13} /> I've stored it
            </button>
          </div>
        )}

        {d.credentials.length ? (
          <ul className="divide-y divide-white/[0.06]">
            {d.credentials.map((c) => (
              <li key={c.id} className="flex flex-wrap items-center gap-3 py-2.5">
                <KeyRound size={16} className={c.state === "active" ? "text-accent" : "text-zinc-600"} aria-hidden="true" />
                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2 text-sm text-white">
                    <span className="font-semibold">{c.name}</span>
                    <code className="font-mono text-xs text-zinc-400">{c.prefix}…</code>
                    <span className="inline-flex items-center gap-1 text-[11px] text-zinc-400">
                      <Dot color={CRED_LOOK[c.state]} /> {c.state}
                      {c.revokedReason === "rotated" ? " (rotated)" : ""}
                    </span>
                  </div>
                  <div className="text-[11px] text-zinc-500">
                    Created {dateTime(c.createdAt)} · {c.lastUsedAt ? `last used ${ago(c.lastUsedAt)} (${c.useCount} requests)` : "never used"}
                    {c.expiresAt ? ` · expires ${dateTime(c.expiresAt)}` : c.state === "active" ? " · no expiry" : ""}
                  </div>
                </div>
                {c.state === "active" &&
                  (confirm?.id === c.id ? (
                    <div className="flex items-center gap-2 text-xs text-zinc-300">
                      {confirm.action === "revoke" ? "Revoke? The assistant loses access at once." : "Rotate? The current token stops working at once."}
                      <button disabled={!!busy} onClick={() => (confirm.action === "revoke" ? revoke(c.id) : rotate(c.id))} className="btn-primary !min-h-[30px] !px-3 !py-1 text-xs">
                        {confirm.action === "revoke" ? "Revoke" : "Rotate"}
                      </button>
                      <button onClick={() => setConfirm(null)} className="btn-ghost !min-h-[30px] !px-3 !py-1 text-xs">
                        Cancel
                      </button>
                    </div>
                  ) : (
                    <div className="flex gap-2">
                      <button onClick={() => setConfirm({ id: c.id, action: "rotate" })} className="btn-ghost !min-h-[30px] !px-2.5 !py-1 text-xs">
                        <RotateCw size={13} /> Rotate
                      </button>
                      <button onClick={() => setConfirm({ id: c.id, action: "revoke" })} className="btn-ghost !min-h-[30px] !px-2.5 !py-1 text-xs">
                        <ShieldOff size={13} /> Revoke
                      </button>
                    </div>
                  ))}
              </li>
            ))}
          </ul>
        ) : (
          <EmptyNote>No credentials yet.</EmptyNote>
        )}

        {active.length < d.maxActiveCredentials && (
          <div className="mt-4 flex flex-wrap items-end gap-3 border-t border-white/[0.06] pt-4">
            <label className="block min-w-[200px] flex-1">
              <span className="text-xs text-zinc-500">Name</span>
              <input value={name} onChange={(e) => setName(e.target.value)} maxLength={60} placeholder="e.g. ChatGPT nightly report" className="input mt-1 w-full" />
            </label>
            <div>
              <span className="text-xs text-zinc-500">Expires</span>
              <Segmented size="sm" value={expiry} onChange={setExpiry} options={EXPIRY} className="mt-1" />
            </div>
            <button disabled={!!busy} onClick={create} className="btn-primary !min-h-[38px] text-sm">
              <Plus size={15} /> Create credential
            </button>
          </div>
        )}
      </Panel>

      <Panel title="Daily snapshots" sub="The report is saved every evening so the history outlives the 90–120 days raw records are kept" tip={s.next.note}>
        <dl className="grid grid-cols-2 gap-3 lg:grid-cols-4">
          <Stat
            label="Last snapshot"
            value={s.last ? s.last.day.slice(5).split("-").reverse().join("/") : "—"}
            note={
              s.last ? (
                <span className="inline-flex items-center gap-1">
                  <Dot color={SNAP_LOOK[s.last.status] || STATUS.neutral} /> {s.last.status} · {s.last.source}
                  {s.last.generatedAt ? ` · ${dateTime(s.last.generatedAt)}` : ""}
                </span>
              ) : (
                "None yet"
              )
            }
          />
          <Stat label="Next scheduled" value={new Date(s.next.earliest).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} note={`${new Date(s.next.earliest).toLocaleDateString("en-IN", { day: "numeric", month: "short", timeZone: "Asia/Kolkata" })}, by ${new Date(s.next.latest).toLocaleTimeString("en-IN", { hour: "numeric", minute: "2-digit", timeZone: "Asia/Kolkata" })} IST`} />
          <Stat label="Stored days" value={s.count} note={Object.entries(s.byStatus).map(([k, n]) => `${n} ${k}`).join(" · ") || "—"} />
          <Stat label="Scheduler" value={s.cronSecretSet ? "On" : "Off"} note={s.cronSecretSet ? "Vercel Cron, daily" : "Set CRON_SECRET on Vercel"} />
        </dl>
        {s.last?.lastError && (
          <p className="mt-3 flex items-start gap-2 rounded-lg border border-white/[0.08] bg-ink-900 p-2.5 text-xs text-zinc-300">
            <TriangleAlert size={14} className="mt-0.5 shrink-0" style={{ color: STATUS.serious }} /> Last error: {s.last.lastError}
          </p>
        )}
        <div className="mt-4 flex flex-wrap items-center gap-2">
          <button disabled={!!busy} onClick={snapshot} className="btn-primary !min-h-[36px] text-sm">
            <Camera size={15} /> {busy === "snapshot" ? "Generating…" : "Generate snapshot now"}
          </button>
          <button disabled={!!busy} onClick={backfill} className="btn-ghost !min-h-[36px] text-sm" title="Days since the launch with no snapshot get their daily figures recomputed from stored records (no point-in-time report is invented)">
            <History size={15} /> Recover past days
          </button>
          <span className="mx-1 hidden h-6 w-px bg-white/10 sm:block" />
          <Segmented size="sm" value={period} onChange={setPeriod} options={PERIODS} />
          <button disabled={!!busy} onClick={downloadJson} className="btn-ghost !min-h-[36px] text-sm">
            <Download size={15} /> JSON report
          </button>
          <button disabled={!!busy} onClick={downloadCsv} className="btn-ghost !min-h-[36px] text-sm">
            <Download size={15} /> History CSV
          </button>
        </div>
      </Panel>

      <Panel title="Recent access" sub="Every request to the report, accepted or refused. Tokens are never logged; addresses are masked">
        {d.accessLog.length ? (
          <ScrollTable>
            <table className="w-full min-w-[560px] text-left text-xs">
              <thead className="text-zinc-500">
                <tr>
                  <th className="py-1.5 pr-3 font-medium">When (IST)</th>
                  <th className="py-1.5 pr-3 font-medium">Request</th>
                  <th className="py-1.5 pr-3 font-medium">Result</th>
                  <th className="py-1.5 pr-3 font-medium">Token</th>
                  <th className="py-1.5 font-medium">From</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-white/[0.05] text-zinc-300">
                {d.accessLog.map((l, i) => (
                  <tr key={i}>
                    <td className="whitespace-nowrap py-1.5 pr-3">{dateTime(l.at)}</td>
                    <td className="py-1.5 pr-3 font-mono">
                      {l.endpoint.replace("/api/analytics/owner-report", "") || "/"}
                      {Object.keys(l.query || {}).length ? <span className="text-zinc-500"> ?{new URLSearchParams(l.query).toString()}</span> : null}
                    </td>
                    <td className="whitespace-nowrap py-1.5 pr-3">
                      <span className="inline-flex items-center gap-1">
                        <Dot color={l.outcome === "ok" ? STATUS.good : l.outcome === "error" ? STATUS.critical : STATUS.warning} /> {l.status} {l.outcome !== "ok" ? l.outcome.replace("_", " ") : ""}
                      </span>
                      <span className="text-zinc-500"> · {l.ms} ms</span>
                    </td>
                    <td className="py-1.5 pr-3 font-mono text-zinc-400">{l.credentialPrefix ? `${l.credentialPrefix}…` : "—"}</td>
                    <td className="py-1.5 font-mono text-zinc-400">{l.ip || "—"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </ScrollTable>
        ) : (
          <EmptyNote>No requests yet.</EmptyNote>
        )}
      </Panel>
    </motion.div>
  );
}
