/**
 * Overview Page — View A: My Progress
 * Mobile infographic dashboard
 */

// Active traveller for this view — may be overridden by team-card tap
window.activeOverviewTravellerId = null;

async function renderOverviewPage() {
    const user = auth.getCurrentUser();
    const container = document.getElementById('page-container');

    container.innerHTML = '<div class="ov-loading">Loading your progress…</div>';

    let phaseData, activities;
    try {
        [phaseData, activities] = await Promise.all([
            api.getPhaseProgress(),
            api.getActivities(user.id),
        ]);
    } catch (err) {
        container.innerHTML = '<p class="ov-error">Could not load data. Please try again.</p>';
        return;
    }

    const travellers = (phaseData && phaseData.travellers) || [];

    // Determine active traveller
    let activeTraveller = null;
    if (window.activeOverviewTravellerId) {
        activeTraveller = travellers.find(t => t.id === window.activeOverviewTravellerId);
    }
    if (!activeTraveller) {
        activeTraveller = travellers.find(t =>
            (t.id && t.id === user.id) ||
            (t.name && t.name.toLowerCase() === (user.name || '').toLowerCase())
        ) || travellers[0];
    }

    _renderOverviewContent(container, travellers, activeTraveller, activities);
}

function _renderOverviewContent(container, travellers, activeTraveller, activities) {
    if (!activeTraveller) {
        container.innerHTML = '<p class="ov-error">No traveller data available.</p>';
        return;
    }

    const phaseResult = _getPhaseResult(activeTraveller, 'foundation');
    const phasePct    = phaseResult ? Math.round(phaseResult.achieved || 0) : 0;
    const overallPct  = Math.round(activeTraveller.overallPct || 0);

    // Build HTML
    const html = `
        ${_buildPilgrimSelector(travellers, activeTraveller)}
        ${_buildPhaseStepper()}
        ${_buildHeroCard(phasePct, overallPct, phaseResult, activities)}
        <div class="section-title">Phase 1 Goals</div>
        ${_buildGoalsGrid(phaseResult)}
        ${_buildCrossTraining(phaseResult, activeTraveller)}
    `;

    container.innerHTML = html;

    // Wire pilgrim chip clicks
    container.querySelectorAll('.pilgrim-chip').forEach(chip => {
        chip.addEventListener('click', () => {
            window.activeOverviewTravellerId = chip.dataset.id;
            const newActive = travellers.find(t => t.id === chip.dataset.id) || travellers[0];
            _renderOverviewContent(container, travellers, newActive, activities);
        });
    });

    // Animate SVG gauge rings after render
    _animateGauges(phasePct, overallPct);
}

/* ---- Pilgrim selector ---- */
function _buildPilgrimSelector(travellers, active) {
    const chips = travellers.map(t => {
        const pct = Math.round(t.overallPct || 0);
        const isActive = t.id === active.id;
        return `<button class="pilgrim-chip${isActive ? ' active' : ''}" data-id="${t.id}">
            ${t.name}<span class="pilgrim-pct">${pct}%</span>
        </button>`;
    }).join('');
    return `<div class="pilgrim-scroll">${chips}</div>`;
}

/* ---- Phase stepper ---- */
function _buildPhaseStepper() {
    const phases = [
        { label: 'Phase 1', sub: 'Foundation',  active: true  },
        { label: 'Phase 2', sub: 'Expansion',   active: false },
        { label: 'Phase 3', sub: 'Trek Ready',  active: false },
    ];
    const nodes = phases.map(p => `
        <div class="phase-node">
            <div class="phase-dot${p.active ? ' active' : ''}"></div>
            <div class="phase-label${p.active ? ' active-label' : ''}">
                <strong>${p.label}</strong>${p.sub}
            </div>
        </div>
    `).join('');
    return `<div class="phase-stepper">${nodes}</div>`;
}

