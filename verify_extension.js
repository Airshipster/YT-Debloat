const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

console.log('=== Running YouTube Debloater Verification tests ===\n');

// 1. Verify Manifest
try {
  const manifestPath = path.join(__dirname, 'manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'manifest.json does not exist');
  
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  console.log('✓ manifest.json parsed successfully.');

  const contentScript = fs.readFileSync(path.join(__dirname, 'content.js'), 'utf8');
  assert.match(contentScript, /function cleanShareLinkField\(\)/);
  assert.match(contentScript, /document\.addEventListener\('contextmenu', cleanShareLinkField, true\)/);
  assert.match(contentScript, /document\.addEventListener\('click', cleanShareLinkField, true\)/);
  console.log('✓ YouTube share URL field is cleaned before browser copy actions.');

  assert.ok(manifest.content_scripts.some((script) =>
    script.world === 'MAIN' && script.js.includes('clipboard-main.js') &&
    script.matches.includes('https://youtu.be/*')
  ));
  console.log('✓ Clipboard hook targets YouTube and youtu.be.');
  
  // Verify manifest files exist
  const filesToCheck = [
    manifest.background.service_worker,
    ...manifest.content_scripts.flatMap((script) => script.js || []),
    manifest.action.default_popup,
    manifest.action.default_icon['16'],
    manifest.action.default_icon['48'],
    manifest.action.default_icon['128'],
    manifest.icons['16'],
    manifest.icons['48'],
    manifest.icons['128']
  ];
  
  filesToCheck.forEach(file => {
    const filePath = path.join(__dirname, file);
    assert.ok(fs.existsSync(filePath), `Required file missing: ${file}`);
  });
  console.log('✓ All files referenced in manifest.json exist.');
  
} catch (err) {
  console.error('✗ Manifest check failed:', err.message);
  process.exit(1);
}

// 2. Mock URL cleaning function to test core logic
function cleanUrlMock(urlString, settings) {
  try {
    const parsed = new URL(urlString);
    
    if (!parsed.hostname.includes('youtube.com') && !parsed.hostname.includes('youtu.be')) {
      return { url: urlString, changed: false, isShortRedirect: false };
    }

    let changed = false;
    let isShortRedirect = false;

    // Convert Shorts
    if (settings.convertShortsToVideos && parsed.pathname.startsWith('/shorts/')) {
      const match = parsed.pathname.match(/^\/shorts\/([^\/]+)/);
      const videoId = match ? match[1] : null;
      if (videoId) {
        parsed.pathname = '/watch';
        parsed.searchParams.set('v', videoId);
        changed = true;
        isShortRedirect = true;
      }
    }

    // Parameters to strip
    const paramsToRemove = [];
    if (settings.removeSi) paramsToRemove.push('si');
    if (settings.removePp) paramsToRemove.push('pp');
    if (settings.removeFeature) paramsToRemove.push('feature');
    if (settings.removeTime) paramsToRemove.push('t');
    if (settings.removePlaylist) {
      paramsToRemove.push('list');
      paramsToRemove.push('index');
    }
    if (settings.removeOtherBloat) {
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
    return { url: urlString, changed: false, isShortRedirect: false };
  }
}

// 3. Exercise the actual page content script against YouTube's share URL field
const shareField = { value: 'https://youtu.be/ZGVy50tzPDk?si=bZbfmt2TdOgLtVQc' };
const pageListeners = {};
const pageDocument = {
  documentElement: { appendChild() {} },
  createElement() { return { textContent: '' }; },
  getElementById(id) { return id === 'share-url' ? shareField : null; },
  addEventListener(type, handler) { pageListeners[type] = handler; }
};
const pageWindow = {
  location: { href: 'https://www.youtube.com/watch?v=ZGVy50tzPDk', origin: 'https://www.youtube.com' },
  history: { state: null, replaceState() {} },
  addEventListener() {},
  postMessage() {}
};
const pageChrome = {
  storage: {
    local: { get(key, callback) { callback({}); } },
    onChanged: { addListener() {} }
  },
  runtime: { sendMessage() {} }
};
vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'content.js'), 'utf8'), {
  document: pageDocument,
  window: pageWindow,
  chrome: pageChrome,
  URL,
  setInterval() {},
  console
});
assert.strictEqual(shareField.value, 'https://youtu.be/ZGVy50tzPDk');
for (const eventType of ['click', 'contextmenu', 'focusin']) {
  shareField.value = 'https://youtu.be/ZGVy50tzPDk?si=bZbfmt2TdOgLtVQc';
  pageListeners[eventType]({});
  assert.strictEqual(shareField.value, 'https://youtu.be/ZGVy50tzPDk');
}
console.log('✓ Actual content script cleans YouTube share field before browser copy actions.');

