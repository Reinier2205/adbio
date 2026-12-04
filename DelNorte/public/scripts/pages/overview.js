/**
 * Overview Page
 */

let selectedPhaseId; // initialised in renderOverviewPage

async function renderOverviewPage() {
    const user = auth.getCurrentUser();
    const container = document.getElementById('page-container');

    // Reset selected phase to current on each page load
    selectedPhaseId = getCurrentPhase().id;

    container.innerHTML = `
        <div class="ov-hero">
            <div class="ov-hero-left">
                <h1>Welcome back, ${user.name}!</h1>
                <p class="ov-hero-sub">Camino del Norte &mdash; ${getDaysUntilCamino()} days to go</p>
            </div>
        </div>
        <div id="ov-phase-tabs" class="ph-tabs"></div>
        <div id="ov-section-a" class="ov-section"></div>
        <div id="ov-section-b" class="ov-section"></div>
        <div id="ov-section-c" class="ov-section"></div>
        <div id="ov-section-d" class="ov-section"></div>
        <div id="ov-section-e" class="ov-section"></div>
        <section class="ov-section">
            <div class="ov-section-header">
                <h2 class="ov-section-title">My activities</h2>
                <button class="ov-log-btn" data-navigate="log-progress">+ Log activity</button>
            </div>
            <div id="ov-my-activities"><div class="ov-loading">Loading...</div></div>
        </section>
    `;

    const [phaseResult, activitiesResult] = await Promise.allSettled([
        api.getPhaseProgress(),
        api.getActivities(user.id),
    ]);

    if (phaseResult.status === 'fulfilled') {
        renderPhaseTabs(phaseResult.value, selectedPhaseId);
        renderPhaseHero(phaseResult.value, selectedPhaseId);
    } else {
        console.error('Overview phase-progress error:', phaseResult.reason);
        document.getElementById('ov-phase-tabs').innerHTML = '<p class="ov-error">Could not load phase data.</p>';
        document.getElementById('ov-section-a').innerHTML = '<p class="ov-error">Could not load phase hero.</p>';
    }

    if (activitiesResult.status === 'fulfilled') {
        renderMyActivities(activitiesResult.value);
    } else {
        console.error('Overview my-activities error:', activitiesResult.reason);
        document.getElementById('ov-my-activities').innerHTML = '<p class="ov-error">Could not load your activities.</p>';
    }
}

/* -------------------------------------------------------
   Phase Selector Tabs
------------------------------------------------------- */
function renderPhaseTabs(phaseProgress, currentSelectedPhaseId) {
    const tabsEl = document.getElementById('ov-phase-tabs');
    if (!tabsEl) return;

    const tabs = TRAINING_PHASES.map((phase, idx) => {
        const isActive = phase.id === currentSelectedPhaseId;
        return `<button
            class="ph-tab${isActive ? ' ph-tab--active' : ''}"
            data-phase-id="${phase.id}">
            Phase ${idx + 1} &middot; ${phase.name}
        </button>`;
    }).join('');

    tabsEl.innerHTML = tabs;

    tabsEl.querySelectorAll('.ph-tab').forEach(btn => {
        btn.addEventListener('click', () => {
            const newPhaseId = btn.dataset.phaseId;
            selectedPhaseId = newPhaseId;

            // Re-render tabs to update active state
            renderPhaseTabs(phaseProgress, newPhaseId);

            // Re-render section A for the selected phase
            renderPhaseHero(phaseProgress, newPhaseId);
        });
    });
}

