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
            this.angle = -Math.PI * 0.5;
            this.bodyAngle = -Math.PI * 0.5;
            this.treadPhase = 0;
            this.tireTracks = [];
            this.trackTimer = 0;
            this.dashGhosts = [];
            this.dashGhostTimer = 0;
            this.exhaustTimer = 0;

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

            this.cargo = { ore: 0, crystal: 0, biomass: 0 };
            this.cargoCapacity = 45;

            this.intent = {
                moveX: 0,
                moveY: 0,
                aimX: x,
                aimY: y - 40,
                wantsMine: false,
                wantsRepair: false,
                primaryFire: false,
                altFire: false
            };
        }

        getCargoTotal() {
            return this.cargo.ore + this.cargo.crystal + this.cargo.biomass;
        }

        addCargo(type, amount) {
            if (!this.cargo.hasOwnProperty(type) || amount <= 0) return 0;
            const space = Math.max(0, this.cargoCapacity - this.getCargoTotal());
            const added = Math.min(space, amount);
            if (added > 0) {
                this.cargo[type] = Math.round((this.cargo[type] + added) * 10) / 10;
            }
            return added;
        }

        clearCargo() {
            this.cargo = { ore: 0, crystal: 0, biomass: 0 };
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
            this.cargoCapacity += 20;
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

        takeDamage(amount, game, invulnDuration = 0.28) {
            if (this.invulnTimer > 0) return;
            this.hp = Math.max(0, this.hp - amount);
            this.hitFlash = 0.20;
            this.invulnTimer = invulnDuration;
            game.audio.play('hit');
            game.addScreenShake(4.5);
            game.resources.spawnBurst(this.x, this.y, '#f43f5e', 7, 120);
        }

        handleInput(dt, input, game) {
            let mx = input.touchMoveX || 0;
            let my = input.touchMoveY || 0;
            if (input.keys['KeyW'] || input.keys['ArrowUp']) my -= 1;
            if (input.keys['KeyS'] || input.keys['ArrowDown']) my += 1;
            if (input.keys['KeyA'] || input.keys['ArrowLeft']) mx -= 1;
            if (input.keys['KeyD'] || input.keys['ArrowRight']) mx += 1;

            this.intent.moveX = mx;
            this.intent.moveY = my;
            this.intent.aimX = input.mouseWorldX;
            this.intent.aimY = input.mouseWorldY;
            this.intent.wantsMine = Boolean(input.keys['KeyE'] || input.touchMine);
            this.intent.wantsRepair = Boolean(input.keys['KeyR'] || input.touchRepair);
            this.intent.primaryFire = Boolean(input.mouseDown && !game.buildMode);
            this.intent.altFire = Boolean((input.rightMouseDown || input.touchFire) && !game.buildMode);
        }

        updateTimers(dt) {
            if (this.dashCooldown > 0) this.dashCooldown = Math.max(0, this.dashCooldown - dt);
            if (this.weaponCooldown > 0) this.weaponCooldown = Math.max(0, this.weaponCooldown - dt);
            if (this.invulnTimer > 0) this.invulnTimer = Math.max(0, this.invulnTimer - dt);
            if (this.hitFlash > 0) this.hitFlash = Math.max(0, this.hitFlash - dt);
            if (this.mineTickTimer > 0) this.mineTickTimer = Math.max(0, this.mineTickTimer - dt);

            for (let i = this.tireTracks.length - 1; i >= 0; i--) {
                this.tireTracks[i].life -= dt;
                if (this.tireTracks[i].life <= 0) this.tireTracks.splice(i, 1);
            }
            for (let i = this.dashGhosts.length - 1; i >= 0; i--) {
                this.dashGhosts[i].life -= dt;
                if (this.dashGhosts[i].life <= 0) this.dashGhosts.splice(i, 1);
            }
            if (this.exhaustTimer > 0) this.exhaustTimer = Math.max(0, this.exhaustTimer - dt);
        }

        updateMotion(dt, game) {
            const cfg = RC.CONFIG.PLAYER;
            const { Physics } = RC;
            const { moveX: mx, moveY: my, aimX, aimY } = this.intent;

            const prevX = this.x;
            const prevY = this.y;

            if (this.dashTimer > 0) {
                this.dashTimer = Math.max(0, this.dashTimer - dt);
                this.vx = this.dashDirX * cfg.DASH_SPEED;
                this.vy = this.dashDirY * cfg.DASH_SPEED;
                this.dashGhostTimer -= dt;
                if (this.dashGhostTimer <= 0) {
                    this.dashGhostTimer = 0.032;
                    this.dashGhosts.push({ x: this.x, y: this.y, angle: this.bodyAngle, life: 0.22, maxLife: 0.22 });
                    if (this.dashGhosts.length > 6) this.dashGhosts.shift();
                }
                if (Math.random() < 0.75) {
                    game.resources.spawnBurst(this.x, this.y, '#67e8f9', 1, 45, 3.8);
                }
            } else if (mx !== 0 || my !== 0) {
                const len = Math.hypot(mx, my);
                const nx = mx / len;
                const ny = my / len;
                const spd = cfg.SPEED * (1 + (this.suitLevel - 1) * 0.08);
                const accelBlend = 1 - Math.exp(-16 * dt);
                this.vx = Physics.lerp(this.vx, nx * spd, accelBlend);
                this.vy = Physics.lerp(this.vy, ny * spd, accelBlend);

                const targetBodyAngle = Math.atan2(ny, nx);
                const diff = Math.atan2(Math.sin(targetBodyAngle - this.bodyAngle), Math.cos(targetBodyAngle - this.bodyAngle));
                this.bodyAngle += diff * Math.min(1, dt * 14);

                if (this.exhaustTimer <= 0) {
                    this.exhaustTimer = 0.11;
                    const rx = this.x - Math.cos(this.bodyAngle) * 16;
                    const ry = this.y - Math.sin(this.bodyAngle) * 16;
                    game.resources.spawnBurst(rx, ry, 'rgba(148, 163, 184, 0.75)', 1, 22, 2.4);
                }
            } else {
                const decelFactor = Math.exp(-14 * dt);
                this.vx *= decelFactor;
                this.vy *= decelFactor;
                if (Math.hypot(this.vx, this.vy) < 4) {
                    this.vx = 0;
                    this.vy = 0;
                }
            }

            this.x += this.vx * dt;
            this.y += this.vy * dt;

            // Smooth turret/tool aim towards cursor world coords
            const aimAngle = Physics.angle(this.x, this.y, aimX, aimY);
            const aimDiff = Math.atan2(Math.sin(aimAngle - this.angle), Math.cos(aimAngle - this.angle));
            this.angle += aimDiff * Math.min(1, dt * 24);

            // Advance sprite tread animation & tire wake tracks
            const movedDist = Math.hypot(this.x - prevX, this.y - prevY);
            if (movedDist > 0.2) {
                this.treadPhase += movedDist * 0.22;
                this.trackTimer += movedDist;
                if (this.trackTimer >= 14) {
                    this.trackTimer = 0;
                    const perpX = -Math.sin(this.bodyAngle) * 10;
                    const perpY = Math.cos(this.bodyAngle) * 10;
                    this.tireTracks.push(
                        { x: this.x + perpX, y: this.y + perpY, life: 0.75, maxLife: 0.75 },
                        { x: this.x - perpX, y: this.y - perpY, life: 0.75, maxLife: 0.75 }
                    );
                    if (this.tireTracks.length > 36) this.tireTracks.splice(0, this.tireTracks.length - 36);
                }
            }

            // Advance player projectiles (collisions resolved separately in Physics.resolveAllCollisions)
            for (let i = this.projectiles.length - 1; i >= 0; i--) {
                const p = this.projectiles[i];
                p.life -= dt;
                p.x += p.vx * dt;
                p.y += p.vy * dt;
                if (p.life <= 0) {
                    this.projectiles.splice(i, 1);
                }
            }
        }

        interactWithResources(dt, game) {
            const cfg = RC.CONFIG.PLAYER;
            const { Physics, CONFIG } = RC;
            const suitMult = 1 + (this.suitLevel - 1) * 0.16;
            const { wantsMine, primaryFire, wantsRepair, aimX, aimY } = this.intent;

            // Collect nearby resource pickups
            for (let i = game.resources.pickups.length - 1; i >= 0; i--) {
                const p = game.resources.pickups[i];
                const d = Physics.dist(p.x, p.y, this.x, this.y);
                if (d < this.radius + p.radius + 6) {
                    const stored = this.addCargo(p.type, p.amount);
                    if (stored > 0) {
                        game.storage.incrementStats({ totalResourcesMined: stored });
                        if (game.addScorePoints) game.addScorePoints('collecting', stored * 1.5);
                        const rCfg = CONFIG.RESOURCES[p.type];
                        game.resources.addFloatingText(p.x, p.y - 10, `+${Math.round(stored)} Cargo`, rCfg.color);
                        game.audio.play('pickup');
                        game.resources.pickups.splice(i, 1);
                    }
                }
            }

            this.activeBeam = null;
            this._isMiningThisFrame = false;

            const enemyUnderCursor = game.hazards.enemies.find(
                (e) => Physics.dist(aimX, aimY, e.x, e.y) <= e.radius + 26
            );
            const hoverDamagedBld = this._findDamagedBuildingNear(aimX, aimY, 44, game.colony.buildings);
            const nearestDamagedBld = this._findDamagedBuildingNear(this.x, this.y, cfg.REPAIR_RANGE, game.colony.buildings);
            const wantsRepairNow = wantsRepair || (primaryFire && ((hoverDamagedBld && Physics.dist(this.x, this.y, hoverDamagedBld.x, hoverDamagedBld.y) <= cfg.REPAIR_RANGE + hoverDamagedBld.radius) || false) && !enemyUnderCursor);
            if (wantsRepairNow && (hoverDamagedBld || nearestDamagedBld)) return;

            const hoverNode = this._findNodeNear(aimX, aimY, 56, game.resources.nodes);
            const nearestNode = this._findNodeNear(this.x, this.y, cfg.MINE_RANGE, game.resources.nodes);
            const mineTarget = (hoverNode && Physics.dist(this.x, this.y, hoverNode.x, hoverNode.y) <= cfg.MINE_RANGE + hoverNode.radius)
                ? hoverNode
                : (wantsMine ? nearestNode : null);

            if ((wantsMine || (primaryFire && mineTarget && !enemyUnderCursor)) && mineTarget) {
                const interrupted = game.hazards && game.hazards.isZoneInterruptedAt(mineTarget.x, mineTarget.y);
                if (interrupted) {
                    this.activeBeam = { type: 'mine', x2: mineTarget.x, y2: mineTarget.y, color: '#fb7185' };
                    if (this.mineTickTimer <= 0) {
                        this.mineTickTimer = 0.85;
                        game.resources.addFloatingText(mineTarget.x, mineTarget.y - 24, 'Zone Interrupted — Switch Target!', '#fda4af');
                        game.audio.play('error');
                    }
                    return;
                }
                const nodeCfg = CONFIG.RESOURCES[mineTarget.type];
                this.activeBeam = { type: 'mine', x2: mineTarget.x, y2: mineTarget.y, color: nodeCfg.color };
                this._isMiningThisFrame = true;
                if (this.mineTickTimer <= 0) {
                    this.mineTickTimer = 0.22;
                    const amt = cfg.MINE_RATE * suitMult * 0.22;
                    game.resources.harvestNode(mineTarget, amt, 'player', game, false);
                    game.audio.play('mine');
                }
            }
        }

        interactWithColony(dt, game) {
            const cfg = RC.CONFIG.PLAYER;
            const { Physics } = RC;
            const suitMult = 1 + (this.suitLevel - 1) * 0.16;
            const { wantsRepair, primaryFire, altFire, aimX, aimY } = this.intent;

            // 1. Oxygen Safe-Zone Interaction
            this.inOxygenZone = game.colony.isPointInOxygen(this.x, this.y);
            if (this.inOxygenZone) {
                this.o2 = Math.min(this.maxO2, this.o2 + cfg.O2_REFILL_RATE * dt);
            } else {
                let drain = cfg.O2_DRAIN_OUTSIDE * ((game.currentLevel && game.currentLevel.o2DrainScale) ?? 1.0);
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

            // 2. Colony Base & Secondary Outpost Deposit Point Interaction
            if (game.colony.hub && this.getCargoTotal() > 0) {
                const dHub = Physics.dist(this.x, this.y, game.colony.hub.x, game.colony.hub.y);
                if (dHub <= game.colony.depositRadius) {
                    game.colony.depositFromPlayer(this, game, 'hub');
                }
            }
            if (game.colony.outpost) {
                const dOut = Physics.dist(this.x, this.y, game.colony.outpost.x, game.colony.outpost.y);
                if (dOut <= game.colony.depositRadius) {
                    if (!game.colony.outpost.established) {
                        game.colony.establishOutpost(game);
                    } else if (this.getCargoTotal() > 0) {
                        game.colony.depositFromPlayer(this, game, 'outpost');
                    }
                }
            }

            // 3. Colony Structure Repair & Pulse Blaster Actions
            const hoverDamagedBld = this._findDamagedBuildingNear(aimX, aimY, 44, game.colony.buildings);
            const nearestDamagedBld = this._findDamagedBuildingNear(this.x, this.y, cfg.REPAIR_RANGE, game.colony.buildings);
            const repairTarget = (hoverDamagedBld && Physics.dist(this.x, this.y, hoverDamagedBld.x, hoverDamagedBld.y) <= cfg.REPAIR_RANGE + hoverDamagedBld.radius)
                ? hoverDamagedBld
                : (wantsRepair ? nearestDamagedBld : null);

            const enemyUnderCursor = game.hazards.enemies.find(
                (e) => Physics.dist(aimX, aimY, e.x, e.y) <= e.radius + 26
            );

            if (!this._isMiningThisFrame && (wantsRepair || (primaryFire && repairTarget && !enemyUnderCursor)) && repairTarget) {
                const heal = cfg.REPAIR_RATE * suitMult * dt;
                repairTarget.hp = Math.min(repairTarget.maxHp, repairTarget.hp + heal);
                this.activeBeam = { type: 'repair', x2: repairTarget.x, y2: repairTarget.y, color: '#34d399' };
            } else if (!this._isMiningThisFrame && (primaryFire || altFire) && this.weaponCooldown <= 0) {
                this._fireBlaster(suitMult, game);
            }

            if (altFire && this.activeBeam && this.weaponCooldown <= 0) {
                this._fireBlaster(suitMult, game);
            }
        }

        update(dt, input, game) {
            this.handleInput(dt, input, game);
            this.updateTimers(dt);
            this.updateMotion(dt, game);
            RC.Physics.resolveAllCollisions(game);
            this.interactWithResources(dt, game);
            this.interactWithColony(dt, game);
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

        render(ctx, sprites, time, isDark = false) {
            // 0. Fading Rover Tire Tracks & Dash Afterimages
            if (this.tireTracks.length > 0) {
                ctx.save();
                for (const tr of this.tireTracks) {
                    ctx.globalAlpha = Math.max(0, (tr.life / tr.maxLife) * 0.35);
                    ctx.fillStyle = '#38bdf8';
                    ctx.beginPath();
                    ctx.arc(tr.x, tr.y, 2.2, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            if (this.dashGhosts.length > 0) {
                ctx.save();
                for (const gh of this.dashGhosts) {
                    const a = Math.max(0, (gh.life / gh.maxLife) * 0.38);
                    ctx.save();
                    ctx.translate(gh.x, gh.y);
                    ctx.rotate(gh.angle + Math.PI * 0.5);
                    ctx.globalAlpha = a;
                    ctx.fillStyle = '#22d3ee';
                    ctx.beginPath();
                    ctx.arc(0, 0, this.radius * 0.88, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.restore();
                }
                ctx.restore();
            }

            // Active mining/repair beam + traveling energy pulse & target lock ring
            if (this.activeBeam) {
                const bx1 = this.x + Math.cos(this.angle) * 14;
                const by1 = this.y + Math.sin(this.angle) * 14;
                const bx2 = this.activeBeam.x2;
                const by2 = this.activeBeam.y2;

                ctx.save();
                ctx.strokeStyle = this.activeBeam.color;
                ctx.lineWidth = 4.5 + Math.sin(time * 28) * 1.4;
                ctx.globalAlpha = 0.85;
                ctx.beginPath();
                ctx.moveTo(bx1, by1);
                ctx.lineTo(bx2, by2);
                ctx.stroke();

                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(bx1, by1);
                ctx.lineTo(bx2, by2);
                ctx.stroke();

                // Siphon direction dot traveling along beam
                const siphonDir = this.activeBeam.type === 'mine' ? -1 : 1;
                let bt = (time * 3.4) % 1;
                if (siphonDir < 0) bt = 1 - bt;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(bx1 + (bx2 - bx1) * bt, by1 + (by2 - by1) * bt, 3.2, 0, Math.PI * 2);
                ctx.fill();

                // Target interaction pulse ring
                ctx.strokeStyle = this.activeBeam.color;
                ctx.lineWidth = 1.8;
                ctx.globalAlpha = 0.55 + Math.sin(time * 16) * 0.25;
                ctx.beginPath();
                ctx.arc(bx2, by2, 18 + Math.sin(time * 12) * 3, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }

            // Player projectiles (fast dual-layer glow, no heavy shadowBlur)
            if (this.projectiles.length > 0) {
                ctx.save();
                for (const p of this.projectiles) {
                    ctx.fillStyle = 'rgba(34, 211, 238, 0.34)';
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.radius + 3.5, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.fillStyle = '#e0f2fe';
                    ctx.beginPath();
                    ctx.arc(p.x, p.y, p.radius * 0.85, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();
            }

            // Distinct Player Beacon Aura (visually separates Pioneer Rover from buildings & resources)
            const speed = Math.hypot(this.vx, this.vy);
            const isMoving = speed > 14;
            ctx.save();
            ctx.translate(this.x, this.y);

            const auraGrad = ctx.createRadialGradient(0, 0, 6, 0, 0, this.radius + 16);
            auraGrad.addColorStop(0, 'rgba(34, 211, 238, 0.28)');
            auraGrad.addColorStop(1, 'rgba(34, 211, 238, 0)');
            ctx.fillStyle = auraGrad;
            ctx.beginPath();
            ctx.arc(0, 0, this.radius + 16, 0, Math.PI * 2);
            ctx.fill();

            ctx.strokeStyle = 'rgba(253, 224, 71, 0.72)';
            ctx.lineWidth = 1.6;
            ctx.setLineDash([6, 5]);
            ctx.beginPath();
            ctx.arc(0, 0, this.radius + 6, time * 1.4, time * 1.4 + Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
            ctx.restore();

            // Animated Rover Chassis (rotates along movement direction)
            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.rotate(this.bodyAngle + Math.PI * 0.5);

            // Subtle suspension bob when driving
            const bob = isMoving ? Math.sin(this.treadPhase * 1.8) * 0.9 : 0;
            ctx.translate(0, bob);

            // Animated rolling tread cleats (4 wheels)
            const treadStep = ((this.treadPhase % 6) + 6) % 6;
            const wheelBoxes = [
                { x: -16, y: -13 }, { x: 10, y: -13 },
                { x: -16, y: 4 }, { x: 10, y: 4 }
            ];
            for (const wb of wheelBoxes) {
                ctx.fillStyle = '#0f172a';
                ctx.strokeStyle = '#64748b';
                ctx.lineWidth = 1.2;
                ctx.fillRect(wb.x, wb.y, 6, 9);
                ctx.strokeRect(wb.x, wb.y, 6, 9);

                // Animated tread cleat lines cycling across wheel
                ctx.strokeStyle = '#38bdf8';
                ctx.beginPath();
                const cleatY1 = wb.y + 1 + (treadStep % 4);
                const cleatY2 = wb.y + 5 + (treadStep % 4);
                ctx.moveTo(wb.x + 1, cleatY1);
                ctx.lineTo(wb.x + 5, cleatY1);
                if (cleatY2 < wb.y + 8.5) {
                    ctx.moveTo(wb.x + 1, cleatY2);
                    ctx.lineTo(wb.x + 5, cleatY2);
                }
                ctx.stroke();
            }

            // Dual rear thruster exhaust plumes when driving or dashing
            if (isMoving || this.dashTimer > 0) {
                const flameLen = this.dashTimer > 0 ? 15 + Math.random() * 6 : 6 + Math.min(6, speed * 0.03) + Math.random() * 3;
                ctx.fillStyle = this.dashTimer > 0 ? '#fde047' : '#22d3ee';
                ctx.beginPath();
                ctx.moveTo(-7, 16);
                ctx.lineTo(-4, 16 + flameLen);
                ctx.lineTo(-1, 16);
                ctx.moveTo(1, 16);
                ctx.lineTo(4, 16 + flameLen);
                ctx.lineTo(7, 16);
                ctx.fill();
            }

            // Subtle forward headlight beams in dark/storm conditions
            if (isDark) {
                ctx.fillStyle = 'rgba(224, 242, 254, 0.12)';
                ctx.beginPath();
                ctx.moveTo(-7, -14);
                ctx.lineTo(-24, -76);
                ctx.lineTo(24, -76);
                ctx.lineTo(7, -14);
                ctx.closePath();
                ctx.fill();
            }

            // Draw main Pioneer Rover sprite
            if (sprites.player && sprites.player.complete) {
                ctx.drawImage(sprites.player, -19, -19, 38, 38);
            } else {
                ctx.fillStyle = '#083344';
                ctx.strokeStyle = '#22d3ee';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.arc(0, 0, this.radius, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
            }

            // Chassis cargo bay status LED strip
            const bayRatio = Math.min(1, this.getCargoTotal() / Math.max(1, this.cargoCapacity));
            ctx.fillStyle = 'rgba(2, 6, 23, 0.85)';
            ctx.fillRect(-7, 7, 14, 3.5);
            if (bayRatio > 0.02) {
                ctx.fillStyle = bayRatio >= 0.96 ? '#fde047' : '#34d399';
                ctx.fillRect(-6.5, 7.5, 13 * bayRatio, 2.5);
            }
            ctx.restore();

            // Aimed Turret / Mining Scanner Head + Directional Aim Chevron (rotates independently toward cursor)
            ctx.save();
            ctx.translate(this.x, this.y);
            ctx.rotate(this.angle);

            // Turret barrel / emitter arm
            ctx.fillStyle = '#fde047';
            ctx.strokeStyle = '#0f172a';
            ctx.lineWidth = 1.2;
            ctx.fillRect(4, -2.5, 13, 5);
            ctx.strokeRect(4, -2.5, 13, 5);

            // Rotating sensor cap
            ctx.fillStyle = '#0f172a';
            ctx.strokeStyle = '#22d3ee';
            ctx.lineWidth = 1.8;
            ctx.beginPath();
            ctx.arc(0, 0, 6.2, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            // Pulsing commander core dot
            ctx.fillStyle = Math.sin(time * 6) > 0 ? '#fde047' : '#38bdf8';
            ctx.beginPath();
            ctx.arc(0, 0, 2.5, 0, Math.PI * 2);
            ctx.fill();

            // Small aim pointer chevron outside ring
            ctx.fillStyle = '#fde047';
            ctx.beginPath();
            ctx.moveTo(this.radius + 11, 0);
            ctx.lineTo(this.radius + 6, -3.5);
            ctx.lineTo(this.radius + 6, 3.5);
            ctx.closePath();
            ctx.fill();

            if (this.hitFlash > 0) {
                ctx.fillStyle = 'rgba(244, 63, 94, 0.55)';
                ctx.beginPath();
                ctx.arc(0, 0, this.radius + 2, 0, Math.PI * 2);
                ctx.fill();
            }

            ctx.restore();

            // Rover Cargo Hold indicator ring segment when carrying resources
            const cargoRatio = Math.min(1, this.getCargoTotal() / Math.max(1, this.cargoCapacity));
            if (cargoRatio > 0.01) {
                ctx.save();
                ctx.translate(this.x, this.y);
                ctx.strokeStyle = cargoRatio >= 0.98 ? '#fde047' : '#10b981';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.arc(0, 0, this.radius + 9.5, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * cargoRatio);
                ctx.stroke();
                ctx.restore();
            }

            // Low O2 warning halo
            if (!this.inOxygenZone && this.o2 < 35) {
                ctx.save();
                ctx.strokeStyle = `rgba(239, 68, 68, ${0.4 + Math.sin(time * 10) * 0.3})`;
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.arc(this.x, this.y, this.radius + 10, 0, Math.PI * 2);
                ctx.stroke();
                ctx.restore();
            }
        }
    }

    RC.Player = Player;
})();
