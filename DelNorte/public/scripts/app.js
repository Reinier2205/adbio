/**
 * Main Application Entry Point
 */

document.addEventListener('DOMContentLoaded', async () => {
    // Initialize screens
    let appInitialized = false;
    const loginScreen = document.getElementById('login-screen');
    const appScreen = document.getElementById('app-screen');
    const travelerSelect = document.getElementById('traveler-select');
    const loginBtn = document.getElementById('login-btn');
    const logoutBtn = document.getElementById('logout-btn');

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

    // Enable login button when name is selected
    travelerSelect.addEventListener('change', () => {
        loginBtn.disabled = !travelerSelect.value;
    });

    // Handle login
    loginBtn.addEventListener('click', async () => {
        const name = travelerSelect.value;
        if (!name) return;

        loginBtn.disabled = true;
        loginBtn.textContent = 'Logging in...';

        try {
            console.log('Attempting login for:', name);
            await auth.login(name);
            console.log('Login successful');
            showApp();
        } catch (error) {
            console.error('Login error:', error);
            alert('Login failed: ' + error.message);
            loginBtn.disabled = false;
            loginBtn.textContent = 'Start training';
        }
    });

    // Hamburger menu toggle
    const hamburgerBtn = document.getElementById('hamburger-btn');
    const sidebarCloseBtn = document.getElementById('sidebar-close-btn');
    const sidebarOverlay = document.getElementById('sidebar-overlay');
    const sidebar = document.querySelector('.sidebar');

    function openSidebar() {
        sidebar.classList.add('open');
        sidebarOverlay.classList.add('active');
        document.body.style.overflow = 'hidden';
    }

    function closeSidebar() {
        sidebar.classList.remove('open');
        sidebarOverlay.classList.remove('active');
        document.body.style.overflow = '';
    }

    if (hamburgerBtn) hamburgerBtn.addEventListener('click', openSidebar);
    if (sidebarCloseBtn) sidebarCloseBtn.addEventListener('click', closeSidebar);
    if (sidebarOverlay) sidebarOverlay.addEventListener('click', closeSidebar);

    // Close sidebar when a nav link is tapped on mobile
    document.querySelectorAll('.nav-link').forEach(link => {
        link.addEventListener('click', () => {
            if (window.innerWidth <= 768) closeSidebar();
        });
    });

    // Share button
    const shareBtn = document.getElementById('share-btn');
    if (shareBtn) {
        shareBtn.addEventListener('click', async () => {
            const url = 'https://delnorte.reinier-olivier.workers.dev';
            const text = 'Join me on Camino Ready � tracking our Camino del Norte training! ' + url;
            if (navigator.share) {
                // Native share sheet on mobile
                try {
                    await navigator.share({ title: 'Camino Ready', text: 'Join me on Camino Ready � tracking our Camino del Norte training!', url });
                } catch (e) { /* user cancelled */ }
            } else {
                // Fallback: copy to clipboard
                try {
                    await navigator.clipboard.writeText(url);
                    showShareToast('Link copied � share it with your Camino group!');
                } catch (e) {
                    // Last resort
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
        setTimeout(() => { toast.classList.add('share-toast-show'); }, 10);
        setTimeout(() => { toast.classList.remove('share-toast-show'); setTimeout(() => toast.remove(), 300); }, 3000);
    }

    // Handle logout
    logoutBtn.addEventListener('click', () => {
        if (confirm('Are you sure you want to logout?')) {
            auth.logout();
            // Reload the page to reset all state cleanly
            window.location.reload();
        }
    });

    // Check if already logged in
    if (auth.isAuthenticated()) {
        showApp();
    } else {
        showLogin();
    }

    // Handle Strava OAuth return params (Req 7.1)
    handleStravaReturnParam();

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

        // Only initialize router and pages once
        if (!appInitialized) {
            appInitialized = true;

            const pageContainer = document.getElementById('page-container');
            router.init(pageContainer);

            // Register all pages
            router.registerPage('overview', renderOverviewPage);
            router.registerPage('log-progress', renderLogProgressPage);
            router.registerPage('training-plan', renderTrainingPlanPage);
            router.registerPage('strength-stretch', renderStrengthStretchPage);
            router.registerPage('gear-audit', renderGearAuditPage);
            router.registerPage('trail-fuel', renderTrailFuelPage);
        }

        // Navigate to default page
        router.navigate('overview');
    }
});

// Utility functions
function formatDate(date) {
    if (typeof date === 'string') date = new Date(date);
    return date.toLocaleDateString('en-US', { 
        year: 'numeric', 
        month: 'short', 
        day: 'numeric' 
    });
}

function formatDistance(km) {
    return `${parseFloat(km).toFixed(1)} km`;
}

function formatDuration(minutes) {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    if (hours > 0) {
        return `${hours}h ${mins}m`;
    }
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
    const now = new Date();
    const diff = CONFIG.CAMINO_DATE - now;
    return Math.ceil(diff / (1000 * 60 * 60 * 24));
}

function getCurrentPhase() {
    const now = new Date();
    return TRAINING_PHASES.find(phase => now >= phase.start && now <= phase.end) || TRAINING_PHASES[0];
}

// Handle ?strava=connected|cancelled|error after OAuth redirect (Req 7.1)
function handleStravaReturnParam() {
    const params = new URLSearchParams(window.location.search);
    const strava = params.get('strava');
    if (!strava) return;

    // Strip the query param without a full navigation
    const clean = window.location.pathname + window.location.hash;
    window.history.replaceState(null, '', clean);

    const messages = {
        connected: 'Connected to Strava \u2014 your activities are being imported.',
        cancelled: 'Strava connection was cancelled.',
        error: 'Strava connection failed. Please try again.',
    };
    const msg = messages[strava] || `Strava: ${strava}`;
    showStravaReturnToast(msg);
}

function showStravaReturnToast(msg) {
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
    }, 5000);
}
