(() => {
  const windowKey = '__ytDebloaterEmbedPermissionPatch';
  if (window[windowKey] || !window.HTMLIFrameElement) return;
  Object.defineProperty(window, windowKey, { value: true });

  const iframePrototype = window.HTMLIFrameElement.prototype;
  const originalSetAttribute = iframePrototype.setAttribute;
  const srcDescriptor = Object.getOwnPropertyDescriptor(iframePrototype, 'src');
  const allowDescriptor = Object.getOwnPropertyDescriptor(iframePrototype, 'allow');

  function isYouTubeEmbed(value) {
    if (!value) return false;
    try {
      const url = new URL(value, document.baseURI);
      const host = url.hostname.toLowerCase();
      const isYouTubeHost = host === 'youtube.com' || host.endsWith('.youtube.com') ||
        host === 'youtube-nocookie.com' || host.endsWith('.youtube-nocookie.com');
      return isYouTubeHost && /^\/embed(?:\/|$)/i.test(url.pathname);
    } catch {
      return false;
    }
  }

  function withClipboardWrite(allowValue) {
    const value = String(allowValue || '');
    const directives = value.split(';').map((item) => item.trim()).filter(Boolean);
    const existing = directives.findIndex((item) => /^clipboard-write(?:\s|$)/i.test(item));
    if (existing >= 0) {
      if (/^clipboard-write\s+'none'$/i.test(directives[existing])) {
        directives[existing] = 'clipboard-write';
        return directives.join('; ');
      }
      return value;
    }
    return [...directives, 'clipboard-write'].join('; ');
  }

  function currentSrc(frame) {
    return frame.getAttribute('src') || (srcDescriptor?.get ? srcDescriptor.get.call(frame) : '');
  }

  function addClipboardPermission(frame, src = currentSrc(frame), allowValue = frame.getAttribute('allow')) {
    if (!isYouTubeEmbed(src)) return;
    const updated = withClipboardWrite(allowValue);
    if (updated !== (allowValue || '')) {
      originalSetAttribute.call(frame, 'allow', updated);
    }
  }

  iframePrototype.setAttribute = function (name, value) {
    const attribute = String(name).toLowerCase();
    if (attribute === 'src') {
      addClipboardPermission(this, value);
    } else if (attribute === 'allow' && isYouTubeEmbed(currentSrc(this))) {
      value = withClipboardWrite(value);
    }
    return Reflect.apply(originalSetAttribute, this, [name, value]);
  };

  if (srcDescriptor?.set) {
    Object.defineProperty(iframePrototype, 'src', {
      ...srcDescriptor,
      set(value) {
        addClipboardPermission(this, value);
        return Reflect.apply(srcDescriptor.set, this, [value]);
      }
    });
  }

  if (allowDescriptor?.set) {
    Object.defineProperty(iframePrototype, 'allow', {
      ...allowDescriptor,
      set(value) {
        const adjusted = isYouTubeEmbed(currentSrc(this)) ? withClipboardWrite(value) : value;
        return Reflect.apply(allowDescriptor.set, this, [adjusted]);
      }
    });
  }

  function scan(node) {
    if (!node) return;
    if (node.nodeType === 1 && node.tagName === 'IFRAME') addClipboardPermission(node);
    if (typeof node.querySelectorAll === 'function') {
      node.querySelectorAll('iframe').forEach((frame) => addClipboardPermission(frame));
    }
  }

  const observer = new MutationObserver((records) => {
    for (const record of records) {
      if (record.type === 'attributes') {
        addClipboardPermission(record.target);
      } else {
        record.addedNodes.forEach(scan);
      }
    }
  });
  observer.observe(document, {
    childList: true,
    subtree: true,
    attributes: true,
    attributeFilter: ['src', 'allow']
  });
  scan(document);
})();
