const fs = require('fs');
const path = require('path');
const assert = require('assert');
const vm = require('vm');

const root = __dirname;
const manifest = JSON.parse(fs.readFileSync(path.join(root, 'manifest.json'), 'utf8'));
assert.ok(manifest.permissions.includes('scripting'));
assert.deepStrictEqual(manifest.optional_host_permissions, ['<all_urls>']);
assert.ok(manifest.content_scripts.every((script) =>
  !script.matches.includes('<all_urls>')
));

const background = fs.readFileSync(path.join(root, 'background.js'), 'utf8');
assert.match(background, /chrome\.permissions\.contains\(ALL_SITES_PERMISSION\)/);
assert.match(background, /matches: \['<all_urls>'\]/);
assert.match(background, /world: 'MAIN'/);
assert.match(background, /embedded-player-permissions\.js/);

const observers = [];
const events = [];
const initialFrames = [];

class FakeIframe {
  constructor() {
    this.attributes = new Map();
    this.nodeType = 1;
    this.tagName = 'IFRAME';
  }

  getAttribute(name) {
    return this.attributes.get(name) ?? null;
  }

  setAttribute(name, value) {
    events.push([this, String(name).toLowerCase()]);
    this.attributes.set(String(name).toLowerCase(), String(value));
  }

  querySelectorAll() {
    return [];
  }
}

const nativeFakeSetAttribute = FakeIframe.prototype.setAttribute;

Object.defineProperty(FakeIframe.prototype, 'src', {
  configurable: true,
  get() { return this.getAttribute('src') || ''; },
  set(value) { this.setAttribute('src', value); }
});

Object.defineProperty(FakeIframe.prototype, 'allow', {
  configurable: true,
  get() { return this.getAttribute('allow') || ''; },
  set(value) { this.setAttribute('allow', value); }
});

class FakeMutationObserver {
  constructor(callback) { this.callback = callback; observers.push(this); }
  observe() {}
}

const document = {
  baseURI: 'https://host.example/article',
  nodeType: 9,
  querySelectorAll(selector) {
    return selector === 'iframe' ? initialFrames : [];
  }
};

const window = { HTMLIFrameElement: FakeIframe };
vm.runInNewContext(fs.readFileSync(path.join(root, 'embedded-player-permissions.js'), 'utf8'), {
  window,
  document,
  URL,
  MutationObserver: FakeMutationObserver,
  Reflect,
  Object,
  String
});

assert.strictEqual(observers.length, 1);

const dynamicYouTubeFrame = new FakeIframe();
dynamicYouTubeFrame.setAttribute('allow', 'autoplay; fullscreen');
dynamicYouTubeFrame.setAttribute('src', 'https://www.youtube.com/embed/abc123');
assert.strictEqual(dynamicYouTubeFrame.getAttribute('allow'), 'autoplay; fullscreen; clipboard-write');
assert.ok(events.findIndex(([frame, name]) => frame === dynamicYouTubeFrame && name === 'allow') <
  events.findIndex(([frame, name]) => frame === dynamicYouTubeFrame && name === 'src'));

const nocookieFrame = new FakeIframe();
nocookieFrame.src = 'https://www.youtube-nocookie.com/embed/xyz789';
assert.strictEqual(nocookieFrame.allow, 'clipboard-write');

const nonYouTubeFrame = new FakeIframe();
nonYouTubeFrame.src = 'https://example.com/embed/abc123';
assert.strictEqual(nonYouTubeFrame.getAttribute('allow'), null);

const watchFrame = new FakeIframe();
watchFrame.src = 'https://www.youtube.com/watch?v=abc123';
assert.strictEqual(watchFrame.getAttribute('allow'), null);

const alreadyAllowed = new FakeIframe();
alreadyAllowed.allow = 'autoplay; clipboard-write';
alreadyAllowed.src = 'https://www.youtube.com/embed/abc123';
assert.strictEqual((alreadyAllowed.allow.match(/clipboard-write/g) || []).length, 1);

const explicitlyDenied = new FakeIframe();
explicitlyDenied.allow = "autoplay; clipboard-write 'none'";
explicitlyDenied.src = 'https://www.youtube.com/embed/abc123';
assert.strictEqual(explicitlyDenied.allow, 'autoplay; clipboard-write');

const parserFrame = new FakeIframe();
nativeFakeSetAttribute.call(parserFrame, 'src', 'https://www.youtube.com/embed/parser-frame');
observers[0].callback([{ type: 'childList', addedNodes: [parserFrame] }]);
assert.strictEqual(parserFrame.getAttribute('allow'), 'clipboard-write');

async function verifyRegistration() {
  let permissionGranted = true;
  let masterEnabled = true;
  let registeredScripts = [];
  const listeners = { runtime: [], permissions: [] };
  const chrome = {
    permissions: {
      contains: async () => permissionGranted,
      onAdded: { addListener: (fn) => listeners.permissions.push(fn) },
      onRemoved: { addListener: (fn) => listeners.permissions.push(fn) }
    },
    scripting: {
      async getRegisteredContentScripts() { return registeredScripts; },
      async registerContentScripts(scripts) { registeredScripts = scripts; },
      async unregisterContentScripts() { registeredScripts = []; }
    },
    runtime: {
      onInstalled: { addListener() {} },
      onStartup: { addListener() {} },
      onMessage: { addListener: (fn) => listeners.runtime.push(fn) }
    },
    storage: {
      local: { get(_key, callback) { callback({ settings: { enabled: masterEnabled } }); }, set() {} },
      onChanged: { addListener() {} }
    }
  };

  vm.runInNewContext(fs.readFileSync(path.join(root, 'background.js'), 'utf8'), {
    chrome,
    console,
    Promise
  });

  const sendSyncMessage = () => new Promise((resolve) => {
    const keepOpen = listeners.runtime[0]({ action: 'syncEmbeddedPlayerPermissionFix' }, {}, resolve);
    assert.strictEqual(keepOpen, true);
  });

  const enabled = await sendSyncMessage();
  assert.strictEqual(enabled.success, true);
  assert.strictEqual(registeredScripts.length, 1);
  assert.strictEqual(Array.from(registeredScripts[0].matches).join(','), '<all_urls>');
  assert.strictEqual(registeredScripts[0].world, 'MAIN');
  assert.strictEqual(registeredScripts[0].runAt, 'document_start');

  masterEnabled = false;
  const masterOff = await sendSyncMessage();
  assert.strictEqual(masterOff.success, true);
  assert.strictEqual(registeredScripts.length, 0);

  masterEnabled = true;
  await sendSyncMessage();
  assert.strictEqual(registeredScripts.length, 1);

  permissionGranted = false;
  const disabled = await sendSyncMessage();
  assert.strictEqual(disabled.success, true);
  assert.strictEqual(registeredScripts.length, 0);
}

verifyRegistration().then(() => {
  console.log('Embedded-player permission checks passed.');
}).catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
