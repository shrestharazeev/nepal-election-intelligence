# Nepal Election Intelligence (NEI)

Live dashboard: https://shrestharazeev.github.io/nepal-election-intelligence/

NEI monitors **permitted public conversation** about Nepal elections — news RSS,
YouTube (Data API v3), Bluesky (AT Protocol) and Mastodon public APIs are live;
Facebook, Instagram, X, TikTok, Telegram and Reddit connectors exist but stay
off until official credentials/eligibility are in place. No scraping, no
invented data for restricted platforms.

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
