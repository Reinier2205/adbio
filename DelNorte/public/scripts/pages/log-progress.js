/**
 * Log Progress Page — View C: Activity
 * Visual activity card list
 */

async function renderLogProgressPage() {
    const user = auth.getCurrentUser();
    const container = document.getElementById('page-container');

    container.innerHTML = '<div class="ov-loading">Loading activities…</div>';

    let activities;
    try {
        activities = await api.getActivities(user.id);
    } catch (err) {
        container.innerHTML = '<p class="ov-error">Could not load activities. Please try again.</p>';
        return;
    }

    _renderActivityCards(container, user, activities);
}

function _renderActivityCards(container, user, activities) {
    if (!activities || activities.length === 0) {
        container.innerHTML = `
            <div class="activity-empty">
                <p>No activities yet.</p>
                <p>Tap <strong>+ Log</strong> to record your first training session.</p>
            </div>`;
        return;
    }

    // Newest first
    const sorted = activities.slice().sort((a, b) => new Date(b.activity_date) - new Date(a.activity_date));

    const cards = sorted.map(a => _buildActivityCard(a)).join('');
    container.innerHTML = `<div class="activity-list">${cards}</div>`;

    // Wire tap → edit modal
    container.querySelectorAll('.activity-card').forEach(card => {
        card.addEventListener('click', () => {
            const id = card.dataset.id;
            const activity = activities.find(a => String(a.id) === String(id));
            if (!activity) return;
            activityModal.open(
                activity,
                async () => {
                    // onSaved: reload
                    const refreshed = await api.getActivities(user.id);
                    _renderActivityCards(container, user, refreshed);
                },
                async () => {
                    // onDeleted: reload
                    const refreshed = await api.getActivities(user.id);
                    _renderActivityCards(container, user, refreshed);
                }
            );
        });
    });
}

function _buildActivityCard(a) {
    // Direct 'bowling' type, or the legacy 'hike' + 'Lawn Bowls' note encoding
    const isBowling = a.activity_type === 'bowling' ||
        (a.activity_type === 'hike' && a.notes && a.notes.includes('Lawn Bowls'));
    const isWalk = (a.activity_type === 'walk' || a.activity_type === 'hike') && !isBowling;
    const iconClass = isBowling ? 'bowling' : (isWalk ? 'walk' : 'supporting');
    const emoji = isBowling ? lawnBowlsIcon(24) : _activityEmoji(a.activity_type);

    const displayType = isBowling ? 'Lawn Bowls' : capitalize(a.activity_type);

    const kmText = (isWalk && a.distance_km)
        ? `${parseFloat(a.distance_km).toFixed(1)} km`
        : '—';
    const minText = a.duration_min ? `${a.duration_min} min` : '';

    const dateStr = formatDate(a.activity_date);

    const tags = [];
    if (a.wore_camino_boots)  tags.push('Boots');
    if (a.stretched_after)    tags.push('Stretch');
    if (a.conversation_test)  tags.push('Conversation test');
    if (a.is_hill_walk)       tags.push('Hill');
    if (a.is_full_gear_walk)  tags.push('Full gear');

    const tagHtml = tags.map(t => `<span class="activity-tag">${t}</span>`).join('');

    return `
    <div class="activity-card" data-id="${a.id}">
        <div class="activity-icon ${iconClass}">${emoji}</div>
        <div class="activity-middle">
            <div class="activity-type">${displayType}</div>
            <div class="activity-date">${dateStr}</div>
            ${tags.length ? `<div class="activity-tags">${tagHtml}</div>` : ''}
        </div>
        <div class="activity-right">
            <div class="activity-km">${kmText}</div>
            ${minText ? `<div class="activity-min">${minText}</div>` : ''}
        </div>
    </div>`;
}

function _activityEmoji(type) {
    const map = {
        walk:    '🥾',
        hike:    '🥾',
        pilates: '🧘',
        cycle:   '🚴',
        swim:    '🏊',
        sauna:   '🧖',
        dance:   '💃',
        bowling: lawnBowlsIcon(24),
    };
    return map[type] || '🏃';
}

function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}
