/**
 * SuperModPilot Dashboard — Frontend Logic
 *
 * Communicates with the server API endpoints to display
 * mod queue items, scan history, and dashboard stats.
 */

// ---------------------------------------------------------------------------
// State
// ---------------------------------------------------------------------------

let queueItems = [];
let scanHistory = [];
let currentFilter = 'all';

// ---------------------------------------------------------------------------
// Init
// ---------------------------------------------------------------------------

document.addEventListener('DOMContentLoaded', () => {
  refreshAll();
  // Auto-refresh every 30 seconds
  setInterval(refreshAll, 30000);
});

// ---------------------------------------------------------------------------
// Data fetching
// ---------------------------------------------------------------------------

async function refreshAll() {
  await Promise.all([
    loadStats(),
    loadQueue(),
    loadHistory(),
  ]);
}

async function loadStats() {
  try {
    const res = await fetch('/api/dashboard/stats');
    const data = await res.json();

    if (data.ok && data.stats) {
      const s = data.stats;

      document.getElementById('stat-queue').textContent = s.queueSize;
      document.getElementById('stat-triggers').textContent =
        s.settings.triggersEnabled ? 'On' : 'Off';
      document.getElementById('stat-auto-remove').textContent = s.settings.autoRemoveThreshold;
      document.getElementById('stat-auto-report').textContent = s.settings.autoReportThreshold;

      // Last sweep
      if (s.lastSweepTs) {
        document.getElementById('stat-sweep').textContent = timeAgo(s.lastSweepTs);
      } else {
        document.getElementById('stat-sweep').textContent = 'Never';
      }

      // API status
      const dot = document.getElementById('api-status');
      const label = document.getElementById('api-label');
      if (s.apiKeyConfigured) {
        dot.className = 'status-dot active';
        label.textContent = 'AI Active';
      } else {
        dot.className = 'status-dot inactive';
        label.textContent = 'Heuristics Only';
      }

      // Queue badge
      const badge = document.getElementById('queue-badge');
      badge.textContent = s.queueSize;
      badge.className = s.queueSize === 0 ? 'badge zero' : 'badge';
    }
  } catch (err) {
    console.error('Failed to load stats:', err);
  }
}

async function loadQueue() {
  try {
    const res = await fetch('/api/dashboard/queue');
    const data = await res.json();

    if (data.ok) {
      queueItems = data.items || [];
      renderQueue();
    }
  } catch (err) {
    console.error('Failed to load queue:', err);
  }
}

async function loadHistory() {
  try {
    const res = await fetch('/api/dashboard/recent-scans');
    const data = await res.json();

    if (data.ok) {
      scanHistory = data.scans || [];
      renderHistory();
    }
  } catch (err) {
    console.error('Failed to load history:', err);
  }
}

// ---------------------------------------------------------------------------
// Rendering
// ---------------------------------------------------------------------------

