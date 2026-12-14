#!/usr/bin/env node
/**
 * Generates dual-theme (Light Pure Clean White + Dark Space Graphite) SVG language cards
 * across ALL owned GitHub repositories (Public + Private when GH_STATS_TOKEN is provided).
 *
 * Security: Never outputs private repository names or URLs; only aggregated language stats.
 */

import fs from "node:fs";
import path from "node:path";

const USERNAME = process.env.GH_USERNAME || "rdhgstwn";
const TOKEN = process.env.GH_STATS_TOKEN || process.env.GITHUB_TOKEN || "";
const OUT_DIR = path.resolve(process.cwd(), "assets");

// Exclude profile config repo & non-code build files
const EXCLUDED_REPOS = new Set([USERNAME.toLowerCase()]);
const EXCLUDED_LANGS = new Set(["Makefile", "Dockerfile", "Batchfile"]);

const LANG_COLORS = {
  TypeScript: "#3178C6",
  JavaScript: "#D4B106",
  Python: "#3572A5",
  PHP: "#6E73B5",
  "Jupyter Notebook": "#DA5B0B",
  Vue: "#41B883",
  CSS: "#563D7C",
  SCSS: "#C6538C",
  HTML: "#E34C26",
  Dart: "#00B4AB",
  Shell: "#589632",
  PowerShell: "#012456",
  Blade: "#F7523F",
  SQL: "#336791",
  PLpgSQL: "#336791",
  Go: "#00ADD8",
  Rust: "#DEA584",
  Java: "#B07219",
  Kotlin: "#A97BFF",
  Swift: "#F05138",
  "C++": "#F34B7D",
  C: "#555555",
  "C#": "#178600",
  Ruby: "#701516",
  R: "#198CE7",
  Svelte: "#FF3E00",
  Astro: "#FF5A03",
  MDX: "#FCB32C",
  Nix: "#7E7EFF",
  CMake: "#DA3434",
  Default: "#78716C",
};

function headers() {
  const h = {
    Accept: "application/vnd.github+json",
    "User-Agent": "rdhgstwn-profile-stats",
    "X-GitHub-Api-Version": "2022-11-28",
  };
  if (TOKEN) h.Authorization = `Bearer ${TOKEN}`;
  return h;
}

async function fetchJson(url) {
  const res = await fetch(url, { headers: headers() });
  if (!res.ok) {
    throw new Error(`GitHub API ${res.status} on ${url}`);
  }
  return res.json();
}

async function fetchAllRepos() {
  const repos = [];
  let page = 1;
  let includesPrivate = false;

  // Try authenticated /user/repos first (returns Public + Private owned repos when PAT has access)
  if (TOKEN) {
    try {
      while (true) {
        const url = `https://api.github.com/user/repos?affiliation=owner&visibility=all&per_page=100&page=${page}`;
        const batch = await fetchJson(url);
        if (!Array.isArray(batch) || batch.length === 0) break;
        repos.push(...batch);
        if (batch.some((r) => r.private)) includesPrivate = true;
        if (batch.length < 100) break;
        page += 1;
      }
      const hasEligible = repos.some(
        (r) => !r.fork && !r.archived && !EXCLUDED_REPOS.has(r.name.toLowerCase())
      );
      if (hasEligible) {
        return { repos, includesPrivate };
      }
      repos.length = 0;
    } catch (err) {
      console.warn("Falling back to public repos endpoint:", err.message);
      repos.length = 0;
    }
  }

  page = 1;
  while (true) {
    const url = `https://api.github.com/users/${USERNAME}/repos?type=owner&per_page=100&page=${page}`;
    const batch = await fetchJson(url);
    if (!Array.isArray(batch) || batch.length === 0) break;
    repos.push(...batch);
    if (batch.length < 100) break;
    page += 1;
  }
  return { repos, includesPrivate: false };
}