// 4. Test Scenarios
const testSettings = {
  removeSi: true,
  removePp: true,
  removeFeature: true,
  removeTime: false, // Default is false
  removePlaylist: true,
  removeOtherBloat: true,
  convertShortsToVideos: false
};

console.log('\n--- Running URL Cleaner Logic Tests ---');

// Test Case 1: Standard URL tracking parameters
let url1 = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&si=12345&pp=abcd&feature=shared';
let res1 = cleanUrlMock(url1, testSettings);
console.log(`Input:  ${url1}`);
console.log(`Output: ${res1.url}`);
assert.strictEqual(res1.changed, true);
assert.ok(!res1.url.includes('si='));
assert.ok(!res1.url.includes('pp='));
assert.ok(!res1.url.includes('feature='));
console.log('✓ Trackers removed successfully.');

// Test Case 2: Timestamp parameter (should NOT be removed by default)
let url2 = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&t=42s';
let res2 = cleanUrlMock(url2, testSettings);
console.log(`Input:  ${url2}`);
console.log(`Output: ${res2.url}`);
assert.strictEqual(res2.changed, false);
assert.ok(res2.url.includes('t=42s'));
console.log('✓ Timestamp parameter preserved under default settings.');

// Test Case 3: Timestamp parameter (should be removed when enabled)
const settingsWithTimeRemoval = { ...testSettings, removeTime: true };
let res3 = cleanUrlMock(url2, settingsWithTimeRemoval);
console.log(`Input:  ${url2} (removeTime: true)`);
console.log(`Output: ${res3.url}`);
assert.strictEqual(res3.changed, true);
assert.ok(!res3.url.includes('t='));
console.log('✓ Timestamp parameter stripped when removeTime is true.');

// Test Case 4: Playlist removal
const settingsWithPlaylistRemoval = { ...testSettings, removePlaylist: true };
let urlPlaylist = 'https://www.youtube.com/watch?v=dQw4w9WgXcQ&list=PL123&index=5';
let resPlaylist = cleanUrlMock(urlPlaylist, settingsWithPlaylistRemoval);
console.log(`Input:  ${urlPlaylist} (removePlaylist: true)`);
console.log(`Output: ${resPlaylist.url}`);
assert.strictEqual(resPlaylist.changed, true);
assert.ok(!resPlaylist.url.includes('list='));
assert.ok(!resPlaylist.url.includes('index='));
console.log('✓ Playlist list/index removed.');

// Test Case 5: YouTube radio-start parameter is removed by default
const urlRadio = 'https://www.youtube.com/watch?v=hv7xUKbKYTU&start_radio=1';
const resRadio = cleanUrlMock(urlRadio, testSettings);
assert.strictEqual(resRadio.changed, true);
assert.strictEqual(resRadio.url, 'https://www.youtube.com/watch?v=hv7xUKbKYTU');
console.log('✓ start_radio removed while preserving the video ID.');

const shortPlaylistUrl = 'https://youtu.be/dQw4w9WgXcQ?list=RDdQw4w9WgXcQ';
const resShortPlaylist = cleanUrlMock(shortPlaylistUrl, testSettings);
assert.strictEqual(resShortPlaylist.url, 'https://youtu.be/dQw4w9WgXcQ');
console.log('✓ youtu.be playlist link reduces to the clean short URL.');