/* -------------------------------------------------------
   Section A — Current Phase Hero
------------------------------------------------------- */
function renderPhaseHero(phaseProgress, currentSelectedPhaseId) {
    const el = document.getElementById('ov-section-a');
    if (!el) return;

    // Find phase config from TRAINING_PHASES
    const phaseIndex = TRAINING_PHASES.findIndex(p => p.id === currentSelectedPhaseId);
    const selectedPhase = TRAINING_PHASES[phaseIndex];
    if (!selectedPhase) {
        el.innerHTML = '<p class="ov-error">Phase not found.</p>';
        return;
    }

    const phaseNum = phaseIndex + 1;
    const travellers = (phaseProgress && phaseProgress.travellers) || [];

    // Team average: average achievementPct across all travellers for this phase
    let totalPct = 0;
    let count = 0;
    travellers.forEach(t => {
        // Look in phaseProgress (current phase) or programmeProgress.phases (all phases)
        let phaseResult = null;
        if (t.phaseProgress && t.phaseProgress.phaseId === currentSelectedPhaseId) {
            phaseResult = t.phaseProgress;
        } else if (t.programmeProgress && t.programmeProgress.phases) {
            phaseResult = t.programmeProgress.phases.find(ph => ph.phaseId === currentSelectedPhaseId) || null;
        }
        if (phaseResult) {
            totalPct += (phaseResult.achieved || 0);
            count++;
        }
    });
    const teamAvgPct = count > 0 ? Math.round(totalPct / count) : 0;

    // Goals on track: count goals (across all travellers) where achievementPct >= 100
    let goalsOnTrack = 0;
    let goalsTotal = 0;
    travellers.forEach(t => {
        let phaseResult = null;
        if (t.phaseProgress && t.phaseProgress.phaseId === currentSelectedPhaseId) {
            phaseResult = t.phaseProgress;
        } else if (t.programmeProgress && t.programmeProgress.phases) {
            phaseResult = t.programmeProgress.phases.find(ph => ph.phaseId === currentSelectedPhaseId) || null;
        }
        if (phaseResult && phaseResult.goals) {
            phaseResult.goals.forEach(g => {
                goalsTotal++;
                if (g.pct >= 100) goalsOnTrack++;
            });
        }
    });

    // Status pill
    const now = new Date();
    let statusLabel, statusClass;
    if (now < selectedPhase.start) {
        statusLabel = 'Upcoming';
        statusClass = 'upcoming';
    } else if (now > selectedPhase.end) {
        statusLabel = 'Completed';
        statusClass = 'completed';
    } else {
        statusLabel = 'Current';
        statusClass = 'current';
    }

    // Date range strings
    const startStr = formatDate(selectedPhase.start);
    const endStr   = formatDate(selectedPhase.end);

    el.innerHTML = `
        <div class="ph-hero">
            <div class="ph-hero-header">
                <div class="ph-hero-meta">
                    <span class="ph-status-pill ph-status--${statusClass}">${statusLabel}</span>
                    <h2 class="ph-hero-title">Phase ${phaseNum} &mdash; ${selectedPhase.name}</h2>
                    <p class="ph-hero-dates">${startStr} &ndash; ${endStr}</p>
                    <p class="ph-hero-objective">${selectedPhase.description}</p>
                </div>
                <div class="ph-score-block">
                    <span class="ph-score-pct">${teamAvgPct}%</span>
                    <span class="ph-score-label">team avg</span>
                </div>
            </div>
            <div class="ph-progress-bar">
                <div class="ph-progress-fill" style="width: ${teamAvgPct}%"></div>
            </div>
            <p class="ph-goals-summary">${goalsOnTrack} of ${goalsTotal} goals on track</p>
        </div>
    `;

    // Render Section B immediately after Section A updates
    renderPhaseGoals(phaseProgress, currentSelectedPhaseId);

    // Render Section C — Traveller Cards
    renderTravellerCards(phaseProgress, currentSelectedPhaseId);

    // Render Section D — Group Comparison
    renderGroupComparison(phaseProgress, currentSelectedPhaseId);

    // Render Section E — Kudos Section (current user)
    renderKudosSection(phaseProgress, currentSelectedPhaseId);
}

