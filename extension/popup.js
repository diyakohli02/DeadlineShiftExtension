// ── DeadlineShift Popup ──────────────────────────────────────────────────────

let state = { apiUrl: '', apiKey: '' };

document.addEventListener('DOMContentLoaded', async () => {
  await initApp();
});

// ── Init ─────────────────────────────────────────────────────────────────────

async function initApp() {
  // Set min datetime to now
  const now = new Date();
  now.setMinutes(now.getMinutes() - now.getTimezoneOffset());
  el('input-deadline').min = now.toISOString().slice(0, 16);

  // Wire up events
  el('btn-submit').addEventListener('click', handleSubmit);

  el('btn-refresh').addEventListener('click', loadEvents);

  // Reminder pill toggles
  document.querySelectorAll('.reminder-pill').forEach(pill => {
    pill.addEventListener('click', () => pill.classList.toggle('active'));
  });

  // Load events
  loadEvents();
}

// ── Settings ──────────────────────────────────────────────────────────────────

function openSettings() {
  const panel = el('settings-panel');
  panel.classList.add('open');
  panel.setAttribute('aria-hidden', 'false');
}

function closeSettings() {
  const panel = el('settings-panel');
  panel.classList.remove('open');
  panel.setAttribute('aria-hidden', 'true');
}

async function saveSettings() {
  const apiUrl = el('setting-api-url').value.trim().replace(/\/$/, '');
  const apiKey = el('setting-api-key').value.trim();

  if (!apiUrl) { showToast('API URL is required', 'error'); return; }

  await chrome.storage.local.set({ apiUrl, apiKey });
  state.apiUrl = apiUrl;
  state.apiKey = apiKey;

  closeSettings();
  showToast('Settings saved!', 'success');
  loadEvents();
}

// ── Form Submit ───────────────────────────────────────────────────────────────

async function handleSubmit() {
  const eventName = el('input-event-name').value.trim();
  const deadline  = el('input-deadline').value;


  const reminders = [...document.querySelectorAll('.reminder-pill.active')]
    .map(p => parseFloat(p.dataset.hours));

  if (!eventName)           return showToast('Event name is required', 'error');
  if (!deadline)            return showToast('Deadline is required', 'error');

  if (reminders.length === 0) return showToast('Select at least one reminder time', 'error');




  const payload = {
    event_name: eventName,
    deadline: new Date(deadline).toISOString(),

    remind_before_hours: reminders,
  };

  setLoading(true);
  console.log('Popup: Sending CREATE_EVENT message to background');
  const response = await chrome.runtime.sendMessage({
    type: 'CREATE_EVENT',
    apiUrl: state.apiUrl,
    apiKey: state.apiKey,
    payload,
  });
  console.log('Popup: Received response from background:', response);
  setLoading(false);

  if (response.success) {
    showToast('Deadline saved! Reminders scheduled ✓', 'success');
    resetForm();
    loadEvents();
  } else {
    showToast(response.error || 'Failed to save', 'error');
  }
}

function setLoading(loading) {
  el('btn-submit').disabled = loading;
  el('btn-submit-text').textContent = loading ? 'Saving...' : 'Save Deadline';
  el('btn-submit-spinner').style.display = loading ? 'inline-block' : 'none';
}

function resetForm() {
  el('input-event-name').value = '';
  el('input-deadline').value = '';
  // Reset to default active pills
  document.querySelectorAll('.reminder-pill').forEach(pill => {
    const h = parseInt(pill.dataset.hours);
    pill.classList.toggle('active', [72, 48, 24, 2].includes(h));
  });
}

// ── Events List ───────────────────────────────────────────────────────────────

async function loadEvents() {

  el('events-container').innerHTML = `
    <div class="loading-events">
      <div class="spinner" style="width:16px;height:16px;margin:0 auto;"></div>
      <span>Loading events...</span>
    </div>`;

  const response = await chrome.runtime.sendMessage({
    type: 'GET_EVENTS',
    apiUrl: state.apiUrl,
    apiKey: state.apiKey,
  });

  if (!response.success) {
    el('events-container').innerHTML = `<div class="error-state">⚠️ Could not reach backend</div>`;
    return;
  }

  if (!response.events || response.events.length === 0) {
    el('events-container').innerHTML = `
      <div class="empty-state">
        <span class="empty-icon">🎯</span>
        <span>No deadlines yet. Add one above!</span>
      </div>`;
    return;
  }

  renderEvents(response.events);
}

function renderEvents(events) {
  const container = el('events-container');
  container.innerHTML = '';

  // Sort by deadline soonest first
  const sorted = [...events].sort((a, b) => new Date(a.deadline) - new Date(b.deadline));

  sorted.forEach(event => {
    const card = createEventCard(event);
    container.appendChild(card);
  });
}

function createEventCard(event) {
  const card = document.createElement('div');
  card.className = 'event-card';
  card.id = `event-card-${event._id}`;

  const deadline = new Date(event.deadline);
  const { label, cls } = getTimeLabel(deadline);

  card.innerHTML = `
    <div class="event-card-content">
      <div class="event-info">
        <div class="event-name" title="${escapeHtml(event.event_name)}">${escapeHtml(event.event_name)}</div>
        <div class="event-deadline">${formatDate(deadline)}</div>
      </div>
      <div class="event-right">
        <span class="time-badge ${cls}">${label}</span>
        <button class="btn-delete" data-id="${event._id}" aria-label="Delete event" title="Delete">✕</button>
      </div>
    </div>`;

  card.querySelector('.btn-delete').addEventListener('click', () => deleteEvent(event._id));
  return card;
}

async function deleteEvent(id) {
  const response = await chrome.runtime.sendMessage({
    type: 'DELETE_EVENT',
    apiUrl: state.apiUrl,
    apiKey: state.apiKey,
    eventId: id,
  });

  if (response.success) {
    const card = document.getElementById(`event-card-${id}`);
    if (card) {
      card.style.animation = 'fadeOut 0.3s ease forwards';
      setTimeout(() => card.remove(), 300);
    }
    showToast('Event deleted', 'success');
  } else {
    showToast('Failed to delete', 'error');
  }
}

// ── Helpers ───────────────────────────────────────────────────────────────────

function getTimeLabel(deadline) {
  const diff = deadline - Date.now();
  if (diff < 0) return { label: 'Overdue', cls: 'overdue' };
  const h = Math.floor(diff / 3_600_000);
  const d = Math.floor(h / 24);
  const label = d > 0 ? `${d}d ${h % 24}h left` : h > 0 ? `${h}h left` : `${Math.ceil(diff / 60_000)}m left`;
  const cls = h < 6 ? 'urgent' : '';
  return { label, cls };
}

function formatDate(d) {
  // Check if d is a valid Date object, if not, try to parse it
  const date = d instanceof Date ? d : new Date(d);
  
  return date.toLocaleString('en-US', {
    month: 'short', 
    day: 'numeric', 
    year: 'numeric',
    hour: 'numeric', 
    minute: '2-digit',
    hour12: true
  });
}

function escapeHtml(str) {
  return str.replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
}

function showToast(msg, type = 'info') {
  const t = el('toast');
  t.textContent = msg;
  t.className = `toast toast-${type} show`;
  clearTimeout(t._timer);
  t._timer = setTimeout(() => t.classList.remove('show'), 3000);
}

function el(id) { return document.getElementById(id); }