const eventHandlers = {};
let clipboardValue = '';
const windowMock = {
  location: { origin: 'https://www.youtube.com' },
  addEventListener(type, handler) {
    (eventHandlers[`window:${type}`] ||= []).push(handler);
  }
};
const documentMock = {
  addEventListener(type, handler) {
    (eventHandlers[`document:${type}`] ||= []).push(handler);
  }
};
const clipboardMock = {
  writeText(value) {
    clipboardValue = value;
    return Promise.resolve();
  },
  write(items) {
    clipboardValue = items;
    return Promise.resolve();
  }
};

class ClipboardItemMock {
  constructor(representations, options) {
    this.representations = representations;
    this.types = Object.keys(representations);
    this.presentationStyle = options?.presentationStyle || 'unspecified';
  }

  getType(type) {
    return Promise.resolve(this.representations[type]);
  }
}

class DOMParserMock {
  parseFromString(html) {
    const hrefMatch = html.match(/\bhref=(['"])(.*?)\1/i);
    const anchorText = html.match(/<a\b[^>]*>([\s\S]*?)<\/a>/i)?.[1] || '';
    let href = hrefMatch?.[2].replace(/&amp;/g, '&') || '';
    const anchor = {
      textContent: anchorText.replace(/&amp;/g, '&'),
      getAttribute(name) { return name === 'href' ? href : null; },
      setAttribute(name, value) { if (name === 'href') href = value; }
    };
    return {
      querySelectorAll() { return [anchor]; },
      documentElement: {
        get outerHTML() {
          return `<html><head></head><body><a href="${href}">${anchor.textContent}</a></body></html>`;
        }
      }
    };
  }
}

vm.runInNewContext(fs.readFileSync(path.join(__dirname, 'clipboard-main.js'), 'utf8'), {
  window: windowMock,
  document: documentMock,
  navigator: { clipboard: clipboardMock },
  ClipboardItem: ClipboardItemMock,
  DOMParser: DOMParserMock,
  Blob,
  URL
});

clipboardMock.writeText(shortPlaylistUrl);
assert.strictEqual(clipboardValue, 'https://youtu.be/dQw4w9WgXcQ');
clipboardMock.writeText('https://youtu.be/ZGVy50tzPDk?si=bZbfmt2TdOgLtVQc');
assert.strictEqual(clipboardValue, 'https://youtu.be/ZGVy50tzPDk');
clipboardMock.writeText('https://youtu.be/dQw4w9WgXcQ?start_radio=1');
assert.strictEqual(clipboardValue, 'https://youtu.be/dQw4w9WgXcQ');
clipboardMock.writeText('https://youtu.be/dQw4w9WgXcQ?t=42');
assert.strictEqual(clipboardValue, 'https://youtu.be/dQw4w9WgXcQ?t=42');

const settingsMessage = eventHandlers['window:message'][0];
settingsMessage({
  source: windowMock,
  origin: windowMock.location.origin,
  data: { source: 'yt-debloater', type: 'settings', settings: { removePlaylist: false } }
});
clipboardMock.writeText(shortPlaylistUrl);
assert.strictEqual(clipboardValue, shortPlaylistUrl);
settingsMessage({
  source: windowMock,
  origin: windowMock.location.origin,
  data: { source: 'yt-debloater', type: 'settings', settings: { removePlaylist: true } }
});

const copyHtml = `<a href="${shortPlaylistUrl.replace(/&/g, '&amp;')}">${shortPlaylistUrl.replace(/&/g, '&amp;')}</a>`;
const copyData = new Map([
  ['text/plain', shortPlaylistUrl],
  ['text/html', copyHtml],
  ['text/uri-list', shortPlaylistUrl]
]);
let copyPrevented = false;
const copyEvent = {
  clipboardData: {
    getData(type) { return copyData.get(type) || ''; },
    setData(type, value) { copyData.set(type, value); }
  },
  preventDefault() { copyPrevented = true; }
};
for (const handler of [...eventHandlers['document:copy'], ...eventHandlers['window:copy']]) {
  handler(copyEvent);
}
assert.strictEqual(copyData.get('text/plain'), 'https://youtu.be/dQw4w9WgXcQ');
assert.ok(!copyData.get('text/html').includes('list='));
assert.ok(!copyData.get('text/html').includes('start_radio='));
assert.strictEqual(copyData.get('text/uri-list'), 'https://youtu.be/dQw4w9WgXcQ');
assert.strictEqual(copyPrevented, true);
console.log('✓ Clipboard writeText and all copy-event URL representations are cleaned.');

// Test Case 7: Shorts conversion
const settingsWithShortsConversion = { ...testSettings, convertShortsToVideos: true };
let urlShort = 'https://www.youtube.com/shorts/dQw4w9WgXcQ?si=tracker';
let resShort = cleanUrlMock(urlShort, settingsWithShortsConversion);
console.log(`Input:  ${urlShort} (convertShortsToVideos: true)`);
console.log(`Output: ${resShort.url}`);
assert.strictEqual(resShort.changed, true);
assert.strictEqual(resShort.isShortRedirect, true);
assert.ok(resShort.url.includes('/watch?v=dQw4w9WgXcQ'));
assert.ok(!resShort.url.includes('si='));
console.log('✓ YouTube Shorts redirected to watch page with parameters cleaned.');

// Test Case 8: Non-YouTube URL
let urlExternal = 'https://google.com/search?q=youtube&si=123';
let resExternal = cleanUrlMock(urlExternal, testSettings);
assert.strictEqual(resExternal.changed, false);
assert.strictEqual(resExternal.url, urlExternal);
console.log('✓ Non-YouTube URL left completely intact.');

(async () => {
  const sourceUrl = 'https://youtu.be/dQw4w9WgXcQ?list=RDdQw4w9WgXcQ&start_radio=1';
  const image = new Blob(['image'], { type: 'image/png' });
  const item = new ClipboardItemMock({
    'text/plain': new Blob([sourceUrl], { type: 'text/plain' }),
    'text/uri-list': new Blob([sourceUrl], { type: 'text/uri-list' }),
    'image/png': image
  }, { presentationStyle: 'inline' });

  await clipboardMock.write([item]);
  const writtenItem = clipboardValue[0];
  assert.strictEqual(await (await writtenItem.getType('text/plain')).text(), 'https://youtu.be/dQw4w9WgXcQ');
  assert.strictEqual(await (await writtenItem.getType('text/uri-list')).text(), 'https://youtu.be/dQw4w9WgXcQ');
  assert.strictEqual(await (await writtenItem.getType('image/png')).text(), 'image');
  assert.strictEqual(writtenItem.presentationStyle, 'inline');
  console.log('✓ Clipboard write removes list/start_radio and preserves other formats.');

  settingsMessage({
    source: windowMock,
    origin: windowMock.location.origin,
    data: { source: 'yt-debloater', type: 'settings', settings: { removePlaylist: false } }
  });
  await clipboardMock.write([item]);
  const playlistPreserved = await (await clipboardValue[0].getType('text/plain')).text();
  assert.ok(playlistPreserved.includes('list=RDdQw4w9WgXcQ'));
  assert.ok(!playlistPreserved.includes('start_radio='));
  settingsMessage({
    source: windowMock,
    origin: windowMock.location.origin,
    data: { source: 'yt-debloater', type: 'settings', settings: { removePlaylist: true } }
  });
  console.log('✓ Clipboard settings still control playlist removal.');

  const multiline = 'Watch this\nhttps://youtu.be/dQw4w9WgXcQ?list=RDdQw4w9WgXcQ&start_radio=1';
  await clipboardMock.writeText(multiline);
  assert.strictEqual(clipboardValue, 'Watch this\nhttps://youtu.be/dQw4w9WgXcQ');
  console.log('✓ Multiline clipboard text keeps its label and cleans the URL.');

  console.log('\n=========================================');
  console.log('✓ ALL VERIFICATION TESTS PASSED SUCCESSFULLY!');
  console.log('=========================================');
})().catch((error) => {
  console.error('✗ Clipboard API verification failed:', error);
  process.exitCode = 1;
});