function escapeXml(str) {
  return String(str)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function renderCard({ items, theme }) {
  const isDark = theme === "dark";
  const bg = isDark ? "#0A0A0C" : "#FFFFFF";
  const surface = isDark ? "#161618" : "#F5F5F7";
  const border = isDark ? "#26262A" : "#E5E5EA";
  const ink = isDark ? "#F5F5F7" : "#1D1D1F";
  const muted = isDark ? "#A1A1A6" : "#515154";

  const width = 780;
  const padX = 28;
  const barW = width - padX * 2;
  const barH = 10;
  const barY = 76;

  const displayItems = items;
  const rows = Math.ceil(displayItems.length / 2);
  const rowH = 30;
  const gridStartY = 108;
  const height = gridStartY + rows * rowH + 18;

  // Stacked proportional bar segments (guaranteed to fit exact barW)
  const rawWidths = displayItems.map((item) => Math.max(3, Math.round((item.pct / 100) * barW)));
  const totalRaw = rawWidths.reduce((a, b) => a + b, 0);
  if (rawWidths.length > 0 && totalRaw !== barW) {
    rawWidths[0] = Math.max(3, rawWidths[0] + (barW - totalRaw));
  }
  let cursorX = padX;
  const barSegments = displayItems
    .map((item, idx) => {
      const segW = idx === displayItems.length - 1 ? Math.max(0, padX + barW - cursorX) : rawWidths[idx];
      const x = cursorX;
      cursorX += segW;
      return `<rect x="${x}" y="${barY}" width="${segW}" height="${barH}" fill="${item.color}" />`;
    })
    .join("\n      ");

  // 2-column legend with percentage + repo count
  const colGap = 32;
  const colW = (barW - colGap) / 2;
  const legendNodes = displayItems
    .map((item, idx) => {
      const col = idx % 2;
      const row = Math.floor(idx / 2);
      const x = padX + col * (colW + colGap);
      const y = gridStartY + row * rowH;
      const pctText = `${item.pct.toFixed(1)}%`;
      const repoLabel = item.repos === 1 ? "1 repo" : `${item.repos} repos`;
      return `
    <g transform="translate(${x}, ${y})">
      <circle cx="5" cy="9" r="4.5" fill="${item.color}" />
      <text x="18" y="13" fill="${ink}" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="13" font-weight="600">${escapeXml(item.name)}</text>
      <text x="${colW}" y="13" text-anchor="end" fill="${muted}" font-family="ui-monospace, SFMono-Regular, Menlo, monospace" font-size="11.5">${pctText} · ${repoLabel}</text>
    </g>`;
    })
    .join("");

  return `<svg xmlns="http://www.w3.org/2000/svg" width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" fill="none" role="img" aria-label="Top Languages by Repository">
  <defs>
    <clipPath id="bar-clip">
      <rect x="${padX}" y="${barY}" width="${barW}" height="${barH}" rx="5" />
    </clipPath>
  </defs>

  <rect x="0.75" y="0.75" width="${width - 1.5}" height="${height - 1.5}" rx="16" fill="${bg}" stroke="${border}" stroke-width="1.5" />

  <!-- Header -->
  <text x="${padX}" y="38" fill="${ink}" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="16" font-weight="700" letter-spacing="-0.02em">Top Languages by Repository</text>
  <text x="${padX}" y="58" fill="${muted}" font-family="ui-sans-serif, -apple-system, BlinkMacSystemFont, 'Segoe UI', sans-serif" font-size="12">Equal-weighted share and repository count across owned repositories</text>

  <!-- Stacked Language Bar -->
  <rect x="${padX}" y="${barY}" width="${barW}" height="${barH}" rx="5" fill="${surface}" />
  <g clip-path="url(#bar-clip)">
      ${barSegments}
  </g>

  <!-- 2-Column Breakdown (All Languages) -->
  ${legendNodes}
</svg>
`;
}

async function main() {
  const { repos, includesPrivate } = await fetchAllRepos();

  const eligible = repos.filter(
    (r) => !r.fork && !r.archived && !EXCLUDED_REPOS.has(r.name.toLowerCase())
  );

  let countedPrivate = 0;
  const scoreByLang = new Map();
  const repoSetsByLang = new Map();
  let countedRepos = 0;

  for (const repo of eligible) {
    let langMap = {};
    try {
      langMap = await fetchJson(repo.languages_url);
    } catch {
      if (repo.language) langMap = { [repo.language]: 1 };
    }

    const entries = Object.entries(langMap).filter(
      ([lang, bytes]) => !EXCLUDED_LANGS.has(lang) && bytes > 0
    );
    const repoTotalBytes = entries.reduce((sum, [, bytes]) => sum + bytes, 0);
    if (repoTotalBytes === 0) continue;

    countedRepos += 1;
    if (repo.private) countedPrivate += 1;

    // Each repository contributes an equal total weight of 1.0, distributed by its internal language share.
    for (const [lang, bytes] of entries) {
      const share = bytes / repoTotalBytes;
      scoreByLang.set(lang, (scoreByLang.get(lang) || 0) + share);
      if (share >= 0.005) {
        if (!repoSetsByLang.has(lang)) repoSetsByLang.set(lang, new Set());
        repoSetsByLang.get(lang).add(repo.id);
      }
    }
  }

  const totalScore = [...scoreByLang.values()].reduce((a, b) => a + b, 0) || 1;

  const sorted = [...scoreByLang.entries()]
    .map(([name, score]) => ({
      name,
      score,
      pct: (score / totalScore) * 100,
      repos: (repoSetsByLang.get(name) || new Set()).size || 1,
      color: LANG_COLORS[name] || LANG_COLORS.Default,
    }))
    .filter((item) => item.pct >= 0.05)
    .sort((a, b) => b.score - a.score);

  const sumPct = sorted.reduce((s, i) => s + i.pct, 0) || 100;
  const normalized = sorted.map((item) => ({
    ...item,
    pct: (item.pct / sumPct) * 100,
  }));

  fs.mkdirSync(OUT_DIR, { recursive: true });
  fs.writeFileSync(
    path.join(OUT_DIR, "languages-light.svg"),
    renderCard({ items: normalized, theme: "light" })
  );
  fs.writeFileSync(
    path.join(OUT_DIR, "languages-dark.svg"),
    renderCard({ items: normalized, theme: "dark" })
  );

  console.log(
    `Generated language cards for ${countedRepos}/${eligible.length} repos (${normalized.length} languages, includesPrivate=${includesPrivate}, privateCount=${countedPrivate}).`
  );
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
