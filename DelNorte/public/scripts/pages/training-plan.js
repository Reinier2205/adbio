/**
 * Training Plan Page — 3-phase timeline
 * Team page — leaderboard
 */

/* ============================================================
   Phase content — explicit goals and supporting activities
   ============================================================ */
const PHASE_DETAIL = {
    foundation: {
        walkingGoals: [
            'Walk ≥10.5 km in a week (at least 1 qualifying week out of 9)',
            'Do 2+ walks per week (target: 9 of 9 weeks)',
            'Complete a long walk ≥10 km every 2nd week (5 long walks total)',
        ],
        supportingActivities: [
            '2× Pilates per week — flexibility + core for trail posture',
            '1× Strength/mobility session per week',
            'Any cardio cross-training welcome: Cycle, Swim, Dance, Lawn Bowls, Sauna',
        ],
    },
    expansion: {
        walkingGoals: [
            'Walk ≥18 km in a week',
            'Complete a long walk ≥15 km every 2nd week',
            'Include at least 1 hilly or trail walk per month',
        ],
        supportingActivities: [
            '2× Pilates per week',
            '1× Strength session per week',
            'Pack training: start wearing a loaded daypack on long walks',
        ],
    },
    'trek-readiness': {
        walkingGoals: [
            'Walk ≥25 km in a week',
            'Complete a long walk ≥20 km every 2nd week',
            'Complete at least 1 consecutive 2-day walk (back-to-back days)',
        ],
        supportingActivities: [
            '2× Pilates per week',
            'Full pack on all long walks',
            'Focus on foot care, blister prevention, recovery',
        ],
    },
};

/* ============================================================
   Training Plan — 3-phase timeline
   ============================================================ */
