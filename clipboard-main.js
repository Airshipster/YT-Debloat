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

    const original = event.clipboardData.getData('text/plain');
    const cleaned = cleanCopiedUrl(original);
    if (cleaned !== original) {
      event.clipboardData.setData('text/plain', cleaned);
      event.preventDefault();
    }
  }

  document.addEventListener('copy', cleanCopyEvent);
  window.addEventListener('copy', cleanCopyEvent);

  const clipboard = navigator.clipboard;
  const originalWriteText = clipboard?.writeText;
  if (typeof originalWriteText === 'function' && !originalWriteText.__ytDebloaterWrapped) {
    const wrappedWriteText = function (text) {
      return Reflect.apply(originalWriteText, this, [cleanCopiedUrl(text)]);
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
})();
