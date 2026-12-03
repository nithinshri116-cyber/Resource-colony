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

            // Offscreen lighting canvas for smooth Day/Night dynamic radial lights
            this.lightCanvas = document.createElement('canvas');
            this.lightCtx = this.lightCanvas.getContext('2d');

            this.storage = new RC.StorageManager();
            this.audio = new RC.AudioManager(this.storage);
            this.resources = new RC.ResourceManager();
            this.colony = new RC.ColonyManager();
            this.player = new RC.Player(1200, 800);
            this.hazards = new RC.HazardManager();

            this.sprites = {};
            this._loadSprites();

            this.state = 'menu'; // 'menu' | 'playing' | 'paused' | 'gameover'
            this.currentLevel = null;
            this.obstacles = [];
            this.craters = [];

            this.camera = { x: 0, y: 0, shake: 0 };
            this.buildMode = null; // null or building type string
            this.score = 0;
            this.kills = 0;
            this.elapsedTime = 0;
            this.cycleTime = 0;
            this.isNight = false;

            this.input = {
                keys: {},
                mouseScreenX: 0,
                mouseScreenY: 0,
                mouseWorldX: 1200,
                mouseWorldY: 800,
                mouseDown: false,
                rightMouseDown: false
            };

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
            this.canvas.width = window.innerWidth;
            this.canvas.height = window.innerHeight;
            this.lightCanvas.width = this.canvas.width;
            this.lightCanvas.height = this.canvas.height;
        }

        _bindInputs() {
            window.addEventListener('resize', () => this._handleResize());

            window.addEventListener('keydown', (e) => {
                this.input.keys[e.code] = true;

                if (e.code === 'Escape') {
                    if (this.buildMode) {
                        this.buildMode = null;
                        return;
                    }
                    if (this.state === 'playing' || this.state === 'paused') {
                        this.togglePause();
                    }
                    return;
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

            this.canvas.addEventListener('mousemove', (e) => {
                const rect = this.canvas.getBoundingClientRect();
                this.input.mouseScreenX = e.clientX - rect.left;
                this.input.mouseScreenY = e.clientY - rect.top;
                this._updateMouseWorld();
            });

            this.canvas.addEventListener('mousedown', (e) => {
                this.audio.unlock();
                if (this.state !== 'playing') return;
                this._updateMouseWorld();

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

            window.addEventListener('mouseup', (e) => {
                if (e.button === 0) this.input.mouseDown = false;
                if (e.button === 2) this.input.rightMouseDown = false;
            });

            this.canvas.addEventListener('contextmenu', (e) => e.preventDefault());
        }

        _updateMouseWorld() {
            this.input.mouseWorldX = this.input.mouseScreenX + this.camera.x;
            this.input.mouseWorldY = this.input.mouseScreenY + this.camera.y;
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

            this.resources.reset();
            RC.LevelManager.populateResources(levelConfig, this.resources, this.obstacles, world.hubX, world.hubY);

            this.colony.reset(levelConfig.startingResources);
            this.colony.initHub(world.hubX, world.hubY);

            this.player.reset(world.hubX, world.hubY + 92);
            this.hazards.reset(levelConfig);

            this.buildMode = null;
            this.score = 0;
            this.kills = 0;
            this.elapsedTime = 0;
            this.cycleTime = 0;
            this.isNight = false;

            this.camera.x = this.player.x - this.canvas.width * 0.5;
            this.camera.y = this.player.y - this.canvas.height * 0.5;
            this.camera.shake = 0;

            this.state = 'playing';
            this.storage.incrementStats({ gamesPlayed: 1 });
            this.audio.startAmbient();
            this.ui.showGameHUD();
            this.ui.showToast(`${levelConfig.name} — Protect the Command Hub!`, 'info');
        }

        togglePause(forceState) {
            if (this.state !== 'playing' && this.state !== 'paused') return;
            const nextPaused = typeof forceState === 'boolean' ? forceState : this.state === 'playing';
            this.state = nextPaused ? 'paused' : 'playing';
            this.ui.toggleModal('screen-pause', nextPaused);
        }

        returnToMenu() {
            this.state = 'menu';
            this.buildMode = null;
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
            const dt = Math.min(0.05, (timestamp - this.lastTimestamp) / 1000);
            this.lastTimestamp = timestamp;

            if (this.state === 'playing') {
                this._update(dt);
                this._render(dt);
            } else if (this.state === 'paused' || this.state === 'gameover') {
                this._render(0);
            } else {
                this._renderMenuBackdrop(timestamp * 0.001);
            }

            requestAnimationFrame((ts) => this._loop(ts));
        }

        _update(dt) {
            this.elapsedTime += dt;
            this.cycleTime = (this.cycleTime + dt) % RC.CONFIG.DAY_CYCLE.DURATION;
            const cycleProgress = this.cycleTime / RC.CONFIG.DAY_CYCLE.DURATION;
            const wasNight = this.isNight;
            this.isNight = cycleProgress >= RC.CONFIG.DAY_CYCLE.NIGHT_START && cycleProgress <= RC.CONFIG.DAY_CYCLE.NIGHT_END;

            if (this.isNight !== wasNight) {
                this.ui.showToast(this.isNight ? '🌙 Nightfall — Solar output reduced!' : '☀ Dawn breaks — Solar arrays at full power.', 'info');
            }

            this.audio.setAmbientMood(this.isNight, this.hazards.stormIntensity > 0.3);

            this.player.update(dt, this.input, this);
            this.colony.update(dt, this.isNight, this.hazards.enemies, this.player, this);
            this.hazards.update(dt, this);
            this.resources.update(dt, this.player, this.colony, this);

            // Camera smooth follow
            const targetCamX = RC.Physics.clamp(
                this.player.x - this.canvas.width * 0.5,
                0,
                Math.max(0, RC.CONFIG.WORLD.WIDTH - this.canvas.width)
            );
            const targetCamY = RC.Physics.clamp(
                this.player.y - this.canvas.height * 0.5,
                0,
                Math.max(0, RC.CONFIG.WORLD.HEIGHT - this.canvas.height)
            );
            this.camera.x = RC.Physics.lerp(this.camera.x, targetCamX, Math.min(1, dt * 8));
            this.camera.y = RC.Physics.lerp(this.camera.y, targetCamY, Math.min(1, dt * 8));
            if (this.camera.shake > 0) this.camera.shake = Math.max(0, this.camera.shake - dt * 28);
            this._updateMouseWorld();

            this.ui.updateHUD();

            // Win / Loss checks
            if (!this.colony.hub || this.colony.hub.hp <= 0) {
                this._finishGame(false, 'The Command Hub was destroyed by hostile forces.');
                return;
            }
            if (this.player.hp <= 0) {
                this._finishGame(false, 'Your Exo-Suit life support failed.');
                return;
            }
            if (this.hazards.waveState === 'all_cleared') {
                this._finishGame(true, `All ${this.currentLevel.waves} waves repelled. Colony operational!`);
            }
        }

        _finishGame(victory, reason) {
            this.state = 'gameover';
            this.buildMode = null;

            if (victory) {
                this.audio.play('victory');
                const hubRatio = this.colony.hub ? this.colony.hub.hp / this.colony.hub.maxHp : 0;
                const stars = hubRatio >= 0.75 ? 3 : hubRatio >= 0.4 ? 2 : 1;
                const bonusScore = this.score + Math.round(hubRatio * 300);
                this.score = bonusScore;
                this.storage.recordLevelVictory(this.currentLevel.id, {
                    score: this.score,
                    time: this.elapsedTime,
                    stars
                });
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

            this.ui.showGameOver(victory, reason);
        }

        _render(dt) {
            const ctx = this.ctx;
            const w = this.canvas.width;
            const h = this.canvas.height;
            const time = this.elapsedTime;
            const theme = this.currentLevel.terrainTheme;

            // Screen shake offset
            const sx = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake * 2 : 0;
            const sy = this.camera.shake > 0 ? (Math.random() - 0.5) * this.camera.shake * 2 : 0;

            ctx.fillStyle = theme.groundA;
            ctx.fillRect(0, 0, w, h);

            ctx.save();
            ctx.translate(-this.camera.x + sx, -this.camera.y + sy);

            // 1. World terrain checkerboard/grid & craters
            this._renderTerrain(ctx, theme);

            // 2. Ground hazards (vents & meteor reticles)
            this.hazards.renderGroundHazards(ctx, time);

            // 3. Resources & Pickups & Particles
            this.resources.render(ctx, this.sprites, time);

            // 4. Colony Buildings, O2 zones, Drones, Turret Bolts
            this.colony.render(ctx, this.sprites, time, this);

            // 5. Player & Player Beams/Projectiles
            this.player.render(ctx, this.sprites, time);

            // 6. Enemies & Enemy Projectiles
            this.hazards.renderEnemies(ctx, this.sprites);

            // 7. Build placement ghost preview
            if (this.buildMode && this.state === 'playing') {
                this._renderBuildPreview(ctx);
            }

            // 8. Floating damage / resource numbers
            this.resources.renderFloatingTexts(ctx);

            ctx.restore();

            // 9. Dynamic Day/Night Lighting Overlay
            this._renderLighting(ctx, w, h);

            // 10. Toxic Dust Storm Screen Overlay
            this.hazards.renderStormOverlay(ctx, w, h, dt);
        }

        _renderTerrain(ctx, theme) {
            const { WIDTH, HEIGHT, GRID_SIZE } = RC.CONFIG.WORLD;

            // Subtle sector grid
            if (this.storage.getSettings().showGrid || this.buildMode) {
                ctx.strokeStyle = this.buildMode ? 'rgba(56, 189, 248, 0.14)' : 'rgba(148, 163, 184, 0.06)';
                ctx.lineWidth = 1;
                const startX = Math.floor(this.camera.x / GRID_SIZE) * GRID_SIZE;
                const endX = Math.min(WIDTH, this.camera.x + this.canvas.width + GRID_SIZE);
                const startY = Math.floor(this.camera.y / GRID_SIZE) * GRID_SIZE;
                const endY = Math.min(HEIGHT, this.camera.y + this.canvas.height + GRID_SIZE);

                ctx.beginPath();
                for (let x = startX; x <= endX; x += GRID_SIZE) {
                    ctx.moveTo(x, startY);
                    ctx.lineTo(x, endY);
                }
                for (let y = startY; y <= endY; y += GRID_SIZE) {
                    ctx.moveTo(startX, y);
                    ctx.lineTo(endX, y);
                }
                ctx.stroke();
            }

            // World border
            ctx.strokeStyle = 'rgba(244, 63, 94, 0.5)';
            ctx.lineWidth = 4;
            ctx.strokeRect(4, 4, WIDTH - 8, HEIGHT - 8);

            // Decorative craters
            ctx.fillStyle = theme.crater;
            for (const c of this.craters) {
                ctx.beginPath();
                ctx.arc(c.x, c.y, c.radius, 0, Math.PI * 2);
                ctx.fill();
            }

            // Rock formations
            for (const o of this.obstacles) {
                ctx.save();
                ctx.translate(o.x, o.y);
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

            let darkness = 0;
            if (cycleProgress >= NIGHT_START && cycleProgress <= NIGHT_END) {
                const mid = (NIGHT_START + NIGHT_END) * 0.5;
                const half = (NIGHT_END - NIGHT_START) * 0.5;
                const distFromMid = Math.abs(cycleProgress - mid) / half;
                darkness = MAX_DARKNESS * RC.Physics.clamp((1 - distFromMid) * 2.2, 0, 1);
            }
            if (darkness <= 0.02) return;

            const lCtx = this.lightCtx;
            lCtx.globalCompositeOperation = 'source-over';
            lCtx.clearRect(0, 0, w, h);
            lCtx.fillStyle = `rgba(2, 6, 23, ${darkness})`;
            lCtx.fillRect(0, 0, w, h);

            lCtx.globalCompositeOperation = 'destination-out';

            // Cut out light around player
            this._punchLight(lCtx, this.player.x - this.camera.x, this.player.y - this.camera.y, 210);

            // Cut out light around colony buildings
            for (const b of this.colony.buildings) {
                const def = RC.CONFIG.BUILDINGS[b.type];
                const r = (def.lightRadius || 90) * (this.colony.isBrownout ? 0.72 : 1.0);
                this._punchLight(lCtx, b.x - this.camera.x, b.y - this.camera.y, r);
            }

            ctx.drawImage(this.lightCanvas, 0, 0);
        }

        _punchLight(lCtx, x, y, radius) {
            if (x < -radius || y < -radius || x > this.canvas.width + radius || y > this.canvas.height + radius) return;
            const g = lCtx.createRadialGradient(x, y, radius * 0.15, x, y, radius);
            g.addColorStop(0, 'rgba(0,0,0,1)');
            g.addColorStop(1, 'rgba(0,0,0,0)');
            lCtx.fillStyle = g;
            lCtx.beginPath();
            lCtx.arc(x, y, radius, 0, Math.PI * 2);
            lCtx.fill();
        }

        _renderMenuBackdrop(t) {
            const ctx = this.ctx;
            const w = this.canvas.width;
            const h = this.canvas.height;
            ctx.fillStyle = '#020617';
            ctx.fillRect(0, 0, w, h);

            // Subtle drifting stars on menu canvas
            ctx.fillStyle = 'rgba(148, 163, 184, 0.45)';
            for (let i = 0; i < 65; i++) {
                const x = ((i * 197 + t * (6 + (i % 4) * 3)) % (w + 20)) - 10;
                const y = (i * 113) % h;
                ctx.fillRect(x, y, (i % 3) + 1, (i % 3) + 1);
            }
        }
    }

    window.addEventListener('DOMContentLoaded', () => {
        RC.game = new ResourceColonyGame();
    });
})();
