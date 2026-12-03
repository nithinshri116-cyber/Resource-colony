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
            WIDTH: 1280,
            HEIGHT: 720,
            GRID_SIZE: 40,
            MIN_EDGE_MARGIN: 36
        },

        DAY_CYCLE: {
            DURATION: 80, // seconds per full day/night cycle
            NIGHT_START: 0.56,
            NIGHT_END: 0.90,
            MAX_DARKNESS: 0.70
        },

        PLAYER: {
            RADIUS: 15,
            SPEED: 205,
            DASH_SPEED: 520,
            DASH_DURATION: 0.17,
            DASH_COOLDOWN: 1.5,
            MAX_HP: 120,
            MAX_O2: 100,
            O2_DRAIN_OUTSIDE: 3.4,     // per second outside O2 aura
            O2_DRAIN_NIGHT_MULT: 1.45,
            O2_DRAIN_STORM_MULT: 1.8,
            O2_REFILL_RATE: 26,        // per second inside O2 aura
            SUIT_HP_DRAIN_NO_O2: 9,    // HP/s when O2 == 0
            MINE_RANGE: 115,
            MINE_RATE: 18,
            REPAIR_RANGE: 115,
            REPAIR_RATE: 24,
            WEAPON_RANGE: 320,
            WEAPON_DAMAGE: 22,
            WEAPON_COOLDOWN: 0.22,
            PROJECTILE_SPEED: 620,
            PICKUP_MAGNET_RADIUS: 95
        },

        COLONY_RESOURCES: {
            food: {
                initial: 55,
                perPopConsumption: 0.28, // Food consumed per colonist per second
                biomassToFoodRatio: 1.35 // Collecting/depositing 1 Biomass adds +1.35 Food
            },
            energy: {
                initial: 75,
                perPopConsumption: 0.22, // Life-support energy consumed per colonist per second
                crystalToEnergyRatio: 1.35 // Depositing 1 Crystal adds +1.35 Energy
            },
            population: {
                initial: 6,
                minFoodThreshold: 12,    // Food above this allows population growth
                minEnergyThreshold: 12,  // Energy above this allows population growth
                growthRateBase: 0.24,    // Max colonists gained per second during surplus
                starveLossRate: 0.42,    // Colonists lost per second when Food == 0
                blackoutLossRate: 0.24   // Colonists lost per second when Energy == 0
            }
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
                size: 72,
                radius: 36,
                maxHp: 900,
                cost: { ore: 0, crystal: 0, biomass: 0 },
                powerDelta: 18,
                o2Delta: 22,
                o2Radius: 190,
                lightRadius: 260,
                foodProd: 2.0,
                foodCap: 120,
                energyProd: 6.5,
                energyCap: 150,
                popCap: 12,
                buildable: false,
                description: 'Colony heart. Houses 12 colonists, stores 120 Food & 150 Energy, and sustains baseline life support.'
            },
            outpost: {
                id: 'outpost',
                name: 'Secondary Outpost',
                hotkey: null,
                size: 62,
                radius: 31,
                maxHp: 650,
                cost: { ore: 40, crystal: 20, biomass: 0 },
                powerDelta: 0,
                o2Delta: 14,
                o2Radius: 165,
                lightRadius: 225,
                foodProd: 0,
                foodCap: 0,
                energyProd: 0,
                energyCap: 0,
                popCap: 0,
                buildable: false,
                description: 'Eastern expansion hub. Upgrades expand Outpost Food/Energy storage & colonist capacity.'
            },
            solar: {
                id: 'solar',
                name: 'Solar Array',
                hotkey: '1',
                size: 40,
                radius: 19,
                maxHp: 120,
                cost: { ore: 25, crystal: 0, biomass: 0 },
                powerDelta: 14,
                nightPowerDelta: 4,
                energyProd: 5.5,
                energyNightProd: 1.6,
                energyCap: 35,
                o2Delta: 0,
                lightRadius: 75,
                buildable: true,
                unlockLevel: 1,
                color: '#38bdf8',
                description: '+5.5 Energy/s day (+1.6/s night) and +35 Energy battery capacity.'
            },
            o2dome: {
                id: 'o2dome',
                name: 'Oxygen Dome',
                hotkey: '2',
                size: 44,
                radius: 21,
                maxHp: 150,
                cost: { ore: 30, crystal: 0, biomass: 12 },
                powerDelta: -4,
                energyCons: 1.6,
                foodProd: 2.4,
                foodCap: 40,
                popCap: 6,
                o2Delta: 20,
                o2Radius: 175,
                lightRadius: 170,
                buildable: true,
                unlockLevel: 1,
                color: '#22d3ee',
                description: 'Hydroponic O2 dome: +2.4 Food/s, +40 Food cap, +6 Pop cap, breathable O2 zone.'
            },
            harvester: {
                id: 'harvester',
                name: 'Auto-Harvester',
                hotkey: '3',
                size: 42,
                radius: 20,
                maxHp: 160,
                cost: { ore: 40, crystal: 10, biomass: 0 },
                powerDelta: -5,
                energyCons: 1.8,
                o2Delta: 0,
                lightRadius: 95,
                buildable: true,
                unlockLevel: 1,
                color: '#10b981',
                description: 'Deploys an autonomous drone to mine nearby resources (-1.8 Energy/s).'
            },
            turret: {
                id: 'turret',
                name: 'Pulse Turret',
                hotkey: '4',
                size: 40,
                radius: 19,
                maxHp: 190,
                cost: { ore: 35, crystal: 12, biomass: 0 },
                powerDelta: -6,
                energyCons: 2.0,
                o2Delta: 0,
                range: 225,
                damage: 20,
                cooldown: 0.42,
                lightRadius: 135,
                buildable: true,
                unlockLevel: 1,
                color: '#f59e0b',
                description: 'Automated defense turret firing plasma bolts (-2.0 Energy/s).'
            },
            cryo: {
                id: 'cryo',
                name: 'Arc Tower',
                hotkey: '5',
                size: 42,
                radius: 20,
                maxHp: 210,
                cost: { ore: 45, crystal: 25, biomass: 0 },
                powerDelta: -9,
                energyCons: 3.0,
                o2Delta: 0,
                range: 195,
                damage: 24,
                slowFactor: 0.45,
                cooldown: 1.05,
                lightRadius: 150,
                buildable: true,
                unlockLevel: 2,
                color: '#a855f7',
                description: 'Emits chaining shockwaves that damage & slow up to 3 enemies (-3.0 Energy/s).'
            },
            reactor: {
                id: 'reactor',
                name: 'Crystal Reactor',
                hotkey: '6',
                size: 46,
                radius: 22,
                maxHp: 240,
                cost: { ore: 55, crystal: 30, biomass: 0 },
                powerDelta: 34,
                nightPowerDelta: 34,
                energyProd: 13.5,
                energyNightProd: 13.5,
                energyCap: 80,
                o2Delta: 0,
                lightRadius: 165,
                buildable: true,
                unlockLevel: 2,
                color: '#c084fc',
                description: 'Generates +13.5 Energy/s day & night and adds +80 Energy capacity.'
            },
            repairbay: {
                id: 'repairbay',
                name: 'Repair Bay',
                hotkey: '7',
                size: 42,
                radius: 20,
                maxHp: 170,
                cost: { ore: 40, crystal: 10, biomass: 18 },
                powerDelta: -6,
                energyCons: 2.0,
                o2Delta: 0,
                healRange: 185,
                healRate: 14,
                lightRadius: 120,
                buildable: true,
                unlockLevel: 1,
                color: '#34d399',
                description: 'Automatically repairs nearby structures & player suit (-2.0 Energy/s).'
            },
            wall: {
                id: 'wall',
                name: 'Alloy Wall',
                hotkey: '8',
                size: 38,
                radius: 19,
                maxHp: 380,
                cost: { ore: 14, crystal: 0, biomass: 0 },
                powerDelta: 0,
                o2Delta: 0,
                lightRadius: 45,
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
                radius: 12,
                hp: 45,
                speed: 96,
                damage: 11,
                attackCooldown: 0.8,
                range: 24,
                color: '#f43f5e',
                score: 25,
                drop: { ore: 4, biomass: 3 }
            },
            spitter: {
                id: 'spitter',
                name: 'Acid Spitter',
                radius: 14,
                hp: 65,
                speed: 74,
                damage: 14,
                attackCooldown: 1.75,
                range: 190,
                color: '#a3e635',
                score: 45,
                drop: { biomass: 6, crystal: 2 }
            },
            brute: {
                id: 'brute',
                name: 'Siege Brute',
                radius: 20,
                hp: 210,
                speed: 52,
                damage: 28,
                attackCooldown: 1.25,
                range: 30,
                color: '#fb923c',
                score: 90,
                drop: { ore: 12, crystal: 4 }
            },
            stalker: {
                id: 'stalker',
                name: 'Night Stalker',
                radius: 13,
                hp: 85,
                speed: 124,
                damage: 18,
                attackCooldown: 0.7,
                range: 26,
                color: '#c084fc',
                score: 65,
                drop: { crystal: 5, biomass: 5 }
            },
            queen: {
                id: 'queen',
                name: 'Hive Dreadnought',
                radius: 30,
                hp: 950,
                speed: 44,
                damage: 42,
                attackCooldown: 1.4,
                range: 42,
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
