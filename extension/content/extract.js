/* Margin page extractor. Injected on click with activeTab; never runs in the background. */
(() => {
  const MAX_TEXT = 12000;
  const MAX_STRUCTURED = 2000;

  function clean(value) {
    return String(value || '').replace(/\s+/g, ' ').trim();
  }

  function textOf(root) {
    if (!root) return '';
    const clone = root.cloneNode(true);
    clone
      .querySelectorAll(
        'script, style, noscript, nav, header, footer, aside, form, button, svg, iframe, [aria-hidden="true"]',
      )
      .forEach((node) => node.remove());
    return clean(clone.textContent || '');
  }

  function longestText(selectors) {
    let best = '';
    for (const selector of selectors) {
      let nodes;
      try {
        nodes = document.querySelectorAll(selector);
      } catch {
        continue;
      }
      for (const node of nodes) {
        const text = textOf(node);
        if (text.length > best.length) best = text;
      }
      if (best.length > 120) break;
    }
    return best;
  }

  function adapterFor(host, path) {
    if (host === 'mail.google.com') return 'gmail';
    if (
      host === 'outlook.live.com' ||
      host === 'outlook.office.com' ||
      host === 'outlook.office365.com'
    ) {
      return 'outlook';
    }
    if (host === 'classroom.google.com') return 'classroom';
    if (host.endsWith('.instructure.com') || host.includes('canvas.')) return 'canvas';
    if (/order|checkout|confirmation|receipt|thank.?you/i.test(path)) return 'order';
    if (/(^|\.)(amazon\.[a-z.]+|etsy\.com|target\.com|walmart\.com)$/.test(host)) return 'order';
    return 'generic';
  }

  function structuredData() {
    const parts = [];
    const meta = document.querySelector('meta[name="description"], meta[property="og:description"]');
    if (meta && meta.content) parts.push(`Description: ${clean(meta.content)}`);
    const scripts = [...document.querySelectorAll('script[type="application/ld+json"]')].slice(0, 3);
    for (const script of scripts) {
      const raw = clean(script.textContent);
      if (raw) parts.push(`Structured data: ${raw}`);
    }
    return clean(parts.join(' ')).slice(0, MAX_STRUCTURED);
  }

  function extract() {
    const host = location.hostname.toLowerCase();
    const adapter = adapterFor(host, location.pathname);
    const pageTitle = clean(document.title);

    let subject = pageTitle;
    let body = '';

    if (adapter === 'gmail') {
      subject = longestText(['h2.hP', '[data-thread-perm-id] h2']) || pageTitle;
      body = longestText(['div.a3s', '[data-message-id] .a3s', '[role="main"]']);
    } else if (adapter === 'outlook') {
      body = longestText([
        '[role="main"] [role="document"]',
        '[aria-label="Message body"]',
        '[role="main"]',
      ]);
    } else if (adapter === 'canvas') {
      body = longestText([
        '.user_content',
        '#assignment_show',
        '.ic-Layout-contentMain',
        '#content',
        '.announcements',
      ]);
    } else if (adapter === 'classroom') {
      body = longestText(['[role="main"]', 'main']);
    } else if (adapter === 'order') {
      body = longestText(['main', '[role="main"]', 'article', 'body']);
    } else {
      body = longestText(['article', 'main', '[role="main"]', 'body']);
    }

    const selection = clean(window.getSelection ? window.getSelection().toString() : '').slice(0, 4000);
    const structured = structuredData();
    const header = adapter === 'gmail' ? `${subject}\n` : '';
    const text = clean([header, body, structured].filter(Boolean).join('\n')).slice(0, MAX_TEXT);

    return {
      text,
      title: pageTitle || subject || null,
      url: location.href,
      adapter,
      selection,
    };
  }

  globalThis.__marginExtract = extract;
})();
