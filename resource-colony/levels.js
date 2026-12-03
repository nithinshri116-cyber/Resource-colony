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
            colonyConfig: {
                initialPop: 6,
                initialFood: 60,
                initialEnergy: 80,
                foodThreshold: 15,
                energyThreshold: 15,
                popGrowthRate: 0.14,
                popDecayRate: 0.16
            },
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
            colonyConfig: {
                initialPop: 6,
                initialFood: 55,
                initialEnergy: 75,
                foodThreshold: 18,
                energyThreshold: 18,
                popGrowthRate: 0.12,
                popDecayRate: 0.18
            },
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
            colonyConfig: {
                initialPop: 7,
                initialFood: 55,
                initialEnergy: 75,
                foodThreshold: 20,
                energyThreshold: 20,
                popGrowthRate: 0.10,
                popDecayRate: 0.20
            },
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
            colonyConfig: {
                initialPop: 7,
                initialFood: 55,
                initialEnergy: 75,
                foodThreshold: 22,
                energyThreshold: 22,
                popGrowthRate: 0.09,
                popDecayRate: 0.22
            },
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
            colonyConfig: {
                initialPop: 8,
                initialFood: 60,
                initialEnergy: 80,
                foodThreshold: 24,
                energyThreshold: 24,
                popGrowthRate: 0.08,
                popDecayRate: 0.24
            },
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
            colonyConfig: {
                initialPop: 6,
                initialFood: 60,
                initialEnergy: 80,
                foodThreshold: 18,
                energyThreshold: 18,
                popGrowthRate: 0.10,
                popDecayRate: 0.20
            },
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
            const hubY = HEIGHT * 0.49;

            // Clearly separated single-screen landscape zones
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