/* -------------------------------------------------------
   Section B — Phase Goals Table
------------------------------------------------------- */
function renderPhaseGoals(phaseProgress, currentSelectedPhaseId) {
    const el = document.getElementById('ov-section-b');
    if (!el) return;

    // Find phase config for the name
    const phaseConfig = TRAINING_PHASES.find(p => p.id === currentSelectedPhaseId);
    const phaseName   = phaseConfig ? phaseConfig.name : currentSelectedPhaseId;

    const travellers = (phaseProgress && phaseProgress.travellers) || [];

    // Collect goals from each traveller for the selected phase
    // Build a map: goalIndex (and label as fallback key) → { label, totalCompleted, totalTarget, pcts[] }
    const goalMap = new Map();

    travellers.forEach(t => {
        // Find the PhaseResult for the selected phase
        let phaseResult = null;
        if (t.phaseProgress && t.phaseProgress.phaseId === currentSelectedPhaseId) {
            phaseResult = t.phaseProgress;
        } else if (t.programmeProgress && t.programmeProgress.phases) {
            phaseResult = t.programmeProgress.phases.find(ph => ph.phaseId === currentSelectedPhaseId) || null;
        }
        if (!phaseResult || !phaseResult.goals) return;

        phaseResult.goals.forEach((goal, idx) => {
            // Key by index first; fall back to label for stability
            const key = idx;
            if (!goalMap.has(key)) {
                goalMap.set(key, {
                    label:          goal.label || goal.goalId || `Goal ${idx + 1}`,
                    goalId:         goal.goalId || '',
                    totalCompleted: 0,
                    totalTarget:    0,
                    pcts:           [],
                });
            }
            const entry = goalMap.get(key);
            entry.totalCompleted += (goal.completed || 0);
            entry.totalTarget    += (goal.target    || 0);
            entry.pcts.push(goal.pct || 0);
        });
    });

    // If no goal data at all, show a friendly "no data" section
    if (goalMap.size === 0) {
        el.innerHTML = `
            <section class="ov-section">
                <h2 class="ov-section-title">Phase goals &mdash; ${phaseName}</h2>
                <p class="ov-empty-state">No data yet &mdash; check back once training begins.</p>
            </section>
        `;
        return;
    }

    // Build rows
    let rows = '';
    goalMap.forEach(entry => {
        const { label, goalId, totalCompleted, totalTarget, pcts } = entry;

        // Average pct across travellers who contributed
        const avgPct = pcts.length > 0
            ? Math.round(pcts.reduce((sum, p) => sum + p, 0) / pcts.length)
            : 0;

        const barWidth = Math.min(avgPct, 100);

        // Row class: complete (≥100%) or outstanding (behind, <50%)
        let rowClass = '';
        if (avgPct >= 100) {
            rowClass = 'ph-goal--complete';
        } else if (avgPct < 50) {
            rowClass = 'ph-goal--outstanding';
        }

        // "Informational" goals (Goal 1b: target === 0 or goalId === '1b') are display-only
        const isInformational = goalId === '1b' || totalTarget === 0;

        if (isInformational) {
            rows += `
                <tr class="ph-goal--info">
                    <td class="ph-goal-label">${label} <span class="ph-goal-info-tag">informational</span></td>
                    <td class="ov-num">&mdash;</td>
                    <td class="ov-num">${totalCompleted}</td>
                    <td class="ov-num ph-goal-info-note">Not counted in %</td>
                </tr>
            `;
            return;
        }

        // Check if data is essentially empty (all zeroes → future/no-data phase)
        const hasData = pcts.some(p => p > 0) || totalCompleted > 0;

        if (!hasData && totalTarget > 0) {
            // Future phase: show target only, no actual data
            rows += `
                <tr class="ph-goal--future">
                    <td class="ph-goal-label">${label}</td>
                    <td class="ov-num">${totalTarget}</td>
                    <td class="ov-num">&mdash;</td>
                    <td class="ov-num">No data yet &mdash; targets shown</td>
                </tr>
            `;
            return;
        }

        rows += `
            <tr class="${rowClass}">
                <td class="ph-goal-label">${label}</td>
                <td class="ov-num">${totalTarget}</td>
                <td class="ov-num">${totalCompleted}</td>
                <td class="ov-num">
                    <div class="ph-mini-bar">
                        <div class="ph-mini-fill" style="width: ${barWidth}%"></div>
                    </div>
                    ${avgPct}%
                </td>
            </tr>
        `;
    });

    el.innerHTML = `
        <section class="ov-section">
            <h2 class="ov-section-title">Phase goals &mdash; ${phaseName}</h2>
            <div class="ph-goals-table">
                <table class="ov-table">
                    <thead><tr>
                        <th>Goal</th>
                        <th class="ov-th-num">Target</th>
                        <th class="ov-th-num">Team total</th>
                        <th class="ov-th-num">Progress</th>
                    </tr></thead>
                    <tbody>${rows}</tbody>
                </table>
            </div>
        </section>
    `;
}

