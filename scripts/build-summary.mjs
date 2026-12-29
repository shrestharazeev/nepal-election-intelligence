#!/usr/bin/env node
// build-summary.mjs — unify the two NEI pipelines into one summary contract.
//
// Inputs (no network, dependency-free, Node 20):
//   summary.json                          archive dashboard data (Python DB export)
//   data/social-feed.json                 filtered public feed (collect-social.mjs)
//   data/sentiment-eval-results.json      optional; copied to summary.sentiment_eval
//   data/history.json                     optional; daily snapshots (created if absent)
//
// Outputs:
//   summary.json   same sections as before, plus unified / what_changed /
//                  freshness / local_2027 / history (and sentiment_eval if present)
//   data/history.json  one snapshot per UTC date (seeded honestly from
//                  summary.daily_series the first time, labelled as such)
//
// The archive total and the feed total are different numbers by design:
// the archive is everything collected; the feed is the relevance-filtered,
// last-90-days public view. `unified.explanation` says so in plain words so
// the UI never presents them as if they should match.
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

export const STALE_AFTER_HOURS = 12;
export const LOCAL_GOVERNMENTS_TOTAL = 753;

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");

function num(v) {
  return typeof v === "number" && Number.isFinite(v) ? v : null;
}

export function archiveTotal(summary) {
  return (
    num(summary?.data_quality?.total_items) ??
    num(summary?.geography?.total_items) ??
    num(summary?.period_comparisons?.["30d"]?.items) ??
    null
  );
}

export function buildUnified(summary, feed) {
  const archive_total = archiveTotal(summary);
  const feed_total = num(feed?.total_items) ?? (Array.isArray(feed?.items) ? feed.items.length : null);
  return {
    archive_total,
    archive_generated_at: summary?.generated_at ?? null,
    feed_total,
    feed_generated_at: feed?.generated_at ?? null,
    explanation:
      "Two views of the same permitted-source collection, not two competing counts. " +
      `The archive total (${archive_total ?? "unknown"}) is every item stored from permitted sources. ` +
      `The public feed total (${feed_total ?? "unknown"}) is the smaller, relevance-filtered view ` +
      "limited to roughly the last 90 days, where Facebook/Instagram/TikTok/X items appear only as " +
      "'Web mentions' discovery items from Google News RSS. The feed is expected to be much smaller " +
      "than the archive. These counts are not voter intention.",
  };
}

function itemMatchesSubject(item, subjectLower) {
  const haystacks = [
    item?.title,
    item?.text,
    ...(Array.isArray(item?.parties) ? item.parties : []),
    ...(Array.isArray(item?.leaders) ? item.leaders : []),
    ...(Array.isArray(item?.issues) ? item.issues : []),
    ...(Array.isArray(item?.topics) ? item.topics : []),
  ];
  return haystacks.some(
    (h) => typeof h === "string" && h.toLowerCase().includes(subjectLower),
  );
}

export function linksForSubject(subject, summary, feed, max = 3) {
  const subjectLower = String(subject ?? "").toLowerCase();
  if (!subjectLower) return [];
  const links = [];
  const seen = new Set();
  const consider = (item) => {
    if (links.length >= max || !itemMatchesSubject(item, subjectLower)) return;
    const url = item?.url ?? item?.source_url ?? null;
    if (!url || seen.has(url)) return;
    seen.add(url);
    const title = (item?.title || item?.text || subject).toString().trim().slice(0, 160);
    links.push({ title, url });
  };
  for (const item of summary?.latest_items ?? []) consider(item);
  for (const item of feed?.items ?? []) consider(item);
  return links;
}

export function buildWhatChanged(summary, feed) {
  const alerts = Array.isArray(summary?.alerts) ? summary.alerts : [];
  return alerts.map((a) => ({
    subject: a.subject,
    kind: a.kind,
    current_24h: num(a.current_24h),
    prior_24h: num(a.prior_24h),
    note:
      a.note ??
      "Conversation-volume change in collected permitted sources; not a measure of voter intention.",
    links: linksForSubject(a.subject, summary, feed, 3),
  }));
}

export function buildFreshness(summary, feed, now = new Date()) {
  const sources = [];
  for (const p of summary?.platforms ?? []) {
    sources.push({
      name: `Archive · ${p.name ?? p.id ?? "unknown"}`,
      status: p.status ?? "unknown",
      last_run_at: p.last_run_at ?? null,
    });
  }
  for (const s of feed?.sources ?? []) {
    sources.push({
      name: `Feed · ${s.name ?? s.id ?? "unknown"}`,
      status: s.status ?? "unknown",
      // Feed sources carry no per-source timestamp; they ran when the feed
      // was generated.
      last_run_at: s.last_run_at ?? feed?.generated_at ?? null,
    });
  }
  return {
    generated_at: now.toISOString(),
    stale_after_hours: STALE_AFTER_HOURS,
    sources,
  };
}

