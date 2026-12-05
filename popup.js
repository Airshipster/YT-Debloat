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

// DOM Elements
const container = document.querySelector('.app-container');
const masterEnable = document.getElementById('master-enable');
const navButtons = document.querySelectorAll('.nav-btn');
const tabPanels = document.querySelectorAll('.tab-panel');
const statCountValue = document.getElementById('stat-count-value');
const btnResetStats = document.getElementById('btn-reset-stats');

// Sandbox Elements
const sandboxInput = document.getElementById('sandbox-input');
const sandboxCleanBtn = document.getElementById('sandbox-clean-btn');
const sandboxStatus = document.getElementById('sandbox-status-text');
const embedFixButton = document.getElementById('toggle-embed-fix');
const embedFixStatus = document.getElementById('embed-fix-status');

const ALL_SITES_PERMISSION = { origins: ['<all_urls>'] };
const EMBED_FIX_SCRIPT_ID = 'youtube-embed-clipboard-permission';

// Settings inputs
const settingsInputs = [
  'removeSi',
  'removeTime',
  'removePlaylist',
  'removeOtherBloat',
  'convertShortsToVideos',
  'hideShorts',
  'hideComments',
  'hideRelated',
  'hideEndCards',
  'hideLiveChat'
];

let activeSettings = { ...defaultSettings };

// Initialize popup
document.addEventListener('DOMContentLoaded', () => {
  loadSettings();
  refreshEmbeddedPlayerPermissionFix();
  setupNavigation();
  setupEventListeners();
});

// Load settings from storage
function loadSettings() {
  chrome.storage.local.get('settings', (data) => {
    if (data.settings) {
      activeSettings = { ...defaultSettings, ...data.settings };
    }
    
    // Update Master Enable
    masterEnable.checked = activeSettings.enabled;
    toggleDisabledUI(!activeSettings.enabled);

    // Update settings switches
    settingsInputs.forEach(id => {
      const el = document.getElementById(id);
      if (el) {
        el.checked = !!activeSettings[id];
      }
    });

    // Update Stats
    statCountValue.textContent = activeSettings.totalCleanedCount || 0;
  });
}

// Enable/Disable sub-toggles visually
function toggleDisabledUI(isDisabled) {
  if (isDisabled) {
    container.classList.add('disabled-mode');
  } else {
    container.classList.remove('disabled-mode');
  }
}

// Setup navigation tabs
function setupNavigation() {
  navButtons.forEach(btn => {
    btn.addEventListener('click', () => {
      const tabId = btn.getAttribute('data-tab');
      
      // Update buttons
      navButtons.forEach(b => b.classList.remove('active'));
      btn.classList.add('active');
      
      // Update panels
      tabPanels.forEach(panel => {
        if (panel.id === tabId) {
          panel.classList.add('active');
        } else {
          panel.classList.remove('active');
        }
      });
    });
  });
}

// Bind events to switches and controls
function setupEventListeners() {
  // Master switch
  masterEnable.addEventListener('change', (e) => {
    activeSettings.enabled = e.target.checked;
    toggleDisabledUI(!activeSettings.enabled);
    saveSettings();
  });

  // Settings switches
  settingsInputs.forEach(id => {
    const el = document.getElementById(id);
    if (el) {
      el.addEventListener('change', (e) => {
        activeSettings[id] = e.target.checked;
        saveSettings();
      });
    }
  });

  // Reset button
  btnResetStats.addEventListener('click', () => {
    if (confirm('Are you sure you want to reset your cleaned links counter?')) {
      activeSettings.totalCleanedCount = 0;
      statCountValue.textContent = 0;
      saveSettings();
    }
  });

  // Sandbox clean button
  sandboxCleanBtn.addEventListener('click', performSandboxClean);
  embedFixButton.addEventListener('click', toggleEmbeddedPlayerPermissionFix);
  sandboxInput.addEventListener('keypress', (e) => {
    if (e.key === 'Enter') {
      performSandboxClean();
    }
  });

  // Listen for changes from background/content scripts (statistics updates)
  chrome.storage.onChanged.addListener((changes, areaName) => {
    if (areaName === 'local' && changes.settings) {
      const newVal = changes.settings.newValue || defaultSettings;
      activeSettings = { ...defaultSettings, ...newVal };
      statCountValue.textContent = activeSettings.totalCleanedCount || 0;
    }
  });
}

