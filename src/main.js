/* Application entry point: import the pieces, then start the app. */

import { savedPlayer, storedSettings } from "./core/storage.js";
import { applyTheme } from "./core/themes.js";
import { initLocalLibrary } from "./core/local.js";
import { bindEvents } from "./events.js";
import { restorePlayer } from "./player/restore.js";
import { renderQueue, updateTimeUI, updateVolumeUI } from "./player/ui.js";
import { bindSettings } from "./views/settings.js";
import { renderLocalView } from "./views/local.js";
import { initNotice } from "./views/notice.js";
import { bindShare } from "./views/share.js";

/* Turn server-rewritten share URLs such as /share/<id>/ into hash routes. */
const sharePath = location.pathname.match(/^(.*)\/share\/([^/]+)\/?$/);
if (sharePath) {
  try {
    const base = sharePath[1] || "";
    const id = decodeURIComponent(sharePath[2]);
    history.replaceState(
      null,
      "",
      `${base}/#/share/${encodeURIComponent(id)}`,
    );
  } catch {}
}

applyTheme(storedSettings["theme-mode"]);
bindShare();
bindSettings();
bindEvents();
renderQueue();
updateTimeUI();
updateVolumeUI();

if (savedPlayer.player) {
  setTimeout(() => restorePlayer(savedPlayer.player), 500);
}

initNotice();

/* Load persisted local songs, then repaint the view if it was already open. */
initLocalLibrary().then(() => {
  if (location.hash === "#/local") renderLocalView();
});
