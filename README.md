# Nepal Election Intelligence (NEI)

Live dashboard: https://shrestharazeev.github.io/nepal-election-intelligence/

NEI monitors **permitted public conversation** about Nepal elections — news RSS,
YouTube (Data API v3), Bluesky (AT Protocol) and Mastodon public APIs are live.
Facebook, Instagram, TikTok and X posts are collected only as Google News RSS
`site:` discovery (English + Nepali party/issue queries, titles/links only —
never the social pages themselves) plus manual post intake; Telegram and
Reddit connectors stay off until official credentials/eligibility are in
place. No scraping, no invented data for restricted platforms.
`scripts/collect-social.mjs` runs this collection every 6 hours on GitHub
Actions into `data/social-feed.json`. The collector keeps only items with a
Nepal relevance anchor (manual intake and Nepal-specific YouTube/Reddit
searches excepted) and items no older than 90 days (`MAX_AGE_DAYS`);
discovery headlines are labeled "Web mentions" and excluded from sentiment
counts, since headlines are not public opinion.

> **Social media and news sentiment is NOT voter intention.** People posting
> online are not a representative sample of Nepal's voters. NEI tracks public
> conversation from permitted sources only and must never be used alone to
> predict election results.

## What the dashboard shows
Platform-wise collection status, party/candidate mention trends, positive /
negative / neutral discussion, trending issues, Nepali-language sentiment,
province/district trends where location is reliable, daily/weekly/monthly
comparisons, and source-coverage / data-quality indicators.

## Update cadence
24/7 monitoring with scheduled collection every 1–6 hours per platform limits
(hourly: news RSS, GDELT, Bluesky; every 6 hours: YouTube and restricted
platforms). This site is republished after collection runs.

## Architecture
Harken + Social Explorer importers + official APIs + RSS/GDELT → Python +
Nepali NLP + optional local AI (Ollama) → database (SQLite MVP,
PostgreSQL/PostGIS target) → this dashboard.

## Feedback round 2026-12-28 (local, unpublished)
- One pipeline: `scripts/collect-social.mjs` -> `scripts/build-summary.mjs`
  (summary builder now in repo) -> `scripts/validate-data.mjs` ->
  `scripts/check-freshness.mjs` in one GitHub Actions job. Archive total
  (all stored items) vs live feed total (relevance-filtered, ~90 days,
  Web mentions) are labeled separately on the dashboard.
- Sentiment is EXPERIMENTAL: hand-labeled evaluation n=300 in
  `data/sentiment-eval.json`, results in `data/sentiment-eval-results.json`
  (accuracy 0.41 overall; people layer 0.60, pos/neg recall <=0.12).
- UI: Overview/Conversation/Results/About tabs, Nepali toggle,
  what-changed-today with source links, date-range + shareable URL
  filters, stale/source-error banner, About/trust + corrections.
- History snapshots in `data/history.json` for prior-period comparison;
  2027 local (753) + ward structure pending verified official data.
