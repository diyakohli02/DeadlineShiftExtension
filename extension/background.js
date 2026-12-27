// DeadlineShift — Standalone Service Worker (MV3)
// Stores deadlines in chrome.storage.local and schedules reminders with chrome.alarms + chrome.notifications

const STORAGE_KEY = 'deadlineshift_events';

chrome.runtime.onMessage.addListener((message, sender, sendResponse) => {
  handleMessage(message)
    .then(res => sendResponse(res))
    .catch(err => sendResponse({ success: false, error: err.message }));
  return true;
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (!alarm.name.startsWith('ds_')) return;
  const [, eventId, hours] = alarm.name.split('_');
  const events = await getStoredEvents();
  const event = events.find(e => e.id === eventId);
  if (!event) return;

  const label = Number(hours) < 1 ? `${Math.round(Number(hours) * 60)}m` : `${hours}h`;
  chrome.notifications.create(alarm.name, {
    type: 'basic',
    iconUrl: 'icon.png',
    title: `⏰ DeadlineShift: ${event.event_name}`,
    message: `Due in ${label} (${new Date(event.deadline).toLocaleString()})`,
    buttons: [{ title: 'Snooze 5m' }],
    priority: 2,
  });
});

chrome.notifications.onButtonClicked.addListener((notificationId, buttonIndex) => {
  if (buttonIndex === 0 && notificationId.startsWith('ds_')) {
    chrome.alarms.create(notificationId, { delayInMinutes: 5 });
    chrome.notifications.clear(notificationId);
  }
});

function updateBadge(count) {
  chrome.action.setBadgeBackgroundColor({ color: '#1f1a17' });
  chrome.action.setBadgeText({ text: count > 0 ? String(count) : '' });
}

async function getStoredEvents() {
  const data = await chrome.storage.local.get(STORAGE_KEY);
  return Array.isArray(data[STORAGE_KEY]) ? data[STORAGE_KEY] : [];
}

async function saveStoredEvents(events) {
  await chrome.storage.local.set({ [STORAGE_KEY]: events });
}

function scheduleAlarmsForEvent(event) {
  const deadlineMs = new Date(event.deadline).getTime();
  if (Number.isNaN(deadlineMs)) return;

  const rawHours = event.remind_before_hours ?? event.reminder_hours;
  const hoursList = Array.isArray(rawHours) ? rawHours : [];
  for (const h of hoursList) {
    const triggerMs = deadlineMs - h * 3600 * 1000;
    if (triggerMs > Date.now()) {
      chrome.alarms.create(`ds_${event.id}_${h}`, { when: triggerMs });
    }
  }
}

async function clearAlarmsForEvent(eventId) {
  const alarms = await chrome.alarms.getAll();
  for (const alarm of alarms) {
    if (alarm.name.startsWith(`ds_${eventId}_`)) {
      await chrome.alarms.clear(alarm.name);
    }
  }
}

async function handleMessage(message) {
  const { type, payload, eventId } = message;

  if (type === 'CREATE_EVENT') {
    const events = await getStoredEvents();
    const newId = crypto.randomUUID();
    const newEvent = {
      id: newId,
      _id: newId,
      ...payload,
      created_at: new Date().toISOString(),
    };
    events.push(newEvent);
    events.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    await saveStoredEvents(events);
    scheduleAlarmsForEvent(newEvent);
    updateBadge(events.length);
    return { success: true, event: newEvent };
  }

  if (type === 'GET_EVENTS') {
    const events = await getStoredEvents();
    const now = Date.now();
    const upcoming = [];
    for (const e of events) {
      if (new Date(e.deadline).getTime() > now) {
        upcoming.push(e);
      } else {
        await clearAlarmsForEvent(e.id);
      }
    }
    if (upcoming.length !== events.length) {
      await saveStoredEvents(upcoming);
    }
    upcoming.sort((a, b) => new Date(a.deadline) - new Date(b.deadline));
    updateBadge(upcoming.length);
    return { success: true, events: upcoming };
  }

  if (type === 'DELETE_EVENT') {
    const events = await getStoredEvents();
    const filtered = events.filter(e => e.id !== eventId && e._id !== eventId);
    await saveStoredEvents(filtered);
    await clearAlarmsForEvent(eventId);
    updateBadge(filtered.length);
    return { success: true };
  }

  return { success: false, error: 'Unknown message type' };
}
