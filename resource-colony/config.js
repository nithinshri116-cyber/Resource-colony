/**
 * config.js
 * Central configuration, balance constants, building definitions, and asset manifest
 * for Resource Colony.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    const CONFIG = {
        GAME_TITLE: 'Resource Colony',
        VERSION: '1.0.0',

        WORLD: {
            WIDTH: 2400,
            HEIGHT: 1600,
            GRID_SIZE: 48,
            MIN_EDGE_MARGIN: 64
        },

        DAY_CYCLE: {
            DURATION: 80, // seconds per full day/night cycle
            NIGHT_START: 0.56,
            NIGHT_END: 0.90,
            MAX_DARKNESS: 0.72
        },

        PLAYER: {
            RADIUS: 18,
            SPEED: 240,
            DASH_SPEED: 620,
            DASH_DURATION: 0.18,
            DASH_COOLDOWN: 1.6,
            MAX_HP: 120,
            MAX_O2: 100,
            O2_DRAIN_OUTSIDE: 3.4,     // per second outside O2 aura
            O2_DRAIN_NIGHT_MULT: 1.45,
            O2_DRAIN_STORM_MULT: 1.8,
            O2_REFILL_RATE: 26,        // per second inside O2 aura
            SUIT_HP_DRAIN_NO_O2: 9,    // HP/s when O2 == 0
            MINE_RANGE: 145,
            MINE_RATE: 18,
            REPAIR_RANGE: 145,
            REPAIR_RATE: 24,
            WEAPON_RANGE: 370,
            WEAPON_DAMAGE: 22,
            WEAPON_COOLDOWN: 0.22,
            PROJECTILE_SPEED: 680,
            PICKUP_MAGNET_RADIUS: 115
        },

        RESOURCES: {
            ore: {
                id: 'ore',
                name: 'Iron Ore',
                color: '#f59e0b',
                glow: 'rgba(245, 158, 11, 0.35)',
                icon: '◆'
            },
            crystal: {
                id: 'crystal',
                name: 'Aether Crystal',
                color: '#a855f7',
                glow: 'rgba(168, 85, 247, 0.4)',
                icon: '❖'
            },
            biomass: {
                id: 'biomass',
                name: 'Biomass',
                color: '#10b981',
                glow: 'rgba(16, 185, 129, 0.35)',
                icon: '✦'
            }
        },

        BUILDINGS: {
            hub: {
                id: 'hub',
                name: 'Command Hub',
                hotkey: null,
                size: 84,
                radius: 42,
                maxHp: 900,
                cost: { ore: 0, crystal: 0, biomass: 0 },
                powerDelta: 18,
                o2Delta: 22,
                o2Radius: 270,
                lightRadius: 340,
                buildable: false,
                description: 'Colony heart. Provides baseline power, oxygen, and healing aura.'
            },
            solar: {
                id: 'solar',
                name: 'Solar Array',
                hotkey: '1',
                size: 48,
                radius: 23,
                maxHp: 120,
                cost: { ore: 25, crystal: 0, biomass: 0 },
                powerDelta: 14,
                nightPowerDelta: 4,
                o2Delta: 0,
                lightRadius: 90,
                buildable: true,
                unlockLevel: 1,
                color: '#38bdf8',
                description: '+14 Power during day (+4 at night).'
            },
            o2dome: {
                id: 'o2dome',
                name: 'Oxygen Dome',
                hotkey: '2',
                size: 54,
                radius: 26,
                maxHp: 150,
                cost: { ore: 30, crystal: 0, biomass: 12 },
                powerDelta: -4,
                o2Delta: 20,
                o2Radius: 235,
                lightRadius: 210,
                buildable: true,
                unlockLevel: 1,
                color: '#22d3ee',
                description: 'Creates a breathable O2 safe zone and boosts colony life support.'
            },
            harvester: {
                id: 'harvester',
                name: 'Auto-Harvester',
                hotkey: '3',
                size: 50,
                radius: 24,
                maxHp: 160,
                cost: { ore: 40, crystal: 10, biomass: 0 },
                powerDelta: -5,
                o2Delta: 0,
                lightRadius: 120,
                buildable: true,
                unlockLevel: 1,
                color: '#10b981',
                description: 'Deploys an autonomous drone to mine and haul nearby resources.'
            },
            turret: {
                id: 'turret',
                name: 'Pulse Turret',
                hotkey: '4',
                size: 46,
                radius: 22,
                maxHp: 190,
                cost: { ore: 35, crystal: 12, biomass: 0 },
                powerDelta: -6,
                o2Delta: 0,
                range: 290,
                damage: 20,
                cooldown: 0.42,
                lightRadius: 165,
                buildable: true,
                unlockLevel: 1,
                color: '#f59e0b',
                description: 'Automated defense turret firing high-velocity plasma bolts.'
            },
            cryo: {
                id: 'cryo',
                name: 'Arc Tower',
                hotkey: '5',
                size: 50,
                radius: 24,
                maxHp: 210,
                cost: { ore: 45, crystal: 25, biomass: 0 },
                powerDelta: -9,
                o2Delta: 0,
                range: 250,
                damage: 24,
                slowFactor: 0.45,
                cooldown: 1.05,
                lightRadius: 185,
                buildable: true,
                unlockLevel: 2,
                color: '#a855f7',
                description: 'Emits chaining shockwaves that damage and slow up to 3 enemies.'
            },
            reactor: {
                id: 'reactor',
                name: 'Crystal Reactor',
                hotkey: '6',
                size: 56,
                radius: 27,
                maxHp: 240,
                cost: { ore: 55, crystal: 30, biomass: 0 },
                powerDelta: 34,
                nightPowerDelta: 34,
                o2Delta: 0,
                lightRadius: 200,
                buildable: true,
                unlockLevel: 2,
                color: '#c084fc',
                description: 'Generates +34 steady Power both day and night.'
            },
            repairbay: {
                id: 'repairbay',
                name: 'Repair Bay',
                hotkey: '7',
                size: 50,
                radius: 24,
                maxHp: 170,
                cost: { ore: 40, crystal: 10, biomass: 18 },
                powerDelta: -6,
                o2Delta: 0,
                healRange: 240,
                healRate: 14,
                lightRadius: 145,
                buildable: true,
                unlockLevel: 1,
                color: '#34d399',
                description: 'Automatically repairs nearby structures and player suit.'
            },
            wall: {
                id: 'wall',
                name: 'Alloy Wall',
                hotkey: '8',
                size: 44,
                radius: 22,
                maxHp: 380,
                cost: { ore: 14, crystal: 0, biomass: 0 },
                powerDelta: 0,
                o2Delta: 0,
                lightRadius: 50,
                buildable: true,
                unlockLevel: 1,
                color: '#64748b',
                description: 'Reinforced barricade that blocks and absorbs hostile assaults.'
            }
        },

        ENEMIES: {
            skitterer: {
                id: 'skitterer',
                name: 'Skitterer',
                radius: 14,
                hp: 45,
                speed: 122,
                damage: 11,
                attackCooldown: 0.8,
                range: 28,
                color: '#f43f5e',
                score: 25,
                drop: { ore: 4, biomass: 3 }
            },
            spitter: {
                id: 'spitter',
                name: 'Acid Spitter',
                radius: 16,
                hp: 65,
                speed: 88,
                damage: 14,
                attackCooldown: 1.75,
                range: 240,
                color: '#a3e635',
                score: 45,
                drop: { biomass: 6, crystal: 2 }
            },
            brute: {
                id: 'brute',
                name: 'Siege Brute',
                radius: 24,
                hp: 210,
                speed: 62,
                damage: 28,
                attackCooldown: 1.25,
                range: 36,
                color: '#fb923c',
                score: 90,
                drop: { ore: 12, crystal: 4 }
            },
            stalker: {
                id: 'stalker',
                name: 'Night Stalker',
                radius: 15,
                hp: 85,
                speed: 155,
                damage: 18,
                attackCooldown: 0.7,
                range: 30,
                color: '#c084fc',
                score: 65,
                drop: { crystal: 5, biomass: 5 }
            },
            queen: {
                id: 'queen',
                name: 'Hive Dreadnought',
                radius: 36,
                hp: 950,
                speed: 52,
                damage: 42,
                attackCooldown: 1.4,
                range: 48,
                color: '#e11d48',
                score: 500,
                drop: { ore: 30, crystal: 25, biomass: 25 }
            }
        },

        ASSETS: {
            sprites: {
                player: 'assets/sprites/player-rover.svg',
                hub: 'assets/sprites/hub-core.svg',
                turret: 'assets/sprites/turret.svg',
                harvester: 'assets/sprites/harvester-drone.svg',
                skitterer: 'assets/sprites/alien-skitterer.svg',
                crystal: 'assets/sprites/crystal-node.svg'
            },
            sounds: {
                pickup: 'assets/sounds/pickup.wav',
                build: 'assets/sounds/build.wav',
                laser: 'assets/sounds/laser.wav',
                mine: 'assets/sounds/mine.wav',
                explosion: 'assets/sounds/explosion.wav',
                alarm: 'assets/sounds/alarm.wav'
            }
        }
    };

    RC.CONFIG = CONFIG;
})();