/* ---- Hero card with dual gauge ---- */
function _buildHeroCard(phasePct, overallPct, phaseResult, activities) {
    // Gauge math — computed here, applied via JS after render
    const outerR  = 54;
    const innerR  = 40;
    const cx = 68;
    const cy = 68;

    // Walks > 5km count from the selected traveller's goal 1b
    const goals = (phaseResult && phaseResult.goals) || [];
    const goal1b = goals.find(g => g.goalId === '1b') || null;
    const longWalks = goal1b ? (goal1b.completed || 0) : 0;

    // Active goals count (pct > 0 but < 100, excluding 1b)
    let activeGoals = 0;
    if (phaseResult && phaseResult.goals) {
        phaseResult.goals.forEach(g => {
            if (g.goalId !== '1b' && (g.pct || 0) > 0 && (g.pct || 0) < 100) activeGoals++;
        });
    }

    return `
    <div class="hero-card">
        <div class="hero-gauge-wrap">
            <svg viewBox="0 0 136 136" width="136" height="136">
                <!-- Outer track -->
                <circle class="gauge-track" cx="${cx}" cy="${cy}" r="${outerR}" stroke-width="10"/>
                <!-- Inner track -->
                <circle class="gauge-track" cx="${cx}" cy="${cy}" r="${innerR}" stroke-width="8"/>
                <!-- Outer ring (phase %) -->
                <circle id="gauge-outer"
                    class="gauge-ring-outer"
                    cx="${cx}" cy="${cy}" r="${outerR}"
                    stroke-width="10"
                    transform="rotate(-90 ${cx} ${cy})"
                    stroke-dasharray="${(2 * Math.PI * outerR).toFixed(2)}"
                    stroke-dashoffset="${(2 * Math.PI * outerR).toFixed(2)}"/>
                <!-- Inner ring (overall %) -->
                <circle id="gauge-inner"
                    class="gauge-ring-inner"
                    cx="${cx}" cy="${cy}" r="${innerR}"
                    stroke-width="8"
                    transform="rotate(-90 ${cx} ${cy})"
                    stroke-dasharray="${(2 * Math.PI * innerR).toFixed(2)}"
                    stroke-dashoffset="${(2 * Math.PI * innerR).toFixed(2)}"/>
                <!-- Center text -->
                <text class="gauge-text-pct" x="${cx}" y="${cy - 8}">${phasePct}%</text>
                <text class="gauge-text-sub" x="${cx}" y="${cy + 11}">${overallPct}% OVERALL</text>
            </svg>
        </div>
        <div class="hero-stats">
            <div class="hero-legend">
                <div class="legend-row">
                    <span class="legend-dot" style="background:#38BDF8"></span>
                    <span class="legend-label">Phase 1 Goal</span>
                    <span class="legend-pct">${phasePct}%</span>
                </div>
                <div class="legend-row">
                    <span class="legend-dot" style="background:#E09F3E"></span>
                    <span class="legend-label">Overall Prep</span>
                    <span class="legend-pct">${overallPct}%</span>
                </div>
            </div>
            <div class="hero-pills">
                <span class="hero-pill">🥾 ${longWalks} walks &gt;5 km</span>
                <span class="hero-pill">🎯 ${activeGoals} goals active</span>
            </div>
        </div>
    </div>`;
}

/* ---- Goals grid (3 cards: 1a, 1c, 1d) ---- */
function _buildGoalsGrid(phaseResult) {
    const goals = (phaseResult && phaseResult.goals) || [];

    function getGoal(id, idx) {
        return goals.find(g => g.goalId === id) || goals[idx] || null;
    }

    const g1a = getGoal('1a', 0);
    const g1c = getGoal('1c', 2);
    const g1d = getGoal('1d', 3);

    return `<div class="goals-grid goals-grid-3">
        ${_buildGoal1a(g1a)}
        ${_buildGoal1c(g1c)}
        ${_buildGoal1d(g1d)}
    </div>`;
}

function _buildBlockBar(completed, target) {
    const segs = [];
    for (let i = 0; i < target; i++) {
        segs.push(`<div class="block-seg${i < completed ? ' filled' : ''}"></div>`);
    }
    return `<div class="block-bar">${segs.join('')}</div>`;
}

function _buildGoal1a(goal) {
    if (!goal) return '<div class="goal-card"><div class="goal-card-top"><span class="goal-card-title">Weekly ≥10.5 km</span></div></div>';
    const completed = Math.min(goal.completed || 0, 9);
    const pct = Math.round(goal.pct || 0);
    return `
    <div class="goal-card">
        <div class="goal-card-top">
            <span class="goal-card-title">Weekly ≥10.5 km</span>
            <span class="goal-pct">${pct}%</span>
        </div>
        ${_buildBlockBar(completed, 9)}
        <div class="goal-card-footer">${completed} of 9 wks</div>
    </div>`;
}


