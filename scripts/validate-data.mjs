#!/usr/bin/env node
// validate-data.mjs — schema + semantic validation for summary.json and
// data/social-feed.json (and data/history.json when present).
// Dependency-free; required keys/types are read from schemas/*.schema.json so
// the schemas stay the single source of truth. Exit 1 on any error;
// warnings (e.g. feed items older than 90 days + buffer) do not fail.
import { readFileSync, existsSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";

const SITE_ROOT = join(dirname(fileURLToPath(import.meta.url)), "..");
export const FEED_MAX_AGE_DAYS = 90;
export const FEED_AGE_BUFFER_DAYS = 14;

function typeOf(v) {
  if (v === null) return "null";
  if (Array.isArray(v)) return "array";
  if (typeof v === "number") return Number.isInteger(v) ? "integer" : "number";
  return typeof v;
}

function typeMatches(v, types) {
  const t = typeOf(v);
  return types.some((want) => want === t || (want === "number" && t === "integer"));
}

// Minimal JSON-Schema subset: required, properties/type, items, maxItems.
export function checkSchema(value, schema, path, errors) {
  if (!schema || typeof schema !== "object") return;
  if (schema.type) {
    const types = Array.isArray(schema.type) ? schema.type : [schema.type];
    if (!typeMatches(value, types)) {
      errors.push(`${path}: expected type ${types.join("|")}, got ${typeOf(value)}`);
      return;
    }
  }
  if (schema.maxItems !== undefined && Array.isArray(value) && value.length > schema.maxItems) {
    errors.push(`${path}: ${value.length} items exceeds maxItems ${schema.maxItems}`);
  }
  if (typeOf(value) === "object") {
    for (const key of schema.required ?? []) {
      if (!(key in value)) errors.push(`${path}: missing required key "${key}"`);
    }
    for (const [key, sub] of Object.entries(schema.properties ?? {})) {
      if (key in value) checkSchema(value[key], sub, `${path}.${key}`, errors);
    }
  }
  if (Array.isArray(value) && schema.items) {
    value.forEach((item, i) => checkSchema(item, schema.items, `${path}[${i}]`, errors));
  }
}

function disclaimerOk(d) {
  if (typeof d !== "string") return false;
  const lower = d.toLowerCase();
  // Exact phrase, or the feed's equivalent wording ("NOT votes, rankings,
  // approval scores, or voter intention") — a negation governing
  // "voter intention" in the same sentence.
  return lower.includes("not voter intention") || /\bnot\b[^.]*\bvoter intention\b/.test(lower);
}

function parseDate(v) {
  const t = Date.parse(v);
  return Number.isNaN(t) ? null : t;
}

export function validateSummary(summary, schema) {
  const errors = [];
  const warnings = [];
  checkSchema(summary, schema, "summary", errors);
  if (!disclaimerOk(summary?.disclaimer)) {
    errors.push('summary.disclaimer: must contain "not voter intention" (case-insensitive)');
  }
  if (summary?.generated_at && parseDate(summary.generated_at) === null) {
    errors.push(`summary.generated_at: unparseable date "${summary.generated_at}"`);
  }
  const archive = summary?.unified?.archive_total;
  const dq = summary?.data_quality?.total_items;
  if (typeof archive === "number" && typeof dq === "number" && archive !== dq) {
    errors.push(`summary.unified.archive_total (${archive}) != data_quality.total_items (${dq})`);
  }
  if (summary?.local_2027 && summary.local_2027.local_governments_total !== 753) {
    errors.push(
      `summary.local_2027.local_governments_total must be 753, got ${summary.local_2027.local_governments_total}`,
    );
  }
  return { errors, warnings };
}

export function validateFeed(feed, schema) {
  const errors = [];
  const warnings = [];
  checkSchema(feed, schema, "feed", errors);
  if (!disclaimerOk(feed?.disclaimer)) {
    errors.push('feed.disclaimer: must contain "not voter intention" (case-insensitive)');
  }
  const items = Array.isArray(feed?.items) ? feed.items : [];
  if (typeof feed?.total_items === "number" && feed.total_items !== items.length) {
    errors.push(`feed.total_items (${feed.total_items}) != items.length (${items.length})`);
  }
  if (Array.isArray(feed?.by_platform)) {
    const sum = feed.by_platform.reduce((a, p) => a + (p?.count ?? 0), 0);
    if (sum !== items.length) {
      errors.push(`feed.by_platform counts sum to ${sum}, items.length is ${items.length}`);
    }
  }
  if (feed?.by_layer && typeof feed.by_layer === "object") {
    const sum = Object.values(feed.by_layer).reduce((a, n) => a + (typeof n === "number" ? n : 0), 0);
    if (sum !== items.length) {
      errors.push(`feed.by_layer counts sum to ${sum}, items.length is ${items.length}`);
    }
  }
  const generated = parseDate(feed?.generated_at);
  if (feed?.generated_at && generated === null) {
    errors.push(`feed.generated_at: unparseable date "${feed.generated_at}"`);
  }
  const maxAgeMs = (FEED_MAX_AGE_DAYS + FEED_AGE_BUFFER_DAYS) * 24 * 3600 * 1000;
  let tooOld = 0;
  let future = 0;
  items.forEach((item, i) => {
    if (item?.layer === "discovery" && item?.platform !== "Web mentions") {
      errors.push(
        `feed.items[${i}]: discovery-layer item must have platform "Web mentions", got "${item?.platform}"`,
      );
    }
    const t = parseDate(item?.published_at);
    if (item?.published_at && t === null) {
      errors.push(`feed.items[${i}].published_at: unparseable date "${item.published_at}"`);
    } else if (t !== null && generated !== null) {
      if (generated - t > maxAgeMs) tooOld += 1;
      if (t - generated > 24 * 3600 * 1000) future += 1;
    }
  });
  if (tooOld) {
    warnings.push(
      `feed: ${tooOld} item(s) older than ${FEED_MAX_AGE_DAYS}d + ${FEED_AGE_BUFFER_DAYS}d buffer relative to feed generated_at`,
    );
  }
  if (future) warnings.push(`feed: ${future} item(s) dated more than 24h after feed generated_at`);
  return { errors, warnings };
}

export function validateHistory(history) {
  const errors = [];
  const warnings = [];
  if (!history || !Array.isArray(history.snapshots)) {
    errors.push("history: missing snapshots array");
    return { errors, warnings };
  }
  const seen = new Set();
  for (const s of history.snapshots) {
    if (!s?.date || !/^\d{4}-\d{2}-\d{2}$/.test(s.date)) {
      errors.push(`history: snapshot with invalid date "${s?.date}"`);
    } else if (seen.has(s.date)) {
      errors.push(`history: duplicate snapshot date ${s.date}`);
    }
    seen.add(s?.date);
  }
  return { errors, warnings };
}

export function validateAll({ summary, feed, history = null, summarySchema, feedSchema }) {
  const errors = [];
  const warnings = [];
  for (const r of [
    validateSummary(summary, summarySchema),
    validateFeed(feed, feedSchema),
    ...(history ? [validateHistory(history)] : []),
  ]) {
    errors.push(...r.errors);
    warnings.push(...r.warnings);
  }
  // Cross-pipeline count agreement: the unified contract must match the feed.
  const feedTotal = summary?.unified?.feed_total;
  if (typeof feedTotal === "number" && typeof feed?.total_items === "number" && feedTotal !== feed.total_items) {
    errors.push(
      `summary.unified.feed_total (${feedTotal}) != feed.total_items (${feed.total_items}); re-run scripts/build-summary.mjs`,
    );
  }
  return { errors, warnings };
}

export function main(argv = process.argv.slice(2)) {
  const root = argv.includes("--root") ? argv[argv.indexOf("--root") + 1] : SITE_ROOT;
  const read = (p) => JSON.parse(readFileSync(join(root, p), "utf8"));
  const historyPath = join(root, "data", "history.json");
  const { errors, warnings } = validateAll({
    summary: read("summary.json"),
    feed: read(join("data", "social-feed.json")),
    history: existsSync(historyPath) ? read(join("data", "history.json")) : null,
    summarySchema: read(join("schemas", "summary.schema.json")),
    feedSchema: read(join("schemas", "social-feed.schema.json")),
  });
  for (const w of warnings) console.warn(`WARN: ${w}`);
  for (const e of errors) console.error(`ERROR: ${e}`);
  if (errors.length) {
    console.error(`validate-data: FAILED with ${errors.length} error(s), ${warnings.length} warning(s)`);
    process.exitCode = 1;
  } else {
    console.log(`validate-data: OK (${warnings.length} warning(s))`);
  }
  return { errors, warnings };
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) {
  main();
}
