# Margin browser extension (Manifest V3)

Capture obligations from any page into Margin. Chrome and Edge.

## Load it unpacked

1. Open `chrome://extensions` (or `edge://extensions`).
2. Turn on **Developer mode**.
3. Click **Load unpacked** and pick this `extension` folder.

## Connect it

1. In Margin, open **Sources** and create an API token (copy it; it is shown once).
2. Click the Margin toolbar icon, enter your Margin URL (for example
   `https://your-app.vercel.app` or `http://localhost:3000`) and the token, then **Save**.

## What it does

- **Toolbar popup:** paste text and **Capture text**, or click **Capture this page** to send the page
  text, title, URL, and structured data (meta description, JSON-LD) for extraction. Proposed items
  show inline with **Confirm** and **Edit in Margin**.
- **Keyboard shortcut:** `Alt+Shift+M` opens the popup. Change it at `chrome://extensions/shortcuts`.
- **Context menu:** select text on a page, right-click, **Add to Margin**.
- **Side panel:** open it from the Chrome side panel menu to see the review queue and Today list.
- **Badge:** count of items due today plus items awaiting review.
- **Site adapters:** Gmail, Outlook web, Canvas, Google Classroom, and order-confirmation pages get
  cleaner text. Every other page falls back to the main article text.

## Permissions

`activeTab`, `scripting`, `storage`, `contextMenus`, `sidePanel`, `notifications`.

No blanket host permissions. Page text is read only when you click a capture action, and the
extension talks only to the Margin URL you enter.