function _buildGoal1c(goal) {
    if (!goal) return '<div class="goal-card"><div class="goal-card-top"><span class="goal-card-title">Long ≥10 km</span></div></div>';
    const completed = Math.min(goal.completed || 0, 5);
    const pct = Math.round(goal.pct || 0);
    const dots = [];
    for (let i = 0; i < 5; i++) {
        dots.push(`<div class="milestone-dot ${i < completed ? 'done' : 'pending'}">${i < completed ? '✓' : ''}</div>`);
    }
    return `
    <div class="goal-card">
        <div class="goal-card-top">
            <span class="goal-card-title">Long ≥10 km</span>
            <span class="goal-pct">${pct}%</span>
        </div>
        <div class="milestone-row">${dots.join('')}</div>
        <div class="goal-card-footer">${completed} of 5 done</div>
    </div>`;
}

function _buildGoal1d(goal) {
    if (!goal) return '<div class="goal-card"><div class="goal-card-top"><span class="goal-card-title">2+ Walks/Wk</span></div></div>';
    const completed = Math.min(goal.completed || 0, 9);
    const pct = Math.round(goal.pct || 0);
    return `
    <div class="goal-card">
        <div class="goal-card-top">
            <span class="goal-card-title">2+ Walks/Wk</span>
            <span class="goal-pct">${pct}%</span>
        </div>
        ${_buildBlockBar(completed, 9)}
        <div class="goal-card-footer">${completed} of 9 wks</div>
    </div>`;
}

/* ---- Cross-training strip ---- */
function _buildCrossTraining(phaseResult, traveller) {
    const summary = (phaseResult && phaseResult.kudosSummary) || traveller.kudosSummary || {};

    // Walks >5km count from the selected traveller's goal 1b completed count
    const goals = (phaseResult && phaseResult.goals) || [];
    const goal1b = goals.find(g => g.goalId === '1b') || null;
    const walks5kmCount = goal1b ? (goal1b.completed || 0) : 0;

    const KUDOS = [
        { key: 'pilates', emoji: '🧘', label: 'Pilates' },
        { key: 'cycle',   emoji: '🚴', label: 'Cycle'   },
        { key: 'sauna',   emoji: '🧖', label: 'Sauna'   },
        { key: 'swim',    emoji: '🏊', label: 'Swim'    },
        { key: 'dance',   emoji: '💃', label: 'Dance'   },
        { key: 'bowling', emoji: lawnBowlsIcon(18), label: 'Lawn Bowls' },
    ];
    const kudoBadges = KUDOS.filter(k => (summary[k.key] || 0) > 0).map(k =>
        `<span class="kudo-badge">${k.emoji} ${summary[k.key]} ${k.label}</span>`
    ).join('');

    const walksBadge = `<span class="kudo-badge">🥾 ${walks5kmCount} walks &gt;5km</span>`;

    if (!kudoBadges && walks5kmCount === 0) return '';

    return `
    <div class="cross-training-card">
        <span class="cross-training-label">Supporting activities</span>
        ${walksBadge}
        ${kudoBadges}
    </div>`;
}

/* ---- Animate gauges ---- */
function _animateGauges(phasePct, overallPct) {
    requestAnimationFrame(() => {
        const outer = document.getElementById('gauge-outer');
        const inner = document.getElementById('gauge-inner');
        if (outer) {
            const outerR = 54;
            const circ = 2 * Math.PI * outerR;
            outer.style.strokeDashoffset = (circ * (1 - phasePct / 100)).toFixed(2);
        }
        if (inner) {
            const innerR = 40;
            const circ = 2 * Math.PI * innerR;
            inner.style.strokeDashoffset = (circ * (1 - overallPct / 100)).toFixed(2);
        }
    });
}

/* ---- Helper ---- */
function _getPhaseResult(traveller, phaseId) {
    return ((traveller && traveller.phases) || []).find(ph => ph.phaseId === phaseId) || null;
}
