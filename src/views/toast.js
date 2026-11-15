/* Small transient status messages (downloads, copy actions, etc.). */

import { el } from "../core/dom.js";

let timer = null;

export function showToast(message, timeout = 3200) {
  if (!el.toast || !message) return;
  el.toast.textContent = message;
  el.toast.classList.add("visible");
  clearTimeout(timer);
  timer = setTimeout(() => el.toast.classList.remove("visible"), timeout);
}
