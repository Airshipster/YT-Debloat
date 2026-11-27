const fs = require('fs');
const path = require('path');
const assert = require('assert');

console.log('=== Running YouTube Debloater Verification tests ===\n');

// 1. Verify Manifest
try {
  const manifestPath = path.join(__dirname, 'manifest.json');
  assert.ok(fs.existsSync(manifestPath), 'manifest.json does not exist');
  
  const manifest = JSON.parse(fs.readFileSync(manifestPath, 'utf8'));
  console.log('✓ manifest.json parsed successfully.');
  
  // Verify manifest files exist
  const filesToCheck = [
    manifest.background.service_worker,
    ...manifest.content_scripts[0].js,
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

// 3. Test Scenarios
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

// Test Case 6: Shorts conversion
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

// Test Case 7: Non-YouTube URL
let urlExternal = 'https://google.com/search?q=youtube&si=123';
let resExternal = cleanUrlMock(urlExternal, testSettings);
assert.strictEqual(resExternal.changed, false);
assert.strictEqual(resExternal.url, urlExternal);
console.log('✓ Non-YouTube URL left completely intact.');

console.log('\n=========================================');
console.log('✓ ALL VERIFICATION TESTS PASSED SUCCESSFULLY!');
console.log('=========================================');
