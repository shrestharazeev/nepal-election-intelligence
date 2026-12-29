#!/usr/bin/env node
/**
 * Nepal Election Intelligence (NEI) — Automated Permitted Social Collector
 *
 * Zero-dependency Node.js (18+) collector that gathers public Nepal election
 * conversation from PERMITTED endpoints only (no scraping, no login automation,
 * no bypassing rate limits or CAPTCHAs):
 *
 *   Always-on (public, no key required):
 *     - Bluesky AT Protocol public AppView (app.bsky.feed.searchPosts)
 *     - Mastodon public instance hashtag timelines (mastodon.social)
 *     - Google News RSS site: discovery (facebook.com / instagram.com / tiktok.com / x.com)
 *     - Local CSV imports dropped into data/imports/manual/*.csv
 *
 *   Optional (activated only when official API credentials are supplied):
 *     - YouTube Data API v3 (YOUTUBE_API_KEY)
 *     - Reddit OAuth API (REDDIT_CLIENT_ID, REDDIT_CLIENT_SECRET, REDDIT_USER_AGENT)
 *
 * Usage:
 *   node scripts/collect-social.mjs                  # run live permitted collectors + merge
 *   node scripts/collect-social.mjs --seed-summary   # offline seed from summary.json + manual CSVs
 */

import fs from "node:fs";
import path from "node:path";
import crypto from "node:crypto";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const ROOT = path.resolve(__dirname, "..");
const FEED_PATH = path.join(ROOT, "data", "social-feed.json");
const SUMMARY_PATH = path.join(ROOT, "summary.json");
const MANUAL_DIR = path.join(ROOT, "data", "imports", "manual");
const MAX_ITEMS = 500;
const MAX_AGE_DAYS = Number(process.env.MAX_AGE_DAYS) || 90;
const SEED_ONLY = process.argv.includes("--seed-summary");
const USER_AGENT = "NepalElectionIntelligence/1.0 (+https://shrestharazeev.github.io/nepal-election-intelligence/)";

// Auto-tagging lexicons (English + Devanagari + romanized Nepali)
const PARTIES = {
  "CPN (Maoist Centre)": /\bmaoist\b|माओवादी|prachanda party/i,
  "CPN (UML)": /\buml\b|एमाले|cpn\s*\(?uml\)?|unified marxist/i,
  "Janamat Party": /\bjanamat\b|जनमत/i,
  "Janata Samajwadi Party": /\bjsp\b|janata samajwadi|जसपा|जनता समाजवादी/i,
  "Nagarik Unmukti Party": /nagarik unmukti|नागरिक उन्मुक्ति/i,
  "Nepali Communist Party": /nepali communist party|नेपाली कम्युनिस्ट पार्टी/i,
  "Nepali Congress": /\bcongress\b|कांग्रेस|काँग्रेस|\bnc\b(?=.*nepal)/i,
  "Rastriya Prajatantra Party": /\brpp\b|prajatantra|राप्रपा|प्रजातन्त्र पार्टी/i,
  "Rastriya Swatantra Party": /\brsp\b|swatantra|रास्वपा|स्वतन्त्र पार्टी/i,
  "Shram Sanskriti Party": /shram sanskriti|श्रम संस्कृति/i
};

const LEADERS = {
  "Balendra Shah": /\bbalen\b|balendra|बालेन|बालेन्द्र/i,
  "CK Raut": /ck raut|c\.k\. raut|सिके राउत/i,
  "Gagan Thapa": /gagan thapa|गगन थापा/i,
  "KP Sharma Oli": /\boli\b|kp sharma|केपी ओली|ओली/i,
  "Madhav Kumar Nepal": /madhav kumar nepal|madhav nepal|माधव नेपाल/i,
  "Pushpa Kamal Dahal": /prachanda|dahal|प्रचण्ड|पुष्पकमल दाहाल/i,
  "Rabi Lamichhane": /rabi lamichhane|\brabi\b(?=.*(rsp|nepal|party|रास्वपा))|रवि लामिछाने/i,
  "Rajendra Lingden": /lingden|लिङ्देन|लिंगदेन/i,
  "Sher Bahadur Deuba": /deuba|देउवा/i,
  "Sushila Karki": /sushila karki|सुशीला कार्की/i,
  "Upendra Yadav": /upendra yadav|उपेन्द्र यादव/i
};

