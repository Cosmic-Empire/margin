/* Margin popup: setup, capture this page, capture text, confirm inline. */

const KIND_LABELS = {
  deadline: 'Deadline',
  event: 'Event',
  payment: 'Payment',
  return: 'Return',
  renewal: 'Renewal',
  followup: 'Follow-up',
  promise: 'Promise',
  errand: 'Errand',
  read_later: 'Read later',
};

const $ = (id) => document.getElementById(id);
let settings = { url: '', token: '' };

async function loadSettings() {
  const stored = await chrome.storage.local.get(['marginUrl', 'marginToken']);
  settings = {
    url: String(stored.marginUrl || '').trim().replace(/\/+$/, ''),
    token: String(stored.marginToken || '').trim(),
  };
  return settings;
}

function localTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

function api(pathname, options = {}) {
  return fetch(`${settings.url}${pathname}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${settings.token}`,
      ...(options.headers || {}),
    },
  });
}

function readJson(response) {
  return response.json().catch(() => null);
}

function formatDue(iso) {
  if (!iso) return 'No date';
  const date = new Date(iso);
  if (Number.isNaN(date.getTime())) return 'No date';
  try {
    return new Intl.DateTimeFormat('en-US', {
      timeZone: localTimezone(),
      month: 'short',
      day: 'numeric',
      hour: 'numeric',
      minute: '2-digit',
    }).format(date);
  } catch {
    return date.toLocaleString();
  }
}

function setStatus(text) {
  $('msg').textContent = text || '';
}

function showSetup(show) {
  $('setup').hidden = !show;
  $('main').hidden = show;
  if (show) {
    $('url').value = settings.url || '';
    $('token').value = settings.token || '';
  }
}

function updateFooterLinks() {
  $('open-today').href = `${settings.url}/today`;
  $('open-inbox').href = `${settings.url}/inbox`;
}

async function refreshCounts() {
  try {
    const response = await api('/api/extension/state');
    if (response.status === 401) {
      setStatus('The API token is not valid. Open Settings and paste a new token.');
      return;
    }
    if (!response.ok) return;
    const state = await readJson(response);
    if (!state) return;
    $('counts').hidden = false;
    $('counts').textContent = `${state.reviewCount || 0} to review · ${state.dueTodayCount || 0} due today`;
  } catch {
    // Counts are optional; capture will show any connection error.
  }
}

function renderItems(items) {
  const root = $('results');
  root.replaceChildren();

  for (const item of items) {
    const wrap = document.createElement('div');
    wrap.className = 'item';

    const title = document.createElement('div');
    title.className = 'item-title';
    title.textContent = item.title || 'Item';
    wrap.appendChild(title);

    const meta = document.createElement('div');
    meta.className = 'item-meta';
    const parts = [KIND_LABELS[item.kind] || item.kind, formatDue(item.dueAt)];
    if (typeof item.confidence === 'number' && item.confidence < 0.7) parts.push('Check');
    meta.textContent = parts.join(' · ');
    wrap.appendChild(meta);

    const actions = document.createElement('div');
    actions.className = 'item-actions';

    if (item.status === 'proposed' || item.id) {
      const confirmBtn = document.createElement('button');
      confirmBtn.type = 'button';
      confirmBtn.className = 'primary small';
      confirmBtn.textContent = 'Confirm';
      confirmBtn.addEventListener('click', async () => {
        confirmBtn.disabled = true;
        try {
          const response = await api(`/api/items/${item.id}`, {
            method: 'PATCH',
            body: JSON.stringify({ action: 'confirm' }),
          });
          if (!response.ok) {
            const data = await readJson(response);
            confirmBtn.disabled = false;
            confirmBtn.textContent = 'Retry';
            setStatus((data && data.error) || 'Could not confirm that item.');
            return;
          }
          confirmBtn.replaceWith(Object.assign(document.createElement('span'), {
            className: 'confirmed',
            textContent: 'Confirmed',
          }));
          chrome.runtime.sendMessage({ type: 'refresh-badge' }).catch(() => {});
          refreshCounts();
        } catch {
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Retry';
          setStatus('Could not reach Margin.');
        }
      });
      actions.appendChild(confirmBtn);
    }

    const open = document.createElement('a');
    open.href = `${settings.url}/items/${item.id}`;
    open.target = '_blank';
    open.rel = 'noreferrer';
    open.textContent = 'Edit in Margin';
    actions.appendChild(open);

    wrap.appendChild(actions);
    root.appendChild(wrap);
  }
}

