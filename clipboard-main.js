(() => {
  const settings = {
    enabled: true,
    removeSi: true,
    removePp: true,
    removeFeature: true,
    removeTime: false,
    removePlaylist: true,
    removeOtherBloat: true
  };

  const settingNames = Object.keys(settings);

  function cleanCopiedUrl(text) {
    if (typeof text !== 'string' || !settings.enabled) return text;

    const match = /^(\s*)(https?:\/\/\S+?)(\s*)$/i.exec(text);
    if (!match) return text;

    try {
      const url = new URL(match[2]);
      const host = url.hostname.toLowerCase();
      if (host !== 'youtu.be' && host !== 'youtube.com' && !host.endsWith('.youtube.com')) {
        return text;
      }

      const paramsToRemove = [];
      if (settings.removeSi) paramsToRemove.push('si');
      if (settings.removePp) paramsToRemove.push('pp');
      if (settings.removeFeature) paramsToRemove.push('feature');
      if (settings.removeTime) paramsToRemove.push('t');
      if (settings.removePlaylist) paramsToRemove.push('list', 'index');
      if (settings.removeOtherBloat) {
        paramsToRemove.push('ab_channel', 'autoplay', 'mute', 'attr_tag', 'start_radio');
      }

      let changed = false;
      for (const name of paramsToRemove) {
        if (url.searchParams.has(name)) {
          url.searchParams.delete(name);
          changed = true;
        }
      }

      return changed ? `${match[1]}${url.toString()}${match[3]}` : text;
    } catch {
      return text;
    }
  }

  function cleanCopiedData(type, value) {
    if (typeof value !== 'string') return value;

    if (type === 'text/plain') {
      const wholeValue = cleanCopiedUrl(value);
      if (wholeValue !== value) return wholeValue;

      return value.split(/(\r?\n)/).map((line) => cleanCopiedUrl(line)).join('');
    }

    if (type === 'text/uri-list') {
      return value.split(/(\r?\n)/).map((line) => cleanCopiedUrl(line)).join('');
    }

    if (type === 'text/html') {
      if (!value || !/\bhref\s*=/i.test(value)) return value;

      const parsed = new DOMParser().parseFromString(value, 'text/html');
      let changed = false;

      for (const element of parsed.querySelectorAll('[href]')) {
        const original = element.getAttribute('href');
        const cleaned = cleanCopiedUrl(original);
        if (cleaned !== original) {
          element.setAttribute('href', cleaned);
          changed = true;
        }

        if (element.textContent.trim() === original && cleaned !== original) {
          element.textContent = cleaned;
        }
      }

      return changed ? parsed.documentElement.outerHTML : value;
    }

    return value;
  }

  function cleanClipboardItem(item) {
    if (!item || !item.types || typeof ClipboardItem !== 'function') return item;

    const representations = {};
    for (const type of Array.from(item.types)) {
      representations[type] = Promise.resolve()
        .then(() => item.getType(type))
        .then(async (blob) => {
          if (!settings.enabled || !['text/plain', 'text/uri-list', 'text/html'].includes(type)) {
            return blob;
          }

          const original = await blob.text();
          const cleaned = cleanCopiedData(type, original);
          return cleaned === original ? blob : new Blob([cleaned], { type: blob.type || type });
        })
        .catch(() => item.getType(type));
    }

    try {
      const options = item.presentationStyle ? { presentationStyle: item.presentationStyle } : undefined;
      return options
        ? new ClipboardItem(representations, options)
        : new ClipboardItem(representations);
    } catch {
      return item;
    }
  }

  window.addEventListener('message', (event) => {
    const message = event.data;
    if (event.source !== window || event.origin !== window.location.origin ||
        message?.source !== 'yt-debloater' || message.type !== 'settings' || !message.settings) {
      return;
    }

    for (const name of settingNames) {
      if (typeof message.settings[name] === 'boolean') {
        settings[name] = message.settings[name];
      }
    }
  });

  function cleanCopyEvent(event) {
    if (!settings.enabled || !event.clipboardData) return;

    let changed = false;
    for (const type of ['text/plain', 'text/uri-list', 'text/html']) {
      const original = event.clipboardData.getData(type);
      const cleaned = cleanCopiedData(type, original);
      if (cleaned !== original) {
        event.clipboardData.setData(type, cleaned);
        changed = true;
      }
    }

    if (changed) event.preventDefault();
  }

  document.addEventListener('copy', cleanCopyEvent);
  window.addEventListener('copy', cleanCopyEvent);

  const clipboard = navigator.clipboard;
  const originalWriteText = clipboard?.writeText;
  if (typeof originalWriteText === 'function' && !originalWriteText.__ytDebloaterWrapped) {
    const wrappedWriteText = function (text) {
      return Reflect.apply(originalWriteText, this, [cleanCopiedData('text/plain', text)]);
    };
    Object.defineProperty(wrappedWriteText, '__ytDebloaterWrapped', { value: true });

    try {
      Object.defineProperty(clipboard, 'writeText', {
        configurable: true,
        writable: true,
        value: wrappedWriteText
      });
    } catch {
      try {
        Object.defineProperty(Object.getPrototypeOf(clipboard), 'writeText', {
          configurable: true,
          writable: true,
          value: wrappedWriteText
        });
      } catch {
        // The copy-event handler remains as a fallback.
      }
    }
  }

  const originalWrite = clipboard?.write;
  if (typeof originalWrite === 'function' && !originalWrite.__ytDebloaterWrapped) {
    const wrappedWrite = function (items) {
      if (!settings.enabled || !Array.isArray(items)) {
        return Reflect.apply(originalWrite, this, [items]);
      }

      const cleanedItems = items.map(cleanClipboardItem);
      return Reflect.apply(originalWrite, this, [cleanedItems]);
    };
    Object.defineProperty(wrappedWrite, '__ytDebloaterWrapped', { value: true });

    try {
      Object.defineProperty(clipboard, 'write', {
        configurable: true,
        writable: true,
        value: wrappedWrite
      });
    } catch {
      try {
        Object.defineProperty(Object.getPrototypeOf(clipboard), 'write', {
          configurable: true,
          writable: true,
          value: wrappedWrite
        });
      } catch {
        // Copy-event and writeText handlers remain as fallbacks.
      }
    }
  }
})();