export function buildLocal2027(summary) {
  // Province names and district counts come only from data already in the
  // summary (phase2 census province_context, falling back to geography
  // province names). Nothing is invented: ward-level structure stays
  // explicitly pending until a verified official source is loaded.
  const ctx = summary?.phase2?.province_context;
  let provinces = [];
  if (Array.isArray(ctx) && ctx.length) {
    provinces = ctx.map((p) => {
      const out = { name: p.province ?? p.name };
      if (num(p.districts) !== null) out.districts_count = p.districts;
      return out;
    });
  } else if (Array.isArray(summary?.geography?.provinces)) {
    provinces = summary.geography.provinces.map((p) => ({ name: p.name }));
  }
  return {
    local_governments_total: LOCAL_GOVERNMENTS_TOTAL,
    status: "structure_pending",
    note:
      "Nepal has 753 local governments. The province/district skeleton below is from data " +
      "already verified in this summary; the full local-government and ward structure for " +
      "the 2027 local elections is not loaded yet and is shown as pending rather than guessed.",
    wards: {
      status: "pending",
      note:
        "Ward-level counts and boundaries are pending a verified official source. " +
        "No ward numbers are shown until that source is loaded.",
    },
    provinces,
  };
}

function countsByName(list) {
  if (!Array.isArray(list)) return null;
  const out = {};
  for (const e of list) {
    if (e && typeof e.name === "string" && num(e.count) !== null) out[e.name] = e.count;
  }
  return out;
}

export function snapshotFor(summary, feed, date) {
  return {
    date,
    source: "build-summary",
    archive_total: archiveTotal(summary),
    feed_total: num(feed?.total_items) ?? (Array.isArray(feed?.items) ? feed.items.length : null),
    sentiment: summary?.sentiment ?? null,
    party_mentions: countsByName(summary?.party_mentions),
    issue_mentions: countsByName(summary?.trending_issues),
  };
}

export function seedHistory(summary) {
  // Honest seed: daily_series only carries per-day sentiment totals, so
  // seeded snapshots say exactly that and leave party/issue totals null.
  const series = Array.isArray(summary?.daily_series) ? summary.daily_series : [];
  return series
    .filter((d) => d && typeof d.date === "string")
    .map((d) => ({
      date: d.date,
      source: "seeded_from_summary_daily_series",
      archive_total: null,
      feed_total: null,
      daily_items: num(d.total),
      sentiment: {
        positive: num(d.positive),
        negative: num(d.negative),
        neutral: num(d.neutral),
      },
      party_mentions: null,
      issue_mentions: null,
    }));
}

export function upsertHistory(history, summary, feed, now = new Date()) {
  const existing = Array.isArray(history?.snapshots) ? history.snapshots : null;
  const snapshots = existing ?? seedHistory(summary);
  const today = now.toISOString().slice(0, 10);
  const snap = snapshotFor(summary, feed, today);
  const idx = snapshots.findIndex((s) => s.date === today);
  if (idx >= 0) snapshots[idx] = snap;
  else snapshots.push(snap);
  snapshots.sort((a, b) => String(a.date).localeCompare(String(b.date)));
  return {
    generated_at: now.toISOString(),
    note:
      "One snapshot per UTC date, appended by scripts/build-summary.mjs. " +
      "Snapshots labelled seeded_from_summary_daily_series carry only the daily " +
      "sentiment totals that existed before history tracking started; party/issue " +
      "totals are null there, not zero. Use this file for prior-period (e.g. 30-day) comparisons.",
    snapshots,
  };
}

export function buildSummary(summary, feed, { sentimentEval = null, history = null, now = new Date() } = {}) {
  const out = { ...summary }; // preserve every existing section untouched
  out.unified = buildUnified(summary, feed);
  out.what_changed = buildWhatChanged(summary, feed);
  out.freshness = buildFreshness(summary, feed, now);
  out.local_2027 = buildLocal2027(summary);
  if (sentimentEval !== null && sentimentEval !== undefined) {
    out.sentiment_eval = sentimentEval;
  }
  if (history) {
    const dates = history.snapshots.map((s) => s.date);
    out.history = {
      snapshots: history.snapshots.length,
      first_date: dates[0] ?? null,
      last_date: dates[dates.length - 1] ?? null,
      file: "data/history.json",
      note: "Daily snapshots for prior-period comparisons; see data/history.json.",
    };
  }
  return out;
}

function readJson(path) {
  return JSON.parse(readFileSync(path, "utf8"));
}

export function main(argv = process.argv.slice(2)) {
  const root = argv.includes("--root") ? argv[argv.indexOf("--root") + 1] : SITE_ROOT;
  const summaryPath = join(root, "summary.json");
  const feedPath = join(root, "data", "social-feed.json");
  const historyPath = join(root, "data", "history.json");
  const evalPath = join(root, "data", "sentiment-eval-results.json");

  const summary = readJson(summaryPath);
  const feed = readJson(feedPath);
  const sentimentEval = existsSync(evalPath) ? readJson(evalPath) : null;
  const priorHistory = existsSync(historyPath) ? readJson(historyPath) : null;

  const now = new Date();
  const history = upsertHistory(priorHistory, summary, feed, now);
  const out = buildSummary(summary, feed, { sentimentEval, history, now });

  writeFileSync(historyPath, JSON.stringify(history, null, 2) + "\n");
  writeFileSync(summaryPath, JSON.stringify(out, null, 2) + "\n");
  console.log(
    `build-summary: archive_total=${out.unified.archive_total} feed_total=${out.unified.feed_total} ` +
      `what_changed=${out.what_changed.length} freshness_sources=${out.freshness.sources.length} ` +
      `history_snapshots=${history.snapshots.length} sentiment_eval=${sentimentEval ? "yes" : "absent"}`,
  );
  return out;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
