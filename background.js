const defaultSettings = {
  enabled: true,
  removeSi: true,
  removePp: true,
  removeFeature: true,
  removeTime: false,
  removePlaylist: true,
  removeOtherBloat: true,
  convertShortsToVideos: false,
  hideShorts: false,
  hideComments: false,
  hideRelated: false,
  hideEndCards: false,
  hideLiveChat: false,
  totalCleanedCount: 0
};

const EMBED_FIX_SCRIPT_ID = 'youtube-embed-clipboard-permission';
const ALL_SITES_PERMISSION = { origins: ['<all_urls>'] };
let embeddedFixSyncQueue = Promise.resolve();

function syncEmbeddedPlayerPermissionFix() {
  const update = async () => {
    const [hasPermission, data] = await Promise.all([
      chrome.permissions.contains(ALL_SITES_PERMISSION),
      new Promise((resolve) => chrome.storage.local.get('settings', resolve))
    ]);
    const masterEnabled = data.settings?.enabled !== false;
    const shouldRegister = hasPermission && masterEnabled;
    const registered = await chrome.scripting.getRegisteredContentScripts({
      ids: [EMBED_FIX_SCRIPT_ID]
    });

    if (shouldRegister && registered.length === 0) {
      await chrome.scripting.registerContentScripts([{
        id: EMBED_FIX_SCRIPT_ID,
        matches: ['<all_urls>'],
        js: ['embedded-player-permissions.js'],
        runAt: 'document_start',
        world: 'MAIN',
        allFrames: false,
        persistAcrossSessions: true
      }]);
    } else if (!shouldRegister && registered.length > 0) {
      await chrome.scripting.unregisterContentScripts({ ids: [EMBED_FIX_SCRIPT_ID] });
    }
  };

  const next = embeddedFixSyncQueue.then(update, update);
  embeddedFixSyncQueue = next.catch(() => {});
  return next;
}

chrome.runtime.onInstalled.addListener(() => {
  syncEmbeddedPlayerPermissionFix().catch(console.error);
  chrome.storage.local.get('settings', (data) => {
    if (!data.settings) {
      chrome.storage.local.set({ settings: defaultSettings });
      console.log('YouTube Debloater: Initialized default settings.');
    }
  });
});

chrome.runtime.onStartup.addListener(() => {
  syncEmbeddedPlayerPermissionFix().catch(console.error);
});

chrome.permissions.onAdded.addListener(() => {
  syncEmbeddedPlayerPermissionFix().catch(console.error);
});

chrome.permissions.onRemoved.addListener(() => {
  syncEmbeddedPlayerPermissionFix().catch(console.error);
});

chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.settings &&
      changes.settings.oldValue?.enabled !== changes.settings.newValue?.enabled) {
    syncEmbeddedPlayerPermissionFix().catch(console.error);
  }
});

// Listen for messages to increment statistics
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'syncEmbeddedPlayerPermissionFix') {
    syncEmbeddedPlayerPermissionFix()
      .then(() => sendResponse({ success: true }))
      .catch((error) => sendResponse({ success: false, error: error.message }));
    return true;
  }

  if (request.action === 'incrementCount') {
    chrome.storage.local.get('settings', (data) => {
      const settings = data.settings || defaultSettings;
      const increment = request.count || 1;
      settings.totalCleanedCount = (settings.totalCleanedCount || 0) + increment;
      chrome.storage.local.set({ settings }, () => {
        sendResponse({ success: true, totalCleanedCount: settings.totalCleanedCount });
      });
    });
    return true; // Keep message channel open for async response
  }
});
