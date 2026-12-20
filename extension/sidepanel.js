/* Margin side panel: review queue and Today list while browsing. */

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

function renderList(rootId, items, options) {
  const root = $(rootId);
  root.replaceChildren();
  if (!items || items.length === 0) {
    const empty = document.createElement('p');
    empty.className = 'muted';
    empty.textContent = options.empty;
    root.appendChild(empty);
    return;
  }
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
    if (options.confirm) {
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
            confirmBtn.disabled = false;
            confirmBtn.textContent = 'Retry';
            return;
          }
          wrap.remove();
          chrome.runtime.sendMessage({ type: 'refresh-badge' }).catch(() => {});
        } catch {
          confirmBtn.disabled = false;
          confirmBtn.textContent = 'Retry';
        }
      });
      actions.appendChild(confirmBtn);
    }
    const open = document.createElement('a');
    open.href = `${settings.url}/items/${item.id}`;
    open.target = '_blank';
    open.rel = 'noreferrer';
    open.textContent = 'Open';
    actions.appendChild(open);
    wrap.appendChild(actions);
    root.appendChild(wrap);
  }
}

async function refresh() {
  const msg = $('msg');
  if (!settings.url || !settings.token) {
    msg.textContent = 'Open the Margin popup and connect it with an API token.';
    renderList('review', [], { empty: 'Not connected.' });
    renderList('today', [], { empty: 'Not connected.' });
    return;
  }
  msg.textContent = '';
  try {
    const response = await api('/api/extension/state');
    const state = await response.json().catch(() => null);
    if (!response.ok || !state) {
      msg.textContent = (state && state.error) || 'Could not load Margin.';
      return;
    }
    renderList('review', state.review, { empty: 'Nothing to review.', confirm: true });
    renderList('today', state.today, { empty: 'Nothing due today.' });
  } catch {
    msg.textContent = 'Could not reach Margin.';
  }
}

async function init() {
  await loadSettings();
  $('open-today').href = `${settings.url || '#'}/today`;
  $('open-inbox').href = `${settings.url || '#'}/inbox`;
  $('open-settings').href = `${settings.url || '#'}/settings`;
  await refresh();
}

$('refresh').addEventListener('click', refresh);
init();
setInterval(refresh, 60000);