/* -------------------------------------------------------
   Section C — Traveller Cards
------------------------------------------------------- */
function renderTravellerCards(phaseProgress, currentSelectedPhaseId) {
    const el = document.getElementById('ov-section-c');
    if (!el) return;

    const travellers = (phaseProgress && phaseProgress.travellers) || [];

    if (travellers.length === 0) {
        el.innerHTML = `
            <section class="ov-section">
                <h2 class="ov-section-title">Individual progress</h2>
                <p class="ov-empty-state">No traveller data available.</p>
            </section>
        `;
        return;
    }

    const user = auth.getCurrentUser();
    const currentUserId = user && user.id;

    /**
     * Find the PhaseResult for the given traveller + phase.
     * Checks phaseProgress first (current phase), then falls back to
     * programmeProgress.phases for other phases.
     */
    function getPhaseResult(traveller, phaseId) {
        if (traveller.phaseProgress && traveller.phaseProgress.phaseId === phaseId) {
            return traveller.phaseProgress;
        }
        if (traveller.programmeProgress && traveller.programmeProgress.phases) {
            return traveller.programmeProgress.phases.find(ph => ph.phaseId === phaseId) || null;
        }
        return null;
    }

    /** Render kudos badges for a kudosSummary object; show only counts > 0. */
    function renderKudosBadges(kudosSummary) {
        if (!kudosSummary) return '';
        const labels = {
            pilates: 'Pilates',
            cycle:   'Cycle',
            swim:    'Swim',
            dance:   'Dance',
            sauna:   'Sauna',
            other:   'Other',
            hike:    'Hike',
        };
        let badges = '';
        Object.entries(kudosSummary).forEach(([key, count]) => {
            if (count > 0) {
                const label = labels[key] || capitalize(key);
                badges += `<span class="ph-kudos-badge">${label} &times;${count}</span>`;
            }
        });
        return badges;
    }

    let cards = '';
    travellers.forEach(traveller => {
        const phaseResult   = getPhaseResult(traveller, currentSelectedPhaseId);
        const overallPct    = traveller.programmeProgress
            ? Math.round(traveller.programmeProgress.achieved || 0)
            : 0;

        const isMe = traveller.id === currentUserId;
        const meClass = isMe ? ' ph-traveller-card--me' : '';

        // Phase achievement for the selected phase
        const phasePct = phaseResult ? Math.round(phaseResult.achieved || 0) : 0;

        // Goals list (only for the selected phase)
        let goalsHtml = '';
        if (phaseResult && phaseResult.goals && phaseResult.goals.length > 0) {
            const goalItems = phaseResult.goals.map(goal => {
                const doneClass = (goal.pct || 0) >= 100 ? ' ph-tc-goal--done' : '';
                const label   = goal.label || goal.goalId || '';
                const actual  = goal.completed != null ? goal.completed : '—';
                const target  = goal.target != null ? goal.target : '—';
                // The unit isn't part of the API shape; omit if absent
                const unit    = goal.unit ? ` ${goal.unit}` : '';
                return `<li class="ph-tc-goal${doneClass}">
                    <span class="ph-tc-goal-label">${label}</span>
                    <span class="ph-tc-goal-progress">${actual} / ${target}${unit}</span>
                </li>`;
            }).join('');
            goalsHtml = `<ul class="ph-tc-goals">${goalItems}</ul>`;
        } else {
            goalsHtml = `<ul class="ph-tc-goals">
                <li class="ph-tc-goal"><span class="ph-tc-goal-label">No activities recorded yet.</span></li>
            </ul>`;
        }

        // Kudos: use phaseResult.kudosSummary if available; otherwise traveller.kudosSummary
        const kudosSummary = (phaseResult && phaseResult.kudosSummary)
            || traveller.kudosSummary
            || null;
        const kudosBadges = renderKudosBadges(kudosSummary);
        const kudosHtml = kudosBadges
            ? `<div class="ph-tc-kudos">${kudosBadges}</div>`
            : '';

        cards += `
            <div class="ph-traveller-card${meClass}">
                <div class="ph-tc-header">
                    <span class="ph-tc-name">${(traveller.name || '').toUpperCase()}</span>
                    <span class="ph-tc-pct">${phasePct}%</span>
                </div>
                <div class="ph-progress-bar">
                    <div class="ph-progress-fill" style="width: ${phasePct}%"></div>
                </div>
                ${goalsHtml}
                <div class="ph-tc-footer">
                    <span class="ph-tc-overall-label">Overall Camino prep</span>
                    <span class="ph-tc-overall-pct">${overallPct}%</span>
                </div>
                ${kudosHtml}
            </div>
        `;
    });

    el.innerHTML = `
        <section class="ov-section">
            <h2 class="ov-section-title">Individual progress</h2>
            <div class="ph-traveller-grid">${cards}</div>
        </section>
    `;
}

