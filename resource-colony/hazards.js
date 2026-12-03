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

            this.waveNumber = 0;
            this.maxWaves = levelConfig ? levelConfig.waves : 5;
            this.waveState = 'prep'; // 'prep' | 'active' | 'all_cleared'
            this.waveTimer = levelConfig ? (levelConfig.firstWaveDelay || 28) : 28;
            this.spawnQueue = [];
            this.spawnTicker = 0;

            this.stormTimer = levelConfig && levelConfig.hasStorms ? 38 : Infinity;
            this.stormDuration = 0;
            this.stormIntensity = 0;

            this.meteorTimer = levelConfig && levelConfig.hasMeteors ? 26 : Infinity;
            this.ventTimer = levelConfig && levelConfig.hasVents ? 20 : Infinity;

            this.dustParticles = this._createDustStreakPool(70);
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
                game.score += def.score;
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
            const x = RC.Physics.clamp(baseX + (Math.random() - 0.5) * 900, 100, RC.CONFIG.WORLD.WIDTH - 100);
            const y = RC.Physics.clamp(baseY + (Math.random() - 0.5) * 650, 100, RC.CONFIG.WORLD.HEIGHT - 100);
            this.meteors.push({
                x,
                y,
                radius: 68,
                timer: 2.8,
                maxTimer: 2.8,
                damage: 55
            });
        }

        _spawnVent(game) {
            const x = RC.Physics.clamp(game.player.x + (Math.random() - 0.5) * 420, 100, RC.CONFIG.WORLD.WIDTH - 100);
            const y = RC.Physics.clamp(game.player.y + (Math.random() - 0.5) * 320, 100, RC.CONFIG.WORLD.HEIGHT - 100);
            this.vents.push({
                x,
                y,
                radius: 52,
                phase: 'warn', // 'warn' | 'erupt'
                timer: 2.0
            });
        }

        update(dt, game) {
            const { Physics, colony, player } = { Physics: RC.Physics, colony: game.colony, player: game.player };

            // 1. Wave State Machine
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

            // 2. Environmental Hazards
            // Toxic Dust Storm
            if (this.stormDuration > 0) {
                this.stormDuration -= dt;
                this.stormIntensity = Math.min(1, this.stormIntensity + dt * 0.6);
                if (this.stormDuration <= 0) {
                    this.stormTimer = 42 + Math.random() * 20;
                    game.ui.showToast('Dust storm clearing.', 'info');
                }
            } else {
                this.stormIntensity = Math.max(0, this.stormIntensity - dt * 0.5);
                if (this.stormTimer !== Infinity) {
                    this.stormTimer -= dt;
                    if (this.stormTimer <= 0) {
                        this.stormDuration = 18 + Math.random() * 8;
                        game.ui.showToast('⚠ Toxic Dust Storm! Stay near O2 Domes.', 'warning');
                    }
                }
            }

            // Meteor Shower
            if (this.meteorTimer !== Infinity) {
                this.meteorTimer -= dt;
                if (this.meteorTimer <= 0) {
                    const count = 2 + Math.floor(Math.random() * 3);
                    for (let i = 0; i < count; i++) this._spawnMeteor(game);
                    this.meteorTimer = 18 + Math.random() * 14;
                    game.ui.showToast('☄ Meteor impact signatures detected!', 'warning');
                }
            }

            for (let i = this.meteors.length - 1; i >= 0; i--) {
                const m = this.meteors[i];
                m.timer -= dt;
                if (m.timer <= 0) {
                    // Impact!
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
                    // Risk-reward bonus ore/crystal drop
                    game.resources.spawnPickup(Math.random() < 0.4 ? 'crystal' : 'ore', m.x, m.y, 10);
                    this.meteors.splice(i, 1);
                }
            }

            // Seismic Acid Vents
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

            // 3. Update Enemies AI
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

                Physics.clampToWorld(e, RC.CONFIG.WORLD.WIDTH, RC.CONFIG.WORLD.HEIGHT);
                for (const obs of game.obstacles) {
                    Physics.resolveCircleCircle(e, obs, true);
                }
                for (const b of colony.buildings) {
                    Physics.resolveCircleCircle(e, b, true);
                }
            }

            Physics.separateGroup(this.enemies, 0.95);

            // 4. Update Enemy Projectiles
            for (let i = this.enemyProjectiles.length - 1; i >= 0; i--) {
                const p = this.enemyProjectiles[i];
                p.life -= dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.life <= 0) {
                    this.enemyProjectiles.splice(i, 1);
                    continue;
                }

                if (Physics.dist(p.x, p.y, player.x, player.y) < p.radius + player.radius) {
                    player.takeDamage(p.damage, game);
                    this.enemyProjectiles.splice(i, 1);
                    continue;
                }

                let hitBld = false;
                for (const b of [...colony.buildings]) {
                    if (Physics.dist(p.x, p.y, b.x, b.y) < p.radius + b.radius) {
                        colony.damageBuilding(b, p.damage, game);
                        hitBld = true;
                        break;
                    }
                }
                if (hitBld) {
                    this.enemyProjectiles.splice(i, 1);
                }
            }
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
            if (this.stormIntensity <= 0.01) return;
            ctx.save();
            ctx.fillStyle = `rgba(180, 120, 48, ${0.26 * this.stormIntensity})`;
            ctx.fillRect(0, 0, viewW, viewH);

            ctx.strokeStyle = `rgba(253, 224, 171, ${0.42 * this.stormIntensity})`;
            ctx.lineWidth = 1.6;
            for (const p of this.dustParticles) {
                p.x += p.spd * dt * (0.6 + this.stormIntensity);
                p.y += p.spd * 0.25 * dt;
                if (p.x > viewW + 60) p.x = -60;
                if (p.y > viewH + 40) p.y = -40;
                ctx.globalAlpha = p.alpha * this.stormIntensity;
                ctx.beginPath();
                ctx.moveTo(p.x, p.y);
                ctx.lineTo(p.x - p.len, p.y - p.len * 0.25);
                ctx.stroke();
            }
            ctx.restore();
        }
    }

    RC.HazardManager = HazardManager;
})();
