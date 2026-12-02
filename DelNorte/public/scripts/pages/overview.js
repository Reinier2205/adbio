/**
 * Overview Page
 */

async function renderOverviewPage() {
    const user = auth.getCurrentUser();
    const container = document.getElementById('page-container');

    container.innerHTML = `
        <div class="ov-hero">
            <div class="ov-hero-left">
                <h1>Welcome back, ${user.name}!</h1>
                <p class="ov-hero-sub">Camino del Norte &mdash; <span id="ov-days">...</span> days to go</p>
            </div>
            <div class="ov-phase-card" id="ov-phase-card">
                <div class="ov-phase-pill" id="ov-phase-pill">Loading...</div>
            </div>
        </div>

        <section class="ov-section">
            <h2 class="ov-section-title">Strava</h2>
            <div id="ov-strava-card"><div class="ov-loading">Loading...</div></div>
        </section>

        <section class="ov-section">
            <h2 class="ov-section-title">Camino Readiness</h2>
            <div id="ov-readiness-card"><div class="ov-loading">Loading...</div></div>
        </section>

        <section class="ov-section">
            <h2 class="ov-section-title">Team totals &mdash; all time</h2>
            <div id="ov-totals"><div class="ov-loading">Loading...</div></div>
        </section>

        <section class="ov-section">
            <h2 class="ov-section-title">This week &mdash; the team</h2>
            <div id="ov-week"><div class="ov-loading">Loading...</div></div>
        </section>

        <section class="ov-section">
            <div class="ov-section-header">
                <h2 class="ov-section-title">My activities</h2>
                <button class="ov-log-btn" data-navigate="log-progress">+ Log activity</button>
            </div>
            <div id="ov-my-activities"><div class="ov-loading">Loading...</div></div>
        </section>
    `;

    document.getElementById('ov-days').textContent = getDaysUntilCamino();
    const phase = getCurrentPhase();
    document.getElementById('ov-phase-pill').textContent = phase.name + ' phase';
    document.getElementById('ov-phase-card').innerHTML = `
        <div class="ov-phase-pill">${phase.name} phase</div>
        <p class="ov-phase-desc">${phase.description}</p>
        <p class="ov-phase-weekly"><strong>Weekly:</strong> ${phase.weeklyStructure}</p>
        <p class="ov-phase-link">Tap to see full plan &rarr;</p>
    `;
    document.getElementById('ov-phase-card').style.cursor = 'pointer';
    document.getElementById('ov-phase-card').addEventListener('click', () => {
        router.navigate('training-plan');
        document.querySelectorAll('.nav-link').forEach(l => l.classList.remove('active'));
        const link = document.querySelector('.nav-link[data-page=training-plan]');
        if (link) link.classList.add('active');
    });

<<<<<<< Updated upstream
=======
    // Load Strava status card
    loadStravaCard();

    // Load readiness score card (Req 5.5)
    loadReadinessCard();

    // Build name -> id map so team names are tappable
    try {
        const travelers = await api.getTravelers();
        _nameToId = {};
        (travelers || []).forEach(t => { _nameToId[t.name] = t.id; });
    } catch (e) {
        console.error('Travelers load error:', e);
        _nameToId = {};
    }

>>>>>>> Stashed changes
    try {
        const [allActivities, dashboard] = await Promise.all([
            api.getActivities(),
            api.getDashboard()
        ]);
        renderAllTimeTotals(allActivities);
        renderWeekTable(dashboard);
    } catch (e) {
        console.error('Overview group error:', e);
        document.getElementById('ov-totals').innerHTML = '<p class="ov-error">Could not load team data.</p>';
        document.getElementById('ov-week').innerHTML   = '<p class="ov-error">Could not load week data.</p>';
    }

    try {
        const mine = await api.getActivities(user.id);
        renderMyActivities(mine);
    } catch (e) {
        console.error('Overview my-activities error:', e);
        document.getElementById('ov-my-activities').innerHTML = '<p class="ov-error">Could not load your activities.</p>';
    }
}

