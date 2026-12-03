/**
 * levels.js
 * Campaign sectors and procedural Endless Frontier generator.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    const LEVELS = [
        {
            id: 1,
            levelNumber: 1,
            name: 'Colony Foundation',
            difficulty: 'Easy',
            difficultyTier: 'easy',
            mode: 'timed_survival',
            durationSeconds: 90,
            starThresholds: { twoStar: 1550, threeStar: 2150 },
            noHazards: true,
            o2DrainScale: 0.25,
            minRequirements: { food: 35, energy: 45, population: 5 },
            subtitle: 'Balance Food, Energy & Population',
            description: 'Collect Food (West) and Energy (East), deposit at the Central Colony Base, and sustain your colony until the timer ends.',
            waves: 0,
            firstWaveDelay: 90,
            hasStorms: false,
            hasMeteors: false,
            hasVents: false,
            startingResources: { ore: 80, crystal: 15, biomass: 15 },
            colonyConfig: {
                initialPop: 6,
                initialFood: 45,
                initialEnergy: 54,
                foodThreshold: 25,
                energyThreshold: 30,
                popGrowthRate: 0.035,
                popDecayRate: 0.14,
                consumptionRampSeconds: 25,
                hubFoodProdScale: 0.55,
                hubEnergyProdScale: 0.14
            },
            terrainTheme: {
                groundA: '#0d1b2a',
                groundB: '#12263a',
                rockFill: '#1e293b',
                rockStroke: '#475569',
                crater: 'rgba(15, 23, 42, 0.45)'
            },
            nodeCounts: { ore: 2, crystal: 4, biomass: 4 },
            obstacleCount: 4
        },
        {
            id: 2,
            levelNumber: 2,
            name: 'Dual Resource Challenge',
            difficulty: 'Medium',
            difficultyTier: 'medium',
            mode: 'dual_targets',
            parTimeSeconds: 135,
            starThresholds: { twoStar: 1750, threeStar: 2000 },
            noWaves: true,
            hasDynamicHazards: true,
            o2DrainScale: 0.45,
            deliveryTargets: { food: 90, energy: 90 },
            minRequirements: { food: 25, energy: 30, population: 5 },
            subtitle: 'Simultaneous Food & Energy targets with moving hazards',
            description: 'Complete simultaneous Food and Energy deliveries while dodging moving hazards, shifting patrol paths, and temporary blocked routes.',
            waves: 0,
            firstWaveDelay: 999,
            hasStorms: false,
            hasMeteors: false,
            hasVents: false,
            startingResources: { ore: 110, crystal: 35, biomass: 30 },
            colonyConfig: {
                initialPop: 6,
                initialFood: 50,
                initialEnergy: 60,
                foodThreshold: 25,
                energyThreshold: 30,
                popGrowthRate: 0.04,
                popDecayRate: 0.16,
                foodConsScale: 1.15,
                energyConsScale: 1.15,
                hubFoodProdScale: 0.48,
                hubEnergyProdScale: 0.08
            },
            terrainTheme: {
                groundA: '#231914',
                groundB: '#2d2018',
                rockFill: '#443226',
                rockStroke: '#785946',
                crater: 'rgba(28, 19, 14, 0.48)'
            },
            nodeCounts: { ore: 2, crystal: 4, biomass: 4 },
            obstacleCount: 8
        },
        {
            id: 3,
            levelNumber: 3,
            name: 'Environmental Crisis',
            difficulty: 'Medium-Hard',
            difficultyTier: 'medium-hard',
            mode: 'weather_survival',
            durationSeconds: 135,
            starThresholds: { twoStar: 2050, threeStar: 2600 },
            noWaves: true,
            hasStorms: true,
            hasScheduledWeather: true,
            hasMeteors: false,
            hasVents: false,
            o2DrainScale: 0.65,
            minRequirements: { food: 45, energy: 50, population: 6 },
            subtitle: 'Dry unstable terrain, sandstorms & extreme weather',
            description: 'Stockpile resources on an arid, fractured surface before controlled Sandstorms and Extreme Weather cut solar power, food output, and visibility.',
            waves: 0,
            firstWaveDelay: 999,
            weatherSchedule: [
                { start: 0, end: 26, state: 'clear', label: 'Initial Prep Window', shortLabel: 'CLEAR', solarMult: 1.0, foodMult: 1.0, visibilityDim: 0.0, energyConsMult: 1.0, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: false },
                { start: 26, end: 50, state: 'sandstorm', label: 'Sandstorm', shortLabel: 'SANDSTORM', solarMult: 0.45, foodMult: 0.60, visibilityDim: 0.44, energyConsMult: 1.18, stormTarget: 0.72, wearRate: 0.0, isEvent: true, isRecovery: false },
                { start: 50, end: 74, state: 'recovery', label: 'Recovery Period', shortLabel: 'RECOVERY', solarMult: 1.15, foodMult: 1.15, visibilityDim: 0.0, energyConsMult: 0.92, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: true },
                { start: 74, end: 98, state: 'extreme_weather', label: 'Extreme Weather Period', shortLabel: 'EXTREME', solarMult: 0.28, foodMult: 0.40, visibilityDim: 0.66, energyConsMult: 1.32, stormTarget: 1.0, wearRate: 0.65, isEvent: true, isRecovery: false },
                { start: 98, end: 116, state: 'recovery', label: 'Post-Storm Recovery', shortLabel: 'RECOVERY', solarMult: 1.15, foodMult: 1.15, visibilityDim: 0.0, energyConsMult: 0.92, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: true },
                { start: 116, end: 135, state: 'sandstorm', label: 'Final Sandstorm Surge', shortLabel: 'SANDSTORM', solarMult: 0.42, foodMult: 0.55, visibilityDim: 0.52, energyConsMult: 1.22, stormTarget: 0.84, wearRate: 0.0, isEvent: true, isRecovery: false }
            ],
            startingResources: { ore: 115, crystal: 40, biomass: 30 },
            colonyConfig: {
                initialPop: 6,
                initialFood: 58,
                initialEnergy: 68,
                foodThreshold: 25,
                energyThreshold: 30,
                popGrowthRate: 0.045,
                popDecayRate: 0.16,
                foodConsScale: 1.1,
                energyConsScale: 1.1,
                hubFoodProdScale: 0.6,
                hubEnergyProdScale: 0.15
            },
            terrainTheme: {
                groundA: '#2b1810',
                groundB: '#3f2317',
                rockFill: '#5c3624',
                rockStroke: '#a1623b',
                crater: 'rgba(31, 15, 9, 0.55)',
                fissures: true
            },
            nodeCounts: { ore: 4, crystal: 4, biomass: 5 },
            obstacleCount: 10
        },
        {
            id: 4,
            levelNumber: 4,
            name: 'Expansion Mission',
            difficulty: 'Hard',
            difficultyTier: 'hard',
            mode: 'expansion_outpost',
            parTimeSeconds: 165,
            starThresholds: { twoStar: 2780, threeStar: 3000 },
            noWaves: true,
            o2DrainScale: 0.75,
            outpostCost: { ore: 40, crystal: 20 },
            activationReq: { food: 25, energy: 30 },
            mainMin: { food: 35, energy: 40, population: 5 },
            outpostMin: { food: 35, energy: 40, population: 3 },
            stabilityHoldSeconds: 20,
            criticalShortageLimit: 18,
            subtitle: 'Establish Secondary Outpost & run inter-zone transport',
            description: 'Connect Main Base (West) and Secondary Outpost (East), manage separate storage capacities, prioritize inter-zone shuttles, and stabilize both territories.',
            waves: 0,
            firstWaveDelay: 999,
            hasStorms: true,
            hasMeteors: false,
            hasVents: false,
            startingResources: { ore: 105, crystal: 40, biomass: 25 },
            colonyConfig: {
                initialPop: 6,
                initialFood: 54,
                initialEnergy: 64,
                foodThreshold: 25,
                energyThreshold: 30,
                popGrowthRate: 0.05,
                popDecayRate: 0.18,
                foodConsScale: 1.2,
                energyConsScale: 1.2,
                hubFoodProdScale: 0.52,
                hubEnergyProdScale: 0.14
            },
            terrainTheme: {
                groundA: '#1e1316',
                groundB: '#2a181c',
                rockFill: '#3f2228',
                rockStroke: '#9f1239',
                crater: 'rgba(24, 12, 16, 0.52)'
            },
            nodeCounts: { ore: 6, crystal: 6, biomass: 6 },
            obstacleCount: 8
        },
        {
            id: 5,
            levelNumber: 5,
            name: 'Ultimate Colony Survival',
            difficulty: 'Very Hard',
            difficultyTier: 'very-hard',
            mode: 'ultimate_survival',
            durationSeconds: 150,
            starThresholds: { twoStar: 3300, threeStar: 4350 },
            noWaves: true,
            hasDynamicHazards: true,
            hasStorms: true,
            hasScheduledWeather: true,
            hasMeteors: false,
            hasVents: false,
            o2DrainScale: 0.85,
            outpostCost: { ore: 35, crystal: 20 },
            activationReq: { food: 25, energy: 25 },
            deliveryTargets: { food: 75, energy: 75 },
            mainMin: { food: 35, energy: 40, population: 5 },
            outpostMin: { food: 30, energy: 35, population: 3 },
            criticalShortageLimit: 20,
            outpostBaseCap: { food: 65, energy: 75, pop: 5 },
            subtitle: 'Two zones, tight storage, hazards & storms — survive the final countdown',
            description: 'Keep the entire dual-zone colony alive through dynamic hazards, scheduled superstorms, tight storage caps, and high resource demand until 00:00.',
            waves: 0,
            firstWaveDelay: 999,
            weatherSchedule: [
                { start: 0, end: 45, state: 'clear', label: 'Prep & Grid Phase', shortLabel: 'CLEAR', solarMult: 1.0, foodMult: 1.0, visibilityDim: 0.0, energyConsMult: 1.0, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: false },
                { start: 45, end: 66, state: 'sandstorm', label: 'Sandstorm Front', shortLabel: 'SANDSTORM', solarMult: 0.48, foodMult: 0.65, visibilityDim: 0.42, energyConsMult: 1.15, stormTarget: 0.72, wearRate: 0.0, isEvent: true, isRecovery: false },
                { start: 66, end: 75, state: 'recovery', label: 'Post-Storm Recovery', shortLabel: 'RECOVERY', solarMult: 1.15, foodMult: 1.15, visibilityDim: 0.0, energyConsMult: 0.92, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: true },
                { start: 75, end: 93, state: 'clear', label: 'Clear Atmospheric Window', shortLabel: 'CLEAR', solarMult: 1.0, foodMult: 1.0, visibilityDim: 0.0, energyConsMult: 1.0, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: false },
                { start: 93, end: 129, state: 'recovery', label: 'Harvest & Supply Window', shortLabel: 'RECOVERY', solarMult: 1.15, foodMult: 1.15, visibilityDim: 0.0, energyConsMult: 0.92, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: true },
                { start: 129, end: 145, state: 'extreme_weather', label: 'Final Superstorm Surge', shortLabel: 'EXTREME', solarMult: 0.34, foodMult: 0.48, visibilityDim: 0.58, energyConsMult: 1.24, stormTarget: 0.94, wearRate: 0.35, isEvent: true, isRecovery: false },
                { start: 145, end: 150, state: 'recovery', label: 'Final Survival Hold', shortLabel: 'FINAL HOLD', solarMult: 1.15, foodMult: 1.15, visibilityDim: 0.0, energyConsMult: 0.94, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: true }
            ],
            missionEvents: [
                {
                    id: 'ev_energy_shortage',
                    type: 'energy_shortage',
                    title: 'Energy Shortage Surge',
                    shortLabel: 'GRID SURGE',
                    warnStart: 10,
                    start: 16,
                    end: 36,
                    warnMessage: '⚡ ENERGY SHORTAGE WARNING (6s): Grid instability will raise power draw +25% & trim grid output -28% for 20s!',
                    activeMessage: '⚡ ENERGY SHORTAGE ACTIVE (20s): Grid draw +25%, output -28% — deliver Crystal or add Solar/Reactors!',
                    modifiers: { energyProdMult: 0.72, energyConsMult: 1.25, foodProdMult: 1.0 }
                },
                {
                    id: 'ev_storm_front',
                    type: 'environmental_storm',
                    title: 'Environmental Sandstorm',
                    shortLabel: 'STORM',
                    warnStart: 39,
                    start: 45,
                    end: 66,
                    warnMessage: '🌪 ENVIRONMENTAL STORM (6s): Sandstorm Front arriving for 21s — deposit cargo & stabilize reserves!',
                    activeMessage: '🌪 ENVIRONMENTAL STORM (21s): Solar -52%, Crop -35%, visibility reduced — guard both bases!',
                    modifiers: { energyProdMult: 1.0, energyConsMult: 1.0, foodProdMult: 1.0 }
                },
                {
                    id: 'ev_food_interruption',
                    type: 'food_interruption',
                    title: 'Food Production Interruption',
                    shortLabel: 'CROP LOCK',
                    warnStart: 69,
                    start: 75,
                    end: 93,
                    warnMessage: '🌾 FOOD INTERRUPTION WARNING (6s): Bio-filter flush will cut passive Food production -60% for 18s!',
                    activeMessage: '🌾 FOOD PRODUCTION INTERRUPTED (18s): Passive Food -60% — harvest Biomass directly & shuttle to Outpost!',
                    modifiers: { energyProdMult: 1.0, energyConsMult: 1.0, foodProdMult: 0.40 }
                },
                {
                    id: 'ev_emergency_supply',
                    type: 'emergency_supply',
                    title: 'Emergency Supply Order',
                    shortLabel: 'SUPPLY REQ',
                    warnStart: 96,
                    start: 102,
                    end: 122,
                    warnMessage: '📦 EMERGENCY COLONY SUPPLY (6s): Command needs +25 Food & +25 Energy delivered within 20s!',
                    activeMessage: '📦 EMERGENCY SUPPLY ACTIVE (20s): Deliver +25 Food & +25 Energy to Main or Outpost (+350 Score & +HP)!',
                    supplyReq: { food: 25, energy: 25 },
                    modifiers: { energyProdMult: 1.0, energyConsMult: 1.0, foodProdMult: 1.0 }
                },
                {
                    id: 'ev_final_superstorm',
                    type: 'environmental_storm',
                    title: 'Final Superstorm Surge',
                    shortLabel: 'SUPERSTORM',
                    warnStart: 124,
                    start: 129,
                    end: 145,
                    warnMessage: '⛈ FINAL SUPERSTORM (5s): Extreme weather arriving for 16s — make final deliveries & brace!',
                    activeMessage: '⛈ FINAL SUPERSTORM ACTIVE (16s): Extreme Solar & Crop drop — hold both zones until 150s!',
                    modifiers: { energyProdMult: 1.0, energyConsMult: 1.0, foodProdMult: 1.0 }
                }
            ],
            startingResources: { ore: 100, crystal: 40, biomass: 28 },
            colonyConfig: {
                initialPop: 6,
                initialFood: 56,
                initialEnergy: 68,
                foodThreshold: 26,
                energyThreshold: 32,
                popGrowthRate: 0.055,
                popDecayRate: 0.16,
                foodConsScale: 1.24,
                energyConsScale: 1.24,
                storageCapScale: 0.7,
                hubFoodProdScale: 0.52,
                hubEnergyProdScale: 0.28
            },
            terrainTheme: {
                groundA: '#0b0f1a',
                groundB: '#161b2e',
                rockFill: '#242c44',
                rockStroke: '#818cf8',
                crater: 'rgba(6, 8, 18, 0.58)',
                fissures: true
            },
            nodeCounts: { ore: 6, crystal: 7, biomass: 7 },
            obstacleCount: 8
        }
    ];

    class LevelManager {
        static getLevels() {
            return LEVELS;
        }

        static getLevelById(id) {
            return LEVELS.find((lvl) => String(lvl.id) === String(id)) || LEVELS[0];
        }

        static generateWorld(levelConfig) {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            const hubX = WIDTH * 0.5;
            const hubY = HEIGHT * 0.49;

            // Level 1: Clear two-step Food (West) & Energy (East) layout with simple navigation & limited static rocks
            if (levelConfig.mode === 'timed_survival') {
                const zones = {
                    base: {
                        label: 'COLONY BASE',
                        x: hubX,
                        y: hubY,
                        rx: 185,
                        ry: 138
                    },
                    resources: [
                        {
                            id: 'food_zone',
                            label: 'FOOD COLLECTION AREA',
                            type: 'biomass',
                            x: 195,
                            y: hubY,
                            rx: 118,
                            ry: 155,
                            fill: 'rgba(6, 95, 70, 0.24)',
                            stroke: 'rgba(16, 185, 129, 0.55)'
                        },
                        {
                            id: 'energy_zone',
                            label: 'ENERGY COLLECTION AREA',
                            type: 'crystal',
                            x: WIDTH - 195,
                            y: hubY,
                            rx: 118,
                            ry: 155,
                            fill: 'rgba(14, 116, 144, 0.22)',
                            stroke: 'rgba(56, 189, 248, 0.55)'
                        }
                    ]
                };

                const craters = [
                    { x: 350, y: 155, radius: 26 },
                    { x: WIDTH - 350, y: 155, radius: 24 },
                    { x: 360, y: 550, radius: 28 },
                    { x: WIDTH - 360, y: 550, radius: 26 }
                ];

                // 4 limited static obstacles placed off the straight West-Center-East pathways
                const obstacles = [
                    this._makeRockObstacle(415, 195, 28),
                    this._makeRockObstacle(415, 515, 28),
                    this._makeRockObstacle(WIDTH - 415, 195, 28),
                    this._makeRockObstacle(WIDTH - 415, 515, 28)
                ];

                return { hubX, hubY, obstacles, craters, zones };
            }

            // Level 2: Two separate resource target locations + dual corridors for shifting/blocked routes
            if (levelConfig.mode === 'dual_targets') {
                const zones = {
                    base: {
                        label: 'COLONY BASE',
                        x: hubX,
                        y: hubY,
                        rx: 182,
                        ry: 136
                    },
                    resources: [
                        {
                            id: 'food_target_nw',
                            label: 'FOOD TARGET ZONE',
                            type: 'biomass',
                            x: 190,
                            y: 225,
                            rx: 118,
                            ry: 122,
                            fill: 'rgba(6, 95, 70, 0.25)',
                            stroke: 'rgba(16, 185, 129, 0.6)'
                        },
                        {
                            id: 'energy_target_se',
                            label: 'ENERGY TARGET ZONE',
                            type: 'crystal',
                            x: WIDTH - 190,
                            y: 485,
                            rx: 118,
                            ry: 122,
                            fill: 'rgba(14, 116, 144, 0.24)',
                            stroke: 'rgba(56, 189, 248, 0.6)'
                        }
                    ]
                };

                const craters = [
                    { x: 210, y: 525, radius: 34 },
                    { x: WIDTH - 210, y: 195, radius: 32 },
                    { x: 520, y: 145, radius: 24 },
                    { x: 760, y: 565, radius: 26 }
                ];

                // Static rock islands dividing West and East approaches into Upper/Lower corridors
                const obstacles = [
                    this._makeRockObstacle(380, 290, 28),
                    this._makeRockObstacle(380, 445, 26),
                    this._makeRockObstacle(WIDTH - 380, 275, 26),
                    this._makeRockObstacle(WIDTH - 380, 430, 28),
                    this._makeRockObstacle(520, 185, 24),
                    this._makeRockObstacle(WIDTH - 520, 525, 24)
                ];

                return { hubX, hubY, obstacles, craters, zones };
            }

            // Level 3: Dry and unstable planetary surface with arid basins & tectonic fissures
            if (levelConfig.mode === 'weather_survival') {
                const zones = {
                    base: {
                        label: 'COLONY BASE',
                        x: hubX,
                        y: hubY,
                        rx: 184,
                        ry: 138
                    },
                    resources: [
                        {
                            id: 'arid_bio_nw',
                            label: 'HYDROPONIC BASIN',
                            type: 'biomass',
                            x: 200,
                            y: 215,
                            rx: 112,
                            ry: 105,
                            fill: 'rgba(22, 101, 52, 0.22)',
                            stroke: 'rgba(52, 211, 153, 0.55)'
                        },
                        {
                            id: 'arid_bio_se',
                            label: 'OXYGEN FLORA FLATS',
                            type: 'biomass',
                            x: WIDTH - 200,
                            y: 505,
                            rx: 112,
                            ry: 105,
                            fill: 'rgba(22, 101, 52, 0.22)',
                            stroke: 'rgba(52, 211, 153, 0.55)'
                        },
                        {
                            id: 'solar_crystal_ne',
                            label: 'SOLAR CRYSTAL MESA',
                            type: 'crystal',
                            x: WIDTH - 205,
                            y: 210,
                            rx: 116,
                            ry: 110,
                            fill: 'rgba(14, 116, 144, 0.20)',
                            stroke: 'rgba(56, 189, 248, 0.55)'
                        },
                        {
                            id: 'fractured_ore_sw',
                            label: 'FRACTURED ORE RIDGE',
                            type: 'ore',
                            x: 205,
                            y: 505,
                            rx: 116,
                            ry: 110,
                            fill: 'rgba(180, 83, 9, 0.22)',
                            stroke: 'rgba(245, 158, 11, 0.55)'
                        }
                    ]
                };

                const craters = [
                    { x: 430, y: 150, radius: 30 },
                    { x: WIDTH - 430, y: 560, radius: 34 },
                    { x: 145, y: 365, radius: 26 },
                    { x: WIDTH - 145, y: 355, radius: 28 },
                    { x: 525, y: 575, radius: 24 },
                    { x: WIDTH - 525, y: 140, radius: 24 }
                ];

                const fissures = [
                    [{ x: 295, y: 110 }, { x: 350, y: 165 }, { x: 325, y: 235 }, { x: 385, y: 290 }],
                    [{ x: WIDTH - 305, y: 605 }, { x: WIDTH - 365, y: 545 }, { x: WIDTH - 335, y: 475 }, { x: WIDTH - 395, y: 425 }],
                    [{ x: 315, y: 580 }, { x: 375, y: 520 }, { x: 425, y: 545 }],
                    [{ x: WIDTH - 315, y: 135 }, { x: WIDTH - 375, y: 195 }, { x: WIDTH - 435, y: 170 }]
                ];

                const obstacles = [
                    this._makeRockObstacle(385, 255, 26),
                    this._makeRockObstacle(385, 455, 28),
                    this._makeRockObstacle(WIDTH - 385, 255, 28),
                    this._makeRockObstacle(WIDTH - 385, 455, 26),
                    this._makeRockObstacle(545, 145, 24),
                    this._makeRockObstacle(WIDTH - 545, 570, 24),
                    this._makeRockObstacle(125, 355, 26),
                    this._makeRockObstacle(WIDTH - 125, 355, 26)
                ];

                return { hubX, hubY, obstacles, craters, fissures, zones };
            }

            // Level 4 & Level 5: Two connected colony zones (West Main Base + East Secondary Outpost) & Transport Paths
            if (levelConfig.mode === 'expansion_outpost' || levelConfig.mode === 'ultimate_survival') {
                const isUltimate = levelConfig.mode === 'ultimate_survival';
                const leftHubX = 255;
                const leftHubY = 360;
                const outpostX = WIDTH - 255;
                const outpostY = 360;

                const zones = {
                    base: {
                        label: 'MAIN COLONY BASE (WEST)',
                        x: leftHubX,
                        y: leftHubY,
                        rx: 152,
                        ry: 132
                    },
                    outpost: {
                        label: 'SECONDARY OUTPOST (EAST)',
                        x: outpostX,
                        y: outpostY,
                        rx: 152,
                        ry: 132
                    },
                    resources: [
                        {
                            id: 'west_bio_nw',
                            label: 'WEST BIO-FIELD',
                            type: 'biomass',
                            x: 150,
                            y: 175,
                            rx: 92,
                            ry: 72,
                            fill: 'rgba(6, 95, 70, 0.24)',
                            stroke: 'rgba(16, 185, 129, 0.55)'
                        },
                        {
                            id: 'west_ore_sw',
                            label: 'WEST ORE VEIN',
                            type: 'ore',
                            x: 150,
                            y: 545,
                            rx: 92,
                            ry: 72,
                            fill: 'rgba(180, 83, 9, 0.22)',
                            stroke: 'rgba(245, 158, 11, 0.55)'
                        },
                        {
                            id: 'west_cry_mid',
                            label: 'CRYSTAL POCKET',
                            type: 'crystal',
                            x: 425,
                            y: 155,
                            rx: 78,
                            ry: 58,
                            fill: 'rgba(14, 116, 144, 0.22)',
                            stroke: 'rgba(56, 189, 248, 0.52)'
                        },
                        {
                            id: 'east_cry_ne',
                            label: 'EAST CRYSTAL FIELD',
                            type: 'crystal',
                            x: WIDTH - 150,
                            y: 175,
                            rx: 92,
                            ry: 72,
                            fill: 'rgba(14, 116, 144, 0.24)',
                            stroke: 'rgba(56, 189, 248, 0.58)'
                        },
                        {
                            id: 'east_bio_se',
                            label: 'EAST HYDRO-BASIN',
                            type: 'biomass',
                            x: WIDTH - 150,
                            y: 545,
                            rx: 92,
                            ry: 72,
                            fill: 'rgba(6, 95, 70, 0.24)',
                            stroke: 'rgba(16, 185, 129, 0.55)'
                        },
                        {
                            id: 'east_ore_mid',
                            label: 'EAST ORE RIDGE',
                            type: 'ore',
                            x: WIDTH - 425,
                            y: 565,
                            rx: 78,
                            ry: 58,
                            fill: 'rgba(180, 83, 9, 0.22)',
                            stroke: 'rgba(245, 158, 11, 0.52)'
                        }
                    ]
                };

                const transportPaths = [
                    {
                        id: 'north_corridor',
                        label: 'NORTH TRANSPORT ROUTE',
                        points: [
                            { x: leftHubX + 55, y: leftHubY - 58 },
                            { x: 470, y: 215 },
                            { x: 810, y: 215 },
                            { x: outpostX - 55, y: outpostY - 58 }
                        ]
                    },
                    {
                        id: 'south_corridor',
                        label: 'SOUTH TRANSPORT ROUTE',
                        points: [
                            { x: leftHubX + 55, y: leftHubY + 58 },
                            { x: 470, y: 505 },
                            { x: 810, y: 505 },
                            { x: outpostX - 55, y: outpostY + 58 }
                        ]
                    }
                ];

                const craters = [
                    { x: 525, y: 140, radius: 24 },
                    { x: 755, y: 580, radius: 24 },
                    { x: 350, y: 565, radius: 26 },
                    { x: WIDTH - 350, y: 155, radius: 26 }
                ];

                // Central ridge obstacles forming clear North & South transport corridors between zones
                const obstacles = [
                    this._makeRockObstacle(640, 125, 26),
                    this._makeRockObstacle(640, 295, 28),
                    this._makeRockObstacle(640, 425, 28),
                    this._makeRockObstacle(640, 595, 26),
                    this._makeRockObstacle(470, 360, 26),
                    this._makeRockObstacle(810, 360, 26)
                ];

                const fissures = isUltimate ? [
                    [{ x: 545, y: 120 }, { x: 590, y: 175 }, { x: 640, y: 155 }],
                    [{ x: 640, y: 555 }, { x: 690, y: 535 }, { x: 735, y: 595 }],
                    [{ x: 430, y: 310 }, { x: 485, y: 350 }, { x: 450, y: 405 }],
                    [{ x: WIDTH - 430, y: 405 }, { x: WIDTH - 485, y: 365 }, { x: WIDTH - 450, y: 310 }]
                ] : [];

                return { hubX: leftHubX, hubY: leftHubY, outpostX, outpostY, obstacles, craters, fissures, transportPaths, zones };
            }

            // Clearly separated single-screen landscape zones for Levels 2-5
            const zones = {
                base: {
                    label: 'COLONY BASE',
                    x: hubX,
                    y: hubY,
                    rx: 190,
                    ry: 142
                },
                resources: [
                    {
                        id: 'ore_ridge',
                        label: 'ORE RIDGE',
                        type: 'ore',
                        x: 175,
                        y: hubY,
                        rx: 112,
                        ry: 165,
                        fill: 'rgba(180, 83, 9, 0.16)',
                        stroke: 'rgba(245, 158, 11, 0.42)'
                    },
                    {
                        id: 'crystal_basin',
                        label: 'CRYSTAL BASIN',
                        type: 'crystal',
                        x: WIDTH - 175,
                        y: hubY,
                        rx: 112,
                        ry: 165,
                        fill: 'rgba(126, 34, 206, 0.16)',
                        stroke: 'rgba(168, 85, 247, 0.44)'
                    },
                    {
                        id: 'bio_grove_nw',
                        label: 'BIO-GROVE',
                        type: 'biomass',
                        x: 375,
                        y: 168,
                        rx: 96,
                        ry: 64,
                        fill: 'rgba(6, 95, 70, 0.22)',
                        stroke: 'rgba(16, 185, 129, 0.42)'
                    },
                    {
                        id: 'bio_grove_se',
                        label: 'BIO-GROVE',
                        type: 'biomass',
                        x: WIDTH - 375,
                        y: 538,
                        rx: 96,
                        ry: 64,
                        fill: 'rgba(6, 95, 70, 0.22)',
                        stroke: 'rgba(16, 185, 129, 0.42)'
                    }
                ]
            };

            const obstacles = [];
            const craters = [];

            // Decorative subtle terrain craters (outside core base pad)
            for (let i = 0; i < 14; i++) {
                const cx = 80 + Math.random() * (WIDTH - 160);
                const cy = 90 + Math.random() * (HEIGHT - 190);
                if (RC.Physics.dist(cx, cy, hubX, hubY) < 200) continue;
                craters.push({
                    x: cx,
                    y: cy,
                    radius: 20 + Math.random() * 28
                });
            }

            // Tactical ridge obstacles separating zones & forming defensive lanes
            const anchorObstacles = [
                { x: 345, y: 278, r: 28 },
                { x: 345, y: 448, r: 30 },
                { x: WIDTH - 345, y: 268, r: 30 },
                { x: WIDTH - 345, y: 438, r: 28 },
                { x: 545, y: 158, r: 26 },
                { x: WIDTH - 545, y: 546, r: 26 },
                { x: 255, y: 145, r: 24 },
                { x: WIDTH - 255, y: 552, r: 24 }
            ];

            const targetCount = Math.min(12, Math.max(6, Math.round(levelConfig.obstacleCount * 0.6)));
            for (let i = 0; i < anchorObstacles.length && obstacles.length < targetCount; i++) {
                const a = anchorObstacles[i];
                obstacles.push(this._makeRockObstacle(
                    a.x + (Math.random() - 0.5) * 16,
                    a.y + (Math.random() - 0.5) * 14,
                    a.r
                ));
            }

            let attempts = 0;
            while (obstacles.length < targetCount && attempts < 140) {
                attempts++;
                const radius = 22 + Math.random() * 14;
                const x = 95 + Math.random() * (WIDTH - 190);
                const y = 105 + Math.random() * (HEIGHT - 220);

                if (RC.Physics.dist(x, y, hubX, hubY) < 215) continue;
                if (zones.resources.some((z) => RC.Physics.dist(x, y, z.x, z.y) < Math.max(z.rx, z.ry) * 0.72)) continue;
                if (obstacles.some((o) => RC.Physics.dist(x, y, o.x, o.y) < o.radius + radius + 55)) continue;

                obstacles.push(this._makeRockObstacle(x, y, radius));
            }

            return { hubX, hubY, obstacles, craters, zones };
        }

        static _makeRockObstacle(x, y, radius) {
            const pts = [];
            const sides = 7;
            for (let s = 0; s < sides; s++) {
                const a = (s / sides) * Math.PI * 2;
                const r = radius * (0.78 + Math.random() * 0.28);
                pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
            }
            return { x, y, radius, pts };
        }

        static populateResources(levelConfig, resourceMgr, obstacles, hubX, hubY, zones) {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;

            if (levelConfig.mode === 'timed_survival') {
                const foodZone = zones.resources.find((z) => z.id === 'food_zone');
                const energyZone = zones.resources.find((z) => z.id === 'energy_zone');

                const foodOffsets = [
                    { dx: -35, dy: -82 }, { dx: 38, dy: -32 }, { dx: -32, dy: 38 }, { dx: 35, dy: 88 }
                ];
                for (const off of foodOffsets) {
                    resourceMgr.spawnNode('biomass', foodZone.x + off.dx, foodZone.y + off.dy, 150);
                }

                const energyOffsets = [
                    { dx: -35, dy: -82 }, { dx: 35, dy: -32 }, { dx: -32, dy: 38 }, { dx: 38, dy: 88 }
                ];
                for (const off of energyOffsets) {
                    resourceMgr.spawnNode('crystal', energyZone.x + off.dx, energyZone.y + off.dy, 150);
                }

                // Optional Ore deposits north/south of Base for building Solar Arrays or Bio-Domes
                resourceMgr.spawnNode('ore', hubX, hubY - 178, 120);
                resourceMgr.spawnNode('ore', hubX, hubY + 178, 120);
                return;
            }

            if (levelConfig.mode === 'dual_targets') {
                const foodZone = zones.resources.find((z) => z.id === 'food_target_nw');
                const energyZone = zones.resources.find((z) => z.id === 'energy_target_se');

                const fOff = [{ dx: -38, dy: -46 }, { dx: 36, dy: -24 }, { dx: -28, dy: 42 }, { dx: 38, dy: 48 }];
                for (const off of fOff) {
                    resourceMgr.spawnNode('biomass', foodZone.x + off.dx, foodZone.y + off.dy, 150);
                }

                const eOff = [{ dx: -36, dy: -46 }, { dx: 36, dy: -26 }, { dx: -30, dy: 40 }, { dx: 38, dy: 48 }];
                for (const off of eOff) {
                    resourceMgr.spawnNode('crystal', energyZone.x + off.dx, energyZone.y + off.dy, 150);
                }

                resourceMgr.spawnNode('ore', hubX - 40, hubY + 185, 110);
                resourceMgr.spawnNode('ore', hubX + 40, hubY - 185, 110);
                return;
            }

            if (levelConfig.mode === 'weather_survival') {
                const bioNW = zones.resources.find((z) => z.id === 'arid_bio_nw');
                const bioSE = zones.resources.find((z) => z.id === 'arid_bio_se');
                const cryNE = zones.resources.find((z) => z.id === 'solar_crystal_ne');
                const oreSW = zones.resources.find((z) => z.id === 'fractured_ore_sw');

                resourceMgr.spawnNode('biomass', bioNW.x - 35, bioNW.y - 24, 140);
                resourceMgr.spawnNode('biomass', bioNW.x + 36, bioNW.y + 24, 140);
                resourceMgr.spawnNode('biomass', bioSE.x - 36, bioSE.y - 22, 140);
                resourceMgr.spawnNode('biomass', bioSE.x + 35, bioSE.y + 24, 140);

                resourceMgr.spawnNode('crystal', cryNE.x - 38, cryNE.y - 28, 135);
                resourceMgr.spawnNode('crystal', cryNE.x + 34, cryNE.y + 22, 135);
                resourceMgr.spawnNode('crystal', cryNE.x - 10, cryNE.y + 44, 125);

                resourceMgr.spawnNode('ore', oreSW.x - 36, oreSW.y - 26, 140);
                resourceMgr.spawnNode('ore', oreSW.x + 34, oreSW.y + 24, 140);
                resourceMgr.spawnNode('ore', oreSW.x + 8, oreSW.y - 42, 130);

                // Quick starter deposits right outside the base compound rim for pre-storm prep
                resourceMgr.spawnNode('crystal', hubX + 205, hubY - 18, 115);
                resourceMgr.spawnNode('ore', hubX - 205, hubY + 18, 120);
                return;
            }

            if (levelConfig.mode === 'expansion_outpost' || levelConfig.mode === 'ultimate_survival') {
                const bioW = zones.resources.find((z) => z.id === 'west_bio_nw');
                const oreW = zones.resources.find((z) => z.id === 'west_ore_sw');
                const cryW = zones.resources.find((z) => z.id === 'west_cry_mid');
                const cryE = zones.resources.find((z) => z.id === 'east_cry_ne');
                const bioE = zones.resources.find((z) => z.id === 'east_bio_se');
                const oreE = zones.resources.find((z) => z.id === 'east_ore_mid');
                const amtScale = levelConfig.mode === 'ultimate_survival' ? 1.15 : 1.0;

                resourceMgr.spawnNode('biomass', bioW.x - 32, bioW.y - 18, Math.round(135 * amtScale));
                resourceMgr.spawnNode('biomass', bioW.x + 34, bioW.y + 18, Math.round(135 * amtScale));
                resourceMgr.spawnNode('ore', oreW.x - 32, oreW.y - 16, Math.round(140 * amtScale));
                resourceMgr.spawnNode('ore', oreW.x + 34, oreW.y + 18, Math.round(140 * amtScale));
                resourceMgr.spawnNode('crystal', cryW.x, cryW.y, Math.round(115 * amtScale));

                resourceMgr.spawnNode('crystal', cryE.x - 32, cryE.y - 18, Math.round(140 * amtScale));
                resourceMgr.spawnNode('crystal', cryE.x + 34, cryE.y + 18, Math.round(140 * amtScale));
                resourceMgr.spawnNode('biomass', bioE.x - 32, bioE.y - 18, Math.round(130 * amtScale));
                resourceMgr.spawnNode('biomass', bioE.x + 34, bioE.y + 18, Math.round(130 * amtScale));
                resourceMgr.spawnNode('ore', oreE.x, oreE.y, Math.round(125 * amtScale));

                if (levelConfig.mode === 'ultimate_survival') {
                    // Rich rapid-response rim deposits near both territories so player can handle early crunch
                    resourceMgr.spawnNode('biomass', hubX - 155, hubY - 12, 130);
                    resourceMgr.spawnNode('crystal', WIDTH - hubX + 155, hubY + 12, 130);
                }
                return;
            }

            // Place distinct resource clusters inside their dedicated extraction zones
            const oreZone = zones.resources.find((z) => z.id === 'ore_ridge');
            const cryZone = zones.resources.find((z) => z.id === 'crystal_basin');
            const bioZones = zones.resources.filter((z) => z.type === 'biomass');

            // Starter accessible veins near base edges + full zone deposits
            const oreOffsets = [
                { dx: -40, dy: -95 }, { dx: 35, dy: -35 }, { dx: -30, dy: 45 }, { dx: 40, dy: 105 }
            ];
            for (const off of oreOffsets) {
                resourceMgr.spawnNode('ore', oreZone.x + off.dx, oreZone.y + off.dy, 145);
            }

            const cryOffsets = [
                { dx: -35, dy: -90 }, { dx: 35, dy: -20 }, { dx: -25, dy: 65 }, { dx: 30, dy: 110 }
            ];
            const cryCount = Math.min(4, Math.max(2, Math.round((levelConfig.nodeCounts.crystal || 6) * 0.35)));
            for (let i = 0; i < cryCount; i++) {
                const off = cryOffsets[i % cryOffsets.length];
                resourceMgr.spawnNode('crystal', cryZone.x + off.dx, cryZone.y + off.dy, 120);
            }

            for (const bz of bioZones) {
                resourceMgr.spawnNode('biomass', bz.x - 32, bz.y - 8, 105);
                resourceMgr.spawnNode('biomass', bz.x + 34, bz.y + 12, 105);
            }

            // Two quick starter deposits right outside the base compound rim for smooth opening
            resourceMgr.spawnNode('ore', hubX - 210, hubY - 12, 120);
            resourceMgr.spawnNode('crystal', hubX + 210, hubY + 14, 100);

            // Optional 1-2 scattered outer nodes if level has high richness, kept clear of HUD edges
            const extraOre = Math.max(0, Math.floor((levelConfig.nodeCounts.ore - 14) / 2));
            for (let i = 0; i < extraOre; i++) {
                const x = 140 + Math.random() * (WIDTH - 280);
                const y = 120 + Math.random() * (HEIGHT - 240);
                if (RC.Physics.dist(x, y, hubX, hubY) < 220) continue;
                if (obstacles.some((o) => RC.Physics.dist(x, y, o.x, o.y) < o.radius + 42)) continue;
                if (resourceMgr.nodes.some((n) => RC.Physics.dist(x, y, n.x, n.y) < 62)) continue;
                resourceMgr.spawnNode('ore', x, y, 130);
            }
        }
    }

    RC.LevelManager = LevelManager;
})();
