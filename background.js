const defaultSettings = {
  enabled: true,
  removeSi: true,
  removePp: true,
  removeFeature: true,
  removeTime: false,
  removePlaylist: false,
  removeOtherBloat: true,
  convertShortsToVideos: false,
  hideShorts: false,
  hideComments: false,
  hideRelated: false,
  hideEndCards: false,
  hideLiveChat: false,
  totalCleanedCount: 0
};

// On install, set default settings
chrome.runtime.onInstalled.addListener(() => {
  chrome.storage.local.get('settings', (data) => {
    if (!data.settings) {
      chrome.storage.local.set({ settings: defaultSettings });
      console.log('YouTube Debloater: Initialized default settings.');
    }
  });
});

// Listen for messages to increment statistics
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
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
