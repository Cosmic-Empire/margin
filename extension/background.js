/* Margin extension service worker: context menu, badge, and notifications. */

const ICON = 'icons/icon128.png';

function localTimezone() {
  try {
    return Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC';
  } catch {
    return 'UTC';
  }
}

async function getSettings() {
  const stored = await chrome.storage.local.get(['marginUrl', 'marginToken']);
  return {
    url: String(stored.marginUrl || '').trim().replace(/\/+$/, ''),
    token: String(stored.marginToken || '').trim(),
  };
}

async function apiFetch(pathname, options = {}) {
  const { url, token } = await getSettings();
  if (!url || !token) throw new Error('Open the Margin extension and connect it with an API token first.');
  return fetch(`${url}${pathname}`, {
    ...options,
    headers: {
      'content-type': 'application/json',
      authorization: `Bearer ${token}`,
      ...(options.headers || {}),
    },
  });
}

function notify(title, message) {
  try {
    chrome.notifications.create(`margin-${Date.now()}`, {
      type: 'basic',
      iconUrl: chrome.runtime.getURL(ICON),
      title,
      message,
    });
  } catch {
    // Notifications are a convenience only.
  }
}

async function updateBadge() {
  try {
    const { url, token } = await getSettings();
    if (!url || !token) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }
    const response = await apiFetch('/api/extension/state');
    if (!response.ok) {
      await chrome.action.setBadgeText({ text: '' });
      return;
    }
    const state = await response.json();
    const total = (state.reviewCount || 0) + (state.dueTodayCount || 0);
    await chrome.action.setBadgeText({
      text: total > 0 ? (total > 99 ? '99+' : String(total)) : '',
    });
    await chrome.action.setBadgeBackgroundColor({ color: '#0A0A0A' });
    if (chrome.action.setBadgeTextColor) {
      await chrome.action.setBadgeTextColor({ color: '#FAFAFA' });
    }
  } catch {
    await chrome.action.setBadgeText({ text: '' });
  }
}

chrome.runtime.onInstalled.addListener(() => {
  chrome.contextMenus.removeAll(() => {
    chrome.contextMenus.create({
      id: 'margin-add-selection',
      title: 'Add to Margin',
      contexts: ['selection'],
    });
  });
  updateBadge();
});

chrome.runtime.onStartup.addListener(() => {
  updateBadge();
});

chrome.contextMenus.onClicked.addListener(async (info, tab) => {
  if (info.menuItemId !== 'margin-add-selection') return;
  const text = String(info.selectionText || '').trim();
  if (!text) return;

  try {
    const response = await apiFetch('/api/capture', {
      method: 'POST',
      body: JSON.stringify({
        text,
        url: tab && tab.url ? tab.url : null,
        title: tab && tab.title ? tab.title : null,
        source: 'extension',
        timezone: localTimezone(),
      }),
    });
    const data = await response.json().catch(() => null);
    if (!response.ok) {
      notify('Margin could not capture that', (data && data.error) || 'Please try again.');
      return;
    }
    const saved = Number(data && data.saved) || 0;
    notify(
      'Margin',
      saved > 0
        ? `Saved ${saved} ${saved === 1 ? 'item' : 'items'} for review.`
        : 'Nothing new to save. That may already be in your list.',
    );
    updateBadge();
  } catch (error) {
    notify(
      'Margin could not capture that',
      error instanceof Error ? error.message : 'Could not reach Margin.',
    );
  }
});

chrome.runtime.onMessage.addListener((message, _sender, sendResponse) => {
  if (message && message.type === 'refresh-badge') {
    updateBadge().then(() => sendResponse({ ok: true }));
    return true;
  }
  return undefined;
});

chrome.tabs.onActivated.addListener(() => {
  updateBadge();
});

chrome.windows.onFocusChanged.addListener(() => {
  updateBadge();
});