function renderQueue() {
  const container = document.getElementById('queue-list');
  const filtered = filterItems(queueItems, currentFilter);

  if (filtered.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">✅</div>
        <p>No flagged items in the queue</p>
        <p class="empty-sub">Items flagged by triggers and sweeps will appear here</p>
      </div>
    `;
    return;
  }

  container.innerHTML = filtered.map(item => renderQueueItem(item)).join('');
}

function renderQueueItem(item) {
  const scoreClass = item.score >= 80 ? 'high' : item.score >= 40 ? 'medium' : 'low';
  const reasons = (item.reasons || []).map(r => {
    const tagClass = getReasonClass(r);
    return `<span class="reason-tag ${tagClass}">${escapeHtml(r)}</span>`;
  }).join('');

  const time = item.timestamp ? timeAgo(item.timestamp) : '';

  return `
    <div class="queue-item" data-id="${escapeHtml(item.id)}">
      <div class="queue-item-header">
        <span class="queue-item-type">${escapeHtml(item.type)}</span>
        <span class="queue-item-id">${escapeHtml(item.id)}</span>
      </div>
      <div class="queue-item-body">
        <div class="queue-item-reasons">${reasons}</div>
        <div class="score-badge ${scoreClass}">${item.score}</div>
      </div>
      <div class="queue-item-header">
        <span class="queue-item-time">${time}</span>
        <div class="queue-item-actions">
          <button class="btn btn-sm btn-approve" onclick="takeAction('${item.type}', '${item.id}', 'approve')">
            ✓ Approve
          </button>
          <button class="btn btn-sm btn-remove" onclick="takeAction('${item.type}', '${item.id}', 'remove')">
            ✕ Remove
          </button>
          <button class="btn btn-sm btn-lock" onclick="takeAction('${item.type}', '${item.id}', 'lock')">
            🔒 Lock
          </button>
          <button class="btn btn-sm btn-dismiss" onclick="dismissItem('${item.id}')">
            Dismiss
          </button>
        </div>
      </div>
    </div>
  `;
}

function renderHistory() {
  const container = document.getElementById('history-list');

  if (scanHistory.length === 0) {
    container.innerHTML = `
      <div class="empty-state">
        <div class="empty-icon">📋</div>
        <p>No scan history yet</p>
        <p class="empty-sub">Scans from triggers, sweeps, and manual actions will appear here</p>
      </div>
    `;
    return;
  }

  container.innerHTML = scanHistory.map(scan => {
    const scoreClass = scan.score >= 80 ? 'high' : scan.score >= 40 ? 'medium' : 'low';
    const status = scan.flagged ? '🚩' : '✅';
    const reasons = (scan.reasons || []).map(r =>
      `<span class="reason-tag ${getReasonClass(r)}">${escapeHtml(r)}</span>`
    ).join('');
    const time = scan.timestamp ? timeAgo(scan.timestamp) : '';

    return `
      <div class="queue-item">
        <div class="queue-item-header">
          <span class="queue-item-type">${status} ${escapeHtml(scan.type || 'unknown')}</span>
          <span class="queue-item-time">${time}</span>
        </div>
        <div class="queue-item-body">
          <div class="queue-item-reasons">${reasons || '<span class="reason-tag">clean</span>'}</div>
          <div class="score-badge ${scoreClass}">${scan.score}</div>
        </div>
      </div>
    `;
  }).join('');
}

// ---------------------------------------------------------------------------
// Actions
// ---------------------------------------------------------------------------

async function takeAction(type, id, action) {
  const btn = event.target;
  btn.disabled = true;
  btn.textContent = '...';

  try {
    const res = await fetch('/api/dashboard/action', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ type, id, action }),
    });
    const data = await res.json();

    if (data.ok) {
      // Remove item from local state and re-render
      queueItems = queueItems.filter(item => item.id !== id);
      renderQueue();
      await loadStats();
    } else {
      btn.disabled = false;
      btn.textContent = 'Failed';
    }
  } catch (err) {
    console.error('Action failed:', err);
    btn.disabled = false;
    btn.textContent = 'Error';
  }
}

async function dismissItem(id) {
  try {
    await fetch('/api/dashboard/dismiss', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ id }),
    });

    queueItems = queueItems.filter(item => item.id !== id);
    renderQueue();
    await loadStats();
  } catch (err) {
    console.error('Dismiss failed:', err);
  }
}

// ---------------------------------------------------------------------------
// UI helpers
// ---------------------------------------------------------------------------

function switchTab(tabName) {
  document.querySelectorAll('.tab').forEach(t => t.classList.remove('active'));
  document.querySelectorAll('.tab-content').forEach(t => t.classList.remove('active'));

  document.querySelector(`[data-tab="${tabName}"]`).classList.add('active');
  document.getElementById(`tab-${tabName}`).classList.add('active');
}

function filterQueue() {
  currentFilter = document.getElementById('queue-filter').value;
  renderQueue();
}

function filterItems(items, filter) {
  if (filter === 'high') return items.filter(i => i.score >= 80);
  if (filter === 'medium') return items.filter(i => i.score >= 40 && i.score < 80);
  return items;
}

function getReasonClass(reason) {
  const r = reason.toLowerCase();
  if (r.includes('spam')) return 'spam';
  if (r.includes('hate') || r.includes('harassment') || r.includes('toxic')) return 'hate';
  return '';
}

function timeAgo(timestamp) {
  const seconds = Math.floor((Date.now() - timestamp) / 1000);
  if (seconds < 60) return 'just now';
  if (seconds < 3600) return Math.floor(seconds / 60) + 'm ago';
  if (seconds < 86400) return Math.floor(seconds / 3600) + 'h ago';
  return Math.floor(seconds / 86400) + 'd ago';
}

function escapeHtml(str) {
  const div = document.createElement('div');
  div.textContent = str || '';
  return div.innerHTML;
}