/* -------------------------------------------------------
   All-time totals: one row per person, sorted by km
------------------------------------------------------- */
function renderAllTimeTotals(activities) {
    const NAMES = ['Reinier', 'Drikkie', 'Annatjie', 'Letitia'];
    const stats = {};
    NAMES.forEach(n => { stats[n] = { count: 0, km: 0, min: 0 }; });

    (activities || []).forEach(a => {
        const name = a.travelers && a.travelers.name;
        if (name && stats[name]) {
            stats[name].count++;
            stats[name].km  += parseFloat(a.distance_km || 0);
            stats[name].min += parseInt(a.duration_min  || 0);
        }
    });

    const sorted = NAMES.slice().sort((a, b) => stats[b].km - stats[a].km);

    let rows = '';
    sorted.forEach((name, idx) => {
        const s   = stats[name];
        const hrs = Math.floor(s.min / 60);
        const min = s.min % 60;
        const dur = s.min > 0 ? (hrs > 0 ? hrs + 'h ' + min + 'm' : min + 'm') : '&mdash;';
        const isLeader = idx === 0 && s.km > 0;
        rows += `
            <tr class="${isLeader ? 'ov-leader' : ''}">
                <td>${name}</td>
                <td class="ov-num">${s.count}</td>
                <td class="ov-num">${s.km.toFixed(1)}</td>
                <td class="ov-num">${dur}</td>
            </tr>
        `;
    });

    document.getElementById('ov-totals').innerHTML = `
        <div class="ov-table-wrap">
            <table class="ov-table ov-auto-table">
                <thead><tr>
                    <th>Traveller</th>
                    <th class="ov-th-num">Activities</th>
                    <th class="ov-th-num">Km</th>
                    <th class="ov-th-num">Time trained</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>
    `;
}

/* -------------------------------------------------------
   This week table
------------------------------------------------------- */
function renderWeekTable(dashboard) {
    const NAMES = ['Reinier', 'Drikkie', 'Annatjie', 'Letitia'];
    const stats = dashboard.userStats || {};

    let rows = '';
    NAMES.forEach(name => {
        const s       = stats[name] || {};
        const walks   = s.walking_count    || 0;
        const pilates = s.pilates_count    || 0;
        const other   = s.other_activities || 0;
        const total   = walks + pilates + other;
        const km      = parseFloat(s.walking_km || 0).toFixed(1);

        let breakdown = '';
        if (walks)   breakdown += '<span class="ov-badge ov-badge-walk">Walk ' + walks + '</span>';
        if (pilates) breakdown += '<span class="ov-badge ov-badge-pilates">Pilates ' + pilates + '</span>';
        if (other)   breakdown += '<span class="ov-badge ov-badge-other">Other ' + other + '</span>';
        if (!total)  breakdown  = '<span class="ov-badge ov-badge-none">Rest week</span>';

        rows += `
            <tr>
                <td>${name}</td>
                <td class="ov-num">${total}</td>
                <td class="ov-num">${km}</td>
                <td class="ov-td-badges">${breakdown}</td>
            </tr>
        `;
    });

    document.getElementById('ov-week').innerHTML = `
        <div class="ov-table-wrap">
            <table class="ov-table ov-auto-table">
                <thead><tr>
                    <th>Traveller</th>
                    <th class="ov-th-num">Activities</th>
                    <th class="ov-th-num">Km</th>
                    <th>Breakdown</th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>
    `;
}