const ISSUES = {
  agriculture: /\bfarm|agricult|किसान|कृषि|उखु/i,
  citizenship: /citizenship|नागरिकता/i,
  corruption: /corrupt|bribe|scam|भ्रष्टाचार|ठगी|शोधन/i,
  development: /develop|project|आयोजना|विकास/i,
  drinking_water: /drinking water|water supply|खानेपानी|पिउने पानी/i,
  education: /school|education|university|शिक्षा|विद्यालय/i,
  electricity: /\belectric(ity)?\b|power cut|load.?shed|बिजुली|विद्युत/i,
  health: /health|hospital|स्वास्थ्य|अस्पताल/i,
  inflation: /inflation|price rise|expensive|महँगी|महंगी/i,
  jobs: /\bjobs?\b|employ|unemploy|रोजगार|बेरोजगार/i,
  migration: /migrat|foreign employ|वैदेशिक रोजगार|प्रवास/i,
  roads: /\broad|bridge|highway|सडक|पुल|बाटो/i
};

const DISTRICTS = {
  Bhaktapur: /bhaktapur|भक्तपुर/i,
  Chitwan: /chitwan|चितवन/i,
  Dang: /\bdang\b|दाङ/i,
  Dhading: /dhading|धादिङ/i,
  Dolakha: /dolakha|दोलखा/i,
  Gorkha: /gorkha|गोरखा/i,
  Jhapa: /jhapa|झापा/i,
  Kailali: /kailali|कैलाली/i,
  Kaski: /kaski|pokhara|कास्की|पोखरा/i,
  Kathmandu: /kathmandu|काठमाडौं|काठमाडौँ|कामनपा/i,
  Lalitpur: /lalitpur|ललितपुर/i,
  Makwanpur: /makwanpur|hetauda|मकवानपुर|हेटौडा/i,
  Morang: /morang|biratnagar|मोरङ|विराटनगर/i,
  Mustang: /mustang|मुस्ताङ/i,
  Myagdi: /myagdi|म्याग्दी/i,
  Nuwakot: /nuwakot|नुवाकोट/i,
  Rasuwa: /rasuwa|रसुवा/i,
  Sunsari: /sunsari|dharan|itahari|सुनसरी|धरान|इटहरी/i,
  Surkhet: /surkhet|सुर्खेत/i,
  Tanahun: /tanahun|तनहुँ/i
};

// Transparent baseline lexicon (NOT a trained ML model)
const POS_RE = /\b(good|great|support|progress|agreement|success|reform|win|wins|won|thank|hope|better|strong|approved)\b|राम्रो|समर्थन|सहमति|सफल|सुधार|जित|प्रगति|आशा|स्वागत/i;
const NEG_RE = /\b(bad|corrupt|corruption|fraud|crisis|fail|failed|protest|problem|lack|shortage|angry|scam|worst|alleged|accused)\b|भ्रष्टाचार|समस्या|आन्दोलन|ठगी|महँगी|महंगी|अलपत्र|फटाहा|कमजोरी|खराब|आरोप|कमी|विरोध/i;

// Relevance: a Nepal anchor is required. Bare "congress", "oli" or shared
// Devanagari words also match US, Indian Hindi and Marathi posts.
const NEPAL_RE = /nepal|kathmandu|pokhara|\bbalen\b|balendra|lamichhane|deuba|prachanda|\bUML\b|swatantra party|नेपाल|काठमाडौ|पोखरा|बालेन|रास्वपा|एमाले|देउवा|प्रचण्ड|लामिछाने|(छैन|भएको|गर्ने|गर्न|हुन्छ|लाई)/i;
// YouTube comments and r/Nepal come from Nepal-specific searches, and manual
// rows were chosen by a person, so their short text needs no anchor.
const TRUSTED_PLATFORMS = new Set(["YouTube", "Reddit"]);