async function submitCapture(payload) {
  setStatus('Reading...');
  $('results').replaceChildren();
  try {
    const response = await api('/api/capture', {
      method: 'POST',
      body: JSON.stringify({
        ...payload,
        source: 'extension',
        timezone: localTimezone(),
      }),
    });
    const data = await readJson(response);
    if (!response.ok) {
      setStatus((data && data.error) || 'Could not capture that. Please try again.');
      return;
    }
    const saved = Number(data && data.saved) || 0;
    const duplicates = Number(data && data.duplicates) || 0;
    if (saved > 0) setStatus(`Saved ${saved} ${saved === 1 ? 'item' : 'items'} for review.`);
    else if (duplicates > 0) setStatus('That is already in your list.');
    else setStatus('Nothing to save from that.');
    renderItems((data && data.items) || []);
    $('text').value = '';
    chrome.runtime.sendMessage({ type: 'refresh-badge' }).catch(() => {});
    refreshCounts();
  } catch {
    setStatus('Could not reach Margin. Check your connection and the URL in Settings.');
  }
}

async function capturePage() {
  setStatus('Reading this page...');
  $('results').replaceChildren();
  try {
    const [tab] = await chrome.tabs.query({ active: true, currentWindow: true });
    if (!tab || !tab.id || !tab.url || !/^https?:/i.test(tab.url)) {
      setStatus('Margin can only read normal web pages.');
      return;
    }
    await chrome.scripting.executeScript({ target: { tabId: tab.id }, files: ['content/extract.js'] });
    const [injection] = await chrome.scripting.executeScript({
      target: { tabId: tab.id },
      func: () => (globalThis.__marginExtract ? globalThis.__marginExtract() : null),
    });
    const extracted = injection && injection.result;
    if (!extracted || !extracted.text) {
      setStatus('No readable text on this page. Paste the text instead.');
      return;
    }
    await submitCapture({
      text: extracted.text,
      url: extracted.url || tab.url,
      title: extracted.title || tab.title || null,
    });
  } catch {
    setStatus('Margin cannot read this page. Paste the text instead.');
  }
}

$('setup-toggle').addEventListener('click', () => {
  showSetup($('setup').hidden);
});

$('save').addEventListener('click', async () => {
  const url = $('url').value.trim().replace(/\/+$/, '');
  const token = $('token').value.trim();
  const msg = $('setup-msg');
  if (!url || !token) {
    msg.textContent = 'Add both the Margin URL and a token.';
    return;
  }
  const previous = settings;
  settings = { url, token };
  msg.textContent = 'Checking...';
  try {
    const response = await api('/api/extension/state');
    if (!response.ok) {
      settings = previous;
      const data = await readJson(response);
      msg.textContent = (data && data.error) || 'Could not connect. Check the URL and token.';
      return;
    }
    await chrome.storage.local.set({ marginUrl: url, marginToken: token });
    msg.textContent = '';
    showSetup(false);
    updateFooterLinks();
    await refreshCounts();
    chrome.runtime.sendMessage({ type: 'refresh-badge' }).catch(() => {});
  } catch {
    settings = previous;
    msg.textContent = 'Could not reach that URL.';
  }
});

$('open-sources').addEventListener('click', () => {
  const url = $('url').value.trim().replace(/\/+$/, '');
  if (!url) {
    $('setup-msg').textContent = 'Enter your Margin URL first.';
    return;
  }
  chrome.tabs.create({ url: `${url}/sources` });
});

$('capture-page').addEventListener('click', capturePage);

$('capture-text').addEventListener('click', () => {
  const text = $('text').value.trim();
  if (!text) {
    setStatus('Paste some text first.');
    $('text').focus();
    return;
  }
  submitCapture({ text });
});

async function init() {
  await loadSettings();
  if (!settings.url || !settings.token) {
    showSetup(true);
    return;
  }
  showSetup(false);
  updateFooterLinks();
  refreshCounts();
}

init();
