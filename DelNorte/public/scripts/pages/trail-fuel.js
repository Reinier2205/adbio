/**
 * Trail Fuel Page — design system aligned
 */

async function renderTrailFuelPage() {
    const container = document.getElementById('page-container');

    const NUTRITION_TIMING = [
        { when: '2–3 h before',         what: 'Carbs + protein',      detail: 'Oats with banana, almonds and honey. Scrambled eggs on the side.', icon: '🌅' },
        { when: '30 min before',         what: 'Light snack',          detail: 'Avocado toast on whole grain. Small banana.', icon: '⏱️' },
        { when: 'During (every hour)',   what: 'Quick carbs',          detail: 'Banana, trail mix, energy bar. 150–250 ml water every 20 min.', icon: '🏃' },
        { when: 'Within 30 min after',  what: 'Protein + carbs',      detail: 'Plain yoghurt with fruit, or a protein shake.', icon: '🏁' },
        { when: 'Main meal after',       what: 'Lean protein + carbs', detail: 'Grilled chicken or lentil stew with sweet potato and greens.', icon: '🍽️' },
    ];

    const SNACK_IDEAS = [
        { name: 'Trail mix',        desc: 'Nuts, seeds, dried fruit, dark chocolate chips', icon: '🥜' },
        { name: 'Fresh fruit',      desc: 'Bananas, apples, oranges — easy to carry', icon: '🍎' },
        { name: 'Sandwiches',       desc: 'Whole grain with lean protein and avocado', icon: '🥪' },
        { name: 'Energy bars',      desc: '200–300 kcal, balanced macros', icon: '⚡' },
        { name: 'Hard-boiled eggs', desc: 'Portable protein for recovery', icon: '🥚' },
        { name: 'Cheese & crackers',desc: 'Whole grain crackers with aged cheese', icon: '🧀' },
        { name: 'Nut butter',       desc: 'Single-serve packets for quick energy', icon: '🫙' },
    ];

    container.innerHTML = `
        <div class="page-hero">
            <h1 class="page-hero-title">Trail Fuel</h1>
            <p class="page-hero-sub">Nutrition and hydration for endurance training and recovery</p>
        </div>

        <section class="ov-section">
            <h2 class="ov-section-title" style="color: var(--color-primary)">Training superfoods</h2>
            <div class="tf-foods-grid">
                ${CAMINO_SUPERFOODS.map(f => `
                    <div class="ds-card tf-food-card">
                        <div class="tf-food-icon">${f.icon || '🌿'}</div>
                        <div class="tf-food-name">${f.name}</div>
                        <div class="tf-food-cat">${f.category}</div>
                        <p class="tf-food-desc">${f.description}</p>
                    </div>`).join('')}
            </div>
        </section>

        <section class="ov-section">
            <h2 class="ov-section-title" style="color: var(--color-primary)">Daily nutrition timing</h2>
            <div class="tf-timing-list">
                ${NUTRITION_TIMING.map(item => `
                    <div class="ds-card tf-timing-card">
                        <div class="tf-timing-icon">${item.icon}</div>
                        <div class="tf-timing-body">
                            <div class="tf-timing-when">${item.when}</div>
                            <div class="tf-timing-what">${item.what}</div>
                            <p class="tf-timing-detail">${item.detail}</p>
                        </div>
                    </div>`).join('')}
            </div>
        </section>

        <section class="ov-section">
            <h2 class="ov-section-title" style="color: var(--color-primary)">Hydration</h2>
            <div class="tp-guidelines-grid">
                ${[
                    ['Daily target',       'Aim for 2–3 litres per day, more on training days. Pale yellow urine = good hydration.'],
                    ['Electrolytes',       'For walks over 90 minutes add electrolyte tablets or a sports drink to prevent cramping.'],
                    ['Caffeine strategy',  'Morning coffee is fine. Avoid excessive caffeine before long walks as it can dehydrate.'],
                    ['Weather adjustment', 'Increase intake in hot weather. Carry 1–2 litres on every training walk.'],
                ].map(([t, d]) => `
                    <div class="tp-guideline">
                        <div class="tp-guideline-title">${t}</div>
                        <p class="tp-guideline-desc">${d}</p>
                    </div>`).join('')}
            </div>
        </section>

        <section class="ov-section">
            <h2 class="ov-section-title" style="color: var(--color-primary)">Trail snack ideas</h2>
            <div class="tf-snacks-grid">
                ${SNACK_IDEAS.map(s => `
                    <div class="ds-card tf-snack-card">
                        <div class="tf-snack-icon">${s.icon}</div>
                        <div class="tf-snack-name">${s.name}</div>
                        <div class="tf-snack-desc">${s.desc}</div>
                    </div>`).join('')}
            </div>
        </section>
    `;
}