/* -------------------------------------------------------
   Section D — Group Comparison
------------------------------------------------------- */
function renderGroupComparison(phaseProgress, currentSelectedPhaseId) {
    const el = document.getElementById('ov-section-d');
    if (!el) return;

    const travellers = (phaseProgress && phaseProgress.travellers) || [];

    if (travellers.length === 0) {
        el.innerHTML = `
            <section class="ov-section">
                <h2 class="ov-section-title">Group preparation</h2>
                <p class="ov-empty-state">No traveller data available.</p>
            </section>
        `;
        return;
    }

    /**
     * Find the PhaseResult for a traveller + phaseId.
     * Checks phaseProgress (current phase) first, then programmeProgress.phases.
     */
    function getPhaseResult(traveller, phaseId) {
        if (traveller.phaseProgress && traveller.phaseProgress.phaseId === phaseId) {
            return traveller.phaseProgress;
        }
        if (traveller.programmeProgress && traveller.programmeProgress.phases) {
            return traveller.programmeProgress.phases.find(ph => ph.phaseId === phaseId) || null;
        }
        return null;
    }

    // Build row data for each traveller, then sort by phasePct descending
    const rows = travellers.map(traveller => {
        const phaseResult  = getPhaseResult(traveller, currentSelectedPhaseId);
        const phasePct     = phaseResult ? Math.round(phaseResult.achieved || 0) : 0;
        const overallPct   = traveller.programmeProgress
            ? Math.round(traveller.programmeProgress.achieved || 0)
            : 0;

        // Outstanding goals: goals where pct < 100 (excluding informational goal 1b)
        const outstandingGoals = [];
        if (phaseResult && phaseResult.goals) {
            phaseResult.goals.forEach(goal => {
                if (goal.goalId === '1b') return; // informational only
                if ((goal.pct || 0) < 100) {
                    outstandingGoals.push(goal.label || goal.goalId || 'Goal');
                }
            });
        }

        return { traveller, phasePct, overallPct, outstandingGoals };
    });

    rows.sort((a, b) => b.phasePct - a.phasePct);

    // Build table rows
    let tableRows = '';
    rows.forEach(({ traveller, phasePct, overallPct, outstandingGoals }) => {
        // Row state classes
        let rowClass = '';
        if (phasePct >= 80) {
            rowClass = 'ph-row--on-track';
        } else if (phasePct < 40) {
            rowClass = 'ph-row--needs-attention';
        }

        // Mini bar width clamped to 0–100
        const barWidth = Math.min(Math.max(phasePct, 0), 100);

        // Outstanding goals text: max 2 shown + "and N more" overflow
        let outstandingHtml;
        if (outstandingGoals.length === 0) {
            if (phasePct === 0) {
                outstandingHtml = '<span class="ph-outstanding-none">No activities yet</span>';
            } else {
                outstandingHtml = '<span class="ph-outstanding-none">All goals met ✓</span>';
            }
        } else {
            const shown    = outstandingGoals.slice(0, 2);
            const overflow = outstandingGoals.length - shown.length;
            let text       = shown.join(', ');
            if (overflow > 0) {
                text += `, and ${overflow} more`;
            }
            outstandingHtml = text;
        }

        const name = (traveller.name || '').toUpperCase();

        tableRows += `
            <tr class="${rowClass}">
                <td>${name}</td>
                <td class="ov-num">
                    <div class="ph-mini-bar">
                        <div class="ph-mini-fill" style="width: ${barWidth}%"></div>
                    </div>
                    ${phasePct}%
                </td>
                <td class="ov-num">${overallPct}%</td>
                <td class="ph-outstanding">${outstandingHtml}</td>
            </tr>
        `;
    });

    el.innerHTML = `
        <section class="ov-section">
            <h2 class="ov-section-title">Group preparation</h2>
            <div class="ov-table-wrap">
                <table class="ov-table ov-auto-table ph-group-table">
                    <thead><tr>
                        <th>Traveller</th>
                        <th class="ov-th-num">Phase progress</th>
                        <th class="ov-th-num">Overall</th>
                        <th>Outstanding goals</th>
                    </tr></thead>
                    <tbody>${tableRows}</tbody>
                </table>
            </div>
            <p class="ph-group-note">Every step counts &mdash; keep going! &#x1F3D4;&#xFE0F;</p>
        </section>
    `;
}