async function renderTrainingPlanPage() {
    const container = document.getElementById('page-container');
    const now = new Date();

    function phaseStatus(phase) {
        if (now > phase.end)    return 'past';
        if (now >= phase.start) return 'active';
        return 'future';
    }

    function formatPhaseDate(d) {
        return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    }

    const phaseCards = TRAINING_PHASES.map((phase, idx) => {
        const status      = phaseStatus(phase);
        const statusLabel = status === 'active' ? 'Active now' : status === 'past' ? 'Complete' : 'Upcoming';
        const statusClass = `tp-pill-${status}`;
        const activeBorder = status === 'active' ? 'tp-timeline-card-active' : '';
        const activeAccent = status === 'active'
            ? 'border-left: 4px solid var(--color-primary);'
            : status === 'past'
            ? 'border-left: 4px solid var(--color-success);'
            : '';

        const detail = PHASE_DETAIL[phase.id] || { walkingGoals: [], supportingActivities: [] };

        const goalItems = detail.walkingGoals
            .map(g => `<li class="tp-goal-item tp-goal-walking"><span class="tp-goal-bullet-walk">✓</span>${g}</li>`)
            .join('');

        const supportItems = detail.supportingActivities
            .map(s => `<li class="tp-goal-item tp-goal-support"><span class="tp-goal-bullet-support">+</span>${s}</li>`)
            .join('');

        return `
        <div class="tp-timeline-card ${activeBorder}" style="${activeAccent}">
            <div class="tp-timeline-top">
                <div class="tp-timeline-num">0${idx + 1}</div>
                <div class="tp-timeline-info">
                    <div class="tp-timeline-name">${phase.name}</div>
                    <div class="tp-timeline-dates">${formatPhaseDate(phase.start)} — ${formatPhaseDate(phase.end)}</div>
                </div>
                <span class="tp-status-pill ${statusClass}">${statusLabel}</span>
            </div>
            <p class="tp-timeline-desc">${phase.description}</p>

            <div class="tp-section-heading tp-heading-goals">🎯 Walking Goals</div>
            <ul class="tp-goal-list">${goalItems}</ul>

            <div class="tp-section-heading tp-heading-support" style="margin-top: 10px;">🤸 Supporting Activities</div>
            <ul class="tp-goal-list">${supportItems}</ul>
        </div>`;
    }).join('');

    container.innerHTML = `
        <div class="page-hero">
            <h1 class="page-hero-title">Training Plan</h1>
            <p class="page-hero-sub">3-phase programme · Nov 2026 → May 2027</p>
        </div>
        <div class="tp-timeline">${phaseCards}</div>

        <section class="ov-section" style="margin-top: var(--spacing-md)">
            <h2 class="ov-section-title" style="color: var(--color-primary)">Training principles</h2>
            <div class="tp-guidelines-grid">
                ${[
                    ['Progressive overload', 'Increase weekly distance by no more than 10% each week to avoid injury.'],
                    ['Recovery days',        'At least one full rest day between long walks. Sleep and nutrition matter.'],
                    ['Boot break-in',        'Every walking session in your Camino boots counts. Log them in Gear Audit.'],
                    ['Conversation test',    'On long walks, maintain a pace where you can hold a full conversation.'],
                ].map(([t, d]) => `
                    <div class="tp-guideline">
                        <div class="tp-guideline-title">${t}</div>
                        <p class="tp-guideline-desc">${d}</p>
                    </div>`).join('')}
            </div>
        </section>

        <section class="tp-progress-info-card">
            <div class="tp-progress-info-header">
                <span class="tp-progress-info-icon">ℹ️</span>
                <span class="tp-progress-info-title">How Progress is Calculated</span>
            </div>

            <div class="tp-progress-info-block">
                <div class="tp-progress-info-label">🎯 Phase %</div>
                <p class="tp-progress-info-text">Each phase tracks a set of walking goals. Progress is the number of goal occurrences you have completed divided by the total planned for that phase.</p>
                <div class="tp-progress-info-formula-box">
                    <div class="tp-progress-formula-row">
                        <span class="tp-formula-phase">Phase 1 — Foundation</span>
                        <span class="tp-formula-detail">3 goal types · 23 target units</span>
                    </div>
                    <ul class="tp-formula-list">
                        <li>Weekly ≥ 10.5 km — 1 point per qualifying week (target: 9 weeks)</li>
                        <li>2+ walks per week — 1 point per qualifying week (target: 9 weeks)</li>
                        <li>Long walk ≥ 10 km — 1 point per bi-weekly period (target: 5 periods)</li>
                    </ul>
                    <div class="tp-progress-formula-row" style="margin-top: 8px;">
                        <span class="tp-formula-phase">Phase 2 — Expansion</span>
                        <span class="tp-formula-detail">4 goal types · ~42 target units</span>
                    </div>
                    <ul class="tp-formula-list">
                        <li>Weekly ≥ 20 km — 1 point per qualifying week</li>
                        <li>10 km+ walk each week — 1 point per qualifying week</li>
                        <li>Hill walk each week — 1 point per qualifying week</li>
                        <li>Full-gear walk each month — 1 point per qualifying month</li>
                    </ul>
                    <div class="tp-progress-formula-row" style="margin-top: 8px;">
                        <span class="tp-formula-phase">Phase 3 — Trek Readiness</span>
                        <span class="tp-formula-detail">3 goal types · variable targets</span>
                    </div>
                    <ul class="tp-formula-list">
                        <li>Consecutive-day pair every 2nd week — 1 point per bi-weekly period</li>
                        <li>Each consecutive day > 10 km — 1 point per day in a session</li>
                        <li>Full-gear days in consecutive sessions — 1 point per qualifying day</li>
                    </ul>
                </div>
            </div>

            <div class="tp-progress-info-divider"></div>

            <div class="tp-progress-info-block">
                <div class="tp-progress-info-label">🌍 Overall Camino % (gold ring)</div>
                <p class="tp-progress-info-text">The overall percentage combines all three phases proportionally — your completed goal units divided by all planned goal units across the full programme.</p>
                <div class="tp-progress-info-formula-box tp-formula-overall">
                    Overall % = (all completed goal units) ÷ (all planned goal units) × 100
                </div>
                <p class="tp-progress-info-subtext">Phases with more goals contribute more to the overall score. Phase 2 has the most goal units (~42) and therefore the highest weight.</p>
            </div>
        </section>
    `;
}

/* ============================================================
   Team Page — leaderboard (Tab 1)
   ============================================================ */
async function renderTeamPage() {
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
