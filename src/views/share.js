/* Track sharing: deep links, the share dialog, QR codes and downloads. */

import { FALLBACK_ART } from "../core/config.js";
import { el } from "../core/dom.js";
import { getLocalObjectUrl } from "../core/local.js";
import { state } from "../core/state.js";
import { api } from "../utils/api.js";
import {
  audioUrl,
  escapeHtml,
  fmtDur,
  getName,
  getSubtitle,
  imageUrl,
  setImg,
} from "../utils/format.js";
import { showToast } from "./toast.js";

let activeSong = null;
let sharedLoadToken = 0;
let qrToken = 0;
let qrLibrary = null;
let bound = false;

export function shareUrl(id) {
  return `${location.origin}/share/${encodeURIComponent(String(id))}/`;
}

export function bindShare() {
  if (bound) return;
  bound = true;

  el.shareView?.addEventListener("click", (e) => {
    if (e.target.closest("[data-close-share]")) {
      e.preventDefault();
      closeShare();
    }
  });

  el.shareCopy?.addEventListener("click", copyShareLink);
  el.shareNative?.addEventListener("click", nativeShare);
  el.shareDownload?.addEventListener("click", () => {
    if (activeSong) downloadSong(activeSong, el.shareDownload);
  });

  el.shareLink?.addEventListener("focus", () => el.shareLink.select());
}

export function isShareOpen() {
  return !!el.shareView?.classList.contains("active");
}

export async function openShare(song) {
  if (!song?.id || song.isLocal) {
    showToast("This track can't be shared.");
    return;
  }

  activeSong = song;
  const link = shareUrl(song.id);

  el.shareTitle.textContent = getName(song);
  el.shareArtist.textContent = getSubtitle(song, "Artist");
  setImg(el.shareArt, imageUrl(song, 3) || FALLBACK_ART);
  el.shareLink.value = link;
  el.shareStatus.textContent = "";
  el.shareNative?.classList.toggle("hidden", !("share" in navigator));

  el.shareView.classList.add("active");
  el.shareView.setAttribute("aria-hidden", "false");
  document.body.classList.add("share-open");
  el.shareClose?.focus();

  renderQr(link);
}

export function closeShare() {
  if (!isShareOpen()) return;
  el.shareView.classList.remove("active");
  el.shareView.setAttribute("aria-hidden", "true");
  document.body.classList.remove("share-open");
  activeSong = null;
}

/* Cancel a pending shared-track lookup when the route changes. */
export function cancelSharedLoad() {
  sharedLoadToken += 1;
}

export async function openSharedTrack(id) {
  if (!id) return;
  const token = ++sharedLoadToken;

  el.mainView.classList.add("active");
  el.input.value = "";
  state.query = "";
  el.results.innerHTML = "";
  el.detail.classList.remove("hidden");
  el.detail.innerHTML =
    '<div class="status"><strong>Loading shared track...</strong></div>';

  try {
    const data = await api(`/songs?ids=${encodeURIComponent(id)}`);
    if (token !== sharedLoadToken) return;
    const list = Array.isArray(data) ? data : [data];
    const song = list.find((item) => item?.id === id) || list[0];
    if (!song?.id) throw new Error("This track could not be found.");
    renderSharedTrack(song);
  } catch (err) {
    if (token !== sharedLoadToken) return;
    el.detail.innerHTML = `<div class="status"><strong>Could not load shared track</strong>${escapeHtml(err.message)}</div>`;
  }
}

function renderSharedTrack(song) {
  state.allSongs = [song];
  const title = getName(song);
  const artist = getSubtitle(song, "Artist");
  const image = imageUrl(song, 3) || FALLBACK_ART;
  const duration = fmtDur(song.duration);
  const meta = [artist, duration].filter(Boolean).join(" / ");

  el.results.innerHTML = "";
  el.detail.classList.remove("hidden");
  el.detail.innerHTML = `
    <div class="detail-head shared-track">
      <img src="${escapeHtml(image)}" alt="${escapeHtml(title)}">
      <div>
        <p class="hero-eyebrow">Shared track</p>
        <h2>${escapeHtml(title)}</h2>
        <p class="meta-line">${escapeHtml(meta)}</p>
        <p class="shared-note">Someone shared this song with you on Flow Saavan.</p>
        <div class="detail-actions">
          <button class="play-button" type="button" data-play="0"><i class="bi bi-play-fill"></i> Play</button>
          <button class="pill-button" type="button" data-download="0"><i class="bi bi-download"></i> Download</button>
          <button class="pill-button" type="button" data-share="0"><i class="bi bi-share"></i> Share</button>
        </div>
      </div>
    </div>
  `;
}

async function copyShareLink() {
  const link = el.shareLink?.value;
  if (!link) return;
  const copied = await copyText(link);
  setStatus(copied ? "Link copied to clipboard." : "Copy the selected link manually.");
}

