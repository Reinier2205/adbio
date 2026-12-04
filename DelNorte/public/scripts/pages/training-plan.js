/**
 * Training Plan Page — View B: Team (4)
 * Visual leaderboard
 */

async function renderTrainingPlanPage() {
    const container = document.getElementById('page-container');

    container.innerHTML = '<div class="ov-loading">Loading team data…</div>';

    let phaseData;
    try {
        phaseData = await api.getPhaseProgress();
    } catch (err) {
        container.innerHTML = '<p class="ov-error">Could not load team data. Please try again.</p>';
        return;
    }

    const travellers = (phaseData && phaseData.travellers) || [];

    // Compute team average phase %
    let totalPct = 0;
    let count = 0;
    travellers.forEach(t => {
        const ph = _tpGetPhaseResult(t, 'foundation');
        if (ph) {
            totalPct += (ph.achieved || 0);
            count++;
        }
    });
    const teamAvgPct = count > 0 ? Math.round(totalPct / count) : 0;

    // Sort travellers descending by phase pct
    const sorted = travellers.slice().sort((a, b) => {
        const pa = (_tpGetPhaseResult(a, 'foundation') || {}).achieved || 0;
        const pb = (_tpGetPhaseResult(b, 'foundation') || {}).achieved || 0;
        return pb - pa;
    });

    const bannerHtml = `
    <div class="team-banner">
        <div class="team-banner-label">Team Phase Average</div>
        <div class="team-banner-pct">${teamAvgPct}%</div>
        <div class="team-banner-bar">
            <div class="team-banner-fill" style="width: ${teamAvgPct}%"></div>
        </div>
    </div>`;

    const leaderboardHtml = sorted.map(t => _buildLeaderCard(t)).join('');

    container.innerHTML = `
        ${bannerHtml}
        <div class="section-title">Leaderboard</div>
        <div class="leaderboard-list">${leaderboardHtml}</div>
    `;

    // Wire card taps
    container.querySelectorAll('.leaderboard-card').forEach(card => {
        card.addEventListener('click', () => {
            const id = card.dataset.id;
            switchToPilgrim(id);
        });
    });
}

function _buildLeaderCard(traveller) {
    const ph = _tpGetPhaseResult(traveller, 'foundation');
    const phasePct   = ph ? Math.round(ph.achieved || 0) : 0;
    const overallPct = Math.round(traveller.overallPct || 0);
    const initials   = (traveller.name || '??').substring(0, 2).toUpperCase();

    // Goal dots (excluding 1b)
    const goals = (ph && ph.goals) || [];
    const dots = goals
        .filter(g => g.goalId !== '1b')
        .map(g => {
            const pct = g.pct || 0;
            let cls = 'lb-dot-grey';
            if (pct >= 100)      cls = 'lb-dot-green';
            else if (pct >= 50)  cls = 'lb-dot-amber';
            else if (pct > 0)    cls = 'lb-dot-amber';
            return `<div class="lb-dot ${cls}" title="${g.label || g.goalId}: ${pct}%"></div>`;
        }).join('');

    return `
    <div class="leaderboard-card" data-id="${traveller.id}">
        <div class="avatar">${initials}</div>
        <div class="lb-info">
            <div class="lb-name">${traveller.name || ''}</div>
            <div class="lb-overall">${overallPct}% overall</div>
        </div>
        <div class="lb-middle">
            <div class="lb-bar-wrap">
                <div class="lb-bar-fill" style="width: ${phasePct}%"></div>
            </div>
            <div class="lb-goal-dots">${dots}</div>
        </div>
        <div class="lb-pct">${phasePct}%</div>
    </div>`;
}

function _tpGetPhaseResult(traveller, phaseId) {
    return ((traveller && traveller.phases) || []).find(ph => ph.phaseId === phaseId) || null;
}

function switchToPilgrim(travellerId) {
    window.activeOverviewTravellerId = travellerId;
    if (typeof window.navigateToTab === 'function') {
        window.navigateToTab(0);
    }
}

function getWeekKey(date) {
    return date.getFullYear() + '-W' + String(getWeekNumber(date)).padStart(2, '0');
}
