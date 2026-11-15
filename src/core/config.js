/* App-wide constants. */

export const S_KEY = "singularity-settings";
export const P_KEY = "singularity-player";

/* Selectable music API backends. Trailing slashes are normalised when used. */
export const API_OPTIONS = [
  {
    value: "https://saavn-api.twinx.workers.dev/api/",
    label: "TwinX Saavn API",
  },
  {
    value: "https://teenapi.dino.icu/api",
    label: "TeenAPI",
  },
];

export const DEFAULT_API_BASE = API_OPTIONS[0].value.replace(/\/+$/, "");
export const FALLBACK_ART = "./logo.svg";

/* Apple Music chart for India. The marketing RSS host sends no CORS headers,
   so the feed is read through a public CORS bridge. The legacy (CORS-enabled)
   iTunes top-songs feed is kept as a last-resort fallback. */
export const APPLE_CHART_URL = (limit) =>
  `https://rss.marketingtools.apple.com/api/v2/in/music/most-played/${limit}/songs.json`;
export const APPLE_CHART_PROXY = (url) => `https://r.jina.ai/${url}`;
export const ITUNES_CHART_URL = (limit) =>
  `https://itunes.apple.com/in/rss/topsongs/limit=${limit}/json`;
export const TRENDING_LIMITS = [5, 10, 25];
export const DEFAULT_TRENDING_LIMIT = 5;
