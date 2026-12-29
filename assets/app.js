/* Nepal Election Intelligence (NEI) — Interactive Command Center Renderer */
(() => {
  "use strict";

  const $ = (sel, root = document) => root.querySelector(sel);
  const esc = (v) => String(v ?? "").replace(/[&<>"']/g, (c) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;"
  }[c]));
  const safeUrl = (u) => {
    try {
      const parsed = new URL(String(u || ""));
      return (parsed.protocol === "https:" || parsed.protocol === "http:") ? parsed.href : "";
    } catch {
      return "";
    }
  };
  const num = (n) => Number(n || 0).toLocaleString("en-US");
  const pct = (v) => (v == null || Number.isNaN(Number(v))) ? "—" : `${Number(v).toFixed(1)}%`;
  const fmtUtc = (iso) => {
    if (!iso) return "—";
    const m = String(iso).match(/^(\d{4}-\d{2}-\d{2})T(\d{2}:\d{2})/);
    return m ? `${m[1]} ${m[2]} UTC` : String(iso);
  };
  const titleCase = (s) => String(s || "").replace(/_/g, " ").replace(/\b\w/g, (c) => c.toUpperCase());

  /* ---------- UI language (EN / नेपाली), tabs, shareable URL state ----------
     Note: ?lang= is shared by design — lang=ne means Nepali UI labels AND
     the Nepali item-language filter; lang=ne-romanized filters items only. */
  const I18N = {
    en: {
      nav_dashboard: "Live Dashboard", nav_2027: "2026 Results & 2027 Elections",
      hero_title: "Public Conversation & Election Intelligence",
      tab_overview: "Overview", tab_conversation: "Conversation",
      tab_results: "Results", tab_about: "About & trust",
      jump_peoples_voice: "People's Voice", jump_mentions: "1. Parties & Leaders",
      jump_sentiment: "2. Sentiment", jump_issues: "3. Issues & Spikes",
      jump_geography: "4. Geography", jump_trends: "5. Daily Trends",
      jump_coverage: "6. Coverage & Quality", jump_latest: "7. Latest Feed",
      jump_phase2: "8. Results & Census",
      disclaimer_heading: "Important:",
      pv_layers: "People's Voice layers", top_parties: "Top mentioned parties",
      live_feed: "🔴 Live activity feed",
      what_changed: "What changed today — and why",
      what_changed_sub: "Biggest 24-hour moves in collected conversation vs the prior 24 hours, with source links. Volume change is not voter intention.",
      peoples_voice: "🗣️ People's Voice — what public needs & lacks",
      mentions: "Party & candidate public mention trends",
      sentiment: "Sentiment trends — overall & Nepali-language",
      issues: "Trending election topics / issues & spike alerts",
      geography: "Province & district trends",
      trends: "Daily / weekly / monthly comparisons",
      coverage: "Source coverage & data-quality indicators",
      latest: "Latest collected items (with source links)",
      phase2: "Phase 2 — Official results & census (ground-truth context)",
      local_2027: "2027 local elections — structure",
      about: "About NEI & trust", who_runs: "Who runs this",
      corrections: "Corrections", how_to_read: "How to read these numbers",
      methodology: "Methodology & boundaries", roadmap: "NEI roadmap",
      daily_sentiment: "Daily volume stacked by sentiment (last 15 days)",
      experimental: "EXPERIMENTAL",
      exp_title: "Experimental lexicon sentiment — not validated, not voter intention",
      from_date: "From", to_date: "To", clear_filters: "Clear filters",
      search_items: "Search headline, text, or source…",
      share_hint: "Filters are saved in the page URL — copy the link to share this exact view.",
      footer_note: "Nepal Election Intelligence MVP · neutral, evidence-based, aggregate public data",
      kpi_archive: "Archive total (all collected)", kpi_total: "Total items collected",
      kpi_platforms: "Platforms ok", kpi_people: "People's voice items",
      kpi_needs: "People need-language",
      web_mentions: "Web mentions (discovery)",
      web_mention_tag: "Web mention — discovery link, not a verified social post",
      no_what_changed: "No notable 24-hour changes flagged in the latest data."
    },
    ne: {
      nav_dashboard: "प्रत्यक्ष ड्यासबोर्ड", nav_2027: "२०२६ नतिजा र २०२७ निर्वाचन",
      hero_title: "सार्वजनिक छलफल र निर्वाचन जानकारी",
      tab_overview: "सिंहावलोकन", tab_conversation: "छलफल",
      tab_results: "नतिजा", tab_about: "बारेमा र विश्वास",
      jump_peoples_voice: "जनताको आवाज", jump_mentions: "१. दल र नेता",
      jump_sentiment: "२. भावना", jump_issues: "३. मुद्दा र वृद्धि",
      jump_geography: "४. भूगोल", jump_trends: "५. दैनिक प्रवृत्ति",
      jump_coverage: "६. कभरेज र गुणस्तर", jump_latest: "७. पछिल्लो फिड",
      jump_phase2: "८. नतिजा र जनगणना",
      disclaimer_heading: "महत्त्वपूर्ण:",
      pv_layers: "जनताको आवाजका तहहरू", top_parties: "सबैभन्दा बढी उल्लेखित दलहरू",
      live_feed: "🔴 प्रत्यक्ष गतिविधि फिड",
      what_changed: "आज के परिवर्तन भयो — र किन",
      what_changed_sub: "अघिल्लो २४ घण्टाको तुलनामा सङ्कलित छलफलमा भएका ठूला परिवर्तनहरू, स्रोत लिङ्कसहित। छलफलको मात्रा मतदाताको मनसाय होइन।",
      peoples_voice: "🗣️ जनताको आवाज — जनतालाई के चाहिन्छ, के छैन",
      mentions: "दल र उम्मेदवारको सार्वजनिक उल्लेख प्रवृत्ति",
      sentiment: "भावना प्रवृत्ति — समग्र र नेपाली भाषा",
      issues: "चर्चित निर्वाचन विषय / मुद्दा र वृद्धि सूचना",
      geography: "प्रदेश र जिल्ला प्रवृत्ति",
      trends: "दैनिक / साप्ताहिक / मासिक तुलना",
      coverage: "स्रोत कभरेज र तथ्याङ्क गुणस्तर",
      latest: "पछिल्ला सङ्कलित सामग्री (स्रोत लिङ्कसहित)",
      phase2: "चरण २ — आधिकारिक नतिजा र जनगणना",
      local_2027: "२०२७ स्थानीय निर्वाचन — संरचना",
      about: "NEI बारेमा र विश्वास", who_runs: "यो कसले चलाउँछ",
      corrections: "सुधार", how_to_read: "यी अङ्कहरू कसरी बुझ्ने",
      methodology: "विधि र सीमा", roadmap: "NEI योजना",
      daily_sentiment: "भावनाअनुसार दैनिक मात्रा (पछिल्ला १५ दिन)",
      experimental: "प्रयोगात्मक",
      exp_title: "प्रयोगात्मक शब्द-आधारित भावना — प्रमाणित छैन, मतदाताको मनसाय होइन",
      from_date: "देखि", to_date: "सम्म", clear_filters: "फिल्टर हटाउनुहोस्",
      search_items: "शीर्षक, पाठ वा स्रोत खोज्नुहोस्…",
      share_hint: "फिल्टरहरू पृष्ठको URL मा सुरक्षित छन् — यही दृश्य साझा गर्न लिङ्क प्रतिलिपि गर्नुहोस्।",
      footer_note: "नेपाल निर्वाचन जानकारी MVP · तटस्थ, प्रमाण-आधारित, समग्र सार्वजनिक तथ्याङ्क",
      kpi_archive: "अभिलेख कुल (सबै सङ्कलित)", kpi_total: "कुल सङ्कलित सामग्री",
      kpi_platforms: "सक्रिय प्लेटफर्म", kpi_people: "जनताको आवाज सामग्री",
      kpi_needs: "जनताको आवश्यकता-भाषा",
      web_mentions: "वेब उल्लेख (खोज)",
      web_mention_tag: "वेब उल्लेख — खोज लिङ्क, प्रमाणित सामाजिक पोस्ट होइन",
      no_what_changed: "पछिल्लो तथ्याङ्कमा उल्लेखनीय २४-घण्टे परिवर्तन देखिएन।"
    }
  };
  const params0 = new URLSearchParams(location.search);
  let uiLang = (params0.get("lang") === "ne" || params0.get("lang") === "en")
    ? params0.get("lang")
    : (localStorage.getItem("nei-lang") === "ne" ? "ne" : "en");
  let currentTab = ["overview", "conversation", "results", "about"].includes(params0.get("tab"))
    ? params0.get("tab") : "overview";
  let lastData = null;
  let filtersReady = false;
  const t = (key) => (I18N[uiLang] && I18N[uiLang][key]) || I18N.en[key] || key;

  const isDiscovery = (item) => item && (item.platform === "social_discovery"
    || item.discovery === true || item.kind === "web_mention");
  const platformLabel = (pl) => pl === "social_discovery" ? t("web_mentions") : String(pl || "—");
  const webMentionTag = (item) => isDiscovery(item)
    ? ` <span class="tag web-mention" title="${esc(t("web_mention_tag"))}">${esc(t("web_mention_tag"))}</span>` : "";
  const sentBadge = (item) => {
    const sent = ["positive", "negative", "neutral"].includes(item?.sentiment) ? item.sentiment : "neutral";
    return `<span class="badge sent-${sent}" title="${esc(t("exp_title"))}" aria-label="${sent} sentiment (experimental)">${sent} · exp.</span>`;
  };
  const bindOnce = (el, event, fn) => {
    if (!el || el.dataset.bound) return;
    el.dataset.bound = "1";
    el.addEventListener(event, fn);
  };

  function syncUrl() {
    const params = new URLSearchParams(location.search);
    params.set("tab", currentTab);
    if (filtersReady) {
      const setOrDel = (key, val, dflt) => {
        if (val && val !== dflt) params.set(key, val); else params.delete(key);
      };
      setOrDel("q", $("#item-search")?.value.trim(), "");
      setOrDel("platform", $("#item-platform")?.value, "all");
      setOrDel("sent", $("#item-sent")?.value, "all");
      setOrDel("from", $("#item-from")?.value, "");
      setOrDel("to", $("#item-to")?.value, "");
      const itemLang = $("#item-lang")?.value;
      if (itemLang && itemLang !== "all") params.set("lang", itemLang);
      else if (uiLang === "ne") params.set("lang", "ne");
      else params.delete("lang");
    } else if (uiLang === "ne") {
      params.set("lang", "ne");
    } else if (params.get("lang") === "ne" || params.get("lang") === "en") {
      params.delete("lang");
    }
    history.replaceState(null, "", `${location.pathname}?${params.toString()}${location.hash}`);
  }

  function applyTab(tab, { scrollTo = null } = {}) {
    if (!["overview", "conversation", "results", "about"].includes(tab)) tab = "overview";
    currentTab = tab;
    document.querySelectorAll("[data-tab-group]").forEach((el) => {
      el.hidden = el.dataset.tabGroup !== tab;
    });
    document.querySelectorAll("[data-main-tab]").forEach((btn) => {
      const active = btn.dataset.mainTab === tab;
      btn.classList.toggle("active", active);
      btn.setAttribute("aria-selected", String(active));
    });
    syncUrl();
    if (scrollTo) document.getElementById(scrollTo)?.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  function applyLang(lang, { rerender = true } = {}) {
    uiLang = lang === "ne" ? "ne" : "en";
    document.documentElement.lang = uiLang;
    try { localStorage.setItem("nei-lang", uiLang); } catch { /* private mode */ }
    document.querySelectorAll("[data-i18n]").forEach((el) => {
      el.textContent = t(el.dataset.i18n);
    });
    document.querySelectorAll("[data-i18n-placeholder]").forEach((el) => {
      el.placeholder = t(el.dataset.i18nPlaceholder);
    });
    [["lang-en", "en"], ["lang-ne", "ne"]].forEach(([id, l]) => {
      const btn = document.getElementById(id);
      if (btn) {
        btn.classList.toggle("active", uiLang === l);
        btn.setAttribute("aria-pressed", String(uiLang === l));
      }
    });
    syncUrl();
    if (rerender && lastData) {
      const keep = {};
      ["item-search", "item-platform", "item-lang", "item-sent", "item-from", "item-to",
       "source-search", "source-platform"].forEach((id) => {
        const el = document.getElementById(id);
        if (el) keep[id] = el.value;
      });
      hydrate(lastData);
      Object.entries(keep).forEach(([id, v]) => {
        const el = document.getElementById(id);
        if (el && [...(el.options || [])].every((o) => o.value !== v) && el.tagName === "SELECT") return;
        if (el) el.value = v;
      });
      document.getElementById("item-search")?.dispatchEvent(new Event("input"));
      document.getElementById("source-search")?.dispatchEvent(new Event("input"));
      applyTab(currentTab);
    }
  }

  function setupChrome() {
    document.querySelectorAll("[data-main-tab]").forEach((btn) => {
      btn.addEventListener("click", () => applyTab(btn.dataset.mainTab));
    });
    document.getElementById("lang-en")?.addEventListener("click", () => applyLang("en"));
    document.getElementById("lang-ne")?.addEventListener("click", () => applyLang("ne"));
    document.addEventListener("click", (e) => {
      const a = e.target.closest('a[href^="#"]');
      if (!a) return;
      const id = a.getAttribute("href").slice(1);
      const target = document.getElementById(id);
      const group = target?.dataset?.tabGroup
        || target?.closest("[data-tab-group]")?.dataset?.tabGroup;
      if (!target || !group) return;
      e.preventDefault();
      history.replaceState(null, "", `${location.pathname}${location.search}#${id}`);
      applyTab(group, { scrollTo: id });
    });
    const hashId = location.hash.slice(1);
    const hashEl = hashId && document.getElementById(hashId);
    const hashGroup = hashEl?.dataset?.tabGroup
      || hashEl?.closest?.("[data-tab-group]")?.dataset?.tabGroup;
    if (hashGroup) currentTab = hashGroup;
    applyLang(uiLang, { rerender: false });
    applyTab(currentTab);
  }

  const PARTY_COLORS = [
    "#f43f5e", "#38bdf8", "#818cf8", "#f59e0b",
    "#34d399", "#e879f9", "#fbbf24", "#94a3b8"
  ];
  const LAYER_COLORS = {
    news: "#22d3ee",
    people: "#f59e0b",
    creator: "#a78bfa",
    other: "#64748b"
  };

  function setHtml(id, html) {
    const el = document.getElementById(id);
    if (el) el.innerHTML = html;
  }

  function renderBars(items, { color = "#38bdf8", formatLabel = (x) => x, showPct = false, ranked = false } = {}) {
    if (!items || !items.length) {
      return '<p class="muted small">No data recorded yet.</p>';
    }
    const max = Math.max(...items.map((i) => Number(i.count || 0)), 1);
    const total = items.reduce((s, i) => s + Number(i.count || 0), 0) || 1;
    return items.map((item, idx) => {
      const c = Number(item.count || 0);
      const w = Math.max(3, Math.round((c / max) * 100));
      const label = esc(formatLabel(item.name));
      const barColor = Array.isArray(color) ? color[idx % color.length] : color;
      if (ranked) {
        return `<div class="rank-row">
          <span class="rank-name" title="${label}">${label}</span>
          <span class="rank-track"><span class="rank-bar" style="width:${w}%;background:${barColor}">${num(c)}</span></span>
          ${showPct ? `<span class="rank-pct">${((c / total) * 100).toFixed(1)}%</span>` : ""}
        </div>`;
      }
      return `<div class="bar-row">
        <span class="bar-label" title="${label}">${label}</span>
        <span class="bar-track"><span class="bar" style="width:${w}%;background:${barColor}"></span></span>
        <span class="bar-val">${num(c)}</span>
      </div>`;
    }).join("");
  }

  function renderDonut(layers, spamCount) {
    const entries = [
      { key: "news", name: "News", count: Number(layers.news || 0), color: LAYER_COLORS.news },
      { key: "people", name: "People", count: Number(layers.people || 0), color: LAYER_COLORS.people },
      { key: "creator", name: "Creator", count: Number(layers.creator || 0), color: LAYER_COLORS.creator },
      { key: "other", name: "Other", count: Number(layers.other || 0), color: LAYER_COLORS.other }
    ];
    const total = entries.reduce((s, e) => s + e.count, 0);
    const circ = 2 * Math.PI * 70;
    let offset = 0;
    const arcs = entries.filter((e) => e.count > 0).map((e) => {
      const len = total ? (e.count / total) * circ : 0;
      const svg = `<circle cx="90" cy="90" r="70" fill="none" stroke="${e.color}" stroke-width="26" stroke-dasharray="${len.toFixed(1)} ${circ.toFixed(1)}" stroke-dashoffset="${(-offset).toFixed(1)}" transform="rotate(-90 90 90)"/>`;
      offset += len;
      return svg;
    }).join("");

    const legend = entries.map((e) => {
      const share = total ? ((e.count / total) * 100).toFixed(1) : "0.0";
      return `<div class="legend-row">
        <span class="dot" style="background:${e.color}"></span>
        <span class="legend-name">${e.name}</span>
        <strong>${num(e.count)}</strong>
        <span class="muted small">${share}%</span>
      </div>`;
    }).join("");

    const spamNote = spamCount
      ? `<p class="muted tiny" style="margin:10px 0 0">${num(spamCount)} spam-flagged items excluded from layer totals.</p>`
      : "";

    return `<div class="donut-wrap">
      <svg viewBox="0 0 180 180" class="donut" role="img" aria-label="People's Voice layers donut">
        <circle cx="90" cy="90" r="70" fill="none" stroke="#1e2a47" stroke-width="26"/>
        ${arcs}
        <text x="90" y="86" text-anchor="middle" class="donut-total">${num(total)}</text>
        <text x="90" y="106" text-anchor="middle" class="donut-sub">layered items</text>
      </svg>
      <div class="legend">${legend}${spamNote}</div>
    </div>`;
  }

  function renderSentimentBlock(title, s) {
    if (!s) return "";
    const pos = s.positive || { count: 0, share_pct: 0 };
    const neg = s.negative || { count: 0, share_pct: 0 };
    const neu = s.neutral || { count: 0, share_pct: 0 };
    return `<div class="sub-card">
      <div style="display:flex;justify-content:space-between;align-items:baseline;gap:8px;margin-bottom:8px">
        <strong>${esc(title)}</strong>
        <span class="exp-badge" title="${esc(t("exp_title"))}">${esc(t("experimental"))}</span>
        <span class="muted tiny">${num(pos.count + neg.count + neu.count)} items</span>
      </div>
      <div class="stack" role="img" aria-label="${esc(title)} sentiment distribution">
        <span style="width:${pos.share_pct}%;background:#10b981" title="Positive: ${num(pos.count)} (${pos.share_pct}%)"></span>
        <span style="width:${neg.share_pct}%;background:#f43f5e" title="Negative: ${num(neg.count)} (${neg.share_pct}%)"></span>
        <span style="width:${neu.share_pct}%;background:#64748b" title="Neutral: ${num(neu.count)} (${neu.share_pct}%)"></span>
      </div>
      <div class="stack-legend">
        <span class="stack-legend-item"><span class="dot" style="background:#10b981"></span>Positive <strong>${num(pos.count)}</strong> (${pct(pos.share_pct)})</span>
        <span class="stack-legend-item"><span class="dot" style="background:#f43f5e"></span>Negative <strong>${num(neg.count)}</strong> (${pct(neg.share_pct)})</span>
        <span class="stack-legend-item"><span class="dot" style="background:#64748b"></span>Neutral <strong>${num(neu.count)}</strong> (${pct(neu.share_pct)})</span>
      </div>
    </div>`;
  }

  function renderDailyChart(series) {
    const box = document.getElementById("daily-chart");
    if (!box || !series || !series.length) return;

    const W = 760, H = 260;
    const pad = { top: 20, right: 16, bottom: 42, left: 44 };
    const iw = W - pad.left - pad.right;
    const ih = H - pad.top - pad.bottom;
    const maxVal = Math.max(...series.map((d) => Number(d.total || 0)), 10);
    const yMax = Math.ceil(maxVal / 100) * 100;
    const avg = series.reduce((s, d) => s + Number(d.total || 0), 0) / series.length;
    const avgY = pad.top + ih - (avg / yMax) * ih;
    const slot = iw / series.length;
    const bw = Math.max(12, slot * 0.62);

    const gridLines = [0, 0.25, 0.5, 0.75, 1].map((t) => {
      const val = Math.round(yMax * t);
      const y = pad.top + ih - t * ih;
      return `<line x1="${pad.left}" y1="${y}" x2="${W - pad.right}" y2="${y}" stroke="#1e2a47" stroke-width="1"/>
              <text x="${pad.left - 8}" y="${y + 4}" text-anchor="end" fill="#94a3c0" font-size="11">${num(val)}</text>`;
    }).join("");

    const bars = series.map((d, i) => {
      const x = pad.left + i * slot + (slot - bw) / 2;
      const tot = Number(d.total || 0);
      const pos = Number(d.positive || 0);
      const neg = Number(d.negative || 0);
      const neu = Number(d.neutral || 0);
      const hPos = (pos / yMax) * ih;
      const hNeg = (neg / yMax) * ih;
      const hNeu = (neu / yMax) * ih;
      const yNeu = pad.top + ih - hNeu;
      const yNeg = yNeu - hNeg;
      const yPos = yNeg - hPos;
      const shortDate = String(d.date || "").slice(5);
      return `<g class="daily-bar-group" tabindex="0" data-idx="${i}" style="cursor:pointer">
        <rect x="${pad.left + i * slot}" y="${pad.top}" width="${slot}" height="${ih}" fill="transparent"/>
        <rect x="${x}" y="${yNeu}" width="${bw}" height="${Math.max(0, hNeu)}" fill="#475569" rx="2"/>
        <rect x="${x}" y="${yNeg}" width="${bw}" height="${Math.max(0, hNeg)}" fill="#f43f5e"/>
        <rect x="${x}" y="${yPos}" width="${bw}" height="${Math.max(0, hPos)}" fill="#10b981" rx="2"/>
        <text x="${x + bw / 2}" y="${pad.top + ih - (tot / yMax) * ih - 5}" text-anchor="middle" fill="#c7d2e8" font-size="10">${tot}</text>
        <text x="${x + bw / 2}" y="${H - 18}" text-anchor="middle" fill="#94a3c0" font-size="10.5">${esc(shortDate)}</text>
      </g>`;
    }).join("");

    box.innerHTML = `<svg viewBox="0 0 ${W} ${H}" class="daily-svg" role="img" aria-label="Daily collected items stacked by sentiment">
      ${gridLines}
      <line x1="${pad.left}" y1="${avgY.toFixed(1)}" x2="${W - pad.right}" y2="${avgY.toFixed(1)}" stroke="#22d3ee" stroke-width="1.5" stroke-dasharray="5 4" opacity="0.8"/>
      <text x="${W - pad.right}" y="${avgY - 5}" text-anchor="end" fill="#22d3ee" font-size="10">avg ${Math.round(avg)}/day</text>
      ${bars}
    </svg>
    <div class="stack-legend" style="margin:6px 4px 2px">
      <span class="stack-legend-item"><span class="dot" style="background:#10b981"></span>Positive</span>
      <span class="stack-legend-item"><span class="dot" style="background:#f43f5e"></span>Negative</span>
      <span class="stack-legend-item"><span class="dot" style="background:#475569"></span>Neutral</span>
      <span class="stack-legend-item"><span style="display:inline-block;width:16px;border-top:2px dashed #22d3ee"></span>15-day average</span>
      <span class="exp-badge" title="${esc(t("exp_title"))}">${esc(t("experimental"))} sentiment</span>
    </div>
    <div class="chart-tooltip" id="daily-tooltip"></div>`;

    const tip = $("#daily-tooltip", box);
    const svg = $("svg", box);
    const showTip = (g) => {
      const d = series[Number(g.dataset.idx)];
      if (!d || !tip) return;
      tip.innerHTML = `<strong>${esc(d.date)}</strong><br>Total: <b>${num(d.total)}</b><br>`
        + `<span style="color:#6ee7b7">●</span> Positive: ${num(d.positive)} &nbsp;`
        + `<span style="color:#fda4af">●</span> Negative: ${num(d.negative)} &nbsp;`
        + `<span style="color:#cbd5e1">●</span> Neutral: ${num(d.neutral)}`;
      const rect = g.getBoundingClientRect();
      const boxRect = box.getBoundingClientRect();
      const left = Math.min(Math.max(rect.left - boxRect.left + rect.width / 2, 110), boxRect.width - 110);
      tip.style.left = `${left}px`;
      tip.style.top = `${Math.max(rect.top - boxRect.top + 8, 56)}px`;
      tip.classList.add("visible");
    };
    const hideTip = () => tip && tip.classList.remove("visible");

    svg.querySelectorAll(".daily-bar-group").forEach((g) => {
      g.addEventListener("mouseenter", () => showTip(g));
      g.addEventListener("focus", () => showTip(g));
      g.addEventListener("mouseleave", hideTip);
      g.addEventListener("blur", hideTip);
    });
  }

  function renderPlaceTable(rows) {
    if (!rows || !rows.length) {
      return '<p class="muted small">No explicit place mentions in people-layer items yet.</p>';
    }
    return `<div class="table-wrap"><table>
      <thead><tr><th>Place</th><th class="num">People items</th><th class="num">Need items</th><th>Top issues</th></tr></thead>
      <tbody>${rows.map((r) => `<tr>
        <td><strong>${esc(r.name)}</strong></td>
        <td class="num">${num(r.items)}</td>
        <td class="num">${num(r.need_items)}</td>
        <td>${(r.top_issues && r.top_issues.length) ? esc(r.top_issues.join(", ")) : "—"}</td>
      </tr>`).join("")}</tbody>
    </table></div>`;
  }

  function renderPhase2(p2) {
    if (!p2 || !p2.swing_table) {
      setHtml("phase2-note", "Awaiting official dataset.");
      return;
    }
    const signed = (v, suffix = "") => v == null ? "—" :
      `${v > 0 ? "+" : ""}${v}${suffix}`;
    setHtml("phase2-note", esc(p2.note || ""));
    const e26 = p2.election_2026 || {}, e22 = p2.election_2022 || {};
    setHtml("phase2-turnout",
      `<p class="small">Turnout: <strong>2026</strong> ${pct(e26.turnout_fptp_pct)} FPTP / ${pct(e26.turnout_pr_pct)} PR of ${num(e26.registered_voters)} registered · ` +
      `<strong>2022</strong> ${pct(e22.turnout_fptp_pct)} FPTP / ${pct(e22.turnout_pr_pct)} PR of ${num(e22.registered_voters)} registered.</p>`);
    setHtml("phase2-swing-table", `<div class="table-wrap"><table>
      <thead><tr><th>Party</th><th class="num">FPTP seats</th><th class="num">PR seats</th>
      <th class="num">Total 2026</th><th class="num">Total 2022</th><th class="num">Seat change</th>
      <th class="num">PR vote 2026</th><th class="num">PR vote 2022</th><th class="num">Swing (pp)</th></tr></thead>
      <tbody>${p2.swing_table.map((r) => `<tr>
        <td><strong>${esc(r.party)}</strong></td>
        <td class="num">${num(r.fptp_seats)}</td><td class="num">${num(r.pr_seats)}</td>
        <td class="num"><strong>${num(r.total_seats)}</strong></td>
        <td class="num">${r.total_seats_2022 == null ? "new" : num(r.total_seats_2022)}</td>
        <td class="num">${signed(r.seat_change)}</td>
        <td class="num">${pct(r.pr_vote_pct)}</td>
        <td class="num">${pct(r.pr_vote_pct_2022)}</td>
        <td class="num">${signed(r.pr_swing_pp)}</td></tr>`).join("")}</tbody>
    </table></div>`);
    setHtml("phase2-province-table", `<div class="table-wrap"><table>
      <thead><tr><th>Province</th><th class="num">Population 2021</th><th class="num">Share</th>
      <th class="num">Literacy 5+</th><th class="num">People's Voice items</th>
      <th class="num">Need items</th><th class="num">Items / 100k pop.</th></tr></thead>
      <tbody>${(p2.province_context || []).map((r) => `<tr>
        <td><strong>${esc(r.province)}</strong></td>
        <td class="num">${num(r.population)}</td>
        <td class="num">${pct(r.population_share_pct)}</td>
        <td class="num">${pct(r.literacy_5plus_pct)}</td>
        <td class="num">${num(r.pv_items)}</td>
        <td class="num">${num(r.pv_need_items)}</td>
        <td class="num">${r.pv_items_per_100k == null ? "—" : r.pv_items_per_100k}</td></tr>`).join("")}</tbody>
    </table></div>`);
    const src = [...(p2.results_sources || []), ...(p2.census_sources || [])]
      .map((s) => { const u = safeUrl(s.url);
        return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(s.name)}</a>` : esc(s.name); })
      .join(" · ");
    setHtml("phase2-sources",
      `<p>${esc(p2.results_status_note || "")}</p><p>Sources: ${src}</p>` +
      ((p2.pending || []).length
        ? `<p>Pending: ${esc(p2.pending.join("; "))}</p>` : ""));
  }

  // 9. Phase 3 GIS / satellite explorer: SVG choropleth drawn from open
  // HDX GeoJSON (no tile CDN; static-site friendly). Values are rates/
  // shares; missing = unpainted. Land/coverage context, not intention.
  // HIDDEN 2026-12-28 at Rajiv's request — code + geo data kept dormant.
  // To restore: SHOW_PHASE3 = true, remove `hidden` from #phase3 in
  // index.html, and uncomment the "9. GIS / Satellite" jump-nav link.
  const SHOW_PHASE3 = false;
  const PHASE3_LAYERS = {
    built_share: { level: "district", label: "Built-up share 2020", unit: "%",
      value: (r) => r.built_up_share_2020_pct, stops: [0, 0.25, 0.75, 1.5, 3, 6] },
    built_change: { level: "district", label: "Built-up growth 1990→2020", unit: "%",
      value: (r) => r.built_up_change_1990_2020_pct, stops: [0, 75, 125, 175, 250, 400] },
    pv_density: { level: "district", label: "People's Voice items / 1,000 km²", unit: "",
      value: (r) => r.area_km2 ? (r.pv_items || 0) / r.area_km2 * 1000 : null,
      stops: [0, 0.5, 1.5, 3, 6, 12] },
    pop_density: { level: "province", label: "Population density 2021", unit: "/km²",
      value: (r) => r.population_density_km2, stops: [0, 75, 150, 300, 450, 650] },
    literacy: { level: "province", label: "Literacy 5+ 2021", unit: "%",
      value: (r) => r.literacy_5plus_pct, stops: [60, 70, 76, 79, 81, 83] }
  };
  const PHASE3_COLORS = ["#1e293b", "#164e63", "#0e7490", "#0891b2", "#22d3ee", "#a5f3fc"];
  let phase3State = null;

  function phase3Color(layer, v) {
    if (v == null || Number.isNaN(Number(v))) return "#111827";
    let idx = 0;
    layer.stops.forEach((s, i) => { if (Number(v) >= s) idx = i; });
    return PHASE3_COLORS[Math.min(idx, PHASE3_COLORS.length - 1)];
  }

  function geomToPath(geom, proj) {
    const ring = (coords) => coords.map((c, i) => {
      const [x, y] = proj(c[0], c[1]);
      return `${i ? "L" : "M"}${x.toFixed(1)},${y.toFixed(1)}`;
    }).join("") + "Z";
    if (geom.type === "Polygon") return geom.coordinates.map(ring).join("");
    if (geom.type === "MultiPolygon")
      return geom.coordinates.map((p) => p.map(ring).join("")).join("");
    return "";
  }

  function renderPhase3Map() {
    const st = phase3State;
    if (!st) return;
    const key = document.getElementById("phase3-layer")?.value || "built_share";
    const layer = PHASE3_LAYERS[key];
    const fc = layer.level === "district" ? st.districts : st.provinces;
    const rows = layer.level === "district" ? st.districtRows : st.provinceRows;
    if (!fc) {
      setHtml("phase3-map", '<p class="muted small">Map geometry could not be loaded — see the table below.</p>');
      return;
    }
    // equirectangular fit, lon scaled by cos(28°) for Nepal's latitude
    const W = 960, H = 520, kx = Math.cos(28 * Math.PI / 180);
    let minX = 1e9, maxX = -1e9, minY = 1e9, maxY = -1e9;
    const scan = (coords) => {
      if (typeof coords[0] === "number") {
        minX = Math.min(minX, coords[0] * kx); maxX = Math.max(maxX, coords[0] * kx);
        minY = Math.min(minY, coords[1]); maxY = Math.max(maxY, coords[1]);
      } else coords.forEach(scan);
    };
    fc.features.forEach((f) => scan(f.geometry.coordinates));
    const scale = Math.min(W / (maxX - minX), H / (maxY - minY));
    const ox = (W - (maxX - minX) * scale) / 2, oy = (H - (maxY - minY) * scale) / 2;
    const proj = (lon, lat) => [ox + (lon * kx - minX) * scale,
                                oy + (maxY - lat) * scale];
    const paths = fc.features.map((f) => {
      const name = f.properties.name;
      const row = rows[name] || {};
      const v = layer.value(row);
      const shown = v == null ? "no data" : `${Number(v).toFixed(v < 10 ? 2 : 0)}${layer.unit}`;
      return `<path d="${geomToPath(f.geometry, proj)}" fill="${phase3Color(layer, v)}"
        stroke="#0b1220" stroke-width="0.7" class="map-region"
        data-name="${esc(name)}" tabindex="0" role="button"
        aria-label="${esc(name)}: ${esc(layer.label)} ${esc(shown)}">
        <title>${esc(name)} — ${esc(layer.label)}: ${esc(shown)}</title></path>`;
    }).join("");
    setHtml("phase3-map",
      `<svg viewBox="0 0 ${W} ${H}" class="phase3-svg" aria-hidden="false">${paths}</svg>`);
    setHtml("phase3-legend",
      `<strong>${esc(layer.label)}</strong> ` +
      layer.stops.map((s, i) =>
        `<span class="legend-swatch" style="background:${PHASE3_COLORS[i]}"></span> ≥${s}${layer.unit}`
      ).join(" ") +
      ` <span class="legend-swatch" style="background:#111827"></span> no data` +
      ` · ${layer.level === "district" ? "77 districts" : "7 provinces"} · click a region for details`);
    document.querySelectorAll("#phase3-map .map-region").forEach((el) => {
      const show = () => renderPhase3Detail(layer.level, el.dataset.name);
      el.addEventListener("click", show);
      el.addEventListener("keydown", (e) => { if (e.key === "Enter" || e.key === " ") { e.preventDefault(); show(); } });
    });
  }

  function renderPhase3Detail(level, name) {
    const st = phase3State;
    const r = (level === "district" ? st.districtRows : st.provinceRows)[name];
    if (!r) { setHtml("phase3-detail", `${esc(name)} — no data loaded.`); return; }
    const bu = r.built_up_km2 || {};
    const issues = (r.pv_top_issues || []).map((i) => esc(i.name || i)).join(", ");
    setHtml("phase3-detail",
      `<strong>${esc(name)}</strong>${r.province ? ` · ${esc(r.province)} Province` : ""}` +
      ` · area ${num(Math.round(r.area_km2 || 0))} km²` +
      (r.population_2021 ? ` · population 2021 ${num(r.population_2021)} · literacy ${pct(r.literacy_5plus_pct)}` : "") +
      `<br>Built-up (GHSL satellite estimate): 1990 ${bu["1990"] ?? "—"} km² → 2020 ${bu["2020"] ?? "—"} km²` +
      ` (${r.built_up_change_1990_2020_pct == null ? "—" : "+" + r.built_up_change_1990_2020_pct + "%"},` +
      ` ${r.built_up_share_2020_pct ?? "—"}% of area in 2020)` +
      `<br>People's Voice conversation: ${num(r.pv_items)} items, ${num(r.pv_need_items)} need-language` +
      (issues ? ` · top issues: ${issues}` : "") +
      ` <span class="muted">(coverage only — not need prevalence, not voter intention)</span>`);
  }

  async function renderPhase3(p3) {
    if (!p3 || !p3.district_rows) {
      setHtml("phase3-note", "Awaiting open boundary/satellite dataset.");
      return;
    }
    setHtml("phase3-note", esc(p3.note || ""));
    const nat = p3.national_built_up_km2 || {};
    setHtml("phase3-national",
      `<p class="small">Nepal built-up surface (GHSL): <strong>${num(Math.round(nat["1990"] || 0))} km² in 1990 → ` +
      `${num(Math.round(nat["2020"] || 0))} km² in 2020</strong> across 77 districts. ` +
      `District census population is not loaded yet, so population layers are province-level only.</p>`);
    const top = [...p3.district_rows]
      .sort((a, b) => (b.built_up_km2["2020"] || 0) - (a.built_up_km2["2020"] || 0))
      .slice(0, 10);
    setHtml("phase3-table", `<div class="table-wrap"><table>
      <thead><tr><th>District</th><th>Province</th><th class="num">Built-up 1990 km²</th>
      <th class="num">Built-up 2020 km²</th><th class="num">Growth</th>
      <th class="num">Share of area 2020</th><th class="num">PV items</th></tr></thead>
      <tbody>${top.map((r) => `<tr><td><strong>${esc(r.district)}</strong></td>
        <td>${esc(r.province)}</td><td class="num">${r.built_up_km2["1990"]}</td>
        <td class="num"><strong>${r.built_up_km2["2020"]}</strong></td>
        <td class="num">${r.built_up_change_1990_2020_pct == null ? "—" : "+" + r.built_up_change_1990_2020_pct + "%"}</td>
        <td class="num">${r.built_up_share_2020_pct}%</td>
        <td class="num">${num(r.pv_items)}</td></tr>`).join("")}</tbody>
    </table></div>`);
    const b = p3.boundaries || {};
    const sat = (p3.satellite_sources || [])[0] || {};
    const satUrl = safeUrl(sat.url), bUrl = safeUrl(b.source_url);
    setHtml("phase3-sources",
      `<p>${esc(b.attribution || "")}${bUrl ? ` (<a href="${esc(bUrl)}" target="_blank" rel="noopener noreferrer">HDX COD-AB</a>)` : ""}` +
      ` · ${esc(sat.name || "")} (${esc(sat.license || "")})${satUrl ? ` <a href="${esc(satUrl)}" target="_blank" rel="noopener noreferrer">GHSL</a>` : ""}` +
      ` · Boundaries display-simplified, not for surveying/legal use.</p>` +
      `<p>${esc(p3.satellite_method || "")}</p>` +
      ((p3.pending || []).length ? `<p>Pending: ${esc(p3.pending.join("; "))}</p>` : ""));
    phase3State = {
      districts: null, provinces: null,
      districtRows: Object.fromEntries(p3.district_rows.map((r) => [r.district, r])),
      provinceRows: Object.fromEntries((p3.province_rows || []).map((r) => [r.province, r]))
    };
    const load = async (url) => {
      try { const r = await fetch(url); return r.ok ? await r.json() : null; }
      catch { return null; }
    };
    const loadDistricts = async () => {
      const single = await load(p3.geojson?.districts_url || "data/geo/nepal-districts.geojson");
      if (single?.features?.length) return single;
      // Published site splits districts into parts (upload size limit);
      // geometry is identical, merged here in order.
      const parts = await Promise.all([1, 2, 3, 4].map((i) =>
        load(`data/geo/nepal-districts-${i}.geojson`)));
      const features = parts.flatMap((p) => p?.features || []);
      return features.length ? { type: "FeatureCollection", features } : null;
    };
    [phase3State.districts, phase3State.provinces] = await Promise.all([
      loadDistricts(),
      load(p3.geojson?.provinces_url || "data/geo/nepal-provinces.geojson")
    ]);
    renderPhase3Map();
    document.getElementById("phase3-layer")
      ?.addEventListener("change", renderPhase3Map);
  }

  function hydrate(data) {
    lastData = data;
    const dq = data.data_quality || {};
    const pv = data.peoples_voice || {};
    const layers = pv.layer_items || {};
    const platforms = data.platforms || [];
    const okPlatforms = platforms.filter((p) => p.status === "ok");
    const errPlatforms = platforms.filter((p) => p.status === "error");
    const ncPlatforms = platforms.filter((p) => p.status === "not_configured" || p.status === "never_run");
    const activeWithData = okPlatforms.filter((p) => Number(p.total_items || 0) > 0).length;

    // Header meta
    setHtml("hero-meta",
      `<span><span class="status-dot ${errPlatforms.length ? "warn" : ""}"></span>Generated ${esc(fmtUtc(data.generated_at))}</span>`
      + `<span>Permitted public sources only (official APIs / RSS / GDELT)</span>`
      + `<span>${okPlatforms.length} ok · ${errPlatforms.length} error · ${ncPlatforms.length} not configured</span>`
    );
    setHtml("footer-stamp", `Generated ${esc(data.generated_at)}`);
    if (data.disclaimer) setHtml("disclaimer-text", esc(data.disclaimer));
    renderTrust(data);

    // KPI Grid (archive total vs live-feed total, explained — never conflated)
    const unified = (data.unified && typeof data.unified === "object") ? data.unified : null;
    const archiveTotal = unified?.archive_total ?? dq.total_items;
    const feedTotal = unified?.feed_total ?? (data.latest_items || []).length;
    const numbersBox = document.getElementById("numbers-explained");
    if (numbersBox) {
      numbersBox.hidden = false;
      numbersBox.innerHTML = `<strong>${esc(t("kpi_archive"))}: ${num(archiveTotal)}</strong>`
        + (unified?.archive_generated_at ? ` <span class="muted">(${esc(fmtUtc(unified.archive_generated_at))})</span>` : "")
        + ` · <strong>Live feed shown here: ${num(feedTotal)} items</strong>`
        + (unified?.feed_generated_at ? ` <span class="muted">(${esc(fmtUtc(unified.feed_generated_at))})</span>` : "")
        + `<br><span class="muted">${esc(unified?.explanation
            || "The archive total counts every item ever collected and stored; the live feed is only the most recent items shown on this page. The two numbers measure different things and will not match.")}</span>`;
    }
    setHtml("kpi-grid", [
      {
        accent: "#22d3ee", label: unified ? t("kpi_archive") : t("kpi_total"), pill: "LIVE",
        val: num(archiveTotal),
        sub: `Live feed: ${num(feedTotal)} items · ${pct(dq.dedupe_rate_pct)} dedupe rate`
      },
      {
        accent: "#34d399", label: t("kpi_platforms"), pill: errPlatforms.length ? `${errPlatforms.length} ERR` : "ACTIVE",
        val: `${okPlatforms.length}/${platforms.length}`,
        sub: `${activeWithData} collecting data · ${ncPlatforms.length} awaiting credentials`
      },
      {
        accent: "#f59e0b", label: t("kpi_people"), pill: "PEOPLE",
        val: num(layers.people), sub: `Separate from ${num(layers.news)} news & ${num(layers.creator)} creator`
      },
      {
        accent: "#f43f5e", label: t("kpi_needs"), pill: "NEEDS",
        val: num(pv.need_items_by_layer?.people), sub: `News: ${num(pv.need_items_by_layer?.news)} · Creator: ${num(pv.need_items_by_layer?.creator)}`
      }
    ].map((k) => `<div class="kpi" style="--accent:${k.accent}">
      <div class="kpi-top"><span class="kpi-label">${k.label}</span><span class="pill">${esc(k.pill)}</span></div>
      <div class="kpi-value">${k.val}</div>
      <div class="kpi-sub">${esc(k.sub)}</div>
    </div>`).join(""));

    // Donut & Top Mentioned Parties
    setHtml("donut-panel", renderDonut(layers, dq.spam_flagged));
    setHtml("top-parties-bars", renderBars(data.party_mentions, {
      color: PARTY_COLORS, ranked: true, showPct: true
    }));

    // Live Activity Feed (top 10)
    const feedItems = (data.latest_items || []).slice(0, 10);
    setHtml("live-feed", feedItems.map((item) => {
      const url = safeUrl(item.source_url);
      const title = esc(item.title || item.text || "(untitled)");
      const linkHtml = url
        ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
        : title;
      return `<li class="feed-item">
        <span class="feed-dot"></span>
        <div class="feed-body">
          ${linkHtml}
          <div class="feed-meta">
            <span>${esc(platformLabel(item.platform))} · ${esc(item.source_name)}</span>
            <span>${esc(fmtUtc(item.published_at || item.collected_at))}</span>
            ${sentBadge(item)}${webMentionTag(item)}
          </div>
        </div>
      </li>`;
    }).join(""));

    // People's Voice
    setHtml("pv-summary",
      `<div class="mini-kpi-grid">
        <div class="mini-kpi"><div class="label">People layer</div><div class="val" style="color:#f59e0b">${num(layers.people)}</div></div>
        <div class="mini-kpi"><div class="label">News layer</div><div class="val" style="color:#22d3ee">${num(layers.news)}</div></div>
        <div class="mini-kpi"><div class="label">Creator videos</div><div class="val" style="color:#a78bfa">${num(layers.creator)}</div></div>
        <div class="mini-kpi"><div class="label">Need-language (people)</div><div class="val" style="color:#f43f5e">${num(pv.need_items_by_layer?.people)}</div></div>
      </div>`
    );
    setHtml("pv-top-needs", renderBars(pv.top_needs, { color: "#f43f5e" }));
    setHtml("pv-people-issues", renderBars(pv.people_issues, { color: "#34d399" }));
    setHtml("pv-news-issues", renderBars(pv.news_issues, { color: "#64748b" }));
    const rising = pv.rising_issues_people_7d || [];
    setHtml("pv-rising", rising.length
      ? `<ul class="clean">${rising.map((r) => `<li><strong>${esc(r.name)}</strong>: ${num(r.current_7d)} this week vs ${num(r.prior_7d)} prior week (people layer)</li>`).join("")}</ul>`
      : '<p class="muted small">No rising people-layer issues this week.</p>');
    setHtml("pv-province-table", renderPlaceTable(pv.by_province));
    setHtml("pv-district-table", renderPlaceTable(pv.by_district));
    setHtml("pv-wada-table", renderPlaceTable(pv.by_wada));
    renderPhase2(data.phase2);
    if (SHOW_PHASE3) renderPhase3(data.phase3); // hidden 2026-12-28, see flag above

    const words = pv.sample_public_words || [];
    setHtml("pv-words", words.length
      ? `<div class="quotes-grid">${words.map((w) => {
          const url = safeUrl(w.source_url);
          const issues = (w.issues || []).map((i) => `<span class="tag issue">${esc(i)}</span>`).join("");
          return `<div class="quote-card">
            <p class="quote-text">“${esc(w.text)}”</p>
            <div class="feed-meta">
              <span class="tag">${esc(platformLabel(w.platform))}</span>${webMentionTag(w)}
              ${issues}
              ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">source ↗</a>` : ""}
            </div>
          </div>`;
        }).join("")}</div>`
      : '<p class="muted small">No sample public words available yet.</p>');

    // 1. Party & Candidate Mentions
    setHtml("party-bars", renderBars(data.party_mentions, { color: PARTY_COLORS, ranked: true, showPct: true }));
    setHtml("candidate-bars", renderBars(data.candidate_mentions, { color: "#38bdf8", ranked: true }));

    // 2. Sentiment
    setHtml("sentiment-cards",
      renderSentimentBlock("All collected content", data.sentiment)
      + renderSentimentBlock("Nepali (Devanagari) only", data.sentiment_nepali)
      + renderSentimentBlock("Romanized Nepali only", data.sentiment_nepali_romanized)
    );

    renderSentimentEval(data.sentiment_eval);

    // 3. Trending Issues + Spike Alerts
    setHtml("issue-bars", renderBars(data.trending_issues, {
      color: "#f59e0b", formatLabel: titleCase
    }));
    const alerts = data.alerts || [];
    setHtml("spike-alerts", alerts.length
      ? `<div class="alert-list">${alerts.map((a) => {
          const prior = Number(a.prior_24h || 0);
          const cur = Number(a.current_24h || 0);
          const mult = prior > 0 ? `${(cur / prior).toFixed(1)}×` : "NEW";
          return `<div class="alert-item">
            <div>
              <strong>${esc(a.subject)}</strong> <span class="tag">${esc(a.kind)}</span><br>
              <span class="muted tiny">${num(cur)} mentions/24h vs ${num(prior)} prior · ${esc(a.note)}</span>
            </div>
            <span class="alert-mult">${mult}</span>
          </div>`;
        }).join("")}</div>`
      : '<p class="muted small">No 24h volume spikes flagged.</p>');

    // 4. Geography (Interactive Tabs)
    const geo = data.geography || {};
    setHtml("geo-summary", `Explicit place-name mentions only; location is never inferred from author identity. Geo-matched <strong>${num(geo.geo_matched_items)}</strong> of <strong>${num(geo.total_items)}</strong> items (<strong>${pct(geo.geo_match_rate_pct)}</strong>).`);
    let geoTab = "provinces";
    const drawGeo = () => {
      const rows = geoTab === "provinces" ? geo.provinces : geo.districts;
      setHtml("geo-bars", renderBars(rows, { color: geoTab === "provinces" ? "#34d399" : "#22d3ee" }));
    };
    document.querySelectorAll("#geo-tabs .tab-btn").forEach((btn) => {
      bindOnce(btn, "click", () => {
        geoTab = btn.dataset.tab;
        document.querySelectorAll("#geo-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        drawGeo();
      });
    });
    drawGeo();

    // 5. Period Comparisons + Interactive Daily Chart
    const pc = data.period_comparisons || {};
    setHtml("period-cards", ["24h", "7d", "30d"].map((k) => {
      const p = pc[k] || {};
      const ch = p.change_pct;
      const cls = ch == null ? "delta-flat" : (ch > 0 ? "delta-up" : ch < 0 ? "delta-down" : "delta-flat");
      const chText = ch == null ? "baseline window" : `${ch > 0 ? "+" : ""}${Number(ch).toFixed(1)}% vs prior`;
      return `<div class="mini-kpi">
        <div class="label">Last ${k}</div>
        <div class="val">${num(p.items)}</div>
        <div class="${cls}">${chText}</div>
        <div class="muted tiny">Prior: ${num(p.prior_period_items)}</div>
      </div>`;
    }).join(""));
    renderDailyChart(data.daily_series || []);
    const sd = platforms.find((p) => p.id === "social_discovery");
    if (sd && Number(sd.total_items) >= 100 && (data.daily_series || []).length) {
      const last = data.daily_series[data.daily_series.length - 1];
      setHtml("daily-note", `<span class="muted tiny">Note: ${esc(last.date)} (${num(last.total)} items) includes the ${num(sd.total_items)}-item initial <code>social_discovery</code> Google News RSS collection.</span>`);
    }

    // 6. Data Quality + Searchable Active Sources
    const lang = dq.language_mix || {};
    const langTotal = Object.values(lang).reduce((s, v) => s + Number(v || 0), 0) || 1;
    const langMeta = [
      { key: "ne", label: "Nepali (Devanagari)", color: "#22d3ee" },
      { key: "en", label: "English", color: "#818cf8" },
      { key: "ne-romanized", label: "Romanized Nepali", color: "#f59e0b" },
      { key: "unknown", label: "Unknown", color: "#64748b" }
    ];
    setHtml("dq-kpis", `
      <div class="mini-kpi"><div class="label">Stored items</div><div class="val">${num(dq.total_items)}</div></div>
      <div class="mini-kpi"><div class="label">Fetched across runs</div><div class="val">${num(dq.fetched_total)}</div></div>
      <div class="mini-kpi"><div class="label">Duplicates skipped</div><div class="val">${num(dq.duplicates_skipped_total)}</div><div class="muted tiny">${pct(dq.dedupe_rate_pct)} dedupe</div></div>
      <div class="mini-kpi"><div class="label">Spam-flagged</div><div class="val">${num(dq.spam_flagged)}</div></div>
      <div class="mini-kpi"><div class="label">Geo-match rate</div><div class="val">${pct(dq.geo_match_rate_pct)}</div></div>
    `);
    setHtml("lang-bar", `
      <div class="stack" role="img" aria-label="Language distribution">
        ${langMeta.map((l) => `<span style="width:${((Number(lang[l.key] || 0) / langTotal) * 100).toFixed(2)}%;background:${l.color}" title="${l.label}: ${num(lang[l.key] || 0)}"></span>`).join("")}
      </div>
      <div class="stack-legend">
        ${langMeta.map((l) => `<span class="stack-legend-item"><span class="dot" style="background:${l.color}"></span>${l.label}: <strong>${num(lang[l.key] || 0)}</strong> (${((Number(lang[l.key] || 0) / langTotal) * 100).toFixed(1)}%)</span>`).join("")}
      </div>
    `);

    const sources = dq.active_sources || [];
    const srcPlatforms = [...new Set(sources.map((s) => s.platform))].sort();
    const srcPlatSel = $("#source-platform");
    if (srcPlatSel) {
      srcPlatSel.innerHTML = '<option value="all">All platforms</option>'
        + srcPlatforms.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
    }
    let showAllSources = false;
    const drawSources = () => {
      const q = ($("#source-search")?.value || "").trim().toLowerCase();
      const pf = $("#source-platform")?.value || "all";
      const filtered = sources.filter((s) =>
        (pf === "all" || s.platform === pf)
        && (!q || String(s.source_name || "").toLowerCase().includes(q) || String(s.platform || "").toLowerCase().includes(q))
      );
      const shown = (showAllSources || q || pf !== "all") ? filtered : filtered.slice(0, 15);
      setHtml("sources-count", `Showing ${num(shown.length)} of ${num(filtered.length)} matching sources (${num(sources.length)} total).`);
      setHtml("sources-tbody", shown.length
        ? shown.map((s) => `<tr>
            <td>${esc(s.source_name)}</td>
            <td><span class="tag">${esc(platformLabel(s.platform))}</span>${s.platform === "social_discovery" ? webMentionTag({ platform: s.platform }) : ""}</td>
            <td class="num"><strong>${num(s.c)}</strong></td>
          </tr>`).join("")
        : '<tr><td colspan="3" class="muted">No sources match that filter.</td></tr>');
      const toggleBtn = $("#sources-toggle");
      if (toggleBtn) {
        toggleBtn.style.display = (!q && pf === "all" && filtered.length > 15) ? "inline-flex" : "none";
        toggleBtn.textContent = showAllSources ? "Show top 15" : `Show all ${filtered.length} sources`;
      }
    };
    bindOnce($("#source-search"), "input", drawSources);
    bindOnce($("#source-platform"), "change", drawSources);
    bindOnce($("#sources-toggle"), "click", () => {
      showAllSources = !showAllSources;
      drawSources();
    });
    drawSources();

    // 7. Latest Collected Items (Searchable & Filterable)
    const items = data.latest_items || [];
    const itemPlatforms = [...new Set(items.map((i) => i.platform))].sort();
    const itemPlatSel = $("#item-platform");
    if (itemPlatSel) {
      itemPlatSel.innerHTML = '<option value="all">All platforms</option>'
        + itemPlatforms.map((p) => `<option value="${esc(p)}">${esc(platformLabel(p))}</option>`).join("");
    }
    if (!filtersReady) {
      const q0 = params0.get("q"); if (q0 && $("#item-search")) $("#item-search").value = q0;
      const pf0 = params0.get("platform");
      if (pf0 && itemPlatforms.includes(pf0) && itemPlatSel) itemPlatSel.value = pf0;
      const lf0 = params0.get("lang");
      if (["ne", "en", "ne-romanized"].includes(lf0) && $("#item-lang")) $("#item-lang").value = lf0;
      const sf0 = params0.get("sent");
      if (["positive", "neutral", "negative"].includes(sf0) && $("#item-sent")) $("#item-sent").value = sf0;
      const dateOk = (v) => /^\d{4}-\d{2}-\d{2}$/.test(v || "");
      if (dateOk(params0.get("from")) && $("#item-from")) $("#item-from").value = params0.get("from");
      if (dateOk(params0.get("to")) && $("#item-to")) $("#item-to").value = params0.get("to");
      filtersReady = true;
    }
    const drawItems = () => {
      const q = ($("#item-search")?.value || "").trim().toLowerCase();
      const pf = $("#item-platform")?.value || "all";
      const lf = $("#item-lang")?.value || "all";
      const sf = $("#item-sent")?.value || "all";
      const from = $("#item-from")?.value || "";
      const to = $("#item-to")?.value || "";
      const filtered = items.filter((i) => {
        if (pf !== "all" && i.platform !== pf) return false;
        if (lf !== "all" && i.language !== lf) return false;
        if (sf !== "all" && i.sentiment !== sf) return false;
        const day = String(i.published_at || i.collected_at || "").slice(0, 10);
        if (from && (!day || day < from)) return false;
        if (to && (!day || day > to)) return false;
        if (q) {
          const hay = `${i.title || ""} ${i.text || ""} ${i.source_name || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      setHtml("items-count", `Showing ${num(filtered.length)} of ${num(items.length)} latest items`);
      syncUrl();
      setHtml("items-list", filtered.length
        ? `<ul class="feed">${filtered.map((item) => {
            const url = safeUrl(item.source_url);
            const title = esc(item.title || item.text || "(untitled)");
            const linkHtml = url
              ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
              : title;
            const topics = (item.topics || []).map((t) => `<span class="tag issue">${esc(t)}</span>`).join("");
            const places = [
              ...(item.geography?.provinces || []),
              ...(item.geography?.districts || [])
            ].slice(0, 3).map((g) => `<span class="tag">${esc(g)}</span>`).join("");
            return `<li class="feed-item">
              <span class="feed-dot"></span>
              <div class="feed-body">
                ${linkHtml}
                <div class="feed-meta">
                  <span>${esc(item.source_name)} · ${esc(platformLabel(item.platform))}</span>
                  <span>${esc(fmtUtc(item.published_at || item.collected_at))}</span>
                  <span>${esc(item.language || "—")}</span>
                  ${sentBadge(item)}${webMentionTag(item)}
                  ${topics}${places}
                </div>
              </div>
            </li>`;
          }).join("")}</ul>`
        : '<div class="empty-state">No latest items match your current filters.</div>');
    };
    bindOnce($("#item-search"), "input", drawItems);
    bindOnce($("#item-platform"), "change", drawItems);
    bindOnce($("#item-lang"), "change", drawItems);
    bindOnce($("#item-sent"), "change", drawItems);
    bindOnce($("#item-from"), "change", drawItems);
    bindOnce($("#item-to"), "change", drawItems);
    bindOnce($("#items-clear"), "click", () => {
      ["item-search", "item-from", "item-to"].forEach((id) => {
        const el = document.getElementById(id); if (el) el.value = "";
      });
      ["item-platform", "item-lang", "item-sent"].forEach((id) => {
        const el = document.getElementById(id); if (el) el.value = "all";
      });
      drawItems();
    });
    drawItems();
  }

  /* What changed today: prefer data.what_changed; fall back to spike
     alerts, linking to matching latest items when available. */
  function renderWhatChanged(data) {
    let rows = Array.isArray(data.what_changed) ? data.what_changed : null;
    if (!rows || !rows.length) {
      rows = (data.alerts || []).slice(0, 5).map((a) => {
        const needle = String(a.subject || "").toLowerCase();
        const links = (data.latest_items || [])
          .filter((i) => needle && `${i.title || ""} ${i.text || ""}`.toLowerCase().includes(needle))
          .slice(0, 2)
          .map((i) => ({ title: i.title || i.source_name || "source", url: i.source_url }));
        return { ...a, links };
      });
    }
    setHtml("what-changed-list", rows.length ? `<div class="alert-list">${rows.map((r) => {
      const cur = Number(r.current_24h || 0), prior = Number(r.prior_24h || 0);
      const delta = cur - prior;
      const mult = prior > 0 ? `${(cur / prior).toFixed(1)}×` : "NEW";
      const links = (r.links || []).map((l) => {
        const u = safeUrl(l.url);
        return u ? `<a href="${esc(u)}" target="_blank" rel="noopener noreferrer">${esc(l.title || u)} ↗</a>` : "";
      }).filter(Boolean).join(" · ");
      return `<div class="alert-item what-changed-item">
        <div>
          <strong>${esc(r.subject)}</strong> ${r.kind ? `<span class="tag">${esc(r.kind)}</span>` : ""}
          <span class="muted tiny">${num(cur)} mentions/24h vs ${num(prior)} prior (${delta >= 0 ? "+" : ""}${num(delta)})</span>
          ${r.note ? `<br><span class="muted tiny">${esc(r.note)}</span>` : ""}
          ${links ? `<br><span class="tiny">${links}</span>` : ""}
        </div>
        <span class="alert-mult">${mult}</span>
      </div>`;
    }).join("")}</div>`
      : `<p class="muted small">${esc(t("no_what_changed"))}</p>`);
  }

  /* Stale banner + About freshness + local-2027 (all defensive). */
  function renderTrust(data) {
    const fresh = (data.freshness && typeof data.freshness === "object") ? data.freshness : null;
    const generatedAt = fresh?.generated_at || data.generated_at;
    const staleAfterH = Number(fresh?.stale_after_hours) > 0 ? Number(fresh.stale_after_hours) : 12;
    const errSources = (fresh?.sources || []).filter((src) =>
      ["error", "failed", "stale", "down"].includes(String(src.status || "").toLowerCase()));
    const genMs = Date.parse(generatedAt || "");
    const ageH = Number.isNaN(genMs) ? null : (Date.now() - genMs) / 3600000;
    const banner = document.getElementById("stale-banner");
    if (banner) {
      const problems = [];
      if (ageH == null) problems.push("the data timestamp is missing or unreadable");
      else if (ageH > staleAfterH) problems.push(`this data is ${Math.floor(ageH)} hours old (generated ${fmtUtc(generatedAt)})`);
      if (errSources.length) problems.push(`source error: ${errSources.map((src) => src.name || "unknown source").join(", ")}`);
      banner.hidden = !problems.length;
      if (problems.length) {
        banner.textContent = `⚠️ Stale data warning: ${problems.join("; ")}. Treat the numbers below as the last verified snapshot, not live.`;
      }
    }
    setHtml("about-last-verified", esc(fmtUtc(generatedAt)));
    if (fresh?.sources?.length) {
      setHtml("about-freshness", fresh.sources.map((src) =>
        `<div>${esc(src.name)}: <strong>${esc(src.status || "unknown")}</strong>`
        + (src.last_run_at ? ` · last run ${esc(fmtUtc(src.last_run_at))}` : "") + `</div>`).join(""));
    }
    const local = (data.local_2027 && typeof data.local_2027 === "object") ? data.local_2027 : null;
    if (local && (local.note || local.status || local.local_governments
        || local.total_local_governments || local.local_governments_total)) {
      const total = local.local_governments_total ?? local.total_local_governments
        ?? local.local_governments ?? 753;
      const wardNote = (local.wards && typeof local.wards === "object")
        ? (local.wards.note || local.wards.status) : local.ward_status;
      const provinces = Array.isArray(local.provinces) ? local.provinces : [];
      setHtml("local-2027-body",
        `<p class="muted small" style="margin:6px 0 8px">${esc(local.note || local.status || "")}</p>`
        + `<div class="mini-kpi-grid">`
        + `<div class="mini-kpi"><div class="label">Local governments</div><div class="val">${num(total)}</div></div>`
        + (typeof local.wards === "number" ? `<div class="mini-kpi"><div class="label">Wards</div><div class="val">${num(local.wards)}</div></div>` : "")
        + `<div class="mini-kpi"><div class="label">Ward views</div><div class="val" style="font-size:1rem;padding-top:6px">Pending data</div></div>`
        + `</div>`
        + (provinces.length ? `<div class="table-wrap"><table><thead><tr><th>Province</th><th class="num">Districts</th></tr></thead><tbody>`
            + provinces.map((pr) => `<tr><td><strong>${esc(pr.name)}</strong></td><td class="num">${num(pr.districts_count ?? pr.districts)}</td></tr>`).join("")
            + `</tbody></table></div>` : "")
        + (wardNote ? `<p class="muted tiny" style="margin:8px 0 0">${esc(wardNote)}</p>` : ""));
    }
    renderWhatChanged(data);
  }

  function renderSentimentEval(ev) {
    const box = document.getElementById("sentiment-eval");
    if (!box) return;
    if (!ev || typeof ev !== "object" || (ev.n == null && ev.accuracy == null)) {
      box.innerHTML = `<p class="muted tiny" style="margin:8px 0 0"><span class="exp-badge">${esc(t("experimental"))}</span>
        No hand-labeled validation results published yet — sentiment accuracy is unknown.</p>`;
      return;
    }
    const acc = ev.accuracy == null ? "—"
      : (Number(ev.accuracy) <= 1 ? pct(Number(ev.accuracy) * 100) : pct(ev.accuracy));
    const perClass = ev.per_class && typeof ev.per_class === "object"
      ? Object.entries(ev.per_class).map(([k, v]) =>
          `<span class="tag">${esc(k)}: ${typeof v === "object" ? esc(JSON.stringify(v)) : esc(v)}</span>`).join(" ")
      : "";
    box.innerHTML = `<p class="small" style="margin:10px 0 0"><span class="exp-badge">${esc(t("experimental"))}</span>
      Validation on hand-labeled sample: <strong>n=${num(ev.n)}</strong> · accuracy <strong>${acc}</strong>`
      + (ev.method ? ` · ${esc(ev.method)}` : "") + `</p>`
      + (perClass ? `<p style="margin:6px 0 0">${perClass}</p>` : "");
  }

  async function init() {
    setupChrome();
    try {
      const res = await fetch("./summary.json", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const data = await res.json();
      hydrate(data);
    } catch (err) {
      const notice = document.getElementById("load-notice");
      if (notice) {
        notice.hidden = false;
        notice.textContent = "Showing embedded snapshot (live summary.json could not be fetched in this viewing mode). Serve over HTTP/GitHub Pages for automatic live refresh.";
      }
      console.warn("NEI summary.json fetch failed:", err);
    }
  }

  if (document.readyState === "loading") {
    document.addEventListener("DOMContentLoaded", init);
  } else {
    init();
  }
})();