/* -------------------------------------------------------
   My activities detail table  (shared helper)
   containerId  — DOM id to render into
   activities   — array
   onRefresh    — async fn() to reload the list after edit/delete
------------------------------------------------------- */
function renderActivityTable(containerId, activities, onRefresh) {
    const el = document.getElementById(containerId);

    if (!activities || activities.length === 0) {
        el.innerHTML = `
            <div class="ov-empty">
                <p>No activities yet. Start logging your training!</p>
                <button class="ov-log-btn" data-navigate="log-progress">Log your first activity</button>
            </div>`;
        return;
    }

    // Store activities keyed by id for modal lookup
    const actMap = {};
    activities.forEach(a => { actMap[a.id] = a; });

    let rows = '';
    activities.forEach(a => {
        const typeLabel = capitalize(a.activity_type);
        const typeCls   = 'ov-dot-' + a.activity_type;
        const km        = a.distance_km      ? parseFloat(a.distance_km).toFixed(1) + ' km' : '&mdash;';
        const elev      = a.elevation_gain_m ? a.elevation_gain_m + ' m' : '&mdash;';
        const dur       = a.duration_min     ? a.duration_min + ' min'   : '&mdash;';

        // Strava-imported rows are never editable regardless of table readOnly flag (Req 4.3)
        const rowEditable = !readOnly && a.editable !== false;

        let badges = [];
        if (a.source === 'strava') badges.push('<span class="strava-badge">Strava</span>');
        if (a.wore_camino_boots) badges.push('<span class="ov-badge ov-badge-boots">Boots</span>');
        if (a.stretched_after)   badges.push('<span class="ov-badge ov-badge-stretch">Stretch</span>');
        if (a.conversation_test) badges.push('<span class="ov-badge ov-badge-conv" title="Conversation test: could talk comfortably during the activity">Conversation test</span>');

        rows += `
<<<<<<< Updated upstream
            <tr class="act-row" data-id="${a.id}" title="Tap to edit">
=======
            <tr class="act-row" data-id="${a.id}"${rowEditable ? ' title="Tap to edit"' : ''}>
>>>>>>> Stashed changes
                <td><span class="ov-type-dot ${typeCls}"></span>${typeLabel}</td>
                <td class="ov-td-date">${formatDate(a.activity_date)}</td>
                <td class="ov-num">${km}</td>
                <td class="ov-num ov-hide-xs">${elev}</td>
                <td class="ov-num">${dur}</td>
                <td>${badges.join(' ') || '&mdash;'}</td>
<<<<<<< Updated upstream
                <td class="act-edit-cell"><span class="act-edit-icon">&#9998;</span></td>
=======
                ${rowEditable ? '<td class="act-edit-cell"><span class="act-edit-icon">&#9998;</span></td>' : (readOnly ? '' : '<td class="act-edit-cell"></td>')}
>>>>>>> Stashed changes
            </tr>
        `;
    });

    el.innerHTML = `
        <div class="ov-table-wrap">
            <table class="ov-table ov-auto-table ov-act-table">
                <thead><tr>
                    <th>Activity</th>
                    <th>Date</th>
                    <th class="ov-th-num">Km</th>
                    <th class="ov-th-num ov-hide-xs">Elevation</th>
                    <th class="ov-th-num">Duration</th>
                    <th>Tags</th>
                    <th></th>
                </tr></thead>
                <tbody>${rows}</tbody>
            </table>
        </div>
        <p class="act-tap-hint">Tap a row to edit or delete</p>
    `;

<<<<<<< Updated upstream
    // Wire up row clicks
    el.querySelectorAll('.act-row').forEach(row => {
        row.addEventListener('click', () => {
            const activity = actMap[row.dataset.id];
            if (!activity) return;
            activityModal.open(
                activity,
                async () => { await onRefresh(); },   // onSaved
                async () => { await onRefresh(); }    // onDeleted
            );
=======
    // Wire up row clicks (edit only â€” read-only views and Strava-imported rows have no edit affordance)
    if (!readOnly) {
        el.querySelectorAll('.act-row').forEach(row => {
            const activity = actMap[row.dataset.id];
            if (!activity || activity.editable === false) return;
            row.addEventListener('click', () => {
                activityModal.open(
                    activity,
                    async () => { await onRefresh(); },   // onSaved
                    async () => { await onRefresh(); }    // onDeleted
                );
            });
>>>>>>> Stashed changes
        });
    });
}

function renderMyActivities(activities) {
    const user = auth.getCurrentUser();
    renderActivityTable('ov-my-activities', activities, async () => {
        const fresh = await api.getActivities(user.id);
        renderMyActivities(fresh);
    });
}

/* -------------------------------------------------------
   Strava status card
------------------------------------------------------- */

async function loadStravaCard() {
    try {
        const status = await api.getStravaStatus();
        renderStravaCard(status);
    } catch (e) {
        console.error('Strava status error:', e);
        document.getElementById('ov-strava-card').innerHTML =
            '<p class="ov-error">Could not load Strava status.</p>';
    }
}

function renderStravaCard(status) {
    const el = document.getElementById('ov-strava-card');
    if (!el) return;

    if (status.connected) {
        // Connected state (Req 4.1)
        const lastSynced = status.lastSyncedAt
            ? formatStravaDate(status.lastSyncedAt)
            : 'Never';

        el.innerHTML = `
            <div class="strava-status-card strava-status-card--connected">
                <div class="strava-status-card__header">
                    <span class="strava-status-card__indicator">&#10003; Connected to Strava</span>
                </div>
                <p class="strava-status-card__sync-time">Last synced: ${lastSynced}</p>
                <div class="strava-status-card__actions">
                    <button class="strava-status-card__sync-btn" id="strava-sync-btn">Sync Now</button>
                    <button class="strava-status-card__disconnect-link" id="strava-disconnect-btn">Disconnect</button>
                </div>
                <p class="strava-status-card__feedback" id="strava-sync-feedback" aria-live="polite"></p>
            </div>
        `;

        document.getElementById('strava-sync-btn').addEventListener('click', handleSyncNow);
        document.getElementById('strava-disconnect-btn').addEventListener('click', handleDisconnect);

    } else if (status.message && status.message.toLowerCase().includes('reconnect')) {
        // Revoked state (Req 1.7)
        el.innerHTML = `
            <div class="strava-status-card strava-status-card--revoked">
                <p class="strava-status-card__revoked-msg">Your Strava connection needs to be reconnected.</p>
                <button class="strava-status-card__connect-btn" id="strava-connect-btn">Reconnect Strava</button>
            </div>
        `;
        document.getElementById('strava-connect-btn').addEventListener('click', handleConnectStrava);

    } else {
        // Disconnected state (Req 1.1, 4.2)
        el.innerHTML = `
            <div class="strava-status-card strava-status-card--disconnected">
                <p class="strava-status-card__connect-msg">Connect your Strava account to automatically import walks and hikes.</p>
                <button class="strava-status-card__connect-btn" id="strava-connect-btn">Connect Strava</button>
            </div>
        `;
        document.getElementById('strava-connect-btn').addEventListener('click', handleConnectStrava);
    }
}

async function handleConnectStrava() {
    // Privacy notice (Req 1.8) â€” explicit confirm before OAuth redirect
    const confirmed = confirm(
        'Camino Ready only reads your walking activities. No activities are published or modified. Data is used solely for training analysis.'
    );
    if (!confirmed) return;

    try {
        const result = await api.connectStrava();
        if (result.authorizeUrl) {
            window.location.href = result.authorizeUrl;
        }
    } catch (e) {
        console.error('Connect Strava error:', e);
        showStravaToast('Could not start Strava connection. Please try again.');
    }
}

async function handleSyncNow() {
    const btn = document.getElementById('strava-sync-btn');
    const feedback = document.getElementById('strava-sync-feedback');
    if (!btn || !feedback) return;

    btn.disabled = true;
    btn.textContent = 'Syncing\u2026';
    feedback.textContent = '';

    try {
        const result = await api.syncNow();
        const imported = result.imported != null ? result.imported : 0;
        const lastSynced = result.lastSyncedAt ? formatStravaDate(result.lastSyncedAt) : null;

        const msg = imported === 1
            ? `Synced \u2014 1 new activity imported.`
            : `Synced \u2014 ${imported} new activities imported.`;
        feedback.textContent = msg;

        // Update the last-synced timestamp in place (Req 3.4)
        const syncTimeEl = document.querySelector('.strava-status-card__sync-time');
        if (syncTimeEl && lastSynced) {
            syncTimeEl.textContent = `Last synced: ${lastSynced}`;
        }
    } catch (e) {
        console.error('Sync Now error:', e);
        feedback.textContent = 'Sync failed \u2014 will retry at the next scheduled sync.';
    } finally {
        btn.disabled = false;
        btn.textContent = 'Sync Now';
    }
}

async function handleDisconnect() {
    if (!confirm('Disconnect Strava? Imported activities will be kept.')) return;

    try {
        await api.disconnectStrava();
        // Re-render card in disconnected state
        renderStravaCard({ connected: false });
    } catch (e) {
        console.error('Disconnect error:', e);
        showStravaToast('Could not disconnect Strava. Please try again.');
    }
}

function formatStravaDate(isoString) {
    const d = new Date(isoString);
    return d.toLocaleDateString('en-US', { year: 'numeric', month: 'short', day: 'numeric' })
        + ' ' + d.toLocaleTimeString('en-US', { hour: '2-digit', minute: '2-digit' });
}

function showStravaToast(msg) {
    const old = document.getElementById('strava-toast');
    if (old) old.remove();
    const toast = document.createElement('div');
    toast.id = 'strava-toast';
    toast.className = 'strava-toast';
    toast.textContent = msg;
    document.body.appendChild(toast);
    setTimeout(() => toast.classList.add('strava-toast--show'), 10);
    setTimeout(() => {
        toast.classList.remove('strava-toast--show');
        setTimeout(() => toast.remove(), 300);
    }, 4000);
}

function capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
<<<<<<< Updated upstream
=======
}

/* -------------------------------------------------------
   Readiness score card  (Req 5.5)
------------------------------------------------------- */

async function loadReadinessCard() {
    try {
        const data = await api.getReadiness();
        renderReadinessCard(data);
    } catch (e) {
        console.error('Readiness load error:', e);
        document.getElementById('ov-readiness-card').innerHTML =
            '<p class="ov-error">Could not load readiness score.</p>';
    }
}

function renderReadinessCard(data) {
    const el = document.getElementById('ov-readiness-card');
    if (!el) return;

    const score     = data.score     != null ? Math.round(data.score) : 0;
    const label     = data.label     || 'Building base';
    const breakdown = data.breakdown || {};

    // Map each component to { label, achieved, target, unit }
    const components = [
        {
            key:      'weeklyDistance',
            title:    'Weekly distance',
            achieved: breakdown.weeklyDistance != null ? parseFloat(breakdown.weeklyDistance.achieved).toFixed(1) : '0.0',
            target:   breakdown.weeklyDistance != null ? parseFloat(breakdown.weeklyDistance.target).toFixed(1)   : '40.0',
            unit:     'km',
        },
        {
            key:      'longestWalk',
            title:    'Longest walk',
            achieved: breakdown.longestWalk != null ? parseFloat(breakdown.longestWalk.achieved).toFixed(1) : '0.0',
            target:   breakdown.longestWalk != null ? parseFloat(breakdown.longestWalk.target).toFixed(1)   : '25.0',
            unit:     'km',
        },
        {
            key:      'elevation',
            title:    'Monthly elevation',
            achieved: breakdown.elevation != null ? Math.round(breakdown.elevation.achieved) : 0,
            target:   breakdown.elevation != null ? Math.round(breakdown.elevation.target)   : 600,
            unit:     'm',
        },
        {
            key:      'consistency',
            title:    'Active days (last 30)',
            achieved: breakdown.consistency != null ? breakdown.consistency.achieved : 0,
            target:   breakdown.consistency != null ? breakdown.consistency.target   : 20,
            unit:     'days',
        },
    ];

    // Label modifier class
    const labelSlug = label.toLowerCase().replace(/\s+/g, '-');  // e.g. "camino-ready"

    let breakdownRows = '';
    components.forEach(c => {
        breakdownRows += `
            <div class="readiness-breakdown__row">
                <span class="readiness-breakdown__label">${c.title}</span>
                <span class="readiness-breakdown__values">${c.achieved} <span class="readiness-breakdown__sep">/</span> ${c.target} ${c.unit}</span>
            </div>
        `;
    });

    el.innerHTML = `
        <div class="readiness-card readiness-card--${labelSlug}">
            <div class="readiness-card__main">
                <span class="readiness-score">${score}</span>
                <span class="readiness-label">${label}</span>
            </div>
            <div class="readiness-breakdown">
                ${breakdownRows}
            </div>
        </div>
    `;
}

/* -------------------------------------------------------
   Member activities viewer (read-only)
   Tap a traveller's name in a team table to open a modal
   listing their recent activities in the same format as
   the "My activities" detail table.
------------------------------------------------------- */
function wireNameLinks(scopeEl) {
    scopeEl.querySelectorAll('.ov-name-link').forEach(el => {
        const name = el.dataset.name;
        el.addEventListener('click', () => openMemberActivities(name));
        el.addEventListener('keydown', e => {
            if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                openMemberActivities(name);
            }
        });
    });
}

function openMemberActivities(name) {
    const userId = _nameToId[name];
    if (!userId) return;

    const backdrop = document.createElement('div');
    backdrop.id = 'mact-backdrop';
    backdrop.className = 'mact-backdrop';
    backdrop.innerHTML = `
        <div class="mact-box" role="dialog" aria-modal="true" aria-label="${name}'s activities">
            <div class="mact-header">
                <h3>${name}'s activities</h3>
                <button class="mact-close" aria-label="Close">&times;</button>
            </div>
            <div class="mact-body">
                <div id="mact-activities"><div class="ov-loading">Loading...</div></div>
            </div>
        </div>
    `;
    document.body.appendChild(backdrop);
    document.body.style.overflow = 'hidden';

    const onKey = e => { if (e.key === 'Escape') close(); };
    const close = () => {
        backdrop.remove();
        document.body.style.overflow = '';
        document.removeEventListener('keydown', onKey);
    };
    backdrop.addEventListener('click', e => { if (e.target === backdrop) close(); });
    backdrop.querySelector('.mact-close').addEventListener('click', close);
    document.addEventListener('keydown', onKey);

    api.getActivities(userId)
        .then(activities => renderActivityTable('mact-activities', activities, null, true))
        .catch(e => {
            console.error('Member activities error:', e);
            document.getElementById('mact-activities').innerHTML =
                '<p class="ov-error">Could not load activities.</p>';
        });
>>>>>>> Stashed changes
}