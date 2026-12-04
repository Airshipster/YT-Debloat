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

let currentSettings = { ...defaultSettings };
let styleElement = null;
let lastCleanedUrl = '';
let lastCheckedUrl = '';

// CSS rules for hiding clutter
const CLUTTER_CSS = {
  hideShorts: `
    /* Home page shelf */
    ytd-rich-shelf-renderer[is-shorts],
    ytd-reel-shelf-renderer,
    /* Sidebar entry */
    ytd-mini-guide-entry-renderer[aria-label="Shorts"],
    ytd-mini-guide-entry-renderer[title="Shorts"],
    ytd-guide-entry-renderer:has(a[href="/shorts/"]),
    /* General links/thumbnails */
    a[href^="/shorts/"] {
      display: none !important;
    }
  `,
  hideComments: `
    #comments,
    ytd-comments {
      display: none !important;
    }
  `,
  hideRelated: `
    #related,
    ytd-watch-next-secondary-results-renderer {
      display: none !important;
    }
  `,
  hideEndCards: `
    .ytp-ce-element,
    .ytp-ce-cover-image,
    .ytp-ce-expanding-image,
    .ytp-ce-element-show,
    .ytp-ce-suggested-video {
      display: none !important;
    }
  `,
  hideLiveChat: `
    #chat,
    ytd-live-chat-frame {
      display: none !important;
    }
  `
};

// Apply styles dynamically based on settings
function updateClutterStyles() {
  if (!currentSettings.enabled) {
    if (styleElement) {
      styleElement.textContent = '';
    }
    return;
  }

  if (!styleElement) {
    styleElement = document.createElement('style');
    styleElement.id = 'yt-debloater-injected-styles';
    // Append to documentElement because head might not exist yet at document_start
    document.documentElement.appendChild(styleElement);
  }

  let cssContent = '';
  if (currentSettings.hideShorts) cssContent += CLUTTER_CSS.hideShorts;
  if (currentSettings.hideComments) cssContent += CLUTTER_CSS.hideComments;
  if (currentSettings.hideRelated) cssContent += CLUTTER_CSS.hideRelated;
  if (currentSettings.hideEndCards) cssContent += CLUTTER_CSS.hideEndCards;
  if (currentSettings.hideLiveChat) cssContent += CLUTTER_CSS.hideLiveChat;

  styleElement.textContent = cssContent;
}

// Clean url parameters
function cleanUrl(urlString) {
  try {
    const parsed = new URL(urlString);
    
    // Only target youtube.com or youtu.be
    if (!parsed.hostname.includes('youtube.com') && !parsed.hostname.includes('youtu.be')) {
      return { url: urlString, changed: false, isShortRedirect: false };
    }

    let changed = false;
    let isShortRedirect = false;

    // 1. Convert Shorts to regular video if enabled
    if (currentSettings.convertShortsToVideos && parsed.pathname.startsWith('/shorts/')) {
      const match = parsed.pathname.match(/^\/shorts\/([^\/]+)/);
      const videoId = match ? match[1] : null;
      if (videoId) {
        parsed.pathname = '/watch';
        parsed.searchParams.set('v', videoId);
        changed = true;
        isShortRedirect = true;
      }
    }

    // 2. Remove unwanted query parameters
    const paramsToRemove = [];
    if (currentSettings.removeSi) paramsToRemove.push('si');
    if (currentSettings.removePp) paramsToRemove.push('pp');
    if (currentSettings.removeFeature) paramsToRemove.push('feature');
    if (currentSettings.removeTime) paramsToRemove.push('t');
    if (currentSettings.removePlaylist) {
      paramsToRemove.push('list');
      paramsToRemove.push('index');
    }
    if (currentSettings.removeOtherBloat) {
      paramsToRemove.push('ab_channel');
      paramsToRemove.push('autoplay');
      paramsToRemove.push('mute');
      paramsToRemove.push('attr_tag');
      paramsToRemove.push('start_radio');
    }

    paramsToRemove.forEach(param => {
      if (parsed.searchParams.has(param)) {
        parsed.searchParams.delete(param);
        changed = true;
      }
    });

    return {
      url: parsed.toString(),
      changed,
      isShortRedirect
    };
  } catch (e) {
    console.error('YouTube Debloater: Error parsing URL', e);
    return { url: urlString, changed: false, isShortRedirect: false };
  }
}

function cleanShareLinkField() {
  if (!currentSettings.enabled) return;

  const field = document.getElementById('share-url');
  if (!field || typeof field.value !== 'string') return;

  const result = cleanUrl(field.value);
  if (result.changed && result.url !== field.value) {
    field.value = result.url;
  }
}

function publishClipboardSettings() {
  window.postMessage({
    source: 'yt-debloater',
    type: 'settings',
    settings: {
      enabled: currentSettings.enabled,
      removeSi: currentSettings.removeSi,
      removePp: currentSettings.removePp,
      removeFeature: currentSettings.removeFeature,
      removeTime: currentSettings.removeTime,
      removePlaylist: currentSettings.removePlaylist,
      removeOtherBloat: currentSettings.removeOtherBloat
    }
  }, window.location.origin);
}

// Run checks on current URL
function checkAndClean() {
  if (!currentSettings.enabled) return;

  cleanShareLinkField();

  const currentUrl = window.location.href;
  if (currentUrl === lastCheckedUrl) return;
  lastCheckedUrl = currentUrl;

  const result = cleanUrl(currentUrl);

  if (result.changed) {
    if (result.isShortRedirect) {
      // Shorts conversion needs page load reload to switch context/player
      window.location.replace(result.url);
    } else {
      // Clean query parameter silently without reloading
      window.history.replaceState(window.history.state, '', result.url);
      
      // Update local variables
      lastCheckedUrl = result.url;
      
      // Increment statistics via background worker (throttle check)
      if (lastCleanedUrl !== result.url) {
        lastCleanedUrl = result.url;
        chrome.runtime.sendMessage({ action: 'incrementCount' });
      }
    }
  }
}

// Load settings and initialize
chrome.storage.local.get('settings', (data) => {
  if (data.settings) {
    currentSettings = { ...defaultSettings, ...data.settings };
  }
  publishClipboardSettings();
  updateClutterStyles();
  checkAndClean();
});

// Watch for setting updates from popup
chrome.storage.onChanged.addListener((changes, areaName) => {
  if (areaName === 'local' && changes.settings) {
    currentSettings = { ...defaultSettings, ...changes.settings.newValue };
    publishClipboardSettings();
    updateClutterStyles();
    checkAndClean();
  }
});

// Intercept YouTube's SPA router updates
document.addEventListener('yt-navigate-start', checkAndClean);
document.addEventListener('yt-navigate-finish', checkAndClean);
document.addEventListener('yt-page-data-updated', checkAndClean);
document.addEventListener('click', cleanShareLinkField, true);
document.addEventListener('contextmenu', cleanShareLinkField, true);
document.addEventListener('focusin', cleanShareLinkField, true);

// Fallback interval (detect external updates/clicks YouTube missed)
setInterval(checkAndClean, 300);
