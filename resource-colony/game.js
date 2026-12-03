/**
 * game.js
 * Main Resource Colony engine: canvas sizing, sprite preloading, input handling,
 * camera tracking, fixed/clamped update loop, dynamic Day/Night lighting, and rendering.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class ResourceColonyGame {
        constructor() {
            this.canvas = document.getElementById('game-canvas');
            this.ctx = this.canvas.getContext('2d');

            // Offscreen lighting canvas matched to logical 1280x720 arena
            this.lightCanvas = document.createElement('canvas');
            this.lightCanvas.width = RC.CONFIG.WORLD.WIDTH;
            this.lightCanvas.height = RC.CONFIG.WORLD.HEIGHT;
            this.lightCtx = this.lightCanvas.getContext('2d');

            this.storage = new RC.StorageManager();
            this.audio = new RC.AudioManager(this.storage);
            this.resourceSystem = new RC.CentralResourceSystem();
            this.resources = new RC.ResourceManager();
            this.colony = new RC.ColonyManager(this.resourceSystem);
            this.player = new RC.Player(640, 420);
            this.hazards = new RC.HazardManager();

            this.sprites = {};
            this._loadSprites();

            this.state = 'menu'; // 'menu' | 'playing' | 'completing' | 'paused' | 'gameover'
            this.currentLevel = null;
            this.completionSequence = null;
            this.obstacles = [];
            this.craters = [];
            this.fissures = [];
            this.transportPaths = [];
            this.zones = null;
            this.criticalShortageTimer = 0;
            this.expansionHoldTimer = 0;

            this.camera = { x: 0, y: 0, shake: 0 };
            this.viewMetrics = { cssW: 1280, cssH: 720, dpr: 1, scaleX: 1, scaleY: 1 };
            this.buildMode = null; // null or building type string
            this.score = 0;
            this.scoreData = this._createEmptyScoreData();
            this.lastRunSummary = null;
            this.kills = 0;
            this.elapsedTime = 0;
            this.cycleTime = 0;
            this.isNight = false;

            this.input = {
                keys: {},
                touchMoveX: 0,
                touchMoveY: 0,
                mouseScreenX: 0,
                mouseScreenY: 0,
                mouseWorldX: 640,
                mouseWorldY: 360,
                mouseDown: false,
                rightMouseDown: false
            };

            this.menuScene = this._createMenuScene();
            this.ambientMotes = this._createAmbientMotes();

            this.ui = new RC.UIManager(this);
            this._bindInputs();
            this._handleResize();

            this.lastTimestamp = performance.now();
            requestAnimationFrame((ts) => this._loop(ts));
        }

        _loadSprites() {
            const manifest = RC.CONFIG.ASSETS.sprites;
            for (const [key, src] of Object.entries(manifest)) {
                const img = new Image();
                img.src = src;
                this.sprites[key] = img;
            }
        }

        _handleResize() {
            const vw = Math.max(320, window.innerWidth);
            const vh = Math.max(240, window.innerHeight);
            const dpr = Math.min(2, window.devicePixelRatio || 1);

            if (this.state === 'menu') {
                this.canvas.style.width = `${vw}px`;
                this.canvas.style.height = `${vh}px`;
                this.canvas.width = Math.round(vw * dpr);
                this.canvas.height = Math.round(vh * dpr);
                this.viewMetrics = { cssW: vw, cssH: vh, dpr, scaleX: dpr, scaleY: dpr };
            } else {
                const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
                const targetAspect = WIDTH / HEIGHT;
                const viewAspect = vw / vh;
                let cssW;
                let cssH;
                if (viewAspect > targetAspect) {
                    cssH = vh;
                    cssW = Math.floor(vh * targetAspect);
                } else {
                    cssW = vw;
                    cssH = Math.floor(vw / targetAspect);
                }
                this.canvas.style.width = `${cssW}px`;
                this.canvas.style.height = `${cssH}px`;
                this.canvas.width = Math.round(cssW * dpr);
                this.canvas.height = Math.round(cssH * dpr);
                this.viewMetrics = {
                    cssW,
                    cssH,
                    dpr,
                    scaleX: this.canvas.width / WIDTH,
                    scaleY: this.canvas.height / HEIGHT
                };
            }
        }

        _bindInputs() {
            window.addEventListener('resize', () => this._handleResize());

            window.addEventListener('keydown', (e) => {
                this.input.keys[e.code] = true;

                if (e.code === 'Escape') {
                    if (this.state === 'menu') {
                        this.ui.toggleModal('modal-levels', false);
                        this.ui.toggleModal('modal-manual', false);
                        this.ui.toggleModal('modal-settings', false);
                        return;
                    }
                    if (this.buildMode) {
                        this.buildMode = null;
                        return;
                    }
                    if (this.state === 'playing' || this.state === 'paused') {
                        this.togglePause();
                    }
                    return;
                }

                if (e.code === 'KeyP' && (this.state === 'playing' || this.state === 'paused') && !this.awaitingTutorial) {
                    this.togglePause();
                    return;
                }

                if (this.state === 'completing' && this.completionSequence && this.completionSequence.timer >= 1.2) {
                    if (e.code === 'Space' || e.code === 'Enter') {
                        e.preventDefault();
                        const seq = this.completionSequence;
                        this.completionSequence = null;
                        this._finishGame(true, seq.reason);
                        return;
                    }
                }

                if (this.state !== 'playing') return;

                if (e.code === 'Space' || e.code === 'ShiftLeft' || e.code === 'ShiftRight') {
                    e.preventDefault();
                    let mx = 0;
                    let my = 0;
                    if (this.input.keys['KeyW'] || this.input.keys['ArrowUp']) my -= 1;
                    if (this.input.keys['KeyS'] || this.input.keys['ArrowDown']) my += 1;
                    if (this.input.keys['KeyA'] || this.input.keys['ArrowLeft']) mx -= 1;
                    if (this.input.keys['KeyD'] || this.input.keys['ArrowRight']) mx += 1;
                    this.player.triggerDash(mx, my, this);
                }

                if (e.code === 'KeyQ') {
                    this.buildMode = null;
                }

                if (e.code === 'KeyU') {
                    this.player.upgradeSuit(this.colony, this);
                }

                const isDualMode = this.currentLevel && (this.currentLevel.mode === 'expansion_outpost' || this.currentLevel.mode === 'ultimate_survival');
                if (e.code === 'KeyT' && isDualMode) {
                    const order = ['food', 'energy', 'auto'];
                    const next = order[(order.indexOf(this.colony.transport.priority) + 1) % order.length];
                    this.colony.setTransportPriority(next);
                    const lbl = next === 'food' ? 'Food First' : next === 'energy' ? 'Energy First' : 'Auto Balance';
                    this.ui.showToast(`Transport Priority: ${lbl}`, 'info');
                    this.ui.updateHUD();
                }

                if (e.code === 'KeyG' && isDualMode) {
                    this.colony.dispatchTransportShuttle(this, true);
                }

                // Hotkeys 1-8 for building selection
                const digitMatch = e.code.match(/^Digit([1-8])$/);
                if (digitMatch) {
                    const key = digitMatch[1];
                    const bDef = Object.values(RC.CONFIG.BUILDINGS).find((b) => b.hotkey === key);
                    if (bDef) this.toggleBuildMode(bDef.id);
                }
            });

            window.addEventListener('keyup', (e) => {
                this.input.keys[e.code] = false;
            });

            window.addEventListener('blur', () => {
                this.input.keys = {};
                this.input.mouseDown = false;
                this.input.rightMouseDown = false;
                this.input.touchMoveX = 0;
                this.input.touchMoveY = 0;
                this.input.touchMine = false;
                this.input.touchFire = false;
            });

            window.addEventListener('mousemove', (e) => {
                const nx = (e.clientX / Math.max(1, window.innerWidth)) - 0.5;
                const ny = (e.clientY / Math.max(1, window.innerHeight)) - 0.5;
                this.menuScene.targetParallaxX = nx;
                this.menuScene.targetParallaxY = ny;
            });

            this.canvas.addEventListener('mousemove', (e) => {
                this._setPointerFromClient(e.clientX, e.clientY);
            });

            this.canvas.addEventListener('mousedown', (e) => {
                this.audio.unlock();
                if (this.state === 'completing' && this.completionSequence && this.completionSequence.timer >= 1.2) {
                    const seq = this.completionSequence;
                    this.completionSequence = null;
                    this._finishGame(true, seq.reason);
                    return;
                }
                if (this.state !== 'playing') return;
                this._setPointerFromClient(e.clientX, e.clientY);

                if (e.button === 0) {
                    this.input.mouseDown = true;
                    this._handlePrimaryClick();
                } else if (e.button === 2) {
                    this.input.rightMouseDown = true;
                    if (this.buildMode) {
                        this.buildMode = null;
                    }
                }
            });

            this.canvas.addEventListener('touchstart', (e) => {
                this.audio.unlock();
                if (this.state !== 'playing' || !e.changedTouches.length) return;
                const t = e.changedTouches[0];
                this._setPointerFromClient(t.clientX, t.clientY);
                this.input.mouseDown = true;
                this._handlePrimaryClick();
            }, { passive: true });

            this.canvas.addEventListener('touchmove', (e) => {
                if (this.state !== 'playing' || !e.changedTouches.length) return;
                const t = e.changedTouches[0];
                this._setPointerFromClient(t.clientX, t.clientY);
            }, { passive: true });

            window.addEventListener('touchend', () => {
                this.input.mouseDown = false;
            });

            window.addEventListener('mouseup', (e) => {
                if (e.button === 0) this.input.mouseDown = false;
                if (e.button === 2) this.input.rightMouseDown = false;
            });

            this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        }

        _setPointerFromClient(clientX, clientY) {
            const rect = this.canvas.getBoundingClientRect();
            this.input.mouseScreenX = clientX - rect.left;
            this.input.mouseScreenY = clientY - rect.top;
            this._updateMouseWorld();
        }

        _updateMouseWorld() {
            const rect = this.canvas.getBoundingClientRect();
            const w = Math.max(1, rect.width);
            const h = Math.max(1, rect.height);
            this.input.mouseWorldX = RC.Physics.clamp((this.input.mouseScreenX / w) * RC.CONFIG.WORLD.WIDTH, 0, RC.CONFIG.WORLD.WIDTH);
            this.input.mouseWorldY = RC.Physics.clamp((this.input.mouseScreenY / h) * RC.CONFIG.WORLD.HEIGHT, 0, RC.CONFIG.WORLD.HEIGHT);
        }

        _getSnappedBuildCoords() {
            const gs = RC.CONFIG.WORLD.GRID_SIZE;
            return {
                x: Math.round(this.input.mouseWorldX / gs) * gs,
                y: Math.round(this.input.mouseWorldY / gs) * gs
            };
        }

        _handlePrimaryClick() {
            if (this.buildMode) {
                const pos = this._getSnappedBuildCoords();
                const check = this.colony.canPlace(
                    this.buildMode,
                    pos.x,
                    pos.y,
                    this.currentLevel.id,
                    this.obstacles,
                    this.resources.nodes,
                    this.player
                );
                if (check.ok) {
                    this.colony.placeBuilding(this.buildMode, pos.x, pos.y, this);
                    // Keep build mode active for walls if player holds shift or wants quick walling; otherwise keep active for convenience unless out of resources
                    if (!this.colony.canAfford(RC.CONFIG.BUILDINGS[this.buildMode].cost)) {
                        this.buildMode = null;
                    }
                } else {
                    this.audio.play('error');
                    this.ui.showToast(check.reason, 'warning');
                }
                return;
            }

            // Select existing building if clicked directly on one
            const clickedBuilding = this.colony.buildings.find(
                (b) => RC.Physics.dist(this.input.mouseWorldX, this.input.mouseWorldY, b.x, b.y) <= b.radius + 6
            );
            if (clickedBuilding) {
                this.colony.selectedBuildingId = clickedBuilding.id;
            } else {
                // Only clear selection if not shooting/mining on top of empty space accidentally while inspecting?
                // Clearing when clicking empty space feels snappy & standard
                this.colony.selectedBuildingId = null;
            }
        }

        toggleBuildMode(type) {
            const def = RC.CONFIG.BUILDINGS[type];
            if (!def || !def.buildable) return;
            const lvlId = this.currentLevel ? this.currentLevel.id : 1;
            if (lvlId !== 'endless' && def.unlockLevel > Number(lvlId)) {
                this.ui.showToast(`${def.name} unlocks in Sector ${def.unlockLevel}`, 'warning');
                this.audio.play('warning');
                return;
            }
            this.buildMode = this.buildMode === type ? null : type;
        }

        startLevel(levelId) {
            const levelConfig = RC.LevelManager.getLevelById(levelId);
            this.currentLevel = levelConfig;

            const world = RC.LevelManager.generateWorld(levelConfig);
            this.obstacles = world.obstacles;
            this.craters = world.craters;
            this.fissures = world.fissures || [];
            this.transportPaths = world.transportPaths || [];
            this.zones = world.zones;
            this.ambientMotes = this._createAmbientMotes();

            this.resources.reset();
            RC.LevelManager.populateResources(levelConfig, this.resources, this.obstacles, world.hubX, world.hubY, world.zones);

            this.colony.reset(levelConfig.startingResources, levelConfig.colonyConfig);
            this.colony.initHub(world.hubX, world.hubY);
            if (world.outpostX && world.outpostY) {
                this.colony.initOutpost(world.outpostX, world.outpostY, levelConfig.outpostBaseCap || null);
            }

            this.player.reset(world.hubX, world.hubY + 86);
            this.hazards.reset(levelConfig);

            // Clear any held input state from prior run before restarting level
            this.input.keys = {};
            this.input.mouseDown = false;
            this.input.rightMouseDown = false;
            this.input.touchMoveX = 0;
            this.input.touchMoveY = 0;
            this.input.touchMine = false;
            this.input.touchFire = false;

            this.buildMode = null;
            this.completionSequence = null;
            this.score = 0;
            this.scoreData = this._createEmptyScoreData();
            this.lastRunSummary = null;
            this.kills = 0;
            this.elapsedTime = 0;
            this.lastTimestamp = performance.now();
            this.missionTimer = levelConfig.durationSeconds || 0;
            this.deliveryProgress = { food: 0, energy: 0 };
            this.criticalShortageTimer = 0;
            this.expansionHoldTimer = 0;
            this.tutorialState = {
                collectedFood: false,
                depositedFood: false,
                collectedEnergy: false,
                depositedEnergy: false
            };
            this.awaitingTutorial = levelConfig.mode === 'timed_survival';
            this.cycleTime = 0;
            this.isNight = false;

            this.camera.x = 0;
            this.camera.y = 0;
            this.camera.shake = 0;

            this.state = this.awaitingTutorial ? 'paused' : 'playing';
            this._handleResize();
            this.storage.incrementStats({ gamesPlayed: 1 });
            this.audio.startAmbient();
            this.audio.setAmbientMood(false, false, 0, 'clear');
            this.ui.showGameHUD();
            this.ui.updateHUD();
            if (this.awaitingTutorial) {
                this.ui.toggleModal('modal-tutorial', true);
            } else {
                this.ui.showToast(`${levelConfig.name} — Protect the Command Hub!`, 'info');
            }
        }

        dismissTutorial() {
            if (!this.awaitingTutorial) return;
            this.awaitingTutorial = false;
            this.ui.toggleModal('modal-tutorial', false);
            this.state = 'playing';
            this.ui.showToast('Level 1 Started — Collect Food (West) & Energy (East)!', 'info');
        }

        togglePause(forceState) {
            if (this.awaitingTutorial) {
                this.dismissTutorial();
                return;
            }
            if (this.state !== 'playing' && this.state !== 'paused') return;
            const nextPaused = typeof forceState === 'boolean' ? forceState : this.state === 'playing';
            this.state = nextPaused ? 'paused' : 'playing';
            if (nextPaused) {
                this.input.keys = {};
                this.input.mouseDown = false;
                this.input.rightMouseDown = false;
                if (this.ui.els['pause-level-label'] && this.currentLevel) {
                    this.ui.els['pause-level-label'].textContent =
                        `LEVEL ${this.currentLevel.levelNumber || this.currentLevel.id} · ${this.currentLevel.name.toUpperCase()}`;
                }
                this.ui.syncSettingsUI();
            }
            this.ui.toggleModal('screen-pause', nextPaused);
        }

        returnToMenu() {
            this.state = 'menu';
            this.buildMode = null;
            this.completionSequence = null;
            this.input.keys = {};
            this.input.mouseDown = false;
            this.input.rightMouseDown = false;
            this.audio.setAmbientMood(false, false, 0, 'clear');
            this._handleResize();
            this.ui.showMenu();
        }

        addScreenShake(amount) {
            if (!this.storage.getSettings().screenShake) return;
            this.camera.shake = Math.min(18, this.camera.shake + amount);
        }

        findClearSpot(minDistFromHub = 160, radius = 32) {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            const hub = this.colony.hub;
            for (let i = 0; i < 60; i++) {
                const x = 95 + Math.random() * (WIDTH - 190);
                const y = 95 + Math.random() * (HEIGHT - 190);
                if (hub && RC.Physics.dist(x, y, hub.x, hub.y) < minDistFromHub) continue;
                if (this.obstacles.some((o) => RC.Physics.dist(x, y, o.x, o.y) < o.radius + radius)) continue;
                if (this.colony.buildings.some((b) => RC.Physics.dist(x, y, b.x, b.y) < b.radius + radius)) continue;
                if (this.resources.nodes.some((n) => RC.Physics.dist(x, y, n.x, n.y) < n.radius + radius)) continue;
                return { x, y };
            }
            return null;
        }

        _loop(timestamp) {
            const dt = Math.min(0.05, Math.max(0, (timestamp - this.lastTimestamp) / 1000));
            this.lastTimestamp = timestamp;

            if (this.state === 'playing') {
                this.handleInput(dt);
                this.update(dt);
                this.render(dt);
            } else if (this.state === 'completing') {
                this.updateCompletionSequence(dt);
                this.render(dt);
            } else if (this.state === 'paused' || this.state === 'gameover') {
                this.render(0);
            } else {
                const dpr = this.viewMetrics.dpr || 1;
                this.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
                this._renderMenuBackdrop(timestamp * 0.001);
            }

            requestAnimationFrame((ts) => this._loop(ts));
        }

        handleInput(dt) {
            this.player.handleInput(dt, this.input, this);
        }

        update(dt) {
            this.updateTimers(dt);
            this.updateResources(dt);
            this.updateEntities(dt);
            this.detectCollisions();
            this.handleInteractions(dt);
            this.ui.updateHUD();
            this.checkOutcome();
        }

        updateTimers(dt) {
            this.elapsedTime += dt;
            if (this.currentLevel && (this.currentLevel.mode === 'timed_survival' || this.currentLevel.mode === 'weather_survival' || this.currentLevel.mode === 'ultimate_survival')) {
                this.missionTimer = Math.max(0, this.missionTimer - dt);
            }
            if (this.currentLevel && (this.currentLevel.mode === 'expansion_outpost' || this.currentLevel.mode === 'ultimate_survival')) {
                const { food, energy, population } = this.resourceSystem.main;
                const out = this.colony.outpost;
                const mainCrit = food.current <= 0.1 || energy.current <= 0.1;
                const outCrit = !!(out && out.established && out.activated && (out.food <= 0.1 || out.energy <= 0.1));
                if (mainCrit || outCrit) {
                    this.criticalShortageTimer += dt;
                } else {
                    this.criticalShortageTimer = Math.max(0, this.criticalShortageTimer - dt * 1.5);
                }

                const mReq = this.currentLevel.mainMin || { food: 35, energy: 40, population: 5 };
                const oReq = this.currentLevel.outpostMin || { food: 35, energy: 40, population: 3 };
                const bothOk = !!(out && out.established && out.activated &&
                    food.current >= mReq.food && energy.current >= mReq.energy && population.current >= mReq.population &&
                    out.food >= oReq.food && out.energy >= oReq.energy && out.pop >= oReq.population);
                if (bothOk) {
                    this.expansionHoldTimer += dt;
                } else {
                    this.expansionHoldTimer = Math.max(0, this.expansionHoldTimer - dt * 0.6);
                }
            }
            this.cycleTime = (this.cycleTime + dt) % RC.CONFIG.DAY_CYCLE.DURATION;
            const cycleProgress = this.cycleTime / RC.CONFIG.DAY_CYCLE.DURATION;
            const wasNight = this.isNight;
            this.isNight = cycleProgress >= RC.CONFIG.DAY_CYCLE.NIGHT_START && cycleProgress <= RC.CONFIG.DAY_CYCLE.NIGHT_END;

            if (this.isNight !== wasNight) {
                this.ui.showToast(this.isNight ? '🌙 Nightfall — Solar output reduced!' : '☀ Dawn breaks — Solar arrays at full power.', 'info');
            }

            this.audio.setAmbientMood(
                this.isNight,
                this.hazards.stormIntensity > 0.25,
                this.hazards.stormIntensity,
                this.hazards.weatherState
            );

            this.player.updateTimers(dt);
            this.hazards.updateTimers(dt, this);
            this.resources.updateTimers(dt, this);
            this._updateAmbientMotes(dt);

            this.camera.x = 0;
            this.camera.y = 0;
            if (this.camera.shake > 0) this.camera.shake = Math.max(0, this.camera.shake - dt * 28);
            this._updateMouseWorld();

            // Scoring System: Reward healthy population upkeep & penalize excessive colony shortages
            if (this.scoreData && !this.scoreData.finalized) {
                if (this.scoreData.wastedAttemptCooldown > 0) {
                    this.scoreData.wastedAttemptCooldown = Math.max(0, this.scoreData.wastedAttemptCooldown - dt);
                }
                const { food, energy, population } = this.resourceSystem.main;
                const out = this.colony.outpost;
                const mainCrit = food.current <= 0.1 || this.resourceSystem.isBrownout;
                const outActive = !!(out && out.established && out.activated);
                const outCrit = outActive && (out.food <= 0.1 || out.energy <= 0.1);

                if (!mainCrit && population.current > 0) {
                    this.scoreData.population += population.current * 1.0 * dt;
                }
                if (outActive && !outCrit && out.pop > 0) {
                    this.scoreData.population += out.pop * 1.2 * dt;
                }

                if (mainCrit || outCrit) {
                    this.scoreData.shortageSeconds += dt;
                    if (this.scoreData.shortageSeconds > 2.0) {
                        this.scoreData.shortagePenalty += 14 * dt;
                    }
                }
                this._recomputeScore();
            }
        }

        updateResources(dt) {
            this.resourceSystem.update(dt, this.colony.buildings, this.isNight, this.hazards, this);
            this.resources.updatePickups(dt, this.player);
        }

        updateEntities(dt) {
            this.player.updateMotion(dt, this);
            this.colony.update(dt, this.isNight, this.hazards.enemies, this.player, this);
            this.hazards.updateEntities(dt, this);
        }

        detectCollisions() {
            RC.Physics.resolveAllCollisions(this);
        }

        handleInteractions(dt) {
            this.player.interactWithResources(dt, this);
            this.player.interactWithColony(dt, this);
        }

        checkOutcome() {
            if (!this.colony.hub || this.colony.hub.hp <= 0) {
                this._finishGame(false, 'Colony health reached zero.', 1);
                return;
            }
            if (this.resourceSystem.main.population.current <= 0) {
                this._finishGame(false, 'Colony population reached zero from resource depletion.', 1);
                return;
            }
            if (this.player.hp <= 0) {
                this._finishGame(false, 'Your Exo-Suit life support failed.', 1);
                return;
            }
            if (this.currentLevel && this.currentLevel.mode === 'timed_survival') {
                if (this.missionTimer <= 0) {
                    const req = this.currentLevel.minRequirements || { food: 35, energy: 45, population: 5 };
                    const { food, energy, population } = this.resourceSystem.main;
                    if (food.current >= req.food && energy.current >= req.energy && population.current >= req.population) {
                        this._finishGame(true, `Foundation secured! Maintained Food (≥${req.food}), Energy (≥${req.energy}), and Population (≥${req.population}).`);
                    } else {
                        const misses = (food.current < req.food ? 1 : 0) + (energy.current < req.energy ? 1 : 0) + (population.current < req.population ? 1 : 0);
                        this._finishGame(false, `Time expired before meeting minimums (Food ≥${req.food}, Energy ≥${req.energy}, Pop ≥${req.population}).`, misses);
                    }
                }
                return;
            }
            if (this.colony.outpost && this.colony.outpost.established && this.colony.outpost.hp <= 0) {
                this._finishGame(false, 'Secondary Outpost structural integrity reached zero.', 1);
                return;
            }
            if (this.colony.outpost && this.colony.outpost.activated && this.colony.outpost.pop <= 0) {
                this._finishGame(false, 'Secondary Outpost population reached zero from resource depletion.', 1);
                return;
            }
            if (this.currentLevel && this.currentLevel.mode === 'ultimate_survival') {
                const limit = this.currentLevel.criticalShortageLimit || 16;
                if (this.criticalShortageTimer >= limit) {
                    this._finishGame(false, 'Critical resource shortage collapsed dual-zone survival operations!', 2);
                    return;
                }
                if (this.missionTimer <= 0) {
                    this.hazards.finalizeWeatherSchedule(this);
                    const { food, energy, population } = this.resourceSystem.main;
                    const out = this.colony.outpost;
                    const t = this.currentLevel.deliveryTargets || { food: 75, energy: 75 };
                    const mReq = this.currentLevel.mainMin || { food: 35, energy: 40, population: 5 };
                    const oReq = this.currentLevel.outpostMin || { food: 30, energy: 35, population: 3 };

                    const outReady = !!(out && out.established && out.activated);
                    const targetsMet = this.deliveryProgress.food >= t.food && this.deliveryProgress.energy >= t.energy;
                    const mainOk = food.current >= mReq.food && energy.current >= mReq.energy && population.current >= mReq.population;
                    const outOk = outReady && out.food >= oReq.food && out.energy >= oReq.energy && out.pop >= oReq.population;
                    const eventsOk = this.hazards.eventsSurvived >= this.hazards.totalWeatherEvents;

                    if (outReady && targetsMet && mainOk && outOk && eventsOk) {
                        const reason = `Ultimate Colony Survival complete! Delivered ${t.food} Food & ${t.energy} Energy, survived ${this.hazards.eventsSurvived} scheduled crises, and kept both zones alive until 00:00!`;
                        this.finalizeLevelScore(true, 0);
                        this._startCompletionSequence(reason);
                    } else {
                        const misses = [];
                        if (!outReady) misses.push('Secondary Outpost not activated');
                        if (!targetsMet) misses.push(`Deliveries ${Math.round(this.deliveryProgress.food)}/${t.food} F, ${Math.round(this.deliveryProgress.energy)}/${t.energy} E`);
                        if (!mainOk) misses.push(`Main Zone below min (F≥${mReq.food}, E≥${mReq.energy}, P≥${mReq.population})`);
                        if (outReady && !outOk) misses.push(`Outpost below min (F≥${oReq.food}, E≥${oReq.energy}, P≥${oReq.population})`);
                        this._finishGame(false, `Final countdown reached 00:00 with incomplete mission objectives: ${misses.join(' · ')}.`, misses.length);
                    }
                }
                return;
            }
            if (this.currentLevel && this.currentLevel.mode === 'expansion_outpost') {
                const limit = this.currentLevel.criticalShortageLimit || 18;
                if (this.criticalShortageTimer >= limit) {
                    this._finishGame(false, 'Critical resource shortage collapsed colony operations!', 2);
                    return;
                }
                const holdReq = this.currentLevel.stabilityHoldSeconds || 20;
                if (this.colony.outpost && this.colony.outpost.established && this.expansionHoldTimer >= holdReq) {
                    this._finishGame(true, 'Secondary Outpost activated and both colony territories stabilized!');
                }
                return;
            }
            if (this.currentLevel && this.currentLevel.mode === 'weather_survival') {
                if (this.missionTimer <= 0) {
                    this.hazards.finalizeWeatherSchedule(this);
                    const req = this.currentLevel.minRequirements || { food: 45, energy: 50, population: 6 };
                    const { food, energy, population } = this.resourceSystem.main;
                    const eventsOk = this.hazards.eventsSurvived >= this.hazards.totalWeatherEvents;
                    if (eventsOk && food.current >= req.food && energy.current >= req.energy && population.current >= req.population) {
                        this._finishGame(true, `Survived all ${this.hazards.totalWeatherEvents} weather events and maintained Food (≥${req.food}), Energy (≥${req.energy}), & Pop (≥${req.population})!`);
                    } else {
                        const misses = (eventsOk ? 0 : 1) + (food.current < req.food ? 1 : 0) + (energy.current < req.energy ? 1 : 0) + (population.current < req.population ? 1 : 0);
                        this._finishGame(false, `Timer expired before securing minimums (Food ≥${req.food}, Energy ≥${req.energy}, Pop ≥${req.population}).`, misses);
                    }
                }
                return;
            }
            if (this.currentLevel && this.currentLevel.mode === 'dual_targets') {
                const targets = this.currentLevel.deliveryTargets || { food: 90, energy: 90 };
                const req = this.currentLevel.minRequirements || { food: 25, energy: 30, population: 5 };
                const { food, energy, population } = this.resourceSystem.main;
                const targetsMet = this.deliveryProgress.food >= targets.food && this.deliveryProgress.energy >= targets.energy;
                const stabilityMet = food.current >= req.food && energy.current >= req.energy && population.current >= req.population;
                if (targetsMet && stabilityMet) {
                    this._finishGame(true, `Dual Resource Targets completed (${targets.food} Food & ${targets.energy} Energy) with stable colony!`);
                }
                return;
            }
            if (this.hazards.waveState === 'all_cleared') {
                this._finishGame(true, `All ${this.currentLevel.waves} waves repelled. Colony operational!`);
            }
        }

        render(dt) {
            this._render(dt);
        }

        _startCompletionSequence(reason) {
            this.state = 'completing';
            this.buildMode = null;
            this.completionSequence = {
                timer: 0,
                duration: 4.0,
                stage: 1,
                reason
            };
            this.audio.play('upgrade');
            if (this.colony.hub) {
                this.resources.spawnBurst(this.colony.hub.x, this.colony.hub.y, '#38bdf8', 32, 220, 4.8);
                this.resources.addFloatingText(this.colony.hub.x, this.colony.hub.y - 52, 'MAIN BASE SECURED!', '#67e8f9');
            }
            if (this.colony.outpost) {
                this.resources.spawnBurst(this.colony.outpost.x, this.colony.outpost.y, '#34d399', 32, 220, 4.8);
                this.resources.addFloatingText(this.colony.outpost.x, this.colony.outpost.y - 52, 'OUTPOST SECURED!', '#6ee7b7');
            }
            this.ui.showToast('✨ ALL OBJECTIVES ACHIEVED — INITIATING FINAL STABILIZATION!', 'success');
            this.ui.updateHUD();
        }

        updateCompletionSequence(dt) {
            const seq = this.completionSequence;
            if (!seq) return;
            seq.timer += dt;
            this.elapsedTime += dt;
            this.resources.updateTimers(dt, this);
            if (this.hazards) {
                this.hazards.stormIntensity = Math.max(0, this.hazards.stormIntensity - dt * 0.85);
            }
            this.cycleTime = 0;
            this.isNight = false;

            if (seq.stage === 1 && seq.timer >= 1.25) {
                seq.stage = 2;
                this.audio.play('chime');
                if (this.colony.hub && this.colony.outpost) {
                    const midX = (this.colony.hub.x + this.colony.outpost.x) * 0.5;
                    const midY = (this.colony.hub.y + this.colony.outpost.y) * 0.5;
                    this.resources.spawnBurst(midX, midY, '#fde047', 36, 260, 5.0);
                    this.resources.addFloatingText(midX, midY - 24, 'DUAL-ZONE LINK LOCKED!', '#fde047');
                }
            } else if (seq.stage === 2 && seq.timer >= 2.6) {
                seq.stage = 3;
                this.audio.play('pickup');
                if (this.colony.hub) {
                    this.resources.spawnBurst(this.colony.hub.x, this.colony.hub.y, '#fde047', 26, 190, 4.2);
                }
                if (this.colony.outpost) {
                    this.resources.spawnBurst(this.colony.outpost.x, this.colony.outpost.y, '#fde047', 26, 190, 4.2);
                }
            }

            if (seq.timer >= seq.duration) {
                const reason = seq.reason;
                this.completionSequence = null;
                this._finishGame(true, reason);
            }
        }

        _createEmptyScoreData() {
            return {
                collecting: 0,
                delivering: 0,
                population: 0,
                colonyHealth: 0,
                objectives: 0,
                efficiency: 0,
                wastePenalty: 0,
                failedObjectivesPenalty: 0,
                shortagePenalty: 0,
                shortageSeconds: 0,
                wasteUnits: 0,
                failedObjectivesCount: 0,
                wastedAttemptCooldown: 0,
                stars: 0,
                isNewBest: false,
                finalized: false
            };
        }

        _recomputeScore() {
            const sd = this.scoreData;
            if (!sd) return 0;
            const positive = sd.collecting + sd.delivering + sd.population + sd.colonyHealth + sd.objectives + sd.efficiency;
            const penalties = sd.wastePenalty + sd.failedObjectivesPenalty + sd.shortagePenalty;
            this.score = Math.max(0, Math.round(positive - penalties));
            return this.score;
        }

        addScorePoints(category, points) {
            if (!this.scoreData || this.scoreData.finalized || !points || points <= 0) return;
            if (Object.prototype.hasOwnProperty.call(this.scoreData, category)) {
                this.scoreData[category] += points;
                this._recomputeScore();
            }
        }

        penalizeScore(category, points) {
            if (!this.scoreData || this.scoreData.finalized || !points || points <= 0) return;
            if (Object.prototype.hasOwnProperty.call(this.scoreData, category)) {
                this.scoreData[category] += points;
                this._recomputeScore();
            }
        }

        recordResourceWaste(units, penaltyPerUnit = 0.6) {
            if (!this.scoreData || this.scoreData.finalized || !units || units <= 0) return;
            this.scoreData.wasteUnits += units;
            this.scoreData.wastePenalty += units * penaltyPerUnit;
            this._recomputeScore();
        }

        _calculateStars(victory, levelScore, avgHpRatio) {
            if (!victory) return 0;
            const sd = this.scoreData;
            const lvl = this.currentLevel || {};
            const thr = lvl.starThresholds || { twoStar: 1400, threeStar: 1900 };
            if (levelScore >= thr.threeStar && avgHpRatio >= 0.70 && sd.failedObjectivesCount === 0 && sd.shortageSeconds <= 6) {
                return 3;
            }
            if (levelScore >= thr.twoStar && avgHpRatio >= 0.40) {
                return 2;
            }
            return 1;
        }

        finalizeLevelScore(victory, failedCount = 0) {
            if (this.scoreData && this.scoreData.finalized && this.lastRunSummary) {
                return this.lastRunSummary;
            }
            const sd = this.scoreData;
            const lvl = this.currentLevel || {};
            const { food, energy, population } = this.resourceSystem.main;
            const out = this.colony.outpost;

            const hubRatio = this.colony.hub ? Math.max(0, this.colony.hub.hp / this.colony.hub.maxHp) : 0;
            const outRatio = (out && out.established) ? Math.max(0, out.hp / out.maxHp) : hubRatio;
            const avgHpRatio = (hubRatio + outRatio) * 0.5;

            // Colony Health & Population End Bonuses
            sd.colonyHealth += Math.round(avgHpRatio * (victory ? 400 : 100));
            if (victory) {
                const totalPop = population.current + (out && out.activated ? out.pop : 0);
                sd.population += totalPop * 35;
                sd.objectives += lvl.mode === 'ultimate_survival' ? 400 : 350;

                // Mission Efficiency Bonus
                let effBonus = 0;
                if (lvl.parTimeSeconds) {
                    const timeRatio = RC.Physics.clamp((lvl.parTimeSeconds - this.elapsedTime) / lvl.parTimeSeconds, 0, 1);
                    effBonus += Math.round(timeRatio * 320);
                } else {
                    const mReq = lvl.mainMin || lvl.minRequirements || { food: 35, energy: 45, population: 5 };
                    const foodSurplus = Math.max(0, food.current - (mReq.food || 35)) + (out && out.activated ? Math.max(0, out.food - ((lvl.outpostMin && lvl.outpostMin.food) || 30)) : 0);
                    const energySurplus = Math.max(0, energy.current - (mReq.energy || 40)) + (out && out.activated ? Math.max(0, out.energy - ((lvl.outpostMin && lvl.outpostMin.energy) || 35)) : 0);
                    effBonus += Math.min(260, Math.round((foodSurplus + energySurplus) * 2.2));
                }
                const precisionBonus = (sd.shortageSeconds < 2 && sd.failedObjectivesCount === 0)
                    ? 200
                    : Math.max(0, Math.round(140 - sd.shortageSeconds * 12));
                sd.efficiency += effBonus + precisionBonus;
            } else {
                const fc = Math.max(1, failedCount || 0);
                sd.failedObjectivesCount += fc;
                sd.failedObjectivesPenalty += fc * 220;
            }

            const levelScore = this._recomputeScore();
            const stars = this._calculateStars(victory, levelScore, avgHpRatio);
            sd.stars = stars;
            sd.finalized = true;

            let bestScore = this.storage.getBestScore(lvl.id);
            let totalScore = this.storage.getTotalScore();
            let isNewBest = false;

            if (victory) {
                if (lvl.id === 'endless') {
                    this.storage.recordEndlessRun({
                        wave: this.hazards.waveNumber,
                        score: levelScore,
                        time: this.elapsedTime
                    });
                } else {
                    const rec = this.storage.recordLevelVictory(lvl.id, {
                        score: levelScore,
                        time: this.elapsedTime,
                        stars
                    });
                    bestScore = rec.bestScore;
                    totalScore = rec.totalScore;
                    isNewBest = rec.isNewBest;
                }
            }
            sd.isNewBest = isNewBest;

            this.lastRunSummary = {
                victory,
                levelScore,
                bestScore,
                totalScore,
                stars,
                isNewBest,
                breakdown: { ...sd },
                avgHpRatio
            };
            return this.lastRunSummary;
        }

        _finishGame(victory, reason, failedCount = 0) {
            this.state = 'gameover';
            this.buildMode = null;

            const summary = this.finalizeLevelScore(victory, failedCount);
            if (victory) {
                this.audio.play('victory');
            } else {
                this.audio.play('defeat');
                if (this.currentLevel.id === 'endless') {
                    this.storage.recordEndlessRun({
                        wave: this.hazards.waveNumber,
                        score: this.score,
                        time: this.elapsedTime
                    });
                }
            }

            this.ui.showGameOver(victory, reason, summary);
        }

        _render(dt) {
            const ctx = this.ctx;
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            const time = this.elapsedTime;
            const theme = this.currentLevel.terrainTheme;

            // Uniform aspect-locked transform from 1280x720 world -> physical canvas pixels
            ctx.setTransform(this.viewMetrics.scaleX, 0, 0, this.viewMetrics.scaleY, 0, 0);

            // Screen shake offset
            const sx = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake * 2 : 0;
            const sy = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake * 2 : 0;

            ctx.fillStyle = theme.groundA;
            ctx.fillRect(0, 0, WIDTH, HEIGHT);

            ctx.save();
            ctx.translate(sx, sy);

            // 1. Background terrain, distinct colony base & resource zones, and obstacles
            this._renderTerrain(ctx, theme, time);

            // 2. Ground hazards (vents & meteor reticles)
            this.hazards.renderGroundHazards(ctx, time);

            // 3. Resources & Pickups & Particles
            this.resources.render(ctx, this.sprites, time);

            // 4. Colony Buildings, O2 zones, Drones, Turret Bolts
            this.colony.render(ctx, this.sprites, time, this);

            // 5. Player & Player Beams/Projectiles
            const isDark = this.isNight || (this.hazards && this.hazards.stormIntensity > 0.22);
            this.player.render(ctx, this.sprites, time, isDark);

            // 6. Enemies & Enemy Projectiles
            this.hazards.renderEnemies(ctx, this.sprites);

            // 7. Build placement ghost preview
            if (this.buildMode && this.state === 'playing') {
                this._renderBuildPreview(ctx);
            }

            // 8. Floating damage / resource numbers
            this.resources.renderFloatingTexts(ctx);

            ctx.restore();

            // 9. Dynamic Day/Night Lighting Overlay (1280x720 logical space)
            this._renderLighting(ctx, WIDTH, HEIGHT);

            // 10. Toxic Dust Storm Screen Overlay (1280x720 logical space)
            this.hazards.renderStormOverlay(ctx, WIDTH, HEIGHT, dt);

            // 11. Final Mission Completion Cinematic Overlay (Level 5 Victory Sequence)
            if (this.state === 'completing' && this.completionSequence) {
                this._renderCompletionSequence(ctx, WIDTH, HEIGHT);
            }
        }

        _renderCompletionSequence(ctx, w, h) {
            const seq = this.completionSequence;
            if (!seq) return;
            const prog = RC.Physics.clamp(seq.timer / seq.duration, 0, 1);

            ctx.save();
            if (this.colony.hub && this.colony.outpost) {
                const hx = this.colony.hub.x;
                const hy = this.colony.hub.y;
                const ox = this.colony.outpost.x;
                const oy = this.colony.outpost.y;

                const beamAlpha = Math.sin(Math.min(1, prog * 2) * Math.PI * 0.5) * 0.85;
                const grad = ctx.createLinearGradient(hx, hy, ox, oy);
                grad.addColorStop(0, `rgba(56, 189, 248, ${beamAlpha})`);
                grad.addColorStop(0.5, `rgba(253, 224, 71, ${beamAlpha})`);
                grad.addColorStop(1, `rgba(52, 211, 153, ${beamAlpha})`);

                ctx.strokeStyle = grad;
                ctx.lineWidth = 4 + Math.sin(seq.timer * 10) * 1.5;
                ctx.beginPath();
                ctx.moveTo(hx, hy);
                ctx.lineTo(ox, oy);
                ctx.stroke();

                for (const pt of [{ x: hx, y: hy, col: '56, 189, 248' }, { x: ox, y: oy, col: '52, 211, 153' }]) {
                    const ringR = 45 + ((seq.timer * 140) % 210);
                    const ringA = Math.max(0, 0.7 - (ringR - 45) / 210);
                    ctx.strokeStyle = `rgba(${pt.col}, ${ringA})`;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(pt.x, pt.y, ringR, 0, Math.PI * 2);
                    ctx.stroke();
                }
            }

            if (prog > 0.78) {
                const fade = (prog - 0.78) / 0.22;
                ctx.fillStyle = `rgba(254, 240, 138, ${fade * 0.28})`;
                ctx.fillRect(0, 0, w, h);
            }

            const bw = 580;
            const bh = 96;
            const bx = (w - bw) * 0.5;
            const by = h * 0.22 - bh * 0.5;
            ctx.fillStyle = 'rgba(2, 6, 23, 0.86)';
            ctx.strokeStyle = 'rgba(253, 224, 71, 0.85)';
            ctx.lineWidth = 2.5;
            ctx.beginPath();
            if (ctx.roundRect) ctx.roundRect(bx, by, bw, bh, 14);
            else ctx.rect(bx, by, bw, bh);
            ctx.fill();
            ctx.stroke();

            const stageLabel = seq.stage === 1
                ? 'PHASE 1/3 · BOTH COLONIES SECURED'
                : seq.stage === 2
                    ? 'PHASE 2/3 · POWER & SUPPLY CORRIDORS LINKED'
                    : 'PHASE 3/3 · MISSION ACCOMPLISHED — COLONY SAVED!';
            ctx.textAlign = 'center';
            ctx.font = '800 13px "Segoe UI", system-ui, sans-serif';
            ctx.fillStyle = '#fde047';
            ctx.fillText(stageLabel, w * 0.5, by + 30);

            ctx.font = '900 22px "Segoe UI", system-ui, sans-serif';
            ctx.fillStyle = '#6ee7b7';
            ctx.fillText('ULTIMATE COLONY SURVIVAL COMPLETE', w * 0.5, by + 59);

            ctx.font = '600 11px "Segoe UI", system-ui, sans-serif';
            ctx.fillStyle = '#cbd5e1';
            ctx.fillText(
                seq.timer >= 1.2 ? 'Finalizing Colony Telemetry Report... (Click or Press Space to continue)' : 'Stabilizing dual-zone infrastructure...',
                w * 0.5,
                by + 81
            );
            ctx.restore();
        }

        _renderTerrain(ctx, theme, time) {
            const { WIDTH, HEIGHT, GRID_SIZE } = RC.CONFIG.WORLD;

            // 1. Subtle layered planetary terrain strata bands + animated atmospheric drift
            ctx.save();
            ctx.fillStyle = theme.groundB;
            ctx.beginPath();
            ctx.ellipse(WIDTH * 0.5, HEIGHT * 0.5, WIDTH * 0.44, HEIGHT * 0.42, 0, 0, Math.PI * 2);
            ctx.fill();

            // Slowly drifting atmospheric shadow haze bands across planetary surface
            ctx.fillStyle = 'rgba(255, 255, 255, 0.022)';
            for (let hb = 0; hb < 2; hb++) {
                const hx = ((time * (14 + hb * 7) + hb * 680) % (WIDTH + 480)) - 240;
                const hy = 180 + hb * 330 + Math.sin(time * 0.3 + hb) * 18;
                ctx.beginPath();
                ctx.ellipse(hx, hy, 220, 46, -0.18, 0, Math.PI * 2);
                ctx.fill();
            }

            // Ambient drifting planetary dust/spores
            if (this.ambientMotes && this.ambientMotes.length > 0) {
                for (const m of this.ambientMotes) {
                    const tw = 0.55 + 0.45 * Math.sin(time * 2.1 + m.phase);
                    ctx.globalAlpha = m.alpha * tw;
                    ctx.fillStyle = m.kind === 1 ? '#fde68a' : m.kind === 2 ? '#a5f3fc' : '#e2e8f0';
                    ctx.beginPath();
                    ctx.arc(m.x, m.y, m.r, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.globalAlpha = 1;
            }

            // Outer hostile frontier border ring shading
            ctx.strokeStyle = 'rgba(2, 6, 23, 0.35)';
            ctx.lineWidth = 42;
            ctx.strokeRect(21, 21, WIDTH - 42, HEIGHT - 42);
            ctx.restore();

            // 2. Distinct Resource Collection Locations
            if (this.zones && this.zones.resources) {
                for (const z of this.zones.resources) {
                    ctx.save();
                    ctx.translate(z.x, z.y);

                    ctx.fillStyle = z.fill;
                    ctx.beginPath();
                    ctx.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = z.stroke;
                    ctx.lineWidth = 2;
                    ctx.setLineDash([10, 7]);
                    ctx.beginPath();
                    ctx.ellipse(0, 0, z.rx, z.ry, 0, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);

                    ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = z.stroke;
                    ctx.fillText(z.label, 0, -z.ry + 18);
                    ctx.restore();
                }
            }

            // 3. Clearly Separated Colony Base Compound
            if (this.zones && this.zones.base) {
                const b = this.zones.base;
                ctx.save();
                ctx.translate(b.x, b.y);

                ctx.fillStyle = 'rgba(15, 23, 42, 0.62)';
                ctx.strokeStyle = 'rgba(56, 189, 248, 0.48)';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
                    const px = Math.cos(a) * b.rx;
                    const py = Math.sin(a) * b.ry;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.strokeStyle = 'rgba(56, 189, 248, 0.16)';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(-b.rx * 0.72, 0);
                ctx.lineTo(b.rx * 0.72, 0);
                ctx.moveTo(0, -b.ry * 0.72);
                ctx.lineTo(0, b.ry * 0.72);
                ctx.stroke();

                ctx.strokeStyle = 'rgba(245, 158, 11, 0.25)';
                ctx.setLineDash([12, 10]);
                ctx.beginPath();
                ctx.ellipse(0, 0, b.rx * 0.78, b.ry * 0.78, 0, 0, Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                // Subtle compound radar scan wave
                const scanProg = (time * 0.32) % 1;
                ctx.strokeStyle = `rgba(34, 211, 238, ${(1 - scanProg) * 0.22})`;
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.ellipse(0, 0, b.rx * (0.28 + scanProg * 0.62), b.ry * (0.28 + scanProg * 0.62), 0, 0, Math.PI * 2);
                ctx.stroke();

                ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = 'rgba(125, 211, 252, 0.72)';
                ctx.fillText('COLONY COMPOUND', 0, -b.ry + 22);

                const beaconAlpha = 0.45 + 0.45 * Math.sin(time * 3);
                ctx.fillStyle = `rgba(34, 211, 238, ${beaconAlpha})`;
                for (let i = 0; i < 4; i++) {
                    const a = (i / 4) * Math.PI * 2 + Math.PI / 4;
                    ctx.beginPath();
                    ctx.arc(Math.cos(a) * b.rx * 0.86, Math.sin(a) * b.ry * 0.86, 3.2, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            // 3b. Inter-Zone Transport Corridors & Secondary Outpost Compound (Level 4)
            if (this.transportPaths && this.transportPaths.length > 0) {
                ctx.save();
                for (const tp of this.transportPaths) {
                    if (!tp.points || tp.points.length < 2) continue;
                    // Corridor track bed
                    ctx.strokeStyle = 'rgba(249, 115, 22, 0.14)';
                    ctx.lineWidth = 24;
                    ctx.lineCap = 'round';
                    ctx.lineJoin = 'round';
                    ctx.beginPath();
                    tp.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                    ctx.stroke();

                    // Center guide dashed line
                    ctx.strokeStyle = 'rgba(251, 191, 36, 0.42)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([12, 10]);
                    ctx.lineDashOffset = -time * 28;
                    ctx.beginPath();
                    tp.points.forEach((pt, i) => (i === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                    ctx.stroke();
                    ctx.setLineDash([]);

                    const mid = tp.points[1];
                    ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = 'rgba(253, 224, 71, 0.65)';
                    ctx.fillText(tp.label, (tp.points[1].x + tp.points[2].x) * 0.5, mid.y - 14);
                }
                ctx.restore();
            }

            if (this.zones && this.zones.outpost) {
                const ob = this.zones.outpost;
                ctx.save();
                ctx.translate(ob.x, ob.y);
                ctx.fillStyle = 'rgba(6, 78, 59, 0.34)';
                ctx.strokeStyle = this.colony.outpost && this.colony.outpost.established
                    ? 'rgba(52, 211, 153, 0.6)'
                    : 'rgba(251, 191, 36, 0.52)';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                for (let i = 0; i < 8; i++) {
                    const a = (i / 8) * Math.PI * 2 + Math.PI / 8;
                    const px = Math.cos(a) * ob.rx;
                    const py = Math.sin(a) * ob.ry;
                    if (i === 0) ctx.moveTo(px, py);
                    else ctx.lineTo(px, py);
                }
                ctx.closePath();
                ctx.fill();
                ctx.stroke();
                ctx.font = '700 11px "Segoe UI", system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = this.colony.outpost && this.colony.outpost.established ? '#6ee7b7' : '#fde047';
                ctx.fillText(ob.label, 0, -ob.ry + 22);
                ctx.restore();
            }

            // 4. Subtle tactical build grid
            if (this.storage.getSettings().showGrid || this.buildMode) {
                ctx.strokeStyle = this.buildMode ? 'rgba(56, 189, 248, 0.15)' : 'rgba(148, 163, 184, 0.055)';
                ctx.lineWidth = 1;
                ctx.beginPath();
                for (let x = 0; x <= WIDTH; x += GRID_SIZE) {
                    ctx.moveTo(x, 0);
                    ctx.lineTo(x, HEIGHT);
                }
                for (let y = 0; y <= HEIGHT; y += GRID_SIZE) {
                    ctx.moveTo(0, y);
                    ctx.lineTo(WIDTH, y);
                }
                ctx.stroke();
            }

            // 5. Outer breach perimeter warning border
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.42)';
            ctx.lineWidth = 3;
            ctx.strokeRect(6, 6, WIDTH - 12, HEIGHT - 12);

            // 6. Decorative craters & arid planetary fissures
            ctx.fillStyle = theme.crater;
            for (const c of this.craters) {
                ctx.beginPath();
                ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            if (this.fissures && this.fissures.length > 0) {
                const isExtreme = this.hazards && this.hazards.weatherState === 'extreme_weather';
                ctx.save();
                ctx.lineCap = 'round';
                ctx.lineJoin = 'round';
                for (const line of this.fissures) {
                    if (line.length < 2) continue;
                    // Outer weathered rim
                    ctx.strokeStyle = isExtreme
                        ? `rgba(245, 158, 11, ${0.22 + Math.abs(Math.sin(time * 4)) * 0.16})`
                        : 'rgba(180, 83, 9, 0.22)';
                    ctx.lineWidth = 7;
                    ctx.beginPath();
                    line.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                    ctx.stroke();

                    // Deep dry fault crack
                    ctx.strokeStyle = 'rgba(18, 8, 4, 0.78)';
                    ctx.lineWidth = 2.6;
                    ctx.beginPath();
                    line.forEach((pt, idx) => (idx === 0 ? ctx.moveTo(pt.x, pt.y) : ctx.lineTo(pt.x, pt.y)));
                    ctx.stroke();
                }
                ctx.restore();
            }

            // 7. Top-down Rock Obstacles with drop shadow & ridge bevel
            for (const o of this.obstacles) {
                ctx.save();
                ctx.translate(o.x, o.y);

                ctx.fillStyle = 'rgba(2, 6, 23, 0.5)';
                ctx.beginPath();
                o.pts.forEach((p, idx) => {
                    if (idx === 0) ctx.moveTo(p.x + 5, p.y + 7);
                    else ctx.lineTo(p.x + 5, p.y + 7);
                });
                ctx.closePath();
                ctx.fill();

                ctx.fillStyle = theme.rockFill;
                ctx.strokeStyle = theme.rockStroke;
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                o.pts.forEach((p, idx) => {
                    if (idx === 0) ctx.moveTo(p.x, p.y);
                    else ctx.lineTo(p.x, p.y);
                });
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                ctx.fillStyle = 'rgba(255, 255, 255, 0.06)';
                ctx.beginPath();
                o.pts.forEach((p, idx) => {
                    if (idx === 0) ctx.moveTo(p.x * 0.55 - 2, p.y * 0.55 - 2);
                    else ctx.lineTo(p.x * 0.55 - 2, p.y * 0.55 - 2);
                });
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }
        }

        _renderBuildPreview(ctx) {
            const def = RC.CONFIG.BUILDINGS[this.buildMode];
            const pos = this._getSnappedBuildCoords();
            const check = this.colony.canPlace(
                this.buildMode,
                pos.x,
                pos.y,
                this.currentLevel.id,
                this.obstacles,
                this.resources.nodes,
                this.player
            );

            ctx.save();
            ctx.translate(pos.x, pos.y);
            ctx.fillStyle = check.ok ? 'rgba(34, 211, 238, 0.24)' : 'rgba(239, 68, 68, 0.28)';
            ctx.strokeStyle = check.ok ? '#22d3ee' : '#ef4444';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.arc(0, 0, def.radius, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            if (def.range || def.o2Radius || def.healRange) {
                const r = def.range || def.o2Radius || def.healRange;
                ctx.strokeStyle = check.ok ? 'rgba(56, 189, 248, 0.32)' : 'rgba(239, 68, 68, 0.3)';
                ctx.setLineDash([6, 6]);
                ctx.beginPath();
                ctx.arc(0, 0, r, 0, Math.PI * 2);
                ctx.stroke();
            }
            ctx.restore();
        }

        _renderLighting(ctx, w, h) {
            const cycleProgress = this.cycleTime / RC.CONFIG.DAY_CYCLE.DURATION;
            const { NIGHT_START, NIGHT_END, MAX_DARKNESS } = RC.CONFIG.DAY_CYCLE;

            let nightDarkness = 0;
            if (cycleProgress >= NIGHT_START && cycleProgress <= NIGHT_END) {
                const mid = (NIGHT_START + NIGHT_END) * 0.5;
                const half = (NIGHT_END - NIGHT_START) * 0.5;
                const distFromMid = Math.abs(cycleProgress - mid) / half;
                nightDarkness = MAX_DARKNESS * RC.Physics.clamp((1 - distFromMid) * 2.2, 0, 1);
            }
            const isScheduledStorm = !!(this.hazards && this.hazards.weatherSchedule);
            const stormDarkness = isScheduledStorm
                ? this.hazards.stormIntensity * (this.hazards.weatherState === 'extreme_weather' ? 0.68 : 0.52)
                : 0;
            const darkness = Math.min(0.84, Math.max(nightDarkness, stormDarkness));
            if (darkness <= 0.02) return;

            const lCtx = this.lightCtx;
            lCtx.globalCompositeOperation = 'source-over';
            lCtx.clearRect(0, 0, w, h);
            lCtx.fillStyle = stormDarkness > nightDarkness
                ? `rgba(46, 24, 12, ${darkness})`
                : `rgba(2, 6, 23, ${darkness})`;
            lCtx.fillRect(0, 0, w, h);

            lCtx.globalCompositeOperation = 'destination-out';
            const visScale = 1 - stormDarkness * 0.35;

            // Cut out light around player
            this._punchLight(lCtx, this.player.x, this.player.y, 175 * visScale);

            // Cut out light around colony buildings
            for (const b of this.colony.buildings) {
                const def = RC.CONFIG.BUILDINGS[b.type];
                const r = (def.lightRadius || 90) * (this.colony.isBrownout ? 0.72 : 1.0) * visScale;
                this._punchLight(lCtx, b.x, b.y, r);
            }

            ctx.drawImage(this.lightCanvas, 0, 0);
        }

        _punchLight(lCtx, x, y, radius) {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            if (x < -radius || y < -radius || x > WIDTH + radius || y > HEIGHT + radius) return;
            const g = lCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
            g.addColorStop(0, 'rgba(0,0,0,1)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            lCtx.fillStyle = g;
            lCtx.beginPath();
            lCtx.arc(x, y, radius, 0, Math.PI * 2);
            lCtx.fill();
        }

        _createAmbientMotes() {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            const motes = [];
            for (let i = 0; i < 42; i++) {
                motes.push({
                    x: Math.random() * WIDTH,
                    y: Math.random() * HEIGHT,
                    vx: 10 + Math.random() * 18,
                    vy: -3 + Math.random() * 6,
                    r: 1.0 + Math.random() * 1.8,
                    alpha: 0.14 + Math.random() * 0.22,
                    phase: Math.random() * Math.PI * 2,
                    kind: i % 5 === 0 ? 1 : i % 7 === 0 ? 2 : 0
                });
            }
            return motes;
        }

        _updateAmbientMotes(dt) {
            if (!this.ambientMotes) return;
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            const windBoost = (this.hazards && this.hazards.stormIntensity > 0.1)
                ? (1 + this.hazards.stormIntensity * 4.5)
                : 1.0;
            for (const m of this.ambientMotes) {
                m.x += m.vx * windBoost * dt;
                m.y += (m.vy + Math.sin(this.elapsedTime * 1.2 + m.phase) * 4) * dt;
                if (m.x > WIDTH + 12) m.x = -12;
                if (m.y < -12) m.y = HEIGHT + 12;
                if (m.y > HEIGHT + 12) m.y = -12;
            }
        }

        _createMenuScene() {
            const stars = [];
            const palette = ['#e2e8f0', '#bae6fd', '#fde68a', '#c4b5fd'];
            for (let i = 0; i < 165; i++) {
                const layer = i % 3; // 0: far, 1: mid, 2: near
                stars.push({
                    u: ((i * 7919 + 104729) % 10000) / 10000,
                    v: ((i * 6271 + 32452) % 10000) / 10000,
                    size: layer === 0 ? 1.1 : layer === 1 ? 1.7 : 2.4,
                    speed: layer === 0 ? 0.004 : layer === 1 ? 0.009 : 0.017,
                    twinklePhase: i * 0.73,
                    twinkleSpeed: 1.2 + (i % 5) * 0.45,
                    color: palette[i % palette.length],
                    layer
                });
            }

            const shuttles = [
                { u: 0.12, v: 0.24, speed: 0.018, scale: 1.0, hue: '#38bdf8' },
                { u: 0.65, v: 0.44, speed: 0.012, scale: 0.75, hue: '#f59e0b' },
                { u: 0.35, v: 0.62, speed: 0.022, scale: 0.6, hue: '#22d3ee' }
            ];

            return {
                stars,
                shuttles,
                parallaxX: 0,
                parallaxY: 0,
                targetParallaxX: 0,
                targetParallaxY: 0
            };
        }

        _renderMenuBackdrop(t) {
            const ctx = this.ctx;
            const w = this.viewMetrics.cssW || window.innerWidth;
            const h = this.viewMetrics.cssH || window.innerHeight;
            const scene = this.menuScene;

            // Smooth mouse parallax interpolation
            scene.parallaxX += (scene.targetParallaxX - scene.parallaxX) * 0.06;
            scene.parallaxY += (scene.targetParallaxY - scene.parallaxY) * 0.06;
            const px = scene.parallaxX;
            const py = scene.parallaxY;

            // 1. Deep space gradient + cosmic nebula
            const bgGrad = ctx.createLinearGradient(0, 0, w * 0.4, h);
            bgGrad.addColorStop(0, '#020617');
            bgGrad.addColorStop(0.55, '#071326');
            bgGrad.addColorStop(1, '#0b1c2e');
            ctx.fillStyle = bgGrad;
            ctx.fillRect(0, 0, w, h);

            const neb1 = ctx.createRadialGradient(w * 0.72 - px * 24, h * 0.34 - py * 24, 20, w * 0.72, h * 0.34, Math.max(w, h) * 0.52);
            neb1.addColorStop(0, 'rgba(14, 116, 144, 0.34)');
            neb1.addColorStop(0.5, 'rgba(30, 58, 138, 0.14)');
            neb1.addColorStop(1, 'rgba(2, 6, 23, 0)');
            ctx.fillStyle = neb1;
            ctx.fillRect(0, 0, w, h);

            const neb2 = ctx.createRadialGradient(w * 0.25 - px * 15, h * 0.85 - py * 15, 10, w * 0.25, h * 0.85, Math.max(w, h) * 0.42);
            neb2.addColorStop(0, 'rgba(245, 158, 11, 0.13)');
            neb2.addColorStop(1, 'rgba(2, 6, 23, 0)');
            ctx.fillStyle = neb2;
            ctx.fillRect(0, 0, w, h);

            // 2. Multi-layer parallax twinkling stars
            for (const s of scene.stars) {
                const driftX = (s.u + t * s.speed) % 1;
                const sx = driftX * w - px * (8 + s.layer * 14);
                const sy = s.v * h - py * (6 + s.layer * 10);
                const twinkle = 0.45 + 0.55 * Math.sin(t * s.twinkleSpeed + s.twinklePhase);
                ctx.globalAlpha = 0.25 + twinkle * 0.7;
                ctx.fillStyle = s.color;
                ctx.beginPath();
                ctx.arc((sx + w) % w, (sy + h) % h, s.size * 0.55, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;

            // Periodic shooting star
            const meteorCycle = t % 9;
            if (meteorCycle < 1.15) {
                const p = meteorCycle / 1.15;
                const mx = w * (0.28 + p * 0.38);
                const my = h * (0.08 + p * 0.18);
                const grad = ctx.createLinearGradient(mx, my, mx - 90, my - 42);
                grad.addColorStop(0, 'rgba(186, 230, 253, 0.95)');
                grad.addColorStop(1, 'rgba(56, 189, 248, 0)');
                ctx.strokeStyle = grad;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(mx, my);
                ctx.lineTo(mx - 90, my - 42);
                ctx.stroke();
            }

            // 3. Distant secondary amber planet
            const p2x = w * 0.48 - px * 22;
            const p2y = h * 0.20 - py * 18 + Math.sin(t * 0.35) * 4;
            const p2r = Math.min(w, h) * 0.045;
            const p2Grad = ctx.createRadialGradient(p2x - p2r * 0.35, p2y - p2r * 0.35, p2r * 0.1, p2x, p2y, p2r);
            p2Grad.addColorStop(0, '#fcd34d');
            p2Grad.addColorStop(0.55, '#d97706');
            p2Grad.addColorStop(1, '#451a03');
            ctx.fillStyle = p2Grad;
            ctx.beginPath();
            ctx.arc(p2x, p2y, p2r, 0, Math.PI * 2);
            ctx.fill();

            // 4. Hero Ringed Exoplanet (Right side showcase)
            const heroR = Math.max(85, Math.min(w, h) * 0.175);
            const heroX = w * 0.74 - px * 38;
            const heroY = h * 0.42 - py * 32 + Math.sin(t * 0.28) * 7;

            // Orbiting moon behind/front calculation
            const moonOrbit = t * 0.22;
            const moonX = heroX + Math.cos(moonOrbit) * heroR * 1.95;
            const moonY = heroY + Math.sin(moonOrbit) * heroR * 0.42;
            const moonBehind = Math.sin(moonOrbit) < 0;

            if (moonBehind) this._drawMenuMoon(ctx, moonX, moonY, heroR * 0.17);

            // Back half of planetary rings
            this._drawPlanetRingHalf(ctx, heroX, heroY, heroR, -0.30, true);

            // Atmospheric halo
            const halo = ctx.createRadialGradient(heroX, heroY, heroR * 0.85, heroX, heroY, heroR * 1.38);
            halo.addColorStop(0, 'rgba(56, 189, 248, 0.28)');
            halo.addColorStop(1, 'rgba(56, 189, 248, 0)');
            ctx.fillStyle = halo;
            ctx.beginPath();
            ctx.arc(heroX, heroY, heroR * 1.38, 0, Math.PI * 2);
            ctx.fill();

            // Planet body with drifting cloud bands clipped inside
            ctx.save();
            ctx.beginPath();
            ctx.arc(heroX, heroY, heroR, 0, Math.PI * 2);
            ctx.clip();

            const planetGrad = ctx.createRadialGradient(heroX - heroR * 0.38, heroY - heroR * 0.35, heroR * 0.12, heroX, heroY, heroR * 1.05);
            planetGrad.addColorStop(0, '#7dd3fc');
            planetGrad.addColorStop(0.45, '#0284c7');
            planetGrad.addColorStop(0.82, '#0c4a6e');
            planetGrad.addColorStop(1, '#020617');
            ctx.fillStyle = planetGrad;
            ctx.fillRect(heroX - heroR, heroY - heroR, heroR * 2, heroR * 2);

            // Slowly drifting atmospheric cloud bands
            ctx.fillStyle = 'rgba(186, 230, 253, 0.13)';
            for (let b = -3; b <= 3; b++) {
                const bandY = heroY + b * heroR * 0.24;
                const drift = ((t * (10 + (b % 2) * 5)) % (heroR * 2.4)) - heroR * 1.2;
                ctx.beginPath();
                ctx.ellipse(heroX + drift, bandY, heroR * 0.85, heroR * 0.065, -0.15, 0, Math.PI * 2);
                ctx.fill();
            }

            // Subtle colony city lights on planet's night limb
            ctx.fillStyle = 'rgba(253, 224, 71, 0.55)';
            for (let c = 0; c < 9; c++) {
                const lx = heroX + heroR * (0.28 + (c % 3) * 0.14);
                const ly = heroY + heroR * (-0.3 + c * 0.09);
                ctx.fillRect(lx, ly, 2, 2);
            }
            ctx.restore();

            // Front half of planetary rings
            this._drawPlanetRingHalf(ctx, heroX, heroY, heroR, -0.30, false);

            if (!moonBehind) this._drawMenuMoon(ctx, moonX, moonY, heroR * 0.17);

            // Orbital station blip circling planet
            const satA = -t * 0.55;
            const satX = heroX + Math.cos(satA) * heroR * 1.28;
            const satY = heroY + Math.sin(satA) * heroR * 0.55;
            ctx.fillStyle = '#e0f2fe';
            ctx.fillRect(satX - 3, satY - 1.5, 6, 3);
            if (Math.sin(t * 6) > 0.2) {
                ctx.fillStyle = '#22d3ee';
                ctx.beginPath();
                ctx.arc(satX, satY, 3, 0, Math.PI * 2);
                ctx.fill();
            }

            // 5. Drifting colony cargo shuttles
            for (const sh of scene.shuttles) {
                const sx = (((sh.u + t * sh.speed) % 1.2) - 0.1) * w - px * 28;
                const sy = sh.v * h + Math.sin(t * 0.8 + sh.u * 10) * 8 - py * 20;
                ctx.save();
                ctx.translate(sx, sy);
                ctx.scale(sh.scale, sh.scale);

                const trail = ctx.createLinearGradient(0, 0, -48, 0);
                trail.addColorStop(0, sh.hue);
                trail.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.strokeStyle = trail;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(-4, 0);
                ctx.lineTo(-48, 0);
                ctx.stroke();

                ctx.fillStyle = '#e2e8f0';
                ctx.beginPath();
                ctx.moveTo(9, 0);
                ctx.lineTo(-6, -4);
                ctx.lineTo(-4, 0);
                ctx.lineTo(-6, 4);
                ctx.closePath();
                ctx.fill();
                ctx.restore();
            }

            // 6. Foreground Exoplanet Colony Horizon Silhouette
            const baseH = h * 0.90 - py * 14;
            ctx.fillStyle = '#030816';
            ctx.beginPath();
            ctx.moveTo(0, h);
            ctx.lineTo(0, baseH);
            ctx.lineTo(w * 0.15, baseH - 18);
            ctx.lineTo(w * 0.34, baseH + 8);
            ctx.lineTo(w * 0.58, baseH - 12);
            ctx.lineTo(w * 0.78, baseH - 26);
            ctx.lineTo(w, baseH + 4);
            ctx.lineTo(w, h);
            ctx.closePath();
            ctx.fill();

            // Distant Colony Dome & Command Spire silhouettes on right horizon
            const domeX = w * 0.76 - px * 14;
            const domeY = baseH - 18;
            ctx.fillStyle = '#071324';
            ctx.beginPath();
            ctx.arc(domeX, domeY, 34, Math.PI, 0);
            ctx.fill();
            ctx.strokeStyle = 'rgba(34, 211, 238, 0.35)';
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(domeX, domeY, 34, Math.PI, 0);
            ctx.stroke();

            // Antenna spire + pulsing beacon
            ctx.strokeStyle = '#1e293b';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.moveTo(domeX + 46, domeY + 4);
            ctx.lineTo(domeX + 46, domeY - 46);
            ctx.stroke();

            const beaconAlpha = 0.4 + 0.6 * Math.abs(Math.sin(t * 2.4));
            ctx.fillStyle = `rgba(34, 211, 238, ${beaconAlpha})`;
            ctx.beginPath();
            ctx.arc(domeX + 46, domeY - 48, 3.2, 0, Math.PI * 2);
            ctx.fill();
        }

        _drawPlanetRingHalf(ctx, x, y, r, tilt, isBack) {
            ctx.save();
            ctx.translate(x, y);
            ctx.rotate(tilt);
            const start = isBack ? Math.PI : 0;
            const end = isBack ? Math.PI * 2 : Math.PI;

            ctx.strokeStyle = isBack ? 'rgba(56, 189, 248, 0.22)' : 'rgba(103, 232, 249, 0.48)';
            ctx.lineWidth = 9;
            ctx.beginPath();
            ctx.ellipse(0, 0, r * 1.78, r * 0.42, 0, start, end);
            ctx.stroke();

            ctx.strokeStyle = isBack ? 'rgba(14, 165, 233, 0.16)' : 'rgba(186, 230, 253, 0.35)';
            ctx.lineWidth = 3;
            ctx.beginPath();
            ctx.ellipse(0, 0, r * 1.52, r * 0.34, 0, start, end);
            ctx.stroke();
            ctx.restore();
        }

        _drawMenuMoon(ctx, x, y, r) {
            const g = ctx.createRadialGradient(x - r * 0.3, y - r * 0.3, r * 0.1, x, y, r);
            g.addColorStop(0, '#e2e8f0');
            g.addColorStop(0.65, '#64748b');
            g.addColorStop(1, '#1e293b');
            ctx.fillStyle = g;
            ctx.beginPath();
            ctx.arc(x, y, r, 0, Math.PI * 2);
            ctx.fill();
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        RC.game = new ResourceColonyGame();
    });
})();