async function refreshEmbeddedPlayerPermissionFix() {
  try {
    const granted = await chrome.permissions.contains(ALL_SITES_PERMISSION);
    const settings = await new Promise((resolve) => chrome.storage.local.get('settings', resolve));
    const masterEnabled = settings.settings?.enabled !== false;
    let scripts = await chrome.scripting.getRegisteredContentScripts({
      ids: [EMBED_FIX_SCRIPT_ID]
    });
    if (granted && scripts.length === 0) {
      const result = await chrome.runtime.sendMessage({ action: 'syncEmbeddedPlayerPermissionFix' });
      if (result?.success) {
        scripts = await chrome.scripting.getRegisteredContentScripts({
          ids: [EMBED_FIX_SCRIPT_ID]
        });
      }
    }

    embedFixButton.dataset.enabled = String(granted);
    embedFixButton.textContent = granted ? 'Disable for all sites' : 'Enable on all sites';
    if (granted && !masterEnabled) {
      embedFixStatus.textContent = 'Permission saved, but the extension is turned off.';
    } else if (granted && scripts.length > 0) {
      embedFixStatus.textContent = 'Enabled. Reload already open pages with embedded videos.';
    } else if (granted) {
      embedFixStatus.textContent = 'Permission is granted, but the page helper is not registered yet.';
    } else {
      embedFixStatus.textContent = 'Off. Enable it once to support embedded players across sites.';
    }
  } catch (error) {
    embedFixButton.disabled = true;
    embedFixStatus.textContent = 'Could not check browser permission.';
    console.error('YouTube Debloater: Could not read embed permission state.', error);
  }
}

async function toggleEmbeddedPlayerPermissionFix() {
  embedFixButton.disabled = true;
  embedFixStatus.textContent = 'Updating permission…';

  try {
    if (embedFixButton.dataset.enabled === 'true') {
      await chrome.permissions.remove(ALL_SITES_PERMISSION);
      await chrome.runtime.sendMessage({ action: 'syncEmbeddedPlayerPermissionFix' });
      embedFixStatus.textContent = 'Disabled. Reload open pages to remove the change from existing embeds.';
    } else {
      const permissionRequest = chrome.permissions.request(ALL_SITES_PERMISSION);
      const accepted = await permissionRequest;
      if (!accepted) {
        embedFixStatus.textContent = 'Permission not granted; embedded players were not changed.';
        return;
      }

      const result = await chrome.runtime.sendMessage({ action: 'syncEmbeddedPlayerPermissionFix' });
      if (!result?.success) throw new Error(result?.error || 'Could not register the page helper.');
      embedFixStatus.textContent = 'Enabled. Reload already open pages with embedded videos.';
    }
  } catch (error) {
    embedFixStatus.textContent = 'Could not update the permission. See the extension error details.';
    console.error('YouTube Debloater: Could not update embed permission.', error);
  } finally {
    embedFixButton.disabled = false;
    await refreshEmbeddedPlayerPermissionFix();
  }
}

// Save settings helper
function saveSettings() {
  chrome.storage.local.set({ settings: activeSettings });
}

// Clean url helper for sandbox
function cleanUrlManual(urlString) {
  try {
    const parsed = new URL(urlString);
    
    // Validate if it is YouTube
    const isYouTube = parsed.hostname.includes('youtube.com') || parsed.hostname.includes('youtu.be');
    if (!isYouTube) {
      return { url: urlString, changed: false, invalid: true };
    }

    let changed = false;

    // Convert Shorts
    if (activeSettings.convertShortsToVideos && parsed.pathname.startsWith('/shorts/')) {
      const match = parsed.pathname.match(/^\/shorts\/([^\/]+)/);
      const videoId = match ? match[1] : null;
      if (videoId) {
        parsed.pathname = '/watch';
        parsed.searchParams.set('v', videoId);
        changed = true;
      }
    }

    // Parameters to strip
    const paramsToRemove = [];
    if (activeSettings.removeSi) paramsToRemove.push('si');
    if (activeSettings.removePp) paramsToRemove.push('pp');
    if (activeSettings.removeFeature) paramsToRemove.push('feature');
    if (activeSettings.removeTime) paramsToRemove.push('t');
    if (activeSettings.removePlaylist) {
      paramsToRemove.push('list');
      paramsToRemove.push('index');
    }
    if (activeSettings.removeOtherBloat) {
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
      invalid: false
    };
  } catch (e) {
    return { url: urlString, changed: false, invalid: true };
  }
}

// Sandbox cleaning trigger
function performSandboxClean() {
  const url = sandboxInput.value.trim();
  if (!url) {
    showSandboxStatus('Please enter a URL first.', '#ff3366');
    return;
  }

  const result = cleanUrlManual(url);

  if (result.invalid) {
    showSandboxStatus('Invalid URL. Copied input to clipboard anyway.', '#ff9900');
    copyToClipboard(url);
    return;
  }

  copyToClipboard(result.url);

  if (result.changed) {
    showSandboxStatus('Cleaned & Copied to clipboard!', '#00e676');
    
    // Increment stats locally since this was cleaned manually in popup
    activeSettings.totalCleanedCount = (activeSettings.totalCleanedCount || 0) + 1;
    statCountValue.textContent = activeSettings.totalCleanedCount;
    saveSettings();
  } else {
    showSandboxStatus('Link was already clean! Copied to clipboard.', '#a5b4fc');
  }
}

// Clipboard helper
function copyToClipboard(text) {
  navigator.clipboard.writeText(text).catch(err => {
    console.error('Failed to copy text: ', err);
  });
}

// Show feedback message helper
function showSandboxStatus(text, color) {
  sandboxStatus.textContent = text;
  sandboxStatus.style.color = color;
  sandboxStatus.style.opacity = 1;

  setTimeout(() => {
    sandboxStatus.style.opacity = 0;
  }, 2500);
}
