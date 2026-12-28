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

  function renderPlatformDetail(p) {
    if (p.last_error) {
      return `<span style="color:#fda4af;font-weight:600">${esc(p.last_error)}</span>`;
    }
    const d = p.detail || {};
    if (d.feeds && typeof d.feeds === "object") {
      return Object.entries(d.feeds)
        .map(([k, v]) => `${esc(k)}: <span class="${v.status === "ok" ? "" : "muted"}">${esc(v.status)}</span> (${num(v.items)})`)
        .join("<br>");
    }
    if (p.id === "youtube") {
      const parts = [];
      if (d.comments_fetched != null) parts.push(`Comments fetched: ${num(d.comments_fetched)}`);
      if (d.peoples_voice_issue) parts.push(`PV query issue: ${esc(d.peoples_voice_issue)}`);
      if (d.quota_units_used_estimate != null) parts.push(`Est. quota: ${num(d.quota_units_used_estimate)}`);
      return parts.join("<br>") || (p.env_required?.length ? `Needs: ${esc(p.env_required.join(", "))}` : "");
    }
    if (p.id === "manual_intake") {
      return d.files?.length
        ? `${d.files.length} intake CSV file(s) imported.`
        : 'No intake CSVs imported yet. Export from <a href="2027.html#intake">2027 &amp; Intake</a>.';
    }
    if (p.missing_env && p.missing_env.length) {
      return `<span class="muted">Needs: ${esc(p.missing_env.join(", "))}</span>`;
    }
    return d.note ? `<span class="muted">${esc(d.note)}</span>` : "—";
  }

  function hydrate(data) {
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
    if (data.disclaimer) setHtml("disclaimer-box", `⚠️ ${esc(data.disclaimer)}`);

    // KPI Grid
    setHtml("kpi-grid", [
      {
        accent: "#22d3ee", label: "Total items collected", pill: "LIVE",
        val: num(dq.total_items), sub: `${pct(dq.dedupe_rate_pct)} dedupe rate`
      },
      {
        accent: "#34d399", label: "Platforms ok", pill: errPlatforms.length ? `${errPlatforms.length} ERR` : "ACTIVE",
        val: `${okPlatforms.length}/${platforms.length}`,
        sub: `${activeWithData} collecting data · ${ncPlatforms.length} awaiting credentials`
      },
      {
        accent: "#f59e0b", label: "People's voice items", pill: "PEOPLE",
        val: num(layers.people), sub: `Separate from ${num(layers.news)} news & ${num(layers.creator)} creator`
      },
      {
        accent: "#f43f5e", label: "People need-language", pill: "NEEDS",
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
      const sent = ["positive", "negative", "neutral"].includes(item.sentiment) ? item.sentiment : "neutral";
      return `<li class="feed-item">
        <span class="feed-dot"></span>
        <div class="feed-body">
          ${linkHtml}
          <div class="feed-meta">
            <span>${esc(item.platform)} · ${esc(item.source_name)}</span>
            <span>${esc(fmtUtc(item.published_at || item.collected_at))}</span>
            <span class="badge sent-${sent}">${sent}</span>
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

    const words = pv.sample_public_words || [];
    setHtml("pv-words", words.length
      ? `<div class="quotes-grid">${words.map((w) => {
          const url = safeUrl(w.source_url);
          const issues = (w.issues || []).map((i) => `<span class="tag issue">${esc(i)}</span>`).join("");
          return `<div class="quote-card">
            <p class="quote-text">“${esc(w.text)}”</p>
            <div class="feed-meta">
              <span class="tag">${esc(w.platform)}</span>
              ${issues}
              ${url ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">source ↗</a>` : ""}
            </div>
          </div>`;
        }).join("")}</div>`
      : '<p class="muted small">No sample public words available yet.</p>');

    // 1. Platform Status + Filters
    if (errPlatforms.length) {
      setHtml("platform-errors", `<div class="callout warn">
        <strong>Active collector warning:</strong> ${errPlatforms.map((p) => `${esc(p.name)} (${esc(p.last_error || "error")})`).join(" · ")}.
        Historical items remain preserved; collection retries on schedule.
      </div>`);
    } else {
      setHtml("platform-errors", "");
    }

    const platformChips = [
      { key: "all", label: `All (${platforms.length})` },
      { key: "ok", label: `OK / Live (${okPlatforms.length})` },
      { key: "error", label: `Error (${errPlatforms.length})` },
      { key: "not_configured", label: `Not configured (${ncPlatforms.length})` }
    ];
    let activePlatformFilter = "all";
    const drawPlatforms = () => {
      const list = activePlatformFilter === "all"
        ? platforms
        : platforms.filter((p) => activePlatformFilter === "not_configured"
          ? (p.status === "not_configured" || p.status === "never_run")
          : p.status === activePlatformFilter);
      setHtml("platforms-tbody", list.map((p) => `<tr>
        <td><strong>${esc(p.name)}</strong><br><span class="muted tiny">${esc(p.method)}</span></td>
        <td class="small">${esc(p.availability)}<br><span class="muted tiny">${esc(p.free_access)}</span></td>
        <td><span class="badge st-${esc(p.status)}">${esc(p.status)}</span></td>
        <td class="small">${esc(p.interval_hours)}h</td>
        <td class="num"><strong>${num(p.total_items)}</strong></td>
        <td class="small">${esc(fmtUtc(p.last_run_at))}<br><span class="muted tiny">next: ${esc(fmtUtc(p.next_due))}</span></td>
        <td class="small">${renderPlatformDetail(p)}</td>
      </tr>`).join(""));
    };
    setHtml("platform-chips", platformChips.map((c) =>
      `<button type="button" class="chip${c.key === "all" ? " active" : ""}" data-filter="${c.key}">${esc(c.label)}</button>`
    ).join(""));
    document.querySelectorAll("#platform-chips .chip").forEach((btn) => {
      btn.addEventListener("click", () => {
        activePlatformFilter = btn.dataset.filter;
        document.querySelectorAll("#platform-chips .chip").forEach((b) => b.classList.toggle("active", b === btn));
        drawPlatforms();
      });
    });
    drawPlatforms();

    // 2. Party & Candidate Mentions
    setHtml("party-bars", renderBars(data.party_mentions, { color: PARTY_COLORS, ranked: true, showPct: true }));
    setHtml("candidate-bars", renderBars(data.candidate_mentions, { color: "#38bdf8", ranked: true }));

    // 3. Sentiment
    setHtml("sentiment-cards",
      renderSentimentBlock("All collected content", data.sentiment)
      + renderSentimentBlock("Nepali (Devanagari) only", data.sentiment_nepali)
      + renderSentimentBlock("Romanized Nepali only", data.sentiment_nepali_romanized)
    );

    // 4. Trending Issues + Spike Alerts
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

    // 5. Geography (Interactive Tabs)
    const geo = data.geography || {};
    setHtml("geo-summary", `Explicit place-name mentions only; location is never inferred from author identity. Geo-matched <strong>${num(geo.geo_matched_items)}</strong> of <strong>${num(geo.total_items)}</strong> items (<strong>${pct(geo.geo_match_rate_pct)}</strong>).`);
    let geoTab = "provinces";
    const drawGeo = () => {
      const rows = geoTab === "provinces" ? geo.provinces : geo.districts;
      setHtml("geo-bars", renderBars(rows, { color: geoTab === "provinces" ? "#34d399" : "#22d3ee" }));
    };
    document.querySelectorAll("#geo-tabs .tab-btn").forEach((btn) => {
      btn.addEventListener("click", () => {
        geoTab = btn.dataset.tab;
        document.querySelectorAll("#geo-tabs .tab-btn").forEach((b) => b.classList.toggle("active", b === btn));
        drawGeo();
      });
    });
    drawGeo();

    // 6. Period Comparisons + Interactive Daily Chart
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

    // 7. Data Quality + Searchable Active Sources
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
            <td><span class="tag">${esc(s.platform)}</span></td>
            <td class="num"><strong>${num(s.c)}</strong></td>
          </tr>`).join("")
        : '<tr><td colspan="3" class="muted">No sources match that filter.</td></tr>');
      const toggleBtn = $("#sources-toggle");
      if (toggleBtn) {
        toggleBtn.style.display = (!q && pf === "all" && filtered.length > 15) ? "inline-flex" : "none";
        toggleBtn.textContent = showAllSources ? "Show top 15" : `Show all ${filtered.length} sources`;
      }
    };
    $("#source-search")?.addEventListener("input", drawSources);
    $("#source-platform")?.addEventListener("change", drawSources);
    $("#sources-toggle")?.addEventListener("click", () => {
      showAllSources = !showAllSources;
      drawSources();
    });
    drawSources();

    // 8. Latest Collected Items (Searchable & Filterable)
    const items = data.latest_items || [];
    const itemPlatforms = [...new Set(items.map((i) => i.platform))].sort();
    const itemPlatSel = $("#item-platform");
    if (itemPlatSel) {
      itemPlatSel.innerHTML = '<option value="all">All platforms</option>'
        + itemPlatforms.map((p) => `<option value="${esc(p)}">${esc(p)}</option>`).join("");
    }
    const drawItems = () => {
      const q = ($("#item-search")?.value || "").trim().toLowerCase();
      const pf = $("#item-platform")?.value || "all";
      const lf = $("#item-lang")?.value || "all";
      const sf = $("#item-sent")?.value || "all";
      const filtered = items.filter((i) => {
        if (pf !== "all" && i.platform !== pf) return false;
        if (lf !== "all" && i.language !== lf) return false;
        if (sf !== "all" && i.sentiment !== sf) return false;
        if (q) {
          const hay = `${i.title || ""} ${i.text || ""} ${i.source_name || ""}`.toLowerCase();
          if (!hay.includes(q)) return false;
        }
        return true;
      });
      setHtml("items-count", `Showing ${num(filtered.length)} of ${num(items.length)} latest items`);
      setHtml("items-list", filtered.length
        ? `<ul class="feed">${filtered.map((item) => {
            const url = safeUrl(item.source_url);
            const title = esc(item.title || item.text || "(untitled)");
            const linkHtml = url
              ? `<a href="${esc(url)}" target="_blank" rel="noopener noreferrer">${title}</a>`
              : title;
            const sent = ["positive", "negative", "neutral"].includes(item.sentiment) ? item.sentiment : "neutral";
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
                  <span>${esc(item.source_name)} · ${esc(item.platform)}</span>
                  <span>${esc(fmtUtc(item.published_at || item.collected_at))}</span>
                  <span>${esc(item.language || "—")}</span>
                  <span class="badge sent-${sent}">${sent}</span>
                  ${topics}${places}
                </div>
              </div>
            </li>`;
          }).join("")}</ul>`
        : '<div class="empty-state">No latest items match your current filters.</div>');
    };
    $("#item-search")?.addEventListener("input", drawItems);
    $("#item-platform")?.addEventListener("change", drawItems);
    $("#item-lang")?.addEventListener("change", drawItems);
    $("#item-sent")?.addEventListener("change", drawItems);
    drawItems();
  }

  async function init() {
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