function isRelevant(item) {
  if (item.layer === "manual") return true;
  if (item.layer === "people" && TRUSTED_PLATFORMS.has(item.platform)) return true;
  return NEPAL_RE.test(item.text);
}

function isRecent(item, now = Date.now()) {
  return now - Date.parse(item.published_at) <= MAX_AGE_DAYS * 86400000;
}

const keep = (item) => Boolean(item) && isRelevant(item) && isRecent(item);

function scrubPii(text) {
  return String(text || "")
    .replace(/\S+@\S+\.\S+/g, "[email]")
    .replace(/@[\w.]+/g, "[user]")
    .replace(/(\+?977[- ]?)?9[678]\d{8}/g, "[phone]")
    .replace(/\s+/g, " ")
    .trim();
}

function matchAll(dict, text) {
  return Object.keys(dict).filter((k) => dict[k].test(text)).sort();
}

function detectSentiment(text) {
  const p = POS_RE.test(text);
  const n = NEG_RE.test(text);
  if (p && !n) return "positive";
  if (n && !p) return "negative";
  return "neutral";
}

function safeUrl(u) {
  try {
    const parsed = new URL(String(u || ""));
    return parsed.protocol === "https:" || parsed.protocol === "http:" ? parsed.href : "";
  } catch {
    return "";
  }
}

