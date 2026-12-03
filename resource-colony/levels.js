/**
 * levels.js
 * Campaign sectors and procedural Endless Frontier generator.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    const LEVELS = [
        {
            id: 1,
            name: 'Sector 1: Verdant Outpost',
            subtitle: 'Establish life support & perimeter defenses',
            description: 'A temperate frontier plateau rich in Iron Ore. Build Solar Arrays, an Oxygen Dome, and Pulse Turrets to survive 3 assault waves.',
            waves: 3,
            firstWaveDelay: 32,
            hasStorms: false,
            hasMeteors: false,
            hasVents: false,
            startingResources: { ore: 100, crystal: 25, biomass: 25 },
            terrainTheme: {
                groundA: '#0d1b2a',
                groundB: '#12263a',
                rockFill: '#1e293b',
                rockStroke: '#475569',
                crater: 'rgba(15, 23, 42, 0.45)'
            },
            nodeCounts: { ore: 16, crystal: 6, biomass: 10 },
            obstacleCount: 14
        },
        {
            id: 2,
            name: 'Sector 2: Dustwind Basin',
            subtitle: 'Endure toxic dust storms & automate mining',
            description: 'Severe sandstorms drain unshielded oxygen fast. Unlocks Crystal Reactors and Arc Towers for crowd control.',
            waves: 4,
            firstWaveDelay: 28,
            hasStorms: true,
            hasMeteors: false,
            hasVents: false,
            startingResources: { ore: 110, crystal: 35, biomass: 30 },
            terrainTheme: {
                groundA: '#231914',
                groundB: '#2d2018',
                rockFill: '#443226',
                rockStroke: '#785946',
                crater: 'rgba(28, 19, 14, 0.48)'
            },
            nodeCounts: { ore: 16, crystal: 9, biomass: 9 },
            obstacleCount: 16
        },
        {
            id: 3,
            name: 'Sector 3: Crystal Chasm',
            subtitle: 'Harvest Aether Crystals amid meteor showers',
            description: 'High-energy crystalline fault lines attract frequent meteor strikes. Fortify your Hub with Repair Bays and Alloy Walls.',
            waves: 5,
            firstWaveDelay: 26,
            hasStorms: false,
            hasMeteors: true,
            hasVents: false,
            startingResources: { ore: 120, crystal: 45, biomass: 30 },
            terrainTheme: {
                groundA: '#171128',
                groundB: '#1f1636',
                rockFill: '#2e1f4d',
                rockStroke: '#6d28d9',
                crater: 'rgba(19, 12, 36, 0.5)'
            },
            nodeCounts: { ore: 14, crystal: 14, biomass: 9 },
            obstacleCount: 18
        },
        {
            id: 4,
            name: 'Sector 4: Volcanic Ridge',
            subtitle: 'Avoid seismic acid vents & Siege Brutes',
            description: 'Unstable crust erupts with corrosive vents while armored Siege Brutes hammer your outer walls.',
            waves: 5,
            firstWaveDelay: 25,
            hasStorms: true,
            hasMeteors: false,
            hasVents: true,
            startingResources: { ore: 135, crystal: 55, biomass: 35 },
            terrainTheme: {
                groundA: '#1e1316',
                groundB: '#2a181c',
                rockFill: '#3f2228',
                rockStroke: '#9f1239',
                crater: 'rgba(24, 12, 16, 0.52)'
            },
            nodeCounts: { ore: 16, crystal: 12, biomass: 11 },
            obstacleCount: 18
        },
        {
            id: 5,
            name: 'Sector 5: Obsidian Core',
            subtitle: 'Final Stand against the Hive Dreadnought',
            description: 'All planetary hazards converge. Survive 6 escalating waves and defeat the Hive Dreadnought to secure the exoplanet.',
            waves: 6,
            firstWaveDelay: 26,
            hasStorms: true,
            hasMeteors: true,
            hasVents: true,
            startingResources: { ore: 160, crystal: 70, biomass: 45 },
            terrainTheme: {
                groundA: '#0b0f19',
                groundB: '#111827',
                rockFill: '#1f2937',
                rockStroke: '#6366f1',
                crater: 'rgba(3, 7, 18, 0.55)'
            },
            nodeCounts: { ore: 18, crystal: 14, biomass: 12 },
            obstacleCount: 20
        },
        {
            id: 'endless',
            name: 'Endless Frontier',
            subtitle: 'Infinite survival — how many waves can your colony hold?',
            description: 'Procedural sector with all structures unlocked and endlessly scaling alien assaults.',
            waves: Infinity,
            firstWaveDelay: 25,
            hasStorms: true,
            hasMeteors: true,
            hasVents: true,
            startingResources: { ore: 140, crystal: 50, biomass: 35 },
            terrainTheme: {
                groundA: '#0f172a',
                groundB: '#162238',
                rockFill: '#334155',
                rockStroke: '#38bdf8',
                crater: 'rgba(15, 23, 42, 0.45)'
            },
            nodeCounts: { ore: 18, crystal: 13, biomass: 12 },
            obstacleCount: 18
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
            const hubY = HEIGHT * 0.5;

            const obstacles = [];
            const craters = [];

            // Decorative craters
            for (let i = 0; i < 24; i++) {
                craters.push({
                    x: 120 + Math.random() * (WIDTH - 240),
                    y: 120 + Math.random() * (HEIGHT - 240),
                    radius: 28 + Math.random() * 54
                });
            }

            // Solid rock formations (keep clear of Hub spawn zone)
            let attempts = 0;
            while (obstacles.length < levelConfig.obstacleCount && attempts < 250) {
                attempts++;
                const radius = 28 + Math.random() * 26;
                const x = 110 + Math.random() * (WIDTH - 220);
                const y = 110 + Math.random() * (HEIGHT - 220);

                if (RC.Physics.dist(x, y, hubX, hubY) < 250) continue;
                if (obstacles.some((o) => RC.Physics.dist(x, y, o.x, o.y) < o.radius + radius + 55)) continue;

                const pts = [];
                const sides = 7;
                for (let s = 0; s < sides; s++) {
                    const a = (s / sides) * Math.PI * 2;
                    const r = radius * (0.78 + Math.random() * 0.3);
                    pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
                }
                obstacles.push({ x, y, radius, pts });
            }

            return { hubX, hubY, obstacles, craters };
        }

        static populateResources(levelConfig, resourceMgr, obstacles, hubX, hubY) {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;

            // Guarantee starter nodes close to Hub so early game flows smoothly
            const starterNodes = [
                { type: 'ore', dx: -170, dy: -85, amt: 130 },
                { type: 'ore', dx: 185, dy: 90, amt: 130 },
                { type: 'biomass', dx: -145, dy: 140, amt: 100 },
                { type: 'crystal', dx: 175, dy: -135, amt: 100 }
            ];
            for (const s of starterNodes) {
                resourceMgr.spawnNode(s.type, hubX + s.dx, hubY + s.dy, s.amt);
            }

            const counts = levelConfig.nodeCounts;
            for (const [type, count] of Object.entries(counts)) {
                let placed = 0;
                let tries = 0;
                while (placed < count && tries < 300) {
                    tries++;
                    const x = 95 + Math.random() * (WIDTH - 190);
                    const y = 95 + Math.random() * (HEIGHT - 190);

                    if (RC.Physics.dist(x, y, hubX, hubY) < 200) continue;
                    if (obstacles.some((o) => RC.Physics.dist(x, y, o.x, o.y) < o.radius + 45)) continue;
                    if (resourceMgr.nodes.some((n) => RC.Physics.dist(x, y, n.x, n.y) < 75)) continue;

                    const amt = type === 'ore' ? 140 : type === 'crystal' ? 110 : 100;
                    resourceMgr.spawnNode(type, x, y, amt);
                    placed++;
                }
            }
        }
    }

    RC.LevelManager = LevelManager;
})();