/* -------------------------------------------------------
   Section E — Kudos Section (current logged-in user)
------------------------------------------------------- */
function renderKudosSection(phaseProgress, currentSelectedPhaseId) {
    const el = document.getElementById('ov-section-e');
    if (!el) return;

    const user = auth.getCurrentUser();
    if (!user) return;

    const travellers = (phaseProgress && phaseProgress.travellers) || [];

    // Find the current user's traveller entry by id or name
    const me = travellers.find(t =>
        (t.id && t.id === user.id) ||
        (t.name && t.name.toLowerCase() === (user.name || '').toLowerCase())
    );

    if (!me) {
        el.innerHTML = '';
        return;
    }

    // Find kudosSummary for the selected phase first, then fall back to traveller-level
    let kudosSummary = null;
    if (me.phaseProgress && me.phaseProgress.phaseId === currentSelectedPhaseId && me.phaseProgress.kudosSummary) {
        kudosSummary = me.phaseProgress.kudosSummary;
    } else if (me.programmeProgress && me.programmeProgress.phases) {
        const phaseResult = me.programmeProgress.phases.find(ph => ph.phaseId === currentSelectedPhaseId);
        if (phaseResult && phaseResult.kudosSummary) {
            kudosSummary = phaseResult.kudosSummary;
        }
    }
    if (!kudosSummary) {
        kudosSummary = me.kudosSummary || null;
    }

    const KUDOS_MAP = [
        { key: 'pilates', emoji: '🧘', label: 'Pilates' },
        { key: 'cycle',   emoji: '🚴', label: 'Cycling' },
        { key: 'swim',    emoji: '🏊', label: 'Swimming' },
        { key: 'dance',   emoji: '💃', label: 'Dance' },
        { key: 'sauna',   emoji: '🧖', label: 'Sauna' },
        { key: 'other',   emoji: '⚡', label: 'Other' },
    ];

    let tilesHtml = '';
    if (kudosSummary) {
        KUDOS_MAP.forEach(({ key, emoji, label }) => {
            const count = kudosSummary[key] || 0;
            if (count > 0) {
                tilesHtml += `
                    <div class="ph-kudos-tile">
                        <span class="ph-kudos-icon">${emoji}</span>
                        <span class="ph-kudos-count">${count}</span>
                        <span class="ph-kudos-type">${label}</span>
                    </div>`;
            }
        });
    }

    const gridHtml = tilesHtml
        ? `<div class="ph-kudos-grid">${tilesHtml}</div>`
        : `<p class="ov-empty-state">No supporting activities recorded yet — keep it up!</p>`;

    el.innerHTML = `
        <section class="ov-section">
            <h2 class="ov-section-title">Your supporting activities</h2>
            <p class="ph-kudos-note">These don't count towards your achievement score, but every session makes you stronger.</p>
            ${gridHtml}
        </section>
    `;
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

    const el = document.getElementById('ov-totals');
    if (!el) return;
    el.innerHTML = `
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

    const el = document.getElementById('ov-week');
    if (!el) return;
    el.innerHTML = `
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

        let badges = [];
        if (a.wore_camino_boots) badges.push('<span class="ov-badge ov-badge-boots">Boots</span>');
        if (a.stretched_after)   badges.push('<span class="ov-badge ov-badge-stretch">Stretch</span>');
        if (a.conversation_test) badges.push('<span class="ov-badge ov-badge-conv" title="Conversation test: could talk comfortably during the activity">Conversation test</span>');

        rows += `
            <tr class="act-row" data-id="${a.id}" title="Tap to edit">
                <td><span class="ov-type-dot ${typeCls}"></span>${typeLabel}</td>
                <td class="ov-td-date">${formatDate(a.activity_date)}</td>
                <td class="ov-num">${km}</td>
                <td class="ov-num ov-hide-xs">${elev}</td>
                <td class="ov-num">${dur}</td>
                <td>${badges.join(' ') || '&mdash;'}</td>
                <td class="act-edit-cell"><span class="act-edit-icon">&#9998;</span></td>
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

function capitalize(str) {
    return str ? str.charAt(0).toUpperCase() + str.slice(1) : '';
}
