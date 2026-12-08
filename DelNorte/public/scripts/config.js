/**
 * Application Configuration
 */

const CONFIG = {
    API_BASE_URL: '',  // Empty string for same-origin (works for both local and production)
    TRAINING_START: new Date('2026-11-01'),
    CAMINO_DATE: new Date('2027-06-01'),
    BOOT_READY_KM: 100,
    CONVERSATION_TEST_MINUTES: 120,
};

// Training phases
const TRAINING_PHASES = [
    {
        id: 'foundation',
        name: 'Foundation',
        start: new Date('2026-11-01'),
        end: new Date('2026-12-31'),
        description: 'Establish a consistent walking habit and build basic endurance. Walk more than 5 km per session, aiming for 10 km on your long walk.',
        weeklyStructure: 'Minimum 10.5 km · 2 walks/week · 10 km long walk every 2nd week · 2 Pilates/strength sessions'
    },
    {
        id: 'expansion',
        name: 'Expansion',
        start: new Date('2027-01-01'),
        end: new Date('2027-03-31'),
        description: 'Increase weekly distance and experience on varied terrain. Carry your Camino pack once a month on a full-gear walk.',
        weeklyStructure: 'Minimum 20 km · 10 km+ walk every week · 1 hill/terrain walk · 1 full-gear walk/month'
    },
    {
        id: 'trek-readiness',
        name: 'Trek readiness',
        start: new Date('2027-04-01'),
        end: new Date('2027-05-31'),
        description: 'Prepare for consecutive walking days with your full Camino equipment. Two consecutive 10 km+ days every second week.',
        weeklyStructure: 'Every 2nd week: 2 consecutive days 10 km+ · Full pack on 3 walking days total · Taper final 10 days'
    }
];

// Nutritional superfoods
const CAMINO_SUPERFOODS = [
    {
        id: 'oats',
        name: 'Oats',
        category: 'BREAKFAST · CARBOHYDRATE · FIBER',
        description: 'A powerful whole-grain breakfast that boosts sustained energy, good for heart health and longer walks.',
        icon: '🥣'
    },
    {
        id: 'lean-beef',
        name: 'Lean beef',
        category: 'PROTEIN · IRON · RECOVERY',
        description: 'High-quality protein and iron combo. Excellent for muscle repair and fighting fatigue.',
        icon: '🥩'
    },
    {
        id: 'bananas',
        name: 'Bananas',
        category: 'FRUIT · QUICK ENERGY · POTASSIUM',
        description: 'Fast-acting carbohydrates and potassium for energy and cramp prevention. Perfect for walking days.',
        icon: '🍌'
    },
    {
        id: 'eggs',
        name: 'Eggs',
        category: 'PROTEIN · BREAKFAST · RECOVERY',
        description: 'Complete protein source. Excellent for muscle endurance and all-around health.',
        icon: '🥚'
    },
    {
        id: 'beans-lentils',
        name: 'Beans & lentils',
        category: 'PROTEIN · FIBER · HEART HEALTH',
        description: 'Plant-based protein with slow-digesting carbs. Great for heart health and sustained energy.',
        icon: '🫘'
    },
    {
        id: 'avocado',
        name: 'Avocado',
        category: 'HEALTHY FATS · FIBER · ENERGY',
        description: 'Heart-healthy fats and fiber. Packed with nutrients and helps boost metabolism.',
        icon: '🥑'
    },
    {
        id: 'nuts',
        name: 'Nuts',
        category: 'SNACK · HEALTHY FATS · PROTEIN',
        description: 'Energy-dense trail snack. Almonds and walnuts are especially good for endurance training.',
        icon: '🥜'
    },
    {
        id: 'plain-yoghurt',
        name: 'Plain yoghurt',
        category: 'PROTEIN · CALCIUM · PROBIOTICS',
        description: 'Muscle-repairing protein with beneficial probiotics for gut health and energy.',
        icon: '🥛'
    }
];
