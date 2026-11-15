/* Homepage shelf: the Apple Music chart for India, resolved to Saavn songs. */

import {
  APPLE_CHART_PROXY,
  APPLE_CHART_URL,
  DEFAULT_TRENDING_LIMIT,
  ITUNES_CHART_URL,
  TRENDING_LIMITS,
} from "../core/config.js";
import { el } from "../core/dom.js";
import { state } from "../core/state.js";
import { saveSettings, storedSettings } from "../core/storage.js";
import { api } from "../utils/api.js";
import { escapeHtml, getName } from "../utils/format.js";
import { renderCard } from "./cards.js";

const CACHE_TTL = 30 * 60 * 1000;
const SEARCH_CONCURRENCY = 5;
const chartCache = new Map();
let loadToken = 0;

export function cancelTrending() {
  loadToken += 1;
}

export function trendingLimit() {
  const saved = Number(storedSettings["trending-limit"]);
  return TRENDING_LIMITS.includes(saved) ? saved : DEFAULT_TRENDING_LIMIT;
}

export function setTrendingLimit(limit) {
  const value = TRENDING_LIMITS.includes(Number(limit))
    ? Number(limit)
    : DEFAULT_TRENDING_LIMIT;
  saveSettings({ "trending-limit": value });
  return value;
}

export async function renderTrending(limit = trendingLimit()) {
  const value = setTrendingLimit(limit);
  const token = ++loadToken;

  el.results.classList.remove("hidden");
  el.detail.classList.add("hidden");

  /* Keep the header (and saved cards) on screen while a new list loads. */
  const cached = readCachedSongs(value);
  const hasCache = Boolean(cached?.songs?.length);
  if (hasCache) paint(cached.songs, value);
  else showTrendingStatus(value);

  try {
    if (hasCache && Date.now() - cached.at < CACHE_TTL) return;

    const entries = await chartEntries(value);
    if (token !== loadToken) return;

    const songs = await resolveSongs(entries, token);
    if (token !== loadToken) return;
    if (!songs.length) throw new Error("No matching songs were found.");

    writeCachedSongs(value, songs);
    paint(songs, value);
  } catch (err) {
    if (token !== loadToken) return;
    /* A stale shelf is better than an error screen. */
    if (hasCache) return;
    el.results.innerHTML =
      headMarkup(value) +
      `
      <div class="status">
        <strong>Could not load trending songs</strong>
        ${escapeHtml(err.message || "Please try again.")}
        <div><button class="pill-button" type="button" data-trending-retry>Try again</button></div>
      </div>
    `;
  }
}

function headMarkup(limit) {
  return `<div class="trending-head">
      <div>
        <h2 class="trending-title">Trending songs</h2>
      </div>
      <div class="trending-filters">
        ${TRENDING_LIMITS.map(
          (n) =>
            `<button class="pill-button${n === limit ? " active" : ""}" type="button" data-trending-limit="${n}">Top ${n}</button>`,
        ).join("")}
      </div>
    </div>`;
}

function showTrendingStatus(limit) {
  state.allSongs = [];
  el.results.innerHTML =
    headMarkup(limit) +
    '<div class="status"><strong>Loading trending songs</strong>Fetching the Apple Music chart for India.</div>';
}

function paint(songs, limit) {
  state.allSongs = songs;
  el.results.innerHTML =
    headMarkup(limit) + songs.map((song, i) => renderCard("songs", song, i)).join("");
}

async function chartEntries(limit) {
  if (chartCache.has(limit)) return chartCache.get(limit);

  const appleUrl = APPLE_CHART_URL(limit);
  const sources = [
    { url: APPLE_CHART_PROXY(appleUrl), parse: parseAppleChart },
    { url: ITUNES_CHART_URL(limit), parse: parseItunesChart },
  ];

  for (const source of sources) {
    try {
      const response = await fetch(source.url, { mode: "cors" });
      if (!response.ok) continue;
      const entries = source.parse(await response.text());
      if (entries.length) {
        const trimmed = entries.slice(0, limit);
        chartCache.set(limit, trimmed);
        return trimmed;
      }
    } catch {
      /* Try the next source (network failure or an unreadable response). */
    }
  }

  throw new Error("The chart is unavailable right now.");
}

/* The bridge wraps the JSON in a short text preamble. */
function parseAppleChart(text) {
  const raw = String(text);
  const marker = raw.indexOf("Markdown Content:");
  const body =
    marker >= 0 ? raw.slice(marker + "Markdown Content:".length) : raw;
  const start = body.indexOf("{");
  if (start < 0) return [];
  const json = JSON.parse(body.slice(start));
  return (json?.feed?.results || [])
    .map((item) => ({ name: item?.name, artist: item?.artistName }))
    .filter((item) => item.name);
}

function parseItunesChart(text) {
  const json = JSON.parse(String(text));
  const entry = json?.feed?.entry;
  const list = Array.isArray(entry) ? entry : entry ? [entry] : [];
  return list
    .map((item) => ({
      name: item?.["im:name"]?.label,
      artist: item?.["im:artist"]?.label,
    }))
    .filter((item) => item.name);
}

async function resolveSongs(entries, token) {
  const found = [];

  await mapLimit(entries, SEARCH_CONCURRENCY, async (entry, order) => {
    if (token !== loadToken) return;
    try {
      const song = await findSong(entry);
      if (song && token === loadToken) found.push({ order, song });
    } catch {
      /* Skip tracks the Saavn search can't resolve. */
    }
  });

  const seen = new Set();
  return found
    .sort((a, b) => a.order - b.order)
    .map((item) => item.song)
    .filter((song) => {
      if (!song?.id || seen.has(song.id)) return false;
      seen.add(song.id);
      return true;
    });
}

async function findSong({ name, artist }) {
  const query = [name, artist].filter(Boolean).join(" ");
  const data = await api(
    `/search/songs?query=${encodeURIComponent(query)}&limit=5`,
  );
  const results = Array.isArray(data?.results) ? data.results : [];
  if (!results.length) return null;

  const wanted = normalize(name);
  return (
    results.find((song) => normalize(getName(song)) === wanted) ||
    results.find((song) => {
      const title = normalize(getName(song));
      return title.includes(wanted) || wanted.includes(title);
    }) ||
    results[0]
  );
}

function mapLimit(items, concurrency, worker) {
  let next = 0;
  const run = async () => {
    while (next < items.length) {
      const index = next++;
      await worker(items[index], index);
    }
  };
  return Promise.all(
    Array.from({ length: Math.min(concurrency, items.length) }, run),
  );
}

function normalize(value) {
  return String(value || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, " ")
    .trim();
}

function cacheKey(limit) {
  return `singularity-trending-v2:${limit}`;
}

function readCachedSongs(limit) {
  try {
    const raw = localStorage.getItem(cacheKey(limit));
    if (!raw) return null;
    const cached = JSON.parse(raw);
    if (!Array.isArray(cached?.songs) || !cached.songs.length) return null;
    return { songs: cached.songs, at: Number(cached.at) || 0 };
  } catch {
    return null;
  }
}

function writeCachedSongs(limit, songs) {
  try {
    localStorage.setItem(
      cacheKey(limit),
      JSON.stringify({ at: Date.now(), songs }),
    );
  } catch {}
}
