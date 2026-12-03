/**
 * hazards.js
 * Wave director, hostile alien AI, projectiles, toxic dust storms, meteor showers, and seismic vents.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class HazardManager {
        constructor() {
            this.reset();
        }

        reset(levelConfig = null) {
            this.levelConfig = levelConfig;
            this.enemies = [];
            this.enemyProjectiles = [];
            this.meteors = [];
            this.vents = [];
            this.movingHazards = [];
            this.blockedRoutes = [];
            this.zoneInterruptions = [];
            this.pathShiftTimer = 12;
            this.routeCycleTimer = 3.5;
            this.routePairIndex = 0;
            this.interruptCycleTimer = 10.5;
            this.interruptZoneIndex = 0;

            this.waveNumber = 0;
            this.maxWaves = levelConfig ? levelConfig.waves : 5;
            this.waveState = levelConfig && levelConfig.noWaves ? 'none' : 'prep';
            this.waveTimer = levelConfig ? (levelConfig.firstWaveDelay || 28) : 28;
            this.spawnQueue = [];
            this.spawnTicker = 0;

            this.stormTimer = Infinity;
            this.stormDuration = 0;
            this.stormIntensity = 0;

            const defaultLoopSchedule = (levelConfig && levelConfig.hasStorms && !levelConfig.weatherSchedule)
                ? [
                    { start: 0, end: 32, state: 'clear', label: 'Clear Skies', shortLabel: 'CLEAR', solarMult: 1.0, foodMult: 1.0, visibilityDim: 0.0, energyConsMult: 1.0, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: false },
                    { start: 32, end: 50, state: 'sandstorm', label: 'Dust Storm', shortLabel: 'STORM', solarMult: 0.50, foodMult: 0.65, visibilityDim: 0.36, energyConsMult: 1.18, stormTarget: 0.72, wearRate: 0.0, isEvent: true, isRecovery: false },
                    { start: 50, end: 68, state: 'recovery', label: 'Recovery Period', shortLabel: 'RECOVERY', solarMult: 1.12, foodMult: 1.12, visibilityDim: 0.0, energyConsMult: 0.94, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: true },
                    { start: 68, end: 86, state: 'clear', label: 'Clear Window', shortLabel: 'CLEAR', solarMult: 1.0, foodMult: 1.0, visibilityDim: 0.0, energyConsMult: 1.0, stormTarget: 0.0, wearRate: 0.0, isEvent: false, isRecovery: false }
                ]
                : null;

            this.weatherSchedule = (levelConfig && levelConfig.weatherSchedule) || defaultLoopSchedule;
            this.weatherLoopDuration = (!levelConfig || !levelConfig.weatherSchedule) && defaultLoopSchedule ? 86 : 0;
            this.weatherState = 'clear';
            this.weatherLabel = 'Clear';
            this.weatherShortLabel = 'CLEAR';
            this.weatherPhaseIndex = 0;
            this.weatherPhaseRemaining = 0;
            this.weatherNextEventIn = Infinity;
            this.weatherNextEventLabel = '';
            this.weatherAdvisoryPhase = -1;
            this.weatherPreWarnedPhase = -1;
            this.weatherAnimTime = 0;
            this.eventsSurvived = 0;
            this.totalWeatherEvents = (levelConfig && levelConfig.weatherSchedule)
                ? levelConfig.weatherSchedule.filter((p) => p.isEvent).length
                : 0;
            this.missionEvents = (levelConfig && levelConfig.missionEvents)
                ? levelConfig.missionEvents.map((ev) => ({
                    ...ev,
                    state: 'pending',
                    warned: false,
                    activated: false,
                    resolved: false,
                    completed: false,
                    progFood: 0,
                    progEnergy: 0
                }))
                : [];
            this.activeMissionEvent = null;
            this.warningMissionEvent = null;
            this.missionEventRemaining = 0;
            this.missionEventWarnIn = Infinity;
            this.missionEventsResolved = 0;
            this.missionEventModifiers = {
                energyProdMult: 1.0,
                energyConsMult: 1.0,
                foodProdMult: 1.0
            };
            this.weatherModifiers = {
                solarMult: 1.0,
                foodMult: 1.0,
                visibilityDim: 0.0,
                energyConsMult: 1.0,
                wearRate: 0.0,
                stormTarget: 0.0,
                isRecovery: false
            };
            if (this.weatherSchedule && this.weatherSchedule.length > 0) {
                this._applyWeatherPhase(0, 0);
            }

            this.meteorTimer = levelConfig && levelConfig.hasMeteors ? 26 : Infinity;
            this.ventTimer = levelConfig && levelConfig.hasVents ? 20 : Infinity;

            this.dustParticles = this._createDustStreakPool(70);

            if (levelConfig && levelConfig.hasDynamicHazards) {
                this._initDynamicHazards(levelConfig);
            }
        }

        _isSafeHazardPoint(x, y, hubX, hubY, minHubDist = 175) {
            const distHub = RC.Physics.dist(x, y, hubX, hubY);
            const distPlayerSpawn = RC.Physics.dist(x, y, hubX, hubY + 86);
            return distHub >= minHubDist && distPlayerSpawn >= 90;
        }

        _isSafeDualZonePoint(x, y, hubX, hubY, outpostX, outpostY, minBaseDist = 175) {
            const distHub = RC.Physics.dist(x, y, hubX, hubY);
            const distOutpost = RC.Physics.dist(x, y, outpostX, outpostY);
            const distPlayerSpawn = RC.Physics.dist(x, y, hubX, hubY + 86);
            return distHub >= minBaseDist && distOutpost >= minBaseDist && distPlayerSpawn >= 90;
        }

        isZoneInterruptedAt(x, y) {
            if (!this.zoneInterruptions || this.zoneInterruptions.length === 0) return null;
            for (const zi of this.zoneInterruptions) {
                if (zi.state === 'interrupted' && RC.Physics.dist(x, y, zi.x, zi.y) <= zi.radius + 15) {
                    return zi;
                }
            }
            return null;
        }

        _initDynamicHazards(levelConfig) {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;

            // Level 5 Dual-Zone Ultimate Survival: Hazards patrol central canyon & corridors clear of West Main (255,360) & East Outpost (1025,360)
            if (levelConfig && levelConfig.mode === 'ultimate_survival') {
                const leftHubX = 255;
                const leftHubY = 360;
                const outpostX = WIDTH - 255;
                const outpostY = 360;

                const rawMovingL5 = [
                    {
                        x: 540,
                        y: 165,
                        baseX: 540,
                        baseY: 165,
                        radius: 21,
                        speed: 126,
                        damage: 16,
                        spin: 0,
                        pulsePhase: 0,
                        pattern: 'patrol',
                        trail: [],
                        activePathIdx: 0,
                        waypointIdx: 1,
                        paths: [
                            [{ x: 540, y: 165 }, { x: 540, y: 360 }, { x: 540, y: 555 }],
                            [{ x: 430, y: 215 }, { x: 575, y: 215 }, { x: 575, y: 505 }, { x: 430, y: 505 }]
                        ]
                    },
                    {
                        x: 740,
                        y: 555,
                        baseX: 740,
                        baseY: 555,
                        radius: 21,
                        speed: 126,
                        damage: 16,
                        spin: 1.5,
                        pulsePhase: 1.2,
                        pattern: 'patrol',
                        trail: [],
                        activePathIdx: 0,
                        waypointIdx: 1,
                        paths: [
                            [{ x: 740, y: 555 }, { x: 740, y: 360 }, { x: 740, y: 165 }],
                            [{ x: 850, y: 505 }, { x: 705, y: 505 }, { x: 705, y: 215 }, { x: 850, y: 215 }]
                        ]
                    },
                    {
                        x: 465,
                        y: 215,
                        baseX: 465,
                        baseY: 215,
                        radius: 19,
                        speed: 136,
                        damage: 15,
                        spin: 3.1,
                        pulsePhase: 2.4,
                        pattern: 'oscillate',
                        oscPhase: 0,
                        ampY: 18,
                        freq: 2.3,
                        trail: [],
                        activePathIdx: 0,
                        waypointIdx: 1,
                        paths: [
                            [{ x: 465, y: 215 }, { x: WIDTH - 465, y: 215 }],
                            [{ x: 465, y: 505 }, { x: WIDTH - 465, y: 505 }]
                        ]
                    }
                ];

                this.movingHazards = rawMovingL5.filter((mh) => {
                    if (!this._isSafeDualZonePoint(mh.x, mh.y, leftHubX, leftHubY, outpostX, outpostY, 175)) return false;
                    return mh.paths.every((p) => p.every((pt) => this._isSafeDualZonePoint(pt.x, pt.y, leftHubX, leftHubY, outpostX, outpostY, 175)));
                });

                // Alternating North/South inter-zone transport corridor locks (at least 1 corridor always remains open!)
                const rawRoutesL5 = [
                    { id: 'corridor_north', pair: 0, x: 640, y: 215, w: 58, h: 98, state: 'open', timer: 0 },
                    { id: 'corridor_south', pair: 1, x: 640, y: 505, w: 58, h: 98, state: 'open', timer: 0 }
                ];
                this.blockedRoutes = rawRoutesL5.filter((br) =>
                    this._isSafeDualZonePoint(br.x, br.y, leftHubX, leftHubY, outpostX, outpostY, 175)
                );

                // Alternating zone disruptions across extraction pockets (never disrupts all zones at once)
                this.zoneInterruptions = [
                    { id: 'west_bio_nw', label: 'West Bio-Field', x: 150, y: 175, radius: 92, state: 'clear', timer: 0 },
                    { id: 'east_cry_ne', label: 'East Crystal Field', x: WIDTH - 150, y: 175, radius: 92, state: 'clear', timer: 0 },
                    { id: 'east_bio_se', label: 'East Hydro-Basin', x: WIDTH - 150, y: 545, radius: 92, state: 'clear', timer: 0 }
                ];

                this.pathShiftTimer = 12;
                this.routeCycleTimer = 5.0;
                this.routePairIndex = 0;
                this.interruptCycleTimer = 11.0;
                this.interruptZoneIndex = 0;
                return;
            }

            const hubX = WIDTH * 0.5;
            const hubY = HEIGHT * 0.49;

            const rawMoving = [
                {
                    x: 380,
                    y: 220,
                    baseX: 380,
                    baseY: 220,
                    radius: 21,
                    speed: 118,
                    damage: 15,
                    spin: 0,
                    pulsePhase: 0,
                    pattern: 'patrol',
                    trail: [],
                    activePathIdx: 0,
                    waypointIdx: 1,
                    paths: [
                        [{ x: 380, y: 170 }, { x: 380, y: 365 }, { x: 285, y: 365 }],
                        [{ x: 445, y: 220 }, { x: 305, y: 220 }, { x: 305, y: 455 }]
                    ]
                },
                {
                    x: WIDTH - 380,
                    y: 480,
                    baseX: WIDTH - 380,
                    baseY: 480,
                    radius: 21,
                    speed: 118,
                    damage: 15,
                    spin: 1.5,
                    pulsePhase: 1.2,
                    pattern: 'patrol',
                    trail: [],
                    activePathIdx: 0,
                    waypointIdx: 1,
                    paths: [
                        [{ x: WIDTH - 380, y: 355 }, { x: WIDTH - 380, y: 545 }, { x: WIDTH - 285, y: 545 }],
                        [{ x: WIDTH - 445, y: 490 }, { x: WIDTH - 305, y: 490 }, { x: WIDTH - 305, y: 265 }]
                    ]
                },
                {
                    x: 475,
                    y: 155,
                    baseX: 475,
                    baseY: 155,
                    radius: 19,
                    speed: 132,
                    damage: 14,
                    spin: 3.1,
                    pulsePhase: 2.4,
                    pattern: 'oscillate',
                    oscPhase: 0,
                    ampY: 22,
                    freq: 2.2,
                    trail: [],
                    activePathIdx: 0,
                    waypointIdx: 1,
                    paths: [
                        [{ x: 475, y: 155 }, { x: WIDTH - 475, y: 155 }],
                        [{ x: 475, y: 560 }, { x: WIDTH - 475, y: 560 }]
                    ]
                }
            ];

            // Enforce safe spawn/patrol buffer away from Colony Hub and Player initial spawn
            this.movingHazards = rawMoving.filter((mh) => {
                if (!this._isSafeHazardPoint(mh.x, mh.y, hubX, hubY, 175)) return false;
                return mh.paths.every((p) => p.every((pt) => this._isSafeHazardPoint(pt.x, pt.y, hubX, hubY, 175)));
            });

            // Pairs of alternating temporary blocked routes (at least 1 lane always stays open)
            const rawRoutes = [
                { id: 'west_upper', pair: 0, x: 380, y: 185, w: 56, h: 120, state: 'open', timer: 0 },
                { id: 'east_lower', pair: 0, x: WIDTH - 380, y: 525, w: 56, h: 120, state: 'open', timer: 0 },
                { id: 'west_lower', pair: 1, x: 380, y: 530, w: 56, h: 112, state: 'open', timer: 0 },
                { id: 'east_upper', pair: 1, x: WIDTH - 380, y: 185, w: 56, h: 112, state: 'open', timer: 0 }
            ];
            this.blockedRoutes = rawRoutes.filter((br) => this._isSafeHazardPoint(br.x, br.y, hubX, hubY, 175));

            // Alternating temporary resource zone interruptions (never both target zones at once)
            this.zoneInterruptions = [
                { id: 'food_target_nw', label: 'Food Target Zone', x: 190, y: 225, radius: 112, state: 'clear', timer: 0 },
                { id: 'energy_target_se', label: 'Energy Target Zone', x: WIDTH - 190, y: 485, radius: 112, state: 'clear', timer: 0 }
            ];

            this.pathShiftTimer = 12;
            this.routeCycleTimer = 3.5;
            this.routePairIndex = 0;
            this.interruptCycleTimer = 10.5;
            this.interruptZoneIndex = 0;
        }

        _applyWeatherPhase(idx, elapsed) {
            if (!this.weatherSchedule || !this.weatherSchedule[idx]) return;
            const p = this.weatherSchedule[idx];
            this.weatherPhaseIndex = idx;
            this.weatherState = p.state;
            this.weatherLabel = p.label;
            this.weatherShortLabel = p.shortLabel || p.state.toUpperCase();
            this.weatherPhaseRemaining = Math.max(0, p.end - elapsed);
            this.weatherModifiers = {
                solarMult: typeof p.solarMult === 'number' ? p.solarMult : 1.0,
                foodMult: typeof p.foodMult === 'number' ? p.foodMult : 1.0,
                visibilityDim: typeof p.visibilityDim === 'number' ? p.visibilityDim : 0.0,
                energyConsMult: typeof p.energyConsMult === 'number' ? p.energyConsMult : 1.0,
                wearRate: typeof p.wearRate === 'number' ? p.wearRate : 0.0,
                stormTarget: typeof p.stormTarget === 'number' ? p.stormTarget : 0.0,
                isRecovery: !!p.isRecovery
            };

            if (p.isEvent) {
                this.weatherNextEventIn = 0;
                this.weatherNextEventLabel = p.label;
            } else {
                const nextEv = this.weatherSchedule.find((item, i) => i > idx && item.isEvent);
                this.weatherNextEventIn = nextEv ? Math.max(0, nextEv.start - elapsed) : Infinity;
                this.weatherNextEventLabel = nextEv ? nextEv.label : '';
            }
        }

        finalizeWeatherSchedule(game = null) {
            if (!this.weatherSchedule) return;
            const remaining = Math.max(0, this.totalWeatherEvents - this.eventsSurvived);
            this.eventsSurvived = this.totalWeatherEvents;
            if (remaining > 0 && game && game.addScorePoints) {
                game.addScorePoints('objectives', remaining * 120);
            }
        }

        recordSupplyDelivery(foodGain, energyGain, game) {
            const ev = this.activeMissionEvent;
            if (!ev || ev.type !== 'emergency_supply' || ev.completed || !ev.supplyReq) return;
            const reqF = ev.supplyReq.food || 25;
            const reqE = ev.supplyReq.energy || 25;
            ev.progFood = Math.min(reqF, (ev.progFood || 0) + (foodGain || 0));
            ev.progEnergy = Math.min(reqE, (ev.progEnergy || 0) + (energyGain || 0));

            if (ev.progFood >= reqF && ev.progEnergy >= reqE) {
                ev.completed = true;
                ev.state = 'resolved';
                ev.resolved = true;
                this.missionEventsResolved += 1;
                this.activeMissionEvent = null;
                this.missionEventRemaining = 0;
                this.missionEventModifiers = { energyProdMult: 1.0, energyConsMult: 1.0, foodProdMult: 1.0 };

                if (game) {
                    if (game.addScorePoints) game.addScorePoints('objectives', 350);
                    if (game.colony && game.colony.hub) {
                        game.colony.hub.hp = Math.min(game.colony.hub.maxHp, game.colony.hub.hp + 90);
                    }
                    if (game.colony && game.colony.outpost && game.colony.outpost.established) {
                        game.colony.outpost.hp = Math.min(game.colony.outpost.maxHp, game.colony.outpost.hp + 90);
                    }
                    game.ui.showToast('✅ Emergency Colony Supply Delivered! +350 Score & +90 Colony HP!', 'success');
                    game.audio.play('upgrade');
                }
            }
        }

        _createDustStreakPool(count) {
            const arr = [];
            for (let i = 0; i < count; i++) {
                arr.push({
                    x: Math.random() * 1600,
                    y: Math.random() * 1000,
                    len: 28 + Math.random() * 48,
                    spd: 420 + Math.random() * 340,
                    alpha: 0.15 + Math.random() * 0.25
                });
            }
            return arr;
        }

        callWaveEarly(game) {
            if (this.waveState !== 'prep') return false;
            const bonusOre = Math.min(25, Math.round(this.waveTimer * 0.8));
            if (bonusOre > 0) {
                game.colony.addResource('ore', bonusOre);
                game.resources.addFloatingText(game.player.x, game.player.y - 30, `Early Wave +${bonusOre} Ore!`, '#f59e0b');
            }
            this.waveTimer = 0.2;
            return true;
        }

        _startNextWave(game) {
            this.waveNumber += 1;
            this.waveState = 'active';
            this.spawnQueue = this._buildWaveQueue(this.waveNumber, game);
            this.spawnTicker = 0.2;

            game.audio.play('alarm');
            game.ui.showToast(`⚠ Wave ${this.waveNumber}${this.maxWaves === Infinity ? '' : ` / ${this.maxWaves}`} Incoming!`, 'danger');
        }

        _buildWaveQueue(waveNum, game) {
            const diff = game.storage.getSettings().difficulty;
            const countScale = diff === 'casual' ? 0.75 : diff === 'hard' ? 1.3 : 1.0;
            const levelId = this.levelConfig ? this.levelConfig.id : 1;
            const baseCount = Math.round((4 + waveNum * 2.6 + (Number(levelId) || 3)) * countScale);

            const queue = [];
            for (let i = 0; i < baseCount; i++) {
                const roll = Math.random();
                if (waveNum >= 3 && roll < 0.16) {
                    queue.push('brute');
                } else if (waveNum >= 2 && roll < 0.38) {
                    queue.push('spitter');
                } else if (game.isNight && roll < 0.56) {
                    queue.push('stalker');
                } else {
                    queue.push('skitterer');
                }
            }

            // Boss on final wave of Sector 5 or every 5 waves in Endless
            if ((levelId === 5 && waveNum === this.maxWaves) || (levelId === 'endless' && waveNum % 5 === 0)) {
                queue.push('queen');
            }

            return queue;
        }

        _spawnEnemy(type, game) {
            const def = RC.CONFIG.ENEMIES[type];
            const diff = game.storage.getSettings().difficulty;
            const statScale = (diff === 'casual' ? 0.78 : diff === 'hard' ? 1.3 : 1.0) * (1 + (this.waveNumber - 1) * 0.12);

            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            const edge = Math.floor(Math.random() * 4);
            let x = 0;
            let y = 0;
            const pad = 40;
            if (edge === 0) { x = Math.random() * WIDTH; y = pad; }
            else if (edge === 1) { x = WIDTH - pad; y = Math.random() * HEIGHT; }
            else if (edge === 2) { x = Math.random() * WIDTH; y = HEIGHT - pad; }
            else { x = pad; y = Math.random() * HEIGHT; }

            this.enemies.push({
                id: `${type}_${Math.random().toString(36).slice(2, 8)}`,
                type,
                x,
                y,
                vx: 0,
                vy: 0,
                radius: def.radius,
                hp: Math.round(def.hp * statScale),
                maxHp: Math.round(def.hp * statScale),
                speed: def.speed,
                damage: Math.round(def.damage * (diff === 'casual' ? 0.8 : diff === 'hard' ? 1.25 : 1.0)),
                attackCooldown: 0,
                baseCooldown: def.attackCooldown,
                range: def.range,
                angle: 0,
                hitFlash: 0,
                slowTimer: 0
            });
        }

        damageEnemy(enemy, amount, game, knockbackScale = 1.0, dirX = 0, dirY = 0) {
            enemy.hp -= amount;
            enemy.hitFlash = 0.12;
            if (knockbackScale > 0 && (dirX !== 0 || dirY !== 0)) {
                const len = Math.hypot(dirX, dirY) || 1;
                const kb = enemy.type === 'brute' || enemy.type === 'queen' ? 28 : 85;
                enemy.vx += (dirX / len) * kb * knockbackScale;
                enemy.vy += (dirY / len) * kb * knockbackScale;
            }

            if (enemy.hp <= 0) {
                const def = RC.CONFIG.ENEMIES[enemy.type];
                if (game.addScorePoints) game.addScorePoints('objectives', def.score);
                game.kills += 1;
                game.storage.incrementStats({ totalEnemiesDefeated: 1 });
                game.resources.spawnBurst(enemy.x, enemy.y, def.color, enemy.type === 'queen' ? 30 : 12, 150, 3.8);
                if (enemy.type === 'queen' || enemy.type === 'brute') {
                    game.audio.play('explosion');
                    game.addScreenShake(enemy.type === 'queen' ? 10 : 4);
                }

                // Drop loot pickups
                for (const [resType, amt] of Object.entries(def.drop)) {
                    if (Math.random() < 0.72 || enemy.type === 'queen') {
                        game.resources.spawnPickup(resType, enemy.x, enemy.y, amt);
                    }
                }
                this.enemies = this.enemies.filter((e) => e.id !== enemy.id);
            }
        }

        _spawnMeteor(game) {
            const hub = game.colony.hub;
            const baseX = hub ? hub.x : game.player.x;
            const baseY = hub ? hub.y : game.player.y;
            const x = RC.Physics.clamp(baseX + (Math.random() - 0.5) * 860, 80, RC.CONFIG.WORLD.WIDTH - 80);
            const y = RC.Physics.clamp(baseY + (Math.random() - 0.5) * 460, 95, RC.CONFIG.WORLD.HEIGHT - 110);
            this.meteors.push({
                x,
                y,
                radius: 52,
                timer: 2.8,
                maxTimer: 2.8,
                damage: 55
            });
        }

        _spawnVent(game) {
            const x = RC.Physics.clamp(game.player.x + (Math.random() - 0.5) * 340, 80, RC.CONFIG.WORLD.WIDTH - 80);
            const y = RC.Physics.clamp(game.player.y + (Math.random() - 0.5) * 260, 95, RC.CONFIG.WORLD.HEIGHT - 110);
            this.vents.push({
                x,
                y,
                radius: 40,
                phase: 'warn', // 'warn' | 'erupt'
                timer: 2.0
            });
        }

        updateTimers(dt, game) {
            if (this.levelConfig && this.levelConfig.noHazards) return;
            const { Physics, colony, player } = { Physics: RC.Physics, colony: game.colony, player: game.player };

            // Dynamic Hazard Timers (Level 2+ shifting patrol paths & temporary blocked routes)
            if (this.levelConfig && this.levelConfig.hasDynamicHazards) {
                this.pathShiftTimer -= dt;
                if (this.pathShiftTimer <= 0) {
                    this.pathShiftTimer = 12;
                    for (const mh of this.movingHazards) {
                        mh.activePathIdx = (mh.activePathIdx + 1) % mh.paths.length;
                        mh.waypointIdx = 0;
                    }
                    game.ui.showToast('⚠ Dynamic hazard patrol paths shifted!', 'warning');
                    game.audio.play('warning');
                }

                this.routeCycleTimer -= dt;
                if (this.routeCycleTimer <= 0) {
                    this.routeCycleTimer = 11.5;
                    const pairIdx = this.routePairIndex;
                    this.routePairIndex = (this.routePairIndex + 1) % 2;
                    for (const br of this.blockedRoutes) {
                        if (br.pair === pairIdx && br.state === 'open') {
                            br.state = 'warning';
                            br.timer = 2.4;
                        }
                    }
                    game.ui.showToast('🚧 Route shift incoming — watch for blocked corridors!', 'warning');
                    game.audio.play('warning');
                }

                for (const br of this.blockedRoutes) {
                    if (br.state === 'warning') {
                        br.timer -= dt;
                        if (br.timer <= 0) {
                            br.state = 'blocked';
                            br.timer = 8.2;
                            // Push player cleanly out if standing inside barrier as it activates
                            Physics.resolveCircleRect(player, br);
                        }
                    } else if (br.state === 'blocked') {
                        br.timer -= dt;
                        if (br.timer <= 0) {
                            br.state = 'open';
                            br.timer = 0;
                        }
                    }
                }

                // Alternating temporary resource zone interruptions
                if (this.zoneInterruptions.length > 0) {
                    const anyActive = this.zoneInterruptions.some((z) => z.state !== 'clear');
                    if (!anyActive) {
                        this.interruptCycleTimer -= dt;
                        if (this.interruptCycleTimer <= 0) {
                            this.interruptCycleTimer = 14.5;
                            const zi = this.zoneInterruptions[this.interruptZoneIndex];
                            this.interruptZoneIndex = (this.interruptZoneIndex + 1) % this.zoneInterruptions.length;
                            zi.state = 'warning';
                            zi.timer = 3.0;
                            game.ui.showToast(`⚡ ${zi.label} hazard surge in 3s — switch target!`, 'warning');
                            game.audio.play('warning');
                        }
                    }

                    for (const zi of this.zoneInterruptions) {
                        if (zi.state === 'warning') {
                            zi.timer -= dt;
                            if (zi.timer <= 0) {
                                zi.state = 'interrupted';
                                zi.timer = 5.5;
                                game.ui.showToast(`⛔ ${zi.label} temporarily interrupted — harvest the other target!`, 'warning');
                                game.audio.play('warning');
                            }
                        } else if (zi.state === 'interrupted') {
                            zi.timer -= dt;
                            if (zi.timer <= 0) {
                                zi.state = 'clear';
                                zi.timer = 0;
                                game.ui.showToast(`✅ ${zi.label} cleared for harvesting.`, 'info');
                                game.audio.play('chime');
                            }
                        }
                    }
                }
            }

            // 1. Wave State Machine & Spawn Timers (active only on wave-based levels)
            if (!this.levelConfig || !this.levelConfig.noWaves) {
                if (this.waveState === 'prep') {
                    this.waveTimer -= dt;
                    if (this.waveTimer <= 0) {
                        this._startNextWave(game);
                    }
                } else if (this.waveState === 'active') {
                    if (this.spawnQueue.length > 0) {
                        this.spawnTicker -= dt;
                        if (this.spawnTicker <= 0) {
                            const type = this.spawnQueue.shift();
                            this._spawnEnemy(type, game);
                            this.spawnTicker = Math.max(0.28, 0.78 - this.waveNumber * 0.04);
                        }
                    } else if (this.enemies.length === 0) {
                        if (this.waveNumber >= this.maxWaves) {
                            this.waveState = 'all_cleared';
                        } else {
                            this.waveState = 'prep';
                            this.waveTimer = 26;
                            game.ui.showToast(`✓ Wave ${this.waveNumber} Cleared! Fortify & harvest.`, 'success');
                        }
                    }
                }
            }

            // 2. Environmental Weather Event Scheduler (Deterministic cycle + multi-stage warnings + recovery)
            if (this.weatherSchedule && this.weatherSchedule.length > 0) {
                const rawElapsed = game.elapsedTime;
                const elapsed = this.weatherLoopDuration > 0 ? (rawElapsed % this.weatherLoopDuration) : rawElapsed;
                let idx = this.weatherSchedule.findIndex((p) => elapsed >= p.start && elapsed < p.end);
                if (idx === -1) idx = this.weatherSchedule.length - 1;

                if (idx !== this.weatherPhaseIndex) {
                    const prev = this.weatherSchedule[this.weatherPhaseIndex];
                    if (prev && prev.isEvent && this.eventsSurvived < this.totalWeatherEvents) {
                        this.eventsSurvived = Math.min(Math.max(1, this.totalWeatherEvents), this.eventsSurvived + 1);
                        if (game.addScorePoints) game.addScorePoints('objectives', 120);
                    }
                    if (this.weatherLoopDuration > 0 && idx === 0) {
                        this.weatherAdvisoryPhase = -1;
                        this.weatherPreWarnedPhase = -1;
                    }
                    this._applyWeatherPhase(idx, elapsed);
                    const cur = this.weatherSchedule[idx];
                    if (cur.state === 'extreme_weather') {
                        game.ui.showToast('🌪 EXTREME WEATHER! Solar -72%, Food -60%, limited visibility!', 'danger');
                        game.audio.play('weather_extreme');
                    } else if (cur.state === 'sandstorm') {
                        game.ui.showToast(`⚠ ${cur.label}! Solar & Food output reduced — visibility limited!`, 'warning');
                        game.audio.play('weather_sandstorm');
                    } else if (cur.isRecovery) {
                        game.ui.showToast(`☀ ${cur.label} — +${Math.round((cur.solarMult - 1) * 100)}% Solar & Food Recovery!`, 'success');
                        game.audio.play('weather_clear');
                    } else {
                        game.ui.showToast(`☀ ${cur.label} — Harvest & prepare reserves!`, 'info');
                        game.audio.play('weather_clear');
                    }
                }

                const activePhase = this.weatherSchedule[idx];
                this.weatherPhaseRemaining = Math.max(0, activePhase.end - elapsed);
                if (activePhase.isEvent) {
                    this.weatherNextEventIn = 0;
                    this.weatherNextEventLabel = activePhase.label;
                } else {
                    let nextEv = this.weatherSchedule.find((item, i) => i > idx && item.isEvent);
                    let timeUntilNext = nextEv ? Math.max(0, nextEv.start - elapsed) : Infinity;
                    if (!nextEv && this.weatherLoopDuration > 0) {
                        nextEv = this.weatherSchedule.find((item) => item.isEvent);
                        if (nextEv) timeUntilNext = (this.weatherLoopDuration - elapsed) + nextEv.start;
                    }
                    this.weatherNextEventIn = timeUntilNext;
                    this.weatherNextEventLabel = nextEv ? nextEv.label : '';

                    const nextPhase = this.weatherSchedule[idx + 1];
                    if (nextPhase && nextPhase.isEvent) {
                        const remToEvent = nextPhase.start - elapsed;
                        if (remToEvent <= 10.0 && remToEvent > 5.2 && this.weatherAdvisoryPhase !== idx + 1) {
                            this.weatherAdvisoryPhase = idx + 1;
                            game.ui.showToast(`⏳ ${nextPhase.label} approaching in 10s — stockpile resources!`, 'info');
                            game.audio.play('weather_warn');
                        }
                        if (remToEvent <= 5.0 && this.weatherPreWarnedPhase !== idx + 1) {
                            this.weatherPreWarnedPhase = idx + 1;
                            game.ui.showToast(
                                `⚠ ${nextPhase.label} in 5s — deposit cargo & stabilize Colony Base!`,
                                nextPhase.state === 'extreme_weather' ? 'danger' : 'warning'
                            );
                            game.audio.play('weather_warn');
                        }
                    }
                }

                const target = this.weatherModifiers.stormTarget || 0;
                if (this.stormIntensity < target) {
                    this.stormIntensity = Math.min(target, this.stormIntensity + dt * 0.45);
                } else {
                    this.stormIntensity = Math.max(target, this.stormIntensity - dt * 0.55);
                }

                // Surface instability tremor & mild abrasive wear during Extreme Weather
                if (this.weatherModifiers.wearRate > 0) {
                    if (colony.hub && colony.hub.hp > 0) {
                        colony.hub.hp = Math.max(0, colony.hub.hp - this.weatherModifiers.wearRate * dt);
                    }
                    for (const b of colony.buildings) {
                        if (b.type !== 'hub' && b.hp > 15) {
                            b.hp = Math.max(15, b.hp - this.weatherModifiers.wearRate * 0.35 * dt);
                        }
                    }
                    if (this.weatherState === 'extreme_weather' && Math.floor((rawElapsed - dt) * 0.35) !== Math.floor(rawElapsed * 0.35)) {
                        game.addScreenShake(1.6);
                        game.audio.play('tremor');
                    }
                }
            } else {
                this.stormIntensity = Math.max(0, this.stormIntensity - dt * 0.5);
            }

            // 3. Scheduled Mission Events (Level 5: Energy Shortage, Food Interruption, Storm, Emergency Supply)
            if (this.missionEvents && this.missionEvents.length > 0) {
                const rawElapsed = game.elapsedTime;
                for (const ev of this.missionEvents) {
                    if (ev.state === 'resolved') continue;
                    if (ev.state === 'pending' && rawElapsed >= ev.warnStart && rawElapsed < ev.start) {
                        ev.state = 'warning';
                        ev.warned = true;
                        game.ui.showToast(ev.warnMessage, 'warning');
                        game.audio.play('weather_warn');
                    }
                    if ((ev.state === 'pending' || ev.state === 'warning') && rawElapsed >= ev.start && rawElapsed < ev.end) {
                        ev.state = 'active';
                        ev.activated = true;
                        game.ui.showToast(ev.activeMessage, ev.type === 'energy_shortage' || ev.type === 'emergency_supply' ? 'danger' : 'warning');
                        if (ev.type !== 'environmental_storm') {
                            game.audio.play('alarm');
                        }
                    }
                    if (ev.state === 'active' && rawElapsed >= ev.end) {
                        ev.state = 'resolved';
                        ev.resolved = true;
                        this.missionEventsResolved += 1;
                        if (ev.type === 'emergency_supply' && !ev.completed) {
                            if (colony.hub && colony.hub.hp > 120) {
                                colony.hub.hp = Math.max(Math.round(colony.hub.maxHp * 0.15), colony.hub.hp - 55);
                            }
                            if (game.scoreData) game.scoreData.failedObjectivesCount += 1;
                            if (game.penalizeScore) game.penalizeScore('failedObjectivesPenalty', 180);
                            game.ui.showToast('⚠ Emergency Supply window closed — -180 Score & -55 Hub HP!', 'warning');
                            game.audio.play('error');
                        } else if (ev.type !== 'environmental_storm' && ev.type !== 'emergency_supply') {
                            if (game.addScorePoints) game.addScorePoints('objectives', 120);
                            game.ui.showToast(
                                `✅ ${ev.title} resolved — ${ev.type === 'energy_shortage' ? 'Grid power stabilized!' : 'Food production restored!'}`,
                                'success'
                            );
                            game.audio.play('chime');
                        }
                    }
                }

                this.activeMissionEvent = this.missionEvents.find((e) => e.state === 'active') || null;
                this.warningMissionEvent = this.missionEvents.find((e) => e.state === 'warning') || null;
                this.missionEventRemaining = this.activeMissionEvent
                    ? Math.max(0, this.activeMissionEvent.end - rawElapsed)
                    : 0;

                const nextEv = this.missionEvents.find((e) => e.state === 'warning' || e.state === 'pending');
                this.missionEventWarnIn = nextEv ? Math.max(0, nextEv.start - rawElapsed) : Infinity;

                const mod = this.activeMissionEvent && this.activeMissionEvent.modifiers;
                this.missionEventModifiers = mod
                    ? {
                        energyProdMult: typeof mod.energyProdMult === 'number' ? mod.energyProdMult : 1.0,
                        energyConsMult: typeof mod.energyConsMult === 'number' ? mod.energyConsMult : 1.0,
                        foodProdMult: typeof mod.foodProdMult === 'number' ? mod.foodProdMult : 1.0
                    }
                    : { energyProdMult: 1.0, energyConsMult: 1.0, foodProdMult: 1.0 };
            }

            if (this.meteorTimer !== Infinity) {
                this.meteorTimer -= dt;
                if (this.meteorTimer <= 0) {
                    const count = 2 + Math.floor(Math.random() * 3);
                    for (let i = 0; i < count; i++) this._spawnMeteor(game);
                    this.meteorTimer = 18 + Math.random() * 14;
                    game.ui.showToast('☄ Meteor impact signatures detected!', 'warning');
                    game.audio.play('warning');
                }
            }

            for (let i = this.meteors.length - 1; i >= 0; i--) {
                const m = this.meteors[i];
                m.timer -= dt;
                if (m.timer <= 0) {
                    game.audio.play('explosion');
                    game.addScreenShake(7);
                    game.resources.spawnBurst(m.x, m.y, '#f97316', 24, 190, 4.5);

                    if (Physics.dist(m.x, m.y, player.x, player.y) < m.radius + player.radius) {
                        player.takeDamage(m.damage, game);
                    }
                    for (const b of [...colony.buildings]) {
                        if (Physics.dist(m.x, m.y, b.x, b.y) < m.radius + b.radius) {
                            colony.damageBuilding(b, m.damage, game);
                        }
                    }
                    for (const e of [...this.enemies]) {
                        if (Physics.dist(m.x, m.y, e.x, e.y) < m.radius + e.radius) {
                            this.damageEnemy(e, m.damage * 1.4, game);
                        }
                    }
                    game.resources.spawnPickup(Math.random() < 0.4 ? 'crystal' : 'ore', m.x, m.y, 10);
                    this.meteors.splice(i, 1);
                }
            }

            if (this.ventTimer !== Infinity) {
                this.ventTimer -= dt;
                if (this.ventTimer <= 0) {
                    this._spawnVent(game);
                    this.ventTimer = 15 + Math.random() * 10;
                }
            }

            for (let i = this.vents.length - 1; i >= 0; i--) {
                const v = this.vents[i];
                v.timer -= dt;
                if (v.phase === 'warn' && v.timer <= 0) {
                    v.phase = 'erupt';
                    v.timer = 3.2;
                    game.resources.spawnBurst(v.x, v.y, '#84cc16', 14, 120);
                } else if (v.phase === 'erupt') {
                    if (Math.random() < 0.25) {
                        game.resources.spawnBurst(v.x + (Math.random() - 0.5) * 30, v.y + (Math.random() - 0.5) * 30, '#a3e635', 1, 55);
                    }
                    if (Physics.dist(v.x, v.y, player.x, player.y) < v.radius + player.radius) {
                        player.hp = Math.max(0, player.hp - 18 * dt);
                    }
                    if (v.timer <= 0) {
                        this.vents.splice(i, 1);
                    }
                }
            }
        }

        updateEntities(dt, game) {
            if (this.levelConfig && this.levelConfig.noHazards) return;
            const { Physics, colony, player } = { Physics: RC.Physics, colony: game.colony, player: game.player };

            // Update Moving Environmental Obstacles / Patrol Hazards
            // Collision & knockback against the player are resolved centrally in Physics.resolveAllCollisions
            if (this.movingHazards.length > 0) {
                for (const mh of this.movingHazards) {
                    mh.spin += dt * 4.5;
                    mh.pulsePhase = (mh.pulsePhase || 0) + dt * 5.0;
                    if (!mh.trail) mh.trail = [];
                    mh.trail.unshift({ x: mh.x, y: mh.y });
                    if (mh.trail.length > 7) mh.trail.pop();

                    const path = mh.paths[mh.activePathIdx];
                    const target = path[mh.waypointIdx];

                    if (mh.pattern === 'oscillate') {
                        if (mh.baseX === undefined) { mh.baseX = mh.x; mh.baseY = mh.y; }
                        const d = RC.Physics.dist(mh.baseX, mh.baseY, target.x, target.y);
                        if (d < 8) {
                            mh.waypointIdx = (mh.waypointIdx + 1) % path.length;
                        } else {
                            const ang = RC.Physics.angle(mh.baseX, mh.baseY, target.x, target.y);
                            mh.baseX += Math.cos(ang) * mh.speed * dt;
                            mh.baseY += Math.sin(ang) * mh.speed * dt;
                        }
                        mh.oscPhase = (mh.oscPhase || 0) + dt * (mh.freq || 2.2);
                        mh.x = mh.baseX;
                        mh.y = mh.baseY + Math.sin(mh.oscPhase) * (mh.ampY || 22);
                    } else {
                        const d = RC.Physics.dist(mh.x, mh.y, target.x, target.y);
                        if (d < 8) {
                            mh.waypointIdx = (mh.waypointIdx + 1) % path.length;
                        } else {
                            const ang = RC.Physics.angle(mh.x, mh.y, target.x, target.y);
                            mh.x += Math.cos(ang) * mh.speed * dt;
                            mh.y += Math.sin(ang) * mh.speed * dt;
                        }
                    }
                }
            }

            if (this.levelConfig && this.levelConfig.noWaves) return;

            // Update Enemies AI & kinematics (collisions resolved in Physics.resolveAllCollisions)
            for (const e of this.enemies) {
                if (e.hitFlash > 0) e.hitFlash = Math.max(0, e.hitFlash - dt);
                if (e.slowTimer > 0) e.slowTimer = Math.max(0, e.slowTimer - dt);
                if (e.attackCooldown > 0) e.attackCooldown = Math.max(0, e.attackCooldown - dt);

                const target = this._pickTarget(e, player, colony);
                if (!target) continue;

                const d = Physics.dist(e.x, e.y, target.x, target.y);
                const ang = Physics.angle(e.x, e.y, target.x, target.y);
                e.angle = ang;

                const spd = e.speed * (e.slowTimer > 0 ? 0.5 : 1.0);
                const stopDist = target.radius + e.radius + (e.type === 'spitter' ? e.range * 0.85 : 4);

                if (d > stopDist) {
                    e.vx = Physics.lerp(e.vx, Math.cos(ang) * spd, dt * 6);
                    e.vy = Physics.lerp(e.vy, Math.sin(ang) * spd, dt * 6);
                } else {
                    e.vx *= Math.pow(0.05, dt);
                    e.vy *= Math.pow(0.05, dt);
                    if (e.attackCooldown <= 0) {
                        e.attackCooldown = e.baseCooldown;
                        if (e.type === 'spitter') {
                            this.enemyProjectiles.push({
                                x: e.x,
                                y: e.y,
                                vx: Math.cos(ang) * 310,
                                vy: Math.sin(ang) * 310,
                                damage: e.damage,
                                radius: 5,
                                life: 1.2
                            });
                        } else if (target === player) {
                            player.takeDamage(e.damage, game);
                        } else {
                            colony.damageBuilding(target, e.damage, game);
                        }
                    }
                }

                e.x += e.vx * dt;
                e.y += e.vy * dt;
            }

            // Advance Enemy Projectiles
            for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
                const p = this.enemyProjectiles[i];
                p.life -= dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.life <= 0) {
                    this.enemyProjectiles.splice(i, 1);
                }
            }
        }

        update(dt, game) {
            this.updateTimers(dt, game);
            this.updateEntities(dt, game);
        }

        _pickTarget(enemy, player, colony) {
            const { Physics } = RC;
            const dPlayer = Physics.dist(enemy.x, enemy.y, player.x, player.y);

            // Stalkers prioritize player if within 360px
            if (enemy.type === 'stalker' && dPlayer < 360) return player;

            // Find closest building
            let closestBld = null;
            let closestBldDist = Infinity;
            for (const b of colony.buildings) {
                // Brutes prioritize walls/turrets blocking path or hub
                const d = Physics.dist(enemy.x, enemy.y, b.x, b.y) - b.radius;
                if (d < closestBldDist) {
                    closestBldDist = d;
                    closestBld = b;
                }
            }

            if (dPlayer < 190 && dPlayer < closestBldDist + 55) {
                return player;
            }
            return closestBld || player;
        }

        renderGroundHazards(ctx, time) {
            // Dynamic hazard patrol paths & upcoming path-shift preview
            if (this.movingHazards.length > 0) {
                ctx.save();
                const shiftSoon = this.pathShiftTimer <= 2.6;
                for (const mh of this.movingHazards) {
                    const path = mh.paths[mh.activePathIdx];
                    if (path.length >= 2) {
                        ctx.strokeStyle = 'rgba(249, 115, 22, 0.28)';
                        ctx.lineWidth = 2;
                        ctx.setLineDash([7, 7]);
                        ctx.beginPath();
                        path.forEach((pt, idx) => {
                            if (idx === 0) ctx.moveTo(pt.x, pt.y);
                            else ctx.lineTo(pt.x, pt.y);
                        });
                        if (path.length > 2) ctx.closePath();
                        ctx.stroke();
                    }

                    // Preview next patrol path before shifting
                    if (shiftSoon && mh.paths.length > 1) {
                        const nextPath = mh.paths[(mh.activePathIdx + 1) % mh.paths.length];
                        const alpha = 0.25 + Math.abs(Math.sin(time * 8)) * 0.4;
                        ctx.strokeStyle = `rgba(250, 204, 21, ${alpha})`;
                        ctx.lineWidth = 2;
                        ctx.setLineDash([4, 6]);
                        ctx.beginPath();
                        nextPath.forEach((pt, idx) => {
                            if (idx === 0) ctx.moveTo(pt.x, pt.y);
                            else ctx.lineTo(pt.x, pt.y);
                        });
                        if (nextPath.length > 2) ctx.closePath();
                        ctx.stroke();
                    }
                }
                ctx.setLineDash([]);
                ctx.restore();
            }

            // Temporary resource zone interruption overlays
            for (const zi of this.zoneInterruptions) {
                if (zi.state === 'clear') continue;
                ctx.save();
                if (zi.state === 'warning') {
                    const blink = 0.35 + Math.sin(time * 12) * 0.25;
                    ctx.fillStyle = `rgba(245, 158, 11, ${blink * 0.22})`;
                    ctx.strokeStyle = '#fbbf24';
                    ctx.lineWidth = 2.5;
                    ctx.setLineDash([8, 6]);
                    ctx.beginPath();
                    ctx.arc(zi.x, zi.y, zi.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.setLineDash([]);

                    ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = '#fef08a';
                    ctx.fillText(`SURGE IN ${zi.timer.toFixed(1)}s`, zi.x, zi.y - zi.radius + 18);
                } else if (zi.state === 'interrupted') {
                    ctx.fillStyle = 'rgba(190, 18, 60, 0.22)';
                    ctx.strokeStyle = '#f43f5e';
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(zi.x, zi.y, zi.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    ctx.font = '800 11px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = '#fecdd3';
                    ctx.fillText(`COLLECTION PAUSED (${zi.timer.toFixed(1)}s)`, zi.x, zi.y - zi.radius + 18);
                }
                ctx.restore();
            }

            for (const br of this.blockedRoutes) {
                if (br.state === 'open') continue;
                ctx.save();
                const left = br.x - br.w * 0.5;
                const top = br.y - br.h * 0.5;
                if (br.state === 'warning') {
                    const blink = 0.35 + Math.sin(time * 14) * 0.25;
                    ctx.fillStyle = `rgba(245, 158, 11, ${blink * 0.45})`;
                    ctx.strokeStyle = '#f59e0b';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([6, 6]);
                    ctx.fillRect(left, top, br.w, br.h);
                    ctx.strokeRect(left, top, br.w, br.h);
                    ctx.setLineDash([]);
                    ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = '#fde68a';
                    ctx.fillText(`BLOCK ${br.timer.toFixed(1)}s`, br.x, br.y + 3);
                } else if (br.state === 'blocked') {
                    ctx.fillStyle = 'rgba(159, 18, 57, 0.65)';
                    ctx.strokeStyle = '#f43f5e';
                    ctx.lineWidth = 2.5;
                    ctx.fillRect(left, top, br.w, br.h);
                    ctx.strokeRect(left, top, br.w, br.h);
                    ctx.font = '800 9px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = '#fecdd3';
                    ctx.fillText(`BLOCKED ${br.timer.toFixed(1)}s`, br.x, br.y + 3);
                }
                ctx.restore();
            }

            // Seismic vents
            for (const v of this.vents) {
                ctx.save();
                ctx.translate(v.x, v.y);
                if (v.phase === 'warn') {
                    const pulse = 0.4 + Math.sin(time * 12) * 0.25;
                    ctx.fillStyle = `rgba(163, 230, 53, ${pulse * 0.35})`;
                    ctx.strokeStyle = '#a3e635';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([6, 6]);
                    ctx.beginPath();
                    ctx.arc(0, 0, v.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                } else {
                    ctx.fillStyle = 'rgba(132, 204, 22, 0.38)';
                    ctx.beginPath();
                    ctx.arc(0, 0, v.radius, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            // Meteor warning reticles
            for (const m of this.meteors) {
                const progress = 1 - m.timer / m.maxTimer;
                ctx.save();
                ctx.translate(m.x, m.y);
                ctx.fillStyle = 'rgba(239, 68, 68, 0.16)';
                ctx.strokeStyle = '#ef4444';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(0, 0, m.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = 'rgba(249, 115, 22, 0.45)';
                ctx.beginPath();
                ctx.arc(0, 0, m.radius * progress, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();
            }
        }

        renderEnemies(ctx, sprites) {
            // Moving environmental obstacle hazards (Level 2+)
            const shiftSoon = this.pathShiftTimer <= 2.6;
            for (const mh of this.movingHazards) {
                // Animated motion trail
                if (mh.trail && mh.trail.length > 1) {
                    ctx.save();
                    for (let i = 1; i < mh.trail.length; i++) {
                        const tp = mh.trail[i];
                        const fade = (1 - i / mh.trail.length) * 0.32;
                        const tr = mh.radius * (1 - i / (mh.trail.length + 2));
                        ctx.fillStyle = `rgba(249, 115, 22, ${fade})`;
                        ctx.beginPath();
                        ctx.arc(tp.x, tp.y, tr, 0, Math.PI * 2);
                        ctx.fill();
                    }
                    ctx.restore();
                }

                ctx.save();
                ctx.translate(mh.x, mh.y);

                const pulse = 1 + Math.sin(mh.pulsePhase || 0) * 0.14;
                const glowR = (mh.radius + 14) * pulse;
                const g = ctx.createRadialGradient(0, 0, 4, 0, 0, glowR);
                g.addColorStop(0, shiftSoon ? 'rgba(250, 204, 21, 0.55)' : 'rgba(249, 115, 22, 0.45)');
                g.addColorStop(1, 'rgba(249, 115, 22, 0)');
                ctx.fillStyle = g;
                ctx.beginPath();
                ctx.arc(0, 0, glowR, 0, Math.PI * 2);
                ctx.fill();

                if (shiftSoon) {
                    ctx.strokeStyle = '#fde047';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([4, 4]);
                    ctx.beginPath();
                    ctx.arc(0, 0, mh.radius + 9, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }

                // Outer rotating rotor
                ctx.save();
                ctx.rotate(mh.spin);
                ctx.fillStyle = '#431407';
                ctx.strokeStyle = shiftSoon ? '#fde047' : '#fb923c';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * Math.PI * 2;
                    const r = i % 2 === 0 ? mh.radius : mh.radius * 0.68;
                    const px = Math.cos(a) * r;
                    const py = Math.sin(a) * r;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.restore();

                // Counter-rotating inner ring
                ctx.save();
                ctx.rotate(-mh.spin * 1.4);
                ctx.strokeStyle = '#fed7aa';
                ctx.lineWidth = 1.6;
                ctx.beginPath();
                ctx.arc(0, 0, mh.radius * 0.46, 0, Math.PI * 1.35);
                ctx.stroke();
                ctx.restore();

                ctx.fillStyle = '#fde047';
                ctx.beginPath();
                ctx.arc(0, 0, 5.5 + Math.sin((mh.pulsePhase || 0) * 1.5) * 1.2, 0, Math.PI * 2);
                ctx.fill();

                if (shiftSoon) {
                    ctx.font = '800 9px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = '#fef08a';
                    ctx.fillText(`SHIFT ${this.pathShiftTimer.toFixed(1)}s`, 0, -mh.radius - 13);
                }
                ctx.restore();
            }

            for (const e of this.enemies) {
                const def = RC.CONFIG.ENEMIES[e.type];
                ctx.save();
                ctx.translate(e.x, e.y);
                ctx.rotate(e.angle + Math.PI * 0.5);

                if (e.type === 'skitterer' && sprites.skitterer && sprites.skitterer.complete) {
                    const sz = e.radius * 2.4;
                    ctx.drawImage(sprites.skitterer, -sz * 0.5, -sz * 0.5, sz, sz);
                } else {
                    ctx.fillStyle = e.slowTimer > 0 ? '#67e8f9' : def.color;
                    ctx.strokeStyle = '#0f172a';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();

                    // Eyes / pincers
                    ctx.fillStyle = '#fde047';
                    ctx.beginPath();
                    ctx.arc(-e.radius * 0.32, -e.radius * 0.45, Math.max(2, e.radius * 0.16), 0, Math.PI * 2);
                    ctx.arc(e.radius * 0.32, -e.radius * 0.45, Math.max(2, e.radius * 0.16), 0, Math.PI * 2);
                    ctx.fill();
                }

                if (e.hitFlash > 0) {
                    ctx.fillStyle = 'rgba(255,255,255,0.65)';
                    ctx.beginPath();
                    ctx.arc(0, 0, e.radius, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                // Enemy HP bar if damaged
                if (e.hp < e.maxHp) {
                    const w = Math.max(24, e.radius * 1.8);
                    ctx.fillStyle = 'rgba(2, 6, 23, 0.8)';
                    ctx.fillRect(e.x - w / 2, e.y - e.radius - 9, w, 4);
                    ctx.fillStyle = '#f43f5e';
                    ctx.fillRect(e.x - w / 2, e.y - e.radius - 9, w * (e.hp / e.maxHp), 4);
                }
            }

            // Enemy acid projectiles
            ctx.save();
            for (const p of this.enemyProjectiles) {
                ctx.fillStyle = '#a3e635';
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        renderStormOverlay(ctx, viewW, viewH, dt) {
            this.weatherAnimTime = (this.weatherAnimTime || 0) + dt;
            const t = this.weatherAnimTime;

            // Gentle golden clearing sunbeams during post-storm Recovery Periods
            if (this.weatherModifiers && this.weatherModifiers.isRecovery && this.stormIntensity <= 0.15) {
                ctx.save();
                const shimmer = 0.045 + Math.sin(t * 2.2) * 0.02;
                ctx.fillStyle = `rgba(253, 224, 71, ${shimmer})`;
                for (let b = 0; b < 3; b++) {
                    const bx = ((t * 36 + b * 440) % (viewW + 320)) - 160;
                    ctx.beginPath();
                    ctx.moveTo(bx, 0);
                    ctx.lineTo(bx + 110, 0);
                    ctx.lineTo(bx - 120, viewH);
                    ctx.lineTo(bx - 230, viewH);
                    ctx.closePath();
                    ctx.fill();
                }
                ctx.restore();
            }

            if (this.stormIntensity <= 0.01) return;
            const isExtreme = this.weatherState === 'extreme_weather';
            ctx.save();
            ctx.fillStyle = isExtreme
                ? `rgba(154, 62, 22, ${0.32 * this.stormIntensity})`
                : `rgba(180, 120, 48, ${0.24 * this.stormIntensity})`;
            ctx.fillRect(0, 0, viewW, viewH);

            // Sweeping animated wind-gust ribbons
            ctx.strokeStyle = isExtreme
                ? `rgba(251, 146, 60, ${0.24 * this.stormIntensity})`
                : `rgba(253, 186, 116, ${0.18 * this.stormIntensity})`;
            ctx.lineWidth = isExtreme ? 3.2 : 2.2;
            const bandCount = isExtreme ? 6 : 4;
            for (let i = 0; i < bandCount; i++) {
                const yBase = ((i + 0.5) / bandCount) * viewH + Math.sin(t * 1.8 + i) * 18;
                const offset = (t * (isExtreme ? 320 : 210) + i * 240) % (viewW + 360) - 180;
                ctx.beginPath();
                ctx.moveTo(offset, yBase);
                ctx.quadraticCurveTo(offset + 140, yBase - 24, offset + 280, yBase + 10);
                ctx.stroke();
            }

            // Fast directional blown-sand streaks
            ctx.strokeStyle = isExtreme
                ? `rgba(254, 215, 170, ${0.58 * this.stormIntensity})`
                : `rgba(253, 224, 171, ${0.42 * this.stormIntensity})`;
            ctx.lineWidth = isExtreme ? 2.1 : 1.6;
            const speedBoost = isExtreme ? 1.45 : 1.0;
            for (const p of this.dustParticles) {
                p.x += p.spd * dt * (0.6 + this.stormIntensity) * speedBoost;
                p.y += p.spd * (isExtreme ? 0.34 : 0.25) * dt * speedBoost;
                if (p.x > viewW + 60) p.x = -60;
                if (p.y > viewH + 40) p.y = -40;
                ctx.globalAlpha = Math.min(1, p.alpha * this.stormIntensity * (isExtreme ? 1.25 : 1.0));
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x - p.len * (isExtreme ? 1.3 : 1.0), p.y - p.len * 0.25);
                ctx.stroke();
            }

            // Electrostatic dust shimmer during Extreme Weather surges
            if (isExtreme) {
                const pulse = Math.max(0, Math.sin(t * 9.5) * Math.sin(t * 3.1));
                if (pulse > 0.72) {
                    ctx.globalAlpha = (pulse - 0.72) * 0.45 * this.stormIntensity;
                    ctx.fillStyle = '#fed7aa';
                    ctx.fillRect(0, 0, viewW, viewH);
                }
            }
            ctx.restore();
        }
    }

    RC.HazardManager = HazardManager;
})();
