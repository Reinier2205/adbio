/**
 * Main Application Entry Point — infographic dashboard
 */

// Map tab index → page name
const TAB_PAGES = ['overview', 'team', 'log-progress'];

document.addEventListener('DOMContentLoaded', async () => {
    let appInitialized = false;
    let activeTabIndex = 0;

    const loginScreen   = document.getElementById('login-screen');
    const appScreen     = document.getElementById('app-screen');
    const travelerSelect = document.getElementById('traveler-select');
    const loginBtn      = document.getElementById('login-btn');
    const logoutBtn     = document.getElementById('logout-btn');

    // Load travelers for login dropdown
    try {
        const travelers = await api.getTravelers();
        travelers.forEach(traveler => {
            const option = document.createElement('option');
            option.value = traveler.name;
            option.textContent = traveler.name;
            travelerSelect.appendChild(option);
        });
    } catch (error) {
        console.error('Failed to load travelers:', error);
    }

    travelerSelect.addEventListener('change', () => {
        loginBtn.disabled = !travelerSelect.value;
    });

    loginBtn.addEventListener('click', async () => {
        const name = travelerSelect.value;
        if (!name) return;
        loginBtn.disabled = true;
        loginBtn.textContent = 'Logging in…';
        try {
            await auth.login(name);
            showApp();
        } catch (error) {
            console.error('Login error:', error);
            alert('Login failed: ' + error.message);
            loginBtn.disabled = false;
            loginBtn.textContent = 'Start training';
        }
    });

    // Share button
    const shareBtn = document.getElementById('share-btn');
    if (shareBtn) {
        shareBtn.addEventListener('click', async () => {
            const url = 'https://delnorte.reinier-olivier.workers.dev';
            const text = 'Join me on Camino Ready — tracking our Camino del Norte training! ' + url;
            if (navigator.share) {
                try {
                    await navigator.share({ title: 'Camino Ready', text, url });
                } catch (e) { /* user cancelled */ }
            } else {
                try {
                    await navigator.clipboard.writeText(url);
                    showShareToast('Link copied — share it with your Camino group!');
                } catch (e) {
                    prompt('Copy this link to share:', url);
                }
            }
        });
    }

    function showShareToast(msg) {
        const old = document.getElementById('share-toast');
        if (old) old.remove();
        const toast = document.createElement('div');
        toast.id = 'share-toast';
        toast.className = 'share-toast';
        toast.textContent = msg;
        document.body.appendChild(toast);
        setTimeout(() => toast.classList.add('share-toast-show'), 10);
        setTimeout(() => {
            toast.classList.remove('share-toast-show');
            setTimeout(() => toast.remove(), 300);
        }, 3000);
    }

    // Logout
    logoutBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to logout?')) {
            auth.logout();
            window.location.reload();
        }
    });

    // Check if already logged in
    if (auth.isAuthenticated()) {
        showApp();
    } else {
        showLogin();
    }

    function showLogin() {
        loginScreen.classList.add('active');
        appScreen.classList.remove('active');
        travelerSelect.value = '';
        loginBtn.disabled = true;
        loginBtn.textContent = 'Start training';
    }

    function showApp() {
        loginScreen.classList.remove('active');
        appScreen.classList.add('active');

        // Update days remaining
        const daysEl = document.getElementById('days-remaining');
        if (daysEl) daysEl.textContent = getDaysUntilCamino();

        if (!appInitialized) {
            appInitialized = true;

            const pageContainer = document.getElementById('page-container');
            router.init(pageContainer);

            // Register all pages
            router.registerPage('overview',         renderOverviewPage);
            router.registerPage('log-progress',     renderLogProgressPage);
            router.registerPage('team',             renderTeamPage);
            router.registerPage('training-plan',    renderTrainingPlanPage);
            router.registerPage('strength-stretch', renderStrengthStretchPage);
            router.registerPage('gear-audit',       renderGearAuditPage);
            router.registerPage('trail-fuel',       renderTrailFuelPage);

            _wireTabSwitcher();
            _wireFABAndSheet();
            _wireHamburgerMenu();
        }

        // Navigate to default tab
        navigateToTab(0);
    }

    /* ---- Tab switcher ---- */
    function _wireTabSwitcher() {
        const tabBtns = document.querySelectorAll('.tab-pill');
        tabBtns.forEach(btn => {
            btn.addEventListener('click', () => {
                navigateToTab(parseInt(btn.dataset.tab, 10));
            });
        });
    }

    /* ---- FAB + Bottom Sheet ---- */
    function _wireFABAndSheet() {
        const fab       = document.getElementById('fab-log-btn');
        const sheet     = document.getElementById('log-sheet');
        const backdrop  = document.getElementById('sheet-backdrop');
        const closeBtn  = document.getElementById('sheet-close-btn');
        const saveBtn   = document.getElementById('sheet-save-btn');

        // Set today's date
        const dateInput = document.getElementById('sheet-date');
        if (dateInput) dateInput.value = new Date().toISOString().split('T')[0];

        function openSheet() {
            sheet.classList.add('sheet-open');
            backdrop.classList.add('sheet-open');
            document.body.style.overflow = 'hidden';
        }

        function closeSheet() {
            sheet.classList.remove('sheet-open');
            backdrop.classList.remove('sheet-open');
            document.body.style.overflow = '';
        }

        // Use .onclick assignment to prevent double-binding on any re-entry
        if (fab)      fab.onclick      = openSheet;
        if (closeBtn) closeBtn.onclick = closeSheet;
        if (backdrop) backdrop.onclick = function(e) {
            // Only close if the click is directly on the backdrop, not on the sheet
            if (e.target === backdrop) closeSheet();
        };

        // Activity type chips — single-select
        let selectedType = 'walk';
        const typeChips = document.getElementById('sheet-type-chips');
        if (typeChips) {
            typeChips.onclick = function(e) {
                const chip = e.target.closest('.sheet-chip');
                if (!chip) return;
                typeChips.querySelectorAll('.sheet-chip').forEach(c => c.classList.remove('sheet-chip-active'));
                chip.classList.add('sheet-chip-active');
                selectedType = chip.dataset.type;
            };
        }

        // Tag chips — multi-select
        const tagChips = document.getElementById('sheet-tag-chips');
        if (tagChips) {
            tagChips.onclick = function(e) {
                const chip = e.target.closest('.sheet-tag-chip');
                if (!chip) return;
                chip.classList.toggle('sheet-tag-active');
            };
        }

        // Save
        if (saveBtn) {
            saveBtn.onclick = async function() {
                saveBtn.disabled = true;
                saveBtn.textContent = 'Saving…';
                try {
                    const dateEl     = document.getElementById('sheet-date');
                    const distEl     = document.getElementById('sheet-distance');
                    const durEl      = document.getElementById('sheet-duration');

                    const hasDistance = selectedType === 'walk' || selectedType === 'cycle' || selectedType === 'swim' || selectedType === 'bowling';

                    const tagActive = tag => {
                        const btn = tagChips && tagChips.querySelector(`[data-tag="${tag}"]`);
                        return btn ? btn.classList.contains('sheet-tag-active') : false;
                    };

                    // Lawn Bowls maps to activity_type 'hike' with a 'Lawn Bowls' note tag
                    const isBowling   = selectedType === 'bowling';
                    const dbType      = isBowling ? 'hike' : selectedType;

                    const activity = {
                        activity_type:     dbType,
                        activity_date:     dateEl ? dateEl.value : new Date().toISOString().split('T')[0],
                        duration_min:      durEl && durEl.value ? parseInt(durEl.value) : null,
                        wore_camino_boots: tagActive('boots'),
                        stretched_after:   tagActive('stretch'),
                        conversation_test: tagActive('conv'),
                        notes:             isBowling ? 'Lawn Bowls' : null,
                    };

                    if (hasDistance && distEl && distEl.value) {
                        activity.distance_km = parseFloat(distEl.value);
                    }

                    await api.createActivity(activity);

                    // Reset sheet form
                    if (distEl) distEl.value = '';
                    if (durEl)  durEl.value  = '';
                    if (dateEl) dateEl.value = new Date().toISOString().split('T')[0];
                    if (tagChips) tagChips.querySelectorAll('.sheet-tag-chip').forEach(c => c.classList.remove('sheet-tag-active'));
                    if (typeChips) {
                        typeChips.querySelectorAll('.sheet-chip').forEach(c => c.classList.remove('sheet-chip-active'));
                        const walkChip = typeChips.querySelector('[data-type="walk"]');
                        if (walkChip) walkChip.classList.add('sheet-chip-active');
                        selectedType = 'walk';
                    }

                    closeSheet();

                    // Refresh active tab view
                    const pageName = TAB_PAGES[activeTabIndex];
                    if (pageName) router.navigate(pageName);

                } catch (err) {
                    console.error('Sheet save error:', err);
                    alert('Could not save activity. Please try again.');
                } finally {
                    saveBtn.disabled = false;
                    saveBtn.textContent = 'Save & Update Gauges';
                }
            };
        }
    }

    /* ---- Hamburger / Nav Drawer ---- */
    function _wireHamburgerMenu() {
        const hamburgerBtn = document.getElementById('hamburger-btn');
        const drawer       = document.getElementById('nav-drawer');
        const drawerBack   = document.getElementById('nav-drawer-backdrop');
        const closeBtn     = document.getElementById('nav-drawer-close');

        if (!hamburgerBtn || !drawer) return;

        function openDrawer() {
            drawer.classList.add('nav-open');
            drawerBack.classList.add('nav-open');
            hamburgerBtn.setAttribute('aria-expanded', 'true');
            document.body.style.overflow = 'hidden';
        }

        function closeDrawer() {
            drawer.classList.remove('nav-open');
            drawerBack.classList.remove('nav-open');
            hamburgerBtn.setAttribute('aria-expanded', 'false');
            document.body.style.overflow = '';
        }

        hamburgerBtn.onclick = openDrawer;
        if (closeBtn)   closeBtn.onclick   = closeDrawer;
        if (drawerBack) drawerBack.onclick  = closeDrawer;

        // Wire nav items
        drawer.querySelectorAll('.nav-drawer-item').forEach(item => {
            item.onclick = function() {
                const page   = item.dataset.navPage;
                const tabIdx = item.dataset.navTab !== undefined ? parseInt(item.dataset.navTab, 10) : -1;

                // Update active state
                drawer.querySelectorAll('.nav-drawer-item').forEach(i => i.classList.remove('nav-item-active'));
                item.classList.add('nav-item-active');

                if (tabIdx >= 0) {
                    navigateToTab(tabIdx);
                } else {
                    router.navigate(page);
                }
                closeDrawer();
            };
        });
    }

    /* Exposed for training-plan.js team-card taps */
    function navigateToTab(tabIndex) {
        activeTabIndex = tabIndex;
        // Update tab UI
        document.querySelectorAll('.tab-pill').forEach(btn => {
            btn.classList.toggle('active', parseInt(btn.dataset.tab, 10) === tabIndex);
        });
        const pageName = TAB_PAGES[tabIndex];
        if (pageName) router.navigate(pageName);
    }
    window.navigateToTab = navigateToTab;
});

/* ============================================================
   Utility functions
   ============================================================ */
function formatDate(date) {
    if (typeof date === 'string') date = new Date(date);
    return date.toLocaleDateString('en-US', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
    });
}

function formatDistance(km) {
    return `${parseFloat(km).toFixed(1)} km`;
}

function formatDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins  = minutes % 60;
    if (hours > 0) return `${hours}h ${mins}m`;
    return `${mins} min`;
}

function getWeekNumber(date) {
    const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
    const dayNum = d.getUTCDay() || 7;
    d.setUTCDate(d.getUTCDate() + 4 - dayNum);
    const yearStart = new Date(Date.UTC(d.getUTCFullYear(), 0, 1));
    return Math.ceil((((d - yearStart) / 86400000) + 1) / 7);
}

function getDaysUntilCamino() {
    const now  = new Date();
    const diff = CONFIG.CAMINO_DATE - now;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function getCurrentPhase() {
    const now = new Date();
    return TRAINING_PHASES.find(phase => now >= phase.start && now <= phase.end) || TRAINING_PHASES[0];
}

function capitalize(str) {
    if (!str) return '';
    return str.charAt(0).toUpperCase() + str.slice(1);
}
