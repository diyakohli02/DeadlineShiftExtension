# DeadlineShift ⏰

A minimalist **cognitive offloader** Chrome extension — add a deadline in your browser, walk away, and get reminded via desktop notifications.

**100% standalone:** No backend, no database, no `.env` setup required.

---

## Quick Start

1. Download or clone this repository.
2. Open Chrome and go to `chrome://extensions/`.
3. Enable **Developer mode** (top-right toggle).
4. Click **Load unpacked** and select the `extension/` folder.
5. Pin **DeadlineShift** to your toolbar and start adding deadlines!

---

## Features

- **Local Storage:** Deadlines are saved locally in Chrome (`chrome.storage.local`).
- **Smart Alarms:** Schedule reminders (`72h`, `48h`, `24h`, `12h`, `2h`, `3m`) before any deadline using `chrome.alarms`.
- **Desktop Notifications:** Get native browser notifications with a **Snooze 5m** button.
- **Toolbar Badge:** Shows the count of your upcoming deadlines right on the extension icon.
- **Auto-Cleanup:** Overdue deadlines are automatically cleared when you refresh.

---

## Tech Stack

- Chromium Manifest V3 (`HTML` / `CSS` / `JavaScript`)
- Chrome APIs: `chrome.storage.local`, `chrome.alarms`, `chrome.notifications`, `chrome.action`