function stripHtml(s) {
  return String(s || "")
    .replace(/<[^>]*>/g, " ")
    .replace(/&amp;/g, "&")
    .replace(/&lt;/g, "<")
    .replace(/&gt;/g, ">")
    .replace(/&quot;/g, '"')
    .replace(/&#39;|&apos;/g, "'")
    .replace(/&#x([0-9a-f]+);/gi, (_, h) => String.fromCharCode(parseInt(h, 16)))
    .replace(/&#(\d+);/g, (_, d) => String.fromCharCode(parseInt(d, 10)))
    .replace(/\s+/g, " ")
    .trim();
}

function decodeXmlText(s) {
  return stripHtml(String(s || "").replace(/^<!\[CDATA\[([\s\S]*?)\]\]>$/, "$1"));
}

function parseRssItems(xml) {
  const items = [];
  for (const m of xml.matchAll(/<item\b[^>]*>([\s\S]*?)<\/item>/gi)) {
    const block = m[1];
    const get = (tag) => {
      const hit = block.match(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)<\\/${tag}>`, "i"));
      return hit ? decodeXmlText(hit[1]) : "";
    };
    const title = get("title");
    const link = safeUrl(get("link"));
    const pubDate = get("pubDate");
    let isoDate = "";
    if (pubDate) {
      const parsed = new Date(pubDate);
      if (!Number.isNaN(parsed.getTime())) isoDate = parsed.toISOString();
    }
    if (title && link) items.push({ title, link, published_at: isoDate });
  }
  return items;
}

function itemId(url, text) {
  return crypto.createHash("sha1").update(`${url}|${text.slice(0, 160)}`).digest("hex").slice(0, 16);
}

function normalizeItem(raw) {
  const text = scrubPii(raw.text || raw.title || "").slice(0, 600);
  const url = safeUrl(raw.url);
  if (!text || !url) return null;
  const parties = Array.isArray(raw.parties) && raw.parties.length ? [...new Set(raw.parties)].sort() : matchAll(PARTIES, text);
  const leaders = Array.isArray(raw.leaders) && raw.leaders.length ? [...new Set(raw.leaders)].sort() : matchAll(LEADERS, text);
  const issues = Array.isArray(raw.issues) && raw.issues.length ? [...new Set(raw.issues)].sort() : matchAll(ISSUES, text);
  const districts = raw.district
    ? [String(raw.district).trim()].filter(Boolean)
    : matchAll(DISTRICTS, text);
  const sentiment = ["positive", "negative", "neutral"].includes(raw.sentiment)
    ? raw.sentiment
    : detectSentiment(text);
  const published = raw.published_at || raw.post_date || new Date().toISOString();
  const parsedDate = new Date(published);
  const iso = Number.isNaN(parsedDate.getTime()) ? new Date().toISOString() : parsedDate.toISOString();
  // Discovery items are Google News headlines, not posts collected from the
  // platform: label them "Web mentions" and keep the searched site in "via".
  const isDiscovery = raw.layer === "discovery";
  const platform = String(raw.platform || "Other");
  return {
    id: itemId(url, text),
    platform: isDiscovery ? "Web mentions" : platform,
    via: isDiscovery ? String(raw.via || platform) : "",
    source_name: isDiscovery ? "Web mentions (Google News RSS)" : String(raw.source_name || raw.platform || "Public source"),
    layer: ["people", "discovery", "manual"].includes(raw.layer) ? raw.layer : "people",
    url,
    published_at: iso,
    text,
    parties,
    leaders,
    issues,
    district: districts.join("; "),
    sentiment,
    likes: Number(raw.likes || 0) || 0,
    comments: Number(raw.comments || 0) || 0,
    shares: Number(raw.shares || 0) || 0,
    views: Number(raw.views || 0) || 0
  };
}

function parseCsv(s) {
  const rows = [];
  let row = [], val = "", inQuotes = false;
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (inQuotes) {
      if (c === '"') {
        if (s[i + 1] === '"') { val += '"'; i++; }
        else inQuotes = false;
      } else val += c;
    } else if (c === '"') inQuotes = true;
    else if (c === ",") { row.push(val); val = ""; }
    else if (c === "\n") { row.push(val.replace(/\r$/, "")); rows.push(row); row = []; val = ""; }
    else val += c;
  }
  if (val || row.length) { row.push(val.replace(/\r$/, "")); rows.push(row); }
  return rows;
}

async function fetchWithTimeout(url, opts = {}, ms = 12000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), ms);
  try {
    const res = await fetch(url, {
      ...opts,
      headers: { "User-Agent": USER_AGENT, ...(opts.headers || {}) },
      signal: controller.signal
    });
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res;
  } finally {
    clearTimeout(timer);
  }
}

async function collectBluesky() {
  const queries = ["Nepal election", "Balendra Shah", "Rastriya Swatantra Party", "Nepali Congress", "CPN UML", "नेपाल निर्वाचन"];
  const collected = [];
  const errors = [];
  // public.api.bsky.app 403s from some networks; api.bsky.app is the same
  // public AppView and worked as fallback in the Python collector.
  const hosts = ["api.bsky.app", "public.api.bsky.app"];
  for (const q of queries) {
    try {
      let data = null;
      let lastErr = null;
      for (const host of hosts) {
        try {
          const url = `https://${host}/xrpc/app.bsky.feed.searchPosts?q=${encodeURIComponent(q)}&limit=15&sort=latest`;
          const res = await fetchWithTimeout(url);
          data = await res.json();
          break;
        } catch (err) {
          lastErr = err;
        }
      }
      if (!data) throw lastErr || new Error("Bluesky unreachable");
      for (const post of data.posts || []) {
        const text = post.record?.text || "";
        const handle = post.author?.handle || "did";
        const rkey = String(post.uri || "").split("/").pop();
        const postUrl = rkey ? `https://bsky.app/profile/${encodeURIComponent(handle)}/post/${encodeURIComponent(rkey)}` : "";
        collected.push({
          platform: "Bluesky",
          source_name: "Bluesky public search",
          layer: "people",
          url: postUrl,
          published_at: post.record?.createdAt || post.indexedAt,
          text,
          likes: post.likeCount || 0,
          comments: post.replyCount || 0,
          shares: post.repostCount || 0
        });
      }
    } catch (err) {
      errors.push(`${q}: ${err.message}`);
    }
  }
  return {
    items: collected,
    status: {
      id: "bluesky",
      name: "Bluesky (AT Protocol)",
      status: collected.length || !errors.length ? "ok" : "error",
      fetched: collected.length,
      error: errors.length ? errors.join("; ") : null
    }
  };
}

async function collectMastodon() {
  const tags = ["NepalElection", "NepalPolitics", "Nepal"];
  const collected = [];
  const errors = [];
  for (const tag of tags) {
    try {
      const url = `https://mastodon.social/api/v1/timelines/tag/${encodeURIComponent(tag)}?limit=20`;
      const res = await fetchWithTimeout(url);
      const posts = await res.json();
      for (const post of Array.isArray(posts) ? posts : []) {
        const text = stripHtml(post.content || "");
        if (tag === "Nepal" && !/\belect(ion|ions|ed|ing|oral|orate)?\b|\bpart(y|ies)\b|\bvote(r|rs|s|d)?\b|parliament|balen|oli|deuba|rabi|congress|uml|rsp|निर्वाचन|चुनाव|दल|संसद/i.test(text)) continue;
        collected.push({
          platform: "Mastodon",
          source_name: "mastodon.social",
          layer: "people",
          url: post.url,
          published_at: post.created_at,
          text,
          likes: post.favourites_count || 0,
          comments: post.replies_count || 0,
          shares: post.reblogs_count || 0
        });
      }
    } catch (err) {
      errors.push(`${tag}: ${err.message}`);
    }
  }
  return {
    items: collected,
    status: {
      id: "mastodon",
      name: "Mastodon public API",
      status: collected.length || !errors.length ? "ok" : "error",
      fetched: collected.length,
      error: errors.length ? errors.join("; ") : null
    }
  };
}

async function collectSocialDiscoveryRss() {
  // Google News RSS index only — titles/snippets/links, never the social
  // pages themselves. 4 queries/platform (EN + Nepali + party/issue),
  // 16 requests per 6h run, deduped by URL+text in main().
  const targets = [
    { platform: "Facebook", site: "facebook.com", queries: [
      "Nepal election OR Balendra OR RSP OR \"Nepali Congress\" OR UML",
      "नेपाल निर्वाचन OR नेपाल राजनीति",
      "बालेन OR रास्वपा OR कांग्रेस OR एमाले",
      "Nepal government OR Nepal parliament OR खानेपानी OR बेरोजगारी"
    ] },
    { platform: "Instagram", site: "instagram.com", queries: [
      "Nepal political OR Nepal election OR Balendra",
      "नेपाल राजनीति OR नेपाल निर्वाचन",
      "बालेन OR प्रचण्ड OR ओली OR देउवा",
      "Nepal protest OR Nepal youth OR अस्पताल OR विद्यालय"
    ] },
    { platform: "TikTok", site: "tiktok.com", queries: [
      "Nepal election OR Balendra OR RSP",
      "नेपाल निर्वाचन OR बालेन",
      "रास्वपा OR कांग्रेस OR एमाले OR माओवादी",
      "Nepal jobs OR बेरोजगारी OR महँगी OR किसान"
    ] },
    { platform: "X", site: "x.com", queries: [
      "Nepal election OR Balendra OR \"Nepali Congress\"",
      "Nepal government OR Nepal parliament OR UML OR Oli",
      "नेपाल निर्वाचन OR नेपाल सरकार",
      "बालेन OR रास्वपा OR गगन थापा OR रवि लामिछाने"
    ] }
  ];
  const collected = [];
  const errors = [];
  for (const t of targets) {
    for (const terms of t.queries) {
      try {
        const q = `site:${t.site} (${terms})`;
        const url = `https://news.google.com/rss/search?q=${encodeURIComponent(q)}&hl=en-US&gl=US&ceid=US:en`;
        const res = await fetchWithTimeout(url);
        const xml = await res.text();
        for (const entry of parseRssItems(xml).slice(0, 15)) {
          collected.push({
            platform: t.platform,
            source_name: `Discovery: ${t.platform} (Google News RSS)`,
            layer: "discovery",
            url: entry.link,
            published_at: entry.published_at,
            text: entry.title
          });
        }
      } catch (err) {
        errors.push(`${t.platform} [${terms.slice(0, 24)}]: ${err.message}`);
      }
    }
  }
  return {
    items: collected,
    status: {
      id: "social_discovery",
      name: "Social discovery (Google News RSS)",
      status: collected.length || !errors.length ? "ok" : "error",
      fetched: collected.length,
      error: errors.length ? errors.join("; ") : null
    }
  };
}

async function collectYouTube() {
  const key = process.env.YOUTUBE_API_KEY;
  if (!key) {
    return {
      items: [],
      status: { id: "youtube", name: "YouTube Data API v3", status: "skipped_no_credentials", fetched: 0, error: null }
    };
  }
  const collected = [];
  try {
    const q = "Nepal election OR Balendra Shah OR RSP OR Nepali Congress OR UML";
    const sUrl = `https://www.googleapis.com/youtube/v3/search?part=snippet&type=video&order=date&maxResults=10&q=${encodeURIComponent(q)}&key=${encodeURIComponent(key)}`;
    const sRes = await fetchWithTimeout(sUrl);
    const sData = await sRes.json();
    for (const vid of sData.items || []) {
      const videoId = vid.id?.videoId;
      if (!videoId) continue;
      try {
        const cUrl = `https://www.googleapis.com/youtube/v3/commentThreads?part=snippet&maxResults=10&order=relevance&videoId=${encodeURIComponent(videoId)}&key=${encodeURIComponent(key)}`;
        const cRes = await fetchWithTimeout(cUrl);
        const cData = await cRes.json();
        for (const thread of cData.items || []) {
          const sn = thread.snippet?.topLevelComment?.snippet;
          if (!sn?.textDisplay) continue;
          collected.push({
            platform: "YouTube",
            source_name: "YouTube comments",
            layer: "people",
            url: `https://www.youtube.com/watch?v=${videoId}&lc=${thread.id}`,
            published_at: sn.publishedAt,
            text: stripHtml(sn.textDisplay),
            likes: sn.likeCount || 0
          });
        }
      } catch {
        // Comments may be disabled on individual videos
      }
    }
    return {
      items: collected,
      status: { id: "youtube", name: "YouTube Data API v3", status: "ok", fetched: collected.length, error: null }
    };
  } catch (err) {
    return {
      items: collected,
      status: { id: "youtube", name: "YouTube Data API v3", status: "error", fetched: collected.length, error: err.message }
    };
  }
}

async function collectReddit() {
  const { REDDIT_CLIENT_ID: id, REDDIT_CLIENT_SECRET: secret, REDDIT_USER_AGENT: ua } = process.env;
  if (!id || !secret || !ua) {
    return {
      items: [],
      status: { id: "reddit", name: "Reddit OAuth API", status: "skipped_no_credentials", fetched: 0, error: null }
    };
  }
  try {
    const auth = Buffer.from(`${id}:${secret}`).toString("base64");
    const tRes = await fetchWithTimeout("https://www.reddit.com/api/v1/access_token", {
      method: "POST",
      headers: { Authorization: `Basic ${auth}`, "Content-Type": "application/x-www-form-urlencoded", "User-Agent": ua },
      body: "grant_type=client_credentials"
    });
    const tData = await tRes.json();
    if (!tData.access_token) throw new Error("No access token");
    const q = encodeURIComponent("election OR Balen OR RSP OR Congress OR UML OR Oli OR Deuba OR Rabi");
    const sRes = await fetchWithTimeout(`https://oauth.reddit.com/r/Nepal/search?q=${q}&restrict_sr=1&sort=new&limit=25`, {
      headers: { Authorization: `Bearer ${tData.access_token}`, "User-Agent": ua }
    });
    const sData = await sRes.json();
    const collected = (sData.data?.children || []).map((c) => c.data).filter(Boolean).map((p) => ({
      platform: "Reddit",
      source_name: `r/${p.subreddit || "Nepal"}`,
      layer: "people",
      url: `https://www.reddit.com${p.permalink}`,
      published_at: p.created_utc ? new Date(p.created_utc * 1000).toISOString() : undefined,
      text: `${p.title || ""} ${p.selftext || ""}`.trim(),
      likes: p.score || 0,
      comments: p.num_comments || 0
    }));
    return {
      items: collected,
      status: { id: "reddit", name: "Reddit OAuth API", status: "ok", fetched: collected.length, error: null }
    };
  } catch (err) {
    return {
      items: [],
      status: { id: "reddit", name: "Reddit OAuth API", status: "error", fetched: 0, error: err.message }
    };
  }
}

function collectManualCsvs() {
  if (!fs.existsSync(MANUAL_DIR)) return { items: [], files: 0 };
  const csvFiles = fs.readdirSync(MANUAL_DIR).filter((f) => f.toLowerCase().endsWith(".csv"));
  const items = [];
  for (const file of csvFiles) {
    const raw = fs.readFileSync(path.join(MANUAL_DIR, file), "utf8").replace(/^\ufeff/, "");
    const [header, ...rows] = parseCsv(raw);
    if (!header || !header.includes("text")) continue;
    const keys = header.map((h) => h.trim());
    for (const r of rows) {
      const obj = Object.fromEntries(keys.map((k, i) => [k, r[i] || ""]));
      items.push({
        ...obj,
        source_name: `Manual CSV (${file})`,
        layer: "manual",
        parties: obj.parties ? obj.parties.split(";").filter(Boolean) : undefined,
        issues: obj.issues ? obj.issues.split(";").filter(Boolean) : undefined
      });
    }
  }
  return { items, files: csvFiles.length };
}

function seedFromSummary() {
  if (!fs.existsSync(SUMMARY_PATH)) return [];
  const summary = JSON.parse(fs.readFileSync(SUMMARY_PATH, "utf8"));
  const out = [];
  // Real YouTube public comments from peoples_voice.sample_public_words
  for (const w of summary.peoples_voice?.sample_public_words || []) {
    out.push({
      platform: w.platform === "youtube" ? "YouTube" : String(w.platform || "Other"),
      source_name: w.platform === "youtube" ? "YouTube comments (summary.json)" : String(w.platform || "Public"),
      layer: "people",
      url: w.source_url,
      published_at: summary.generated_at,
      text: w.text,
      issues: (w.issues || []).map((i) => String(i).toLowerCase())
    });
  }
  // Real social_discovery / bluesky / mastodon / youtube items from latest_items
  for (const item of summary.latest_items || []) {
    if (!["social_discovery", "bluesky", "mastodon", "youtube"].includes(item.platform)) continue;
    let platformLabel = item.platform;
    let layer = "people";
    if (item.platform === "social_discovery") {
      layer = "discovery";
      const m = String(item.source_name || "").match(/Discovery:\s*(\w+)/i);
      platformLabel = m ? m[1] : "Social Discovery";
    } else if (item.platform === "bluesky") platformLabel = "Bluesky";
    else if (item.platform === "mastodon") platformLabel = "Mastodon";
    else if (item.platform === "youtube") platformLabel = "YouTube";

    out.push({
      platform: platformLabel,
      source_name: item.source_name,
      layer,
      url: item.source_url,
      published_at: item.published_at || item.collected_at,
      text: item.title || item.text,
      sentiment: item.sentiment,
      district: (item.geography?.districts || []).join("; ")
    });
  }
  return out;
}

function countSortedAlpha(items, field, isArray = true) {
  const map = new Map();
  for (const item of items) {
    const vals = isArray ? (item[field] || []) : (item[field] ? [item[field]] : []);
    for (const v of vals) {
      map.set(v, (map.get(v) || 0) + 1);
    }
  }
  return [...map.entries()]
    .sort((a, b) => a[0].localeCompare(b[0]))
    .map(([name, count]) => ({ name, count }));
}

function buildSummary(items, sources) {
  const byLayer = { people: 0, discovery: 0, manual: 0 };
  const bySentiment = { positive: 0, neutral: 0, negative: 0 };
  for (const i of items) {
    byLayer[i.layer] = (byLayer[i.layer] || 0) + 1;
    // Headlines are not public opinion, so they are not counted as sentiment.
    if (i.layer !== "discovery") bySentiment[i.sentiment] = (bySentiment[i.sentiment] || 0) + 1;
  }
  return {
    generated_at: new Date().toISOString(),
    disclaimer: "Online mention counts are NOT votes, rankings, approval scores, or voter intention. Collected strictly from permitted public APIs, RSS discovery, and user-provided CSVs.",
    total_items: items.length,
    by_layer: byLayer,
    by_sentiment: bySentiment,
    by_platform: countSortedAlpha(items, "platform", false),
    party_counts_alpha: countSortedAlpha(items, "parties", true),
    leader_counts_alpha: countSortedAlpha(items, "leaders", true),
    issue_counts_alpha: countSortedAlpha(items, "issues", true),
    sources,
    items
  };
}

async function main() {
  let existing = [];
  if (fs.existsSync(FEED_PATH)) {
    try {
      const prev = JSON.parse(fs.readFileSync(FEED_PATH, "utf8"));
      if (Array.isArray(prev.items)) existing = prev.items;
    } catch {
      existing = [];
    }
  }

  const incoming = [];
  const sources = [];

  if (SEED_ONLY) {
    const seeded = seedFromSummary();
    incoming.push(...seeded);
    sources.push({ id: "summary_seed", name: "Existing summary.json social items", status: "ok", fetched: seeded.length, error: null });
  } else {
    const [bsky, masto, disc, yt, reddit] = await Promise.all([
      collectBluesky(),
      collectMastodon(),
      collectSocialDiscoveryRss(),
      collectYouTube(),
      collectReddit()
    ]);
    for (const r of [bsky, masto, disc, yt, reddit]) {
      incoming.push(...r.items);
      sources.push(r.status);
    }
  }

  const manual = collectManualCsvs();
  incoming.push(...manual.items);
  sources.push({
    id: "manual_csv",
    name: "Manual CSV imports (data/imports/manual/)",
    status: "ok",
    fetched: manual.items.length,
    error: null
  });

  // Deduplicate by id, newest first
  const map = new Map();
  for (const raw of [...existing, ...incoming]) {
    const norm = normalizeItem(raw);
    if (!keep(norm)) continue;
    map.set(norm.id, norm);
  }
  const merged = [...map.values()]
    .sort((a, b) => new Date(b.published_at).getTime() - new Date(a.published_at).getTime())
    .slice(0, MAX_ITEMS);

  // Failure preservation: a run where every live collector errored (or the
  // existing feed failed to parse) must never shrink the published feed.
  // Compare with what survives the filters, so intended removals do not trip the guard.
  const retained = new Set(existing.map(normalizeItem).filter(keep).map((i) => i.id)).size;
  const liveOk = sources.some((s) => s.status === "ok" && s.fetched > 0);
  if (merged.length < Math.min(retained, MAX_ITEMS) && !liveOk) {
    console.error(`Refusing to shrink feed ${existing.length} -> ${merged.length} on a failed run; keeping existing file.`);
    process.exit(1);
  }

  fs.mkdirSync(path.dirname(FEED_PATH), { recursive: true });
  fs.writeFileSync(FEED_PATH, JSON.stringify(buildSummary(merged, sources), null, 2) + "\n", "utf8");
  console.log(`Saved ${merged.length} items to ${path.relative(ROOT, FEED_PATH)} (mode: ${SEED_ONLY ? "seed-summary" : "live"})`);
  for (const s of sources) {
    console.log(`  - ${s.id}: ${s.status} (${s.fetched} fetched)${s.error ? ` [${s.error}]` : ""}`);
  }
}

main().catch((err) => {
  console.error("Collector failed:", err);
  process.exit(1);
});
