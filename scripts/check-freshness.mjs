#!/usr/bin/env node
// check-freshness.mjs — fail loudly when NEI data goes stale or a source errors.
// Exit 1 if summary.json or data/social-feed.json generated_at is older than
// the stale threshold (default 12h, or summary.freshness.stale_after_hours),
// or if any source reports status "error". --warn-only prints the same
// findings as warnings and exits 0 (used in CI with continue-on-error so a
// stale run is annotated, not silently green).
import { readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const DEFAULT_STALE_AFTER_HOURS = 12;

export function collectSources(summary, feed) {
  if (Array.isArray(summary?.freshness?.sources) && summary.freshness.sources.length) {
    return summary.freshness.sources;
  }
  const sources = [];
  for (const p of summary?.platforms ?? []) {
    sources.push({ name: `Archive · ${p.name ?? p.id}`, status: p.status, last_run_at: p.last_run_at ?? null });
  }
  for (const s of feed?.sources ?? []) {
    sources.push({ name: `Feed · ${s.name ?? s.id}`, status: s.status, last_run_at: feed?.generated_at ?? null });
  }
  return sources;
}

export function checkFreshness(summary, feed, { now = new Date(), staleAfterHours = null } = {}) {
  const threshold =
    staleAfterHours ??
    (typeof summary?.freshness?.stale_after_hours === "number"
      ? summary.freshness.stale_after_hours
      : DEFAULT_STALE_AFTER_HOURS);
  const problems = [];
  for (const [label, generatedAt] of [
    ["summary.json", summary?.generated_at],
    ["data/social-feed.json", feed?.generated_at],
  ]) {
    const t = Date.parse(generatedAt);
    if (Number.isNaN(t)) {
      problems.push(`${label}: generated_at missing or unparseable ("${generatedAt}")`);
    } else {
      const ageHours = (now.getTime() - t) / 3600000;
      if (ageHours > threshold) {
        problems.push(
          `${label} is stale: generated_at ${generatedAt} is ${ageHours.toFixed(1)}h old (limit ${threshold}h)`,
        );
      }
    }
  }
  const errored = collectSources(summary, feed).filter((s) => s.status === "error");
  for (const s of errored) {
    problems.push(`source in error state: ${s.name} (last_run_at ${s.last_run_at ?? "unknown"})`);
  }
  return { ok: problems.length === 0, problems, staleAfterHours: threshold, erroredSources: errored };
}

export function main(argv = process.argv.slice(2)) {
  const warnOnly = argv.includes("--warn-only");
  const root = argv.includes("--root") ? argv[argv.indexOf("--root") + 1] : SITE_ROOT;
  const staleAfterHours = argv.includes("--stale-after-hours")
    ? Number(argv[argv.indexOf("--stale-after-hours") + 1])
    : null;
  const summary = JSON.parse(readFileSync(join(root, "summary.json"), "utf8"));
  const feed = JSON.parse(readFileSync(join(root, "data", "social-feed.json"), "utf8"));
  const { ok, problems, staleAfterHours: threshold } = checkFreshness(summary, feed, { staleAfterHours });
  if (ok) {
    console.log(`check-freshness: OK (summary and feed within ${threshold}h, no source in error state)`);
    return 0;
  }
  for (const p of problems) {
    // GitHub Actions annotation when running in CI; plain text otherwise.
    console.error(process.env.GITHUB_ACTIONS ? `::warning::NEI freshness: ${p}` : `STALE/ERROR: ${p}`);
  }
  console.error(
    `check-freshness: ${problems.length} problem(s) found${warnOnly ? " (warn-only, not failing)" : ""}`,
  );
  if (!warnOnly) process.exitCode = 1;
  return warnOnly ? 0 : 1;
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
