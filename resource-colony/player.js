/**
 * player.js
 * Colony Pioneer / Exo-Rover player entity: movement, jetpack dash, mining/repair beams,
 * pulse blaster, oxygen survival, and suit upgrades.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class Player {
        constructor(x, y) {
            this.reset(x, y);
        }

        reset(x, y) {
            const cfg = RC.CONFIG.PLAYER;
            this.x = x;
            this.y = y;
            this.vx = 0;
            this.vy = 0;
            this.radius = cfg.RADIUS;
            this.angle = 0;

            this.suitLevel = 1;
            this.hp = cfg.MAX_HP;
            this.maxHp = cfg.MAX_HP;
            this.o2 = cfg.MAX_O2;
            this.maxO2 = cfg.MAX_O2;
            this.inOxygenZone = true;

            this.dashTimer = 0;
            this.dashCooldown = 0;
            this.dashDirX = 0;
            this.dashDirY = 0;

            this.weaponCooldown = 0;
            this.invulnTimer = 0;
            this.hitFlash = 0;

            this.projectiles = [];
            this.activeBeam = null; // { type: 'mine'|'repair', x2, y2, color }
            this.mineTickTimer = 0;
        }

        getSuitUpgradeCost() {
            if (this.suitLevel >= 4) return null;
            const table = {
                1: { ore: 45, crystal: 15, biomass: 10 },
                2: { ore: 80, crystal: 35, biomass: 25 },
                3: { ore: 130, crystal: 60, biomass: 40 }
            };
            return table[this.suitLevel];
        }

        upgradeSuit(colony, game) {
            const cost = this.getSuitUpgradeCost();
            if (!cost || !colony.spend(cost)) {
                game.audio.play('error');
                return false;
            }
            this.suitLevel += 1;
            this.maxHp += 30;
            this.hp = this.maxHp;
            this.maxO2 += 20;
            this.o2 = this.maxO2;
            game.resources.spawnBurst(this.x, this.y, '#38bdf8', 18, 160);
            game.resources.addFloatingText(this.x, this.y - 30, `Exo-Suit Lv.${this.suitLevel}!`, '#38bdf8');
            game.audio.play('upgrade');
            return true;
        }

        triggerDash(moveX, moveY, game) {
            if (this.dashCooldown > 0 || this.dashTimer > 0) return false;
            const cfg = RC.CONFIG.PLAYER;
            let dx = moveX;
            let dy = moveY;
            if (dx === 0 && dy === 0) {
                dx = Math.cos(this.angle);
                dy = Math.sin(this.angle);
            } else {
                const len = Math.hypot(dx, dy);
                dx /= len;
                dy /= len;
            }
            this.dashDirX = dx;
            this.dashDirY = dy;
            this.dashTimer = cfg.DASH_DURATION;
            this.dashCooldown = cfg.DASH_COOLDOWN;
            this.invulnTimer = Math.max(this.invulnTimer, cfg.DASH_DURATION + 0.08);
            game.audio.play('dash');
            game.resources.spawnBurst(this.x, this.y, '#38bdf8', 10, 130);
            return true;
        }

        takeDamage(amount, game) {
            if (this.invulnTimer > 0) return;
            this.hp = Math.max(0, this.hp - amount);
            this.hitFlash = 0.18;
            this.invulnTimer = 0.25;
            game.audio.play('hit');
            game.addScreenShake(4);
            game.resources.spawnBurst(this.x, this.y, '#f43f5e', 6, 110);
        }

        update(dt, input, game) {
            const cfg = RC.CONFIG.PLAYER;
            const { Physics, CONFIG } = RC;
            const suitMult = 1 + (this.suitLevel - 1) * 0.16;

            if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
            if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
            if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
            if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);

            // 1. Movement (keyboard + optional mobile touch joystick)
            let mx = input.touchMoveX || 0;
            let my = input.touchMoveY || 0;
            if (input.keys['KeyW'] || input.keys['ArrowUp']) my -= 1;
            if (input.keys['KeyS'] || input.keys['ArrowDown']) my += 1;
            if (input.keys['KeyA'] || input.keys['ArrowLeft']) mx -= 1;
            if (input.keys['KeyD'] || input.keys['ArrowRight']) mx += 1;

            if (this.dashTimer > 0) {
                this.dashTimer -= dt;
                this.vx = this.dashDirX * cfg.DASH_SPEED;
                this.vy = this.dashDirY * cfg.DASH_SPEED;
                if (Math.random() < 0.7) {
                    game.resources.spawnBurst(this.x, this.y, '#67e8f9', 1, 40, 4);
                }
            } else if (mx !== 0 || my !== 0) {
                const len = Math.hypot(mx, my);
                const spd = cfg.SPEED * (1 + (this.suitLevel - 1) * 0.08);
                this.vx = (mx / len) * spd;
                this.vy = (my / len) * spd;
            } else {
                this.vx *= Math.pow(0.001, dt);
                this.vy *= Math.pow(0.001, dt);
            }

            this.x += this.vx * dt;
            this.y += this.vy * dt;

            // Aim towards mouse world coords
            this.angle = Physics.angle(this.x, this.y, input.mouseWorldX, input.mouseWorldY);

            // Resolve collisions against world bounds, obstacles, buildings, and resource nodes
            Physics.clampToWorld(this, CONFIG.WORLD.WIDTH, CONFIG.WORLD.HEIGHT);
            for (const obs of game.obstacles) {
                Physics.resolveCircleCircle(this, obs, true);
            }
            for (const b of game.colony.buildings) {
                Physics.resolveCircleCircle(this, b, true);
            }
            for (const node of game.resources.nodes) {
                Physics.resolveCircleCircle(this, node, true);
            }

            // 2. Oxygen & Life Support
            this.inOxygenZone = game.colony.isPointInOxygen(this.x, this.y);
            if (this.inOxygenZone) {
                this.o2 = Math.min(this.maxO2, this.o2 + cfg.O2_REFILL_RATE * dt);
            } else {
                let drain = cfg.O2_DRAIN_OUTSIDE;
                if (game.isNight) drain *= cfg.O2_DRAIN_NIGHT_MULT;
                if (game.hazards.stormIntensity > 0.2) drain *= cfg.O2_DRAIN_STORM_MULT;
                this.o2 = Math.max(0, this.o2 - drain * dt);
                if (this.o2 <= 0) {
                    this.hp = Math.max(0, this.hp - cfg.SUIT_HP_DRAIN_NO_O2 * dt);
                    if (Math.random() < 0.06) {
                        game.audio.play('alarm');
                        game.resources.addFloatingText(this.x, this.y - 26, 'LOW O2!', '#ef4444');
                    }
                }
            }

            // 3. Contextual Actions (Mining, Repairing, Shooting)
            this.activeBeam = null;

            const wantsMine = input.keys['KeyE'] || input.touchMine;
            const wantsRepair = input.keys['KeyR'] || input.touchRepair;
            const primaryFire = input.mouseDown && !game.buildMode;
            const altFire = (input.rightMouseDown || input.touchFire) && !game.buildMode;

            // Check hovered node or nearest node in range
            const hoverNode = this._findNodeNear(input.mouseWorldX, input.mouseWorldY, 44, game.resources.nodes);
            const nearestNode = this._findNodeNear(this.x, this.y, cfg.MINE_RANGE, game.resources.nodes);
            const mineTarget = (hoverNode && Physics.dist(this.x, this.y, hoverNode.x, hoverNode.y) <= cfg.MINE_RANGE + hoverNode.radius)
                ? hoverNode
                : (wantsMine ? nearestNode : null);

            const hoverDamagedBld = this._findDamagedBuildingNear(input.mouseWorldX, input.mouseWorldY, 44, game.colony.buildings);
            const nearestDamagedBld = this._findDamagedBuildingNear(this.x, this.y, cfg.REPAIR_RANGE, game.colony.buildings);
            const repairTarget = (hoverDamagedBld && Physics.dist(this.x, this.y, hoverDamagedBld.x, hoverDamagedBld.y) <= cfg.REPAIR_RANGE + hoverDamagedBld.radius)
                ? hoverDamagedBld
                : (wantsRepair ? nearestDamagedBld : null);

            const enemyUnderCursor = game.hazards.enemies.find(
                (e) => Physics.dist(input.mouseWorldX, input.mouseWorldY, e.x, e.y) <= e.radius + 26
            );

            if (wantsRepair || (primaryFire && repairTarget && !enemyUnderCursor)) {
                if (repairTarget) {
                    const heal = cfg.REPAIR_RATE * suitMult * dt;
                    repairTarget.hp = Math.min(repairTarget.maxHp, repairTarget.hp + heal);
                    this.activeBeam = { type: 'repair', x2: repairTarget.x, y2: repairTarget.y, color: '#34d399' };
                }
            } else if (wantsMine || (primaryFire && mineTarget && !enemyUnderCursor)) {
                if (mineTarget) {
                    const nodeCfg = CONFIG.RESOURCES[mineTarget.type];
                    this.activeBeam = { type: 'mine', x2: mineTarget.x, y2: mineTarget.y, color: nodeCfg.color };
                    this.mineTickTimer += dt;
                    if (this.mineTickTimer >= 0.22) {
                        this.mineTickTimer = 0;
                        const amt = cfg.MINE_RATE * suitMult * 0.22;
                        game.resources.harvestNode(mineTarget, amt, 'colony', game, false);
                        game.audio.play('mine');
                    }
                }
            } else if ((primaryFire || altFire) && this.weaponCooldown <= 0) {
                this._fireBlaster(suitMult, game);
            }

            if (altFire && this.activeBeam && this.weaponCooldown <= 0) {
                this._fireBlaster(suitMult, game);
            }

            // 4. Update Player Projectiles
            for (let i = this.projectiles.length - 1; i >= 0; i--) {
                const p = this.projectiles[i];
                p.life -= dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.life <= 0) {
                    this.projectiles.splice(i, 1);
                    continue;
                }

                let hit = false;
                for (const obs of game.obstacles) {
                    if (Physics.dist(p.x, p.y, obs.x, obs.y) < obs.radius + p.radius) {
                        game.resources.spawnBurst(p.x, p.y, '#38bdf8', 4, 70);
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    this.projectiles.splice(i, 1);
                    continue;
                }

                for (const enemy of game.hazards.enemies) {
                    if (Physics.dist(p.x, p.y, enemy.x, enemy.y) < enemy.radius + p.radius) {
                        game.hazards.damageEnemy(enemy, p.damage, game, 1.1, p.vx, p.vy);
                        game.resources.spawnBurst(p.x, p.y, '#67e8f9', 5, 95);
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    this.projectiles.splice(i, 1);
                }
            }
        }

        _fireBlaster(suitMult, game) {
            const cfg = RC.CONFIG.PLAYER;
            this.weaponCooldown = cfg.WEAPON_COOLDOWN;
            const speed = cfg.PROJECTILE_SPEED;
            this.projectiles.push({
                x: this.x + Math.cos(this.angle) * (this.radius + 6),
                y: this.y + Math.sin(this.angle) * (this.radius + 6),
                vx: Math.cos(this.angle) * speed,
                vy: Math.sin(this.angle) * speed,
                damage: Math.round(cfg.WEAPON_DAMAGE * suitMult),
                radius: 5,
                life: 0.72
            });
            game.audio.play('laser');
        }

        _findNodeNear(x, y, maxDist, nodes) {
            let best = null;
            let bestD = Infinity;
            for (const n of nodes) {
                const d = RC.Physics.dist(x, y, n.x, n.y) - n.radius;
                if (d <= maxDist && d < bestD) {
                    bestD = d;
                    best = n;
                }
            }
            return best;
        }

        _findDamagedBuildingNear(x, y, maxDist, buildings) {
            let best = null;
            let bestD = Infinity;
            for (const b of buildings) {
                if (b.hp >= b.maxHp) continue;
                const d = RC.Physics.dist(x, y, b.x, b.y) - b.radius;
                if (d <= maxDist && d < bestD) {
                    bestD = d;
                    best = b;
                }
            }
            return best;
        }

        render(ctx, sprites, time) {
            // Active mining/repair beam
            if (this.activeBeam) {
                ctx.save();
                ctx.strokeStyle = this.activeBeam.color;
                ctx.lineWidth = 4 + Math.sin(time * 28) * 1.4;
                ctx.globalAlpha = 0.85;
                ctx.beginPath();
                ctx.moveTo(this.x + Math.cos(this.angle) * 14, this.y + Math.sin(this.angle) * 14);
                ctx.lineTo(this.activeBeam.x2, this.activeBeam.y2);
                ctx.stroke();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(this.x + Math.cos(this.angle) * 14, this.y + Math.sin(this.angle) * 14);
                ctx.lineTo(this.activeBeam.x2, this.activeBeam.y2);
                ctx.stroke();
                ctx.restore();
            }

            // Player projectiles
            ctx.save();
            for (const p of this.projectiles) {
                ctx.fillStyle = '#67e8f9';
                ctx.shadowColor = '#22d3ee';
                ctx.shadowBlur = 8;
                ctx.beginPath();
                ctx.arc(p.x, p.y, p.radius, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();

            // Player Rover / Pioneer body
            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.rotate(this.angle + Math.PI * 0.5);

            if (sprites.player && sprites.player.complete) {
                ctx.drawImage(sprites.player, -22, -22, 44, 44);
            } else {
                ctx.fillStyle = '#0f172a';
                ctx.strokeStyle = '#38bdf8';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }

            if (this.hitFlash > 0) {
                ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
                ctx.beginPath();
                ctx.arc(0, 0, this.radius + 2, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();

            // Low O2 warning halo
            if (!this.inOxygenZone && this.o2 < 35) {
                ctx.save();
                ctx.strokeStyle = `rgba(239, 68, 68, ${0.4 + Math.sin(time * 10) * 0.3})`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius + 9, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }
    }

    RC.Player = Player;
})();