async function nativeShare() {
  if (!activeSong || !("share" in navigator)) return;
  try {
    await navigator.share({
      title: getName(activeSong),
      text: `${getName(activeSong)} — ${getSubtitle(activeSong, "Artist")}`,
      url: shareUrl(activeSong.id),
    });
    setStatus("Shared.");
  } catch (err) {
    if (err?.name !== "AbortError") {
      setStatus("Could not open the share sheet.");
    }
  }
}

async function copyText(text) {
  if (navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {}
  }
  try {
    const input = el.shareLink;
    input.focus();
    input.select();
    return document.execCommand("copy");
  } catch {
    return false;
  }
}

function setStatus(message) {
  if (el.shareStatus) el.shareStatus.textContent = message;
}

async function renderQr(link) {
  const token = ++qrToken;
  if (!el.shareQr) return;

  el.shareQr.classList.remove("hidden");
  el.shareQrFallback?.classList.add("hidden");

  try {
    qrLibrary ||= import("https://cdn.jsdelivr.net/npm/qrcode@1.5.4/+esm");
    const { default: QRCode } = await qrLibrary;
    if (token !== qrToken) return;
    await QRCode.toCanvas(el.shareQr, link, {
      width: 320,
      margin: 2,
      errorCorrectionLevel: "M",
      color: { dark: "#1c1c1c", light: "#ffffff" },
    });
    /* The library sets inline dimensions; let CSS scale the sharp canvas. */
    el.shareQr.style.width = "";
    el.shareQr.style.height = "";
  } catch {
    if (token !== qrToken) return;
    /* Fall back to an image service if the QR library can't load. */
    el.shareQr.classList.add("hidden");
    if (el.shareQrFallback) {
      el.shareQrFallback.src = `https://api.qrserver.com/v1/create-qr-code/?size=320x320&margin=8&data=${encodeURIComponent(link)}`;
      el.shareQrFallback.classList.remove("hidden");
    }
  }
}

export async function downloadSong(song, trigger) {
  if (!song) return;

  let src = audioUrl(song);
  if (song.isLocal && song.localId) {
    src = await getLocalObjectUrl(song.localId);
  }
  if (!src) {
    showToast("No downloadable audio for this track.");
    return;
  }

  const restore = setBusy(trigger);
  showToast(`Downloading ${getName(song)}...`, 8000);

  try {
    const response = await fetch(src, { mode: "cors" });
    if (!response.ok) throw new Error(`Request failed with ${response.status}`);
    const blob = await response.blob();
    const objectUrl = URL.createObjectURL(blob);
    const fileName = downloadFileName(song, blob.type, src);

    const anchor = document.createElement("a");
    anchor.href = objectUrl;
    anchor.download = fileName;
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();
    setTimeout(() => URL.revokeObjectURL(objectUrl), 10000);

    showToast(`Downloaded ${fileName}.`);
    if (isShareOpen()) setStatus("Download started.");
  } catch {
    /* If the CDN blocks the fetch, let the browser open the audio instead. */
    const anchor = document.createElement("a");
    anchor.href = src;
    anchor.download = downloadFileName(song, "", src);
    anchor.target = "_blank";
    anchor.rel = "noopener";
    document.body.appendChild(anchor);
    anchor.click();
    anchor.remove();

    showToast("Opened the audio in a new tab. Save it from there.");
    if (isShareOpen()) setStatus("Opened the audio in a new tab.");
  } finally {
    restore();
  }
}

function setBusy(trigger) {
  if (!trigger) return () => {};
  const original = trigger.innerHTML;
  const wasDisabled = trigger.disabled;
  trigger.disabled = true;
  trigger.classList.add("is-busy");
  trigger.innerHTML = '<i class="bi bi-arrow-repeat"></i>';
  return () => {
    trigger.disabled = wasDisabled;
    trigger.classList.remove("is-busy");
    trigger.innerHTML = original;
  };
}

function downloadFileName(song, mime = "", src = "") {
  const base =
    getName(song)
      .replace(/[\\/:*?"<>|\u0000-\u001f]/g, "")
      .replace(/\s+/g, " ")
      .trim()
      .slice(0, 120) || "track";

  const byMime = {
    "audio/mp4": "m4a",
    "audio/mpeg": "mp3",
    "audio/aac": "aac",
    "audio/ogg": "ogg",
    "audio/opus": "opus",
    "audio/wav": "wav",
    "audio/x-wav": "wav",
    "audio/flac": "flac",
  };
  let ext = byMime[(mime || "").split(";")[0].trim()];

  if (!ext) {
    try {
      const path = new URL(src, location.href).pathname.toLowerCase();
      const match = path.match(/\.(mp3|m4a|aac|ogg|oga|opus|wav|flac|mp4)$/);
      if (match) ext = match[1] === "mp4" ? "m4a" : match[1];
    } catch {}
  }

  return `${base}.${ext || "m4a"}`;
}
