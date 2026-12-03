/**
 * colony.js
 * Colony Hub, buildings, power grid, oxygen domes, turrets, autonomous harvester drones,
 * repair bays, and building upgrades/demolition.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class ColonyManager {
        constructor() {
            this.reset();
        }

        reset(startingResources = { ore: 90, crystal: 20, biomass: 20 }) {
            this.inventory = { ...startingResources };
            this.buildings = [];
            this.drones = [];
            this.projectiles = [];
            this.chainArcs = [];
            this.repairBeams = [];
            this.selectedBuildingId = null;

            this.powerSupply = 0;
            this.powerDemand = 0;
            this.powerEfficiency = 1;
            this.isBrownout = false;
            this.o2Capacity = 0;
            this.hub = null;
        }

        initHub(x, y) {
            const hub = this._createBuilding('hub', x, y);
            this.buildings.push(hub);
            this.hub = hub;
            return hub;
        }

        _createBuilding(type, x, y) {
            const def = RC.CONFIG.BUILDINGS[type];
            return {
                id: `${type}_${Math.random().toString(36).slice(2, 9)}`,
                type,
                x,
                y,
                size: def.size,
                radius: def.radius,
                hp: def.maxHp,
                maxHp: def.maxHp,
                level: 1,
                angle: -Math.PI * 0.5,
                cooldown: 0,
                hitFlash: 0,
                active: true,
                buildAnim: 0.35
            };
        }

        addResource(type, amount) {
            if (!this.inventory.hasOwnProperty(type)) return;
            this.inventory[type] = Math.round((this.inventory[type] + amount) * 10) / 10;
        }

        canAfford(cost) {
            return (
                this.inventory.ore >= (cost.ore || 0) &&
                this.inventory.crystal >= (cost.crystal || 0) &&
                this.inventory.biomass >= (cost.biomass || 0)
            );
        }

        spend(cost) {
            if (!this.canAfford(cost)) return false;
            this.inventory.ore -= cost.ore || 0;
            this.inventory.crystal -= cost.crystal || 0;
            this.inventory.biomass -= cost.biomass || 0;
            return true;
        }

        getUpgradeCost(building) {
            if (!building || building.level >= 3) return null;
            const def = RC.CONFIG.BUILDINGS[building.type];
            if (building.type === 'hub') {
                return building.level === 1
                    ? { ore: 80, crystal: 35, biomass: 25 }
                    : { ore: 140, crystal: 70, biomass: 45 };
            }
            const mult = building.level === 1 ? 1.0 : 1.7;
            return {
                ore: Math.round((def.cost.ore || 10) * mult),
                crystal: Math.round(((def.cost.crystal || 0) + 8) * mult),
                biomass: Math.round((def.cost.biomass || 0) * mult)
            };
        }

        canPlace(type, x, y, levelId, obstacles, resourceNodes, player) {
            const def = RC.CONFIG.BUILDINGS[type];
            if (!def || !def.buildable) return { ok: false, reason: 'Invalid structure' };
            if (levelId !== 'endless' && def.unlockLevel > Number(levelId)) {
                return { ok: false, reason: `Unlocks in Sector ${def.unlockLevel}` };
            }
            if (!this.canAfford(def.cost)) {
                return { ok: false, reason: 'Insufficient resources' };
            }

            const { WORLD } = RC.CONFIG;
            const margin = def.radius + 16;
            if (x < margin || x > WORLD.WIDTH - margin || y < margin || y > WORLD.HEIGHT - margin) {
                return { ok: false, reason: 'Too close to sector border' };
            }

            // Check overlap with buildings
            for (const b of this.buildings) {
                if (RC.Physics.dist(x, y, b.x, b.y) < def.radius + b.radius + 6) {
                    return { ok: false, reason: 'Blocked by structure' };
                }
            }

            // Check overlap with terrain obstacles
            for (const obs of obstacles) {
                if (RC.Physics.dist(x, y, obs.x, obs.y) < def.radius + obs.radius + 4) {
                    return { ok: false, reason: 'Blocked by terrain' };
                }
            }

            // Check overlap with resource nodes
            for (const node of resourceNodes) {
                if (RC.Physics.dist(x, y, node.x, node.y) < def.radius + node.radius + 4) {
                    return { ok: false, reason: 'Blocked by resource vein' };
                }
            }

            // Check overlap with player
            if (player && RC.Physics.dist(x, y, player.x, player.y) < def.radius + player.radius + 2) {
                return { ok: false, reason: 'Clear the build pad' };
            }

            return { ok: true, reason: '' };
        }

        placeBuilding(type, x, y, game) {
            const def = RC.CONFIG.BUILDINGS[type];
            if (!this.spend(def.cost)) return null;

            const b = this._createBuilding(type, x, y);
            this.buildings.push(b);

            if (type === 'harvester') {
                this._spawnHarvesterDrone(b);
            }

            game.resources.spawnBurst(x, y, def.color || '#38bdf8', 12, 110);
            game.resources.addFloatingText(x, y - 28, `${def.name} Online`, '#38bdf8');
            game.audio.play('build');
            game.storage.incrementStats({ totalBuildingsBuilt: 1 });
            this.selectedBuildingId = b.id;
            return b;
        }

        upgradeBuilding(building, game) {
            if (!building || building.level >= 3) return false;
            const cost = this.getUpgradeCost(building);
            if (!cost || !this.spend(cost)) {
                game.audio.play('error');
                return false;
            }
            building.level += 1;
            const hpRatio = building.hp / building.maxHp;
            building.maxHp = Math.round(building.maxHp * 1.45);
            building.hp = Math.min(building.maxHp, Math.round(building.maxHp * hpRatio + building.maxHp * 0.25));
            building.buildAnim = 0.35;

            if (building.type === 'harvester') {
                // Upgraded harvester gets an extra drone at level 3
                if (building.level === 3) {
                    this._spawnHarvesterDrone(building);
                }
            }

            game.resources.spawnBurst(building.x, building.y, '#fde047', 16, 140);
            game.resources.addFloatingText(building.x, building.y - 32, `Upgraded Lv.${building.level}!`, '#fde047');
            game.audio.play('upgrade');
            return true;
        }

        demolishBuilding(building, game) {
            if (!building || building.type === 'hub') return false;
            const def = RC.CONFIG.BUILDINGS[building.type];
            // Refund 50% of base cost
            this.addResource('ore', Math.floor((def.cost.ore || 0) * 0.5));
            this.addResource('crystal', Math.floor((def.cost.crystal || 0) * 0.5));
            this.addResource('biomass', Math.floor((def.cost.biomass || 0) * 0.5));

            this.drones = this.drones.filter((d) => d.homeId !== building.id);
            this.buildings = this.buildings.filter((b) => b.id !== building.id);
            if (this.selectedBuildingId === building.id) this.selectedBuildingId = null;

            game.resources.spawnBurst(building.x, building.y, '#94a3b8', 12, 100);
            game.resources.addFloatingText(building.x, building.y - 20, 'Salvaged (+50%)', '#cbd5e1');
            game.audio.play('mine');
            return true;
        }

        _spawnHarvesterDrone(building) {
            this.drones.push({
                id: `drone_${Math.random().toString(36).slice(2, 8)}`,
                homeId: building.id,
                x: building.x + 18,
                y: building.y,
                vx: 0,
                vy: 0,
                radius: 10,
                angle: 0,
                state: 'seeking', // 'seeking' | 'mining' | 'returning'
                targetNodeId: null,
                cargoType: null,
                cargoAmount: 0,
                maxCargo: 12,
                mineTimer: 0
            });
        }

        getSelectedBuilding() {
            return this.buildings.find((b) => b.id === this.selectedBuildingId) || null;
        }

        isPointInOxygen(x, y) {
            const mult = this.isBrownout ? 0.78 : 1.0;
            for (const b of this.buildings) {
                const def = RC.CONFIG.BUILDINGS[b.type];
                if (!def.o2Radius) continue;
                const levelBonus = 1 + (b.level - 1) * 0.14;
                const r = def.o2Radius * levelBonus * mult;
                if (RC.Physics.distSq(x, y, b.x, b.y) <= r * r) {
                    return true;
                }
            }
            return false;
        }

        damageBuilding(building, amount, game) {
            if (!building) return;
            building.hp -= amount;
            building.hitFlash = 0.16;
            game.resources.spawnBurst(building.x, building.y, '#fb7185', 4, 80);

            if (building.hp <= 0) {
                building.hp = 0;
                game.audio.play('explosion');
                game.resources.spawnBurst(building.x, building.y, '#f97316', 22, 180, 4.5);
                game.addScreenShake(building.type === 'hub' ? 14 : 6);
                this.drones = this.drones.filter((d) => d.homeId !== building.id);
                this.buildings = this.buildings.filter((b) => b.id !== building.id);
                if (this.selectedBuildingId === building.id) this.selectedBuildingId = null;
                if (building.type === 'hub') {
                    this.hub = null;
                }
            }
        }

        update(dt, isNight, enemies, player, game) {
            const { BUILD_DEFS } = { BUILD_DEFS: RC.CONFIG.BUILDINGS };
            this.chainArcs = this.chainArcs.filter((arc) => {
                arc.life -= dt;
                return arc.life > 0;
            });
            this.repairBeams = [];

            // 1. Recalculate Power & Oxygen balance
            let supply = 0;
            let demand = 0;
            let o2 = 0;

            for (const b of this.buildings) {
                const def = BUILD_DEFS[b.type];
                const lvScale = 1 + (b.level - 1) * 0.35;
                let pDelta = def.powerDelta || 0;
                if (isNight && typeof def.nightPowerDelta === 'number') {
                    pDelta = def.nightPowerDelta;
                }
                if (pDelta > 0) supply += Math.round(pDelta * lvScale);
                else if (pDelta < 0) demand += Math.abs(pDelta);

                if (def.o2Delta) o2 += Math.round(def.o2Delta * lvScale);

                if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
                if (b.buildAnim > 0) b.buildAnim = Math.max(0, b.buildAnim - dt);
            }

            this.powerSupply = supply;
            this.powerDemand = demand;
            this.o2Capacity = o2;
            this.isBrownout = demand > supply;
            this.powerEfficiency = demand <= supply ? 1 : RC.Physics.clamp(supply / Math.max(1, demand), 0.35, 1);

            // 2. Update active buildings (turrets, cryo towers, repair bays, hub heal)
            for (const b of this.buildings) {
                const def = BUILD_DEFS[b.type];
                const lvMult = 1 + (b.level - 1) * 0.28;

                if (b.type === 'hub') {
                    // Hub slowly heals player when nearby
                    if (RC.Physics.dist(b.x, b.y, player.x, player.y) < def.o2Radius * 0.75) {
                        player.hp = Math.min(player.maxHp, player.hp + 7 * dt);
                    }
                }

                if (b.type === 'turret') {
                    b.cooldown -= dt * this.powerEfficiency;
                    const range = def.range * (1 + (b.level - 1) * 0.12);
                    const target = this._findNearestEnemy(b.x, b.y, range, enemies);
                    if (target) {
                        b.angle = RC.Physics.angle(b.x, b.y, target.x, target.y);
                        if (b.cooldown <= 0) {
                            b.cooldown = def.cooldown;
                            const speed = 640;
                            this.projectiles.push({
                                x: b.x + Math.cos(b.angle) * 20,
                                y: b.y + Math.sin(b.angle) * 20,
                                vx: Math.cos(b.angle) * speed,
                                vy: Math.sin(b.angle) * speed,
                                damage: Math.round(def.damage * lvMult),
                                radius: 4.5,
                                color: '#fbbf24',
                                life: 0.9,
                                from: 'turret'
                            });
                            game.audio.play('turret');
                        }
                    }
                }

                if (b.type === 'cryo') {
                    b.cooldown -= dt * this.powerEfficiency;
                    const range = def.range * (1 + (b.level - 1) * 0.12);
                    if (b.cooldown <= 0) {
                        const targets = enemies
                            .filter((e) => RC.Physics.distSq(b.x, b.y, e.x, e.y) <= range * range)
                            .sort((a, c) => RC.Physics.distSq(b.x, b.y, a.x, a.y) - RC.Physics.distSq(b.x, b.y, c.x, c.y))
                            .slice(0, 2 + b.level);

                        if (targets.length > 0) {
                            b.cooldown = def.cooldown;
                            b.angle = RC.Physics.angle(b.x, b.y, targets[0].x, targets[0].y);
                            let prevX = b.x;
                            let prevY = b.y;
                            for (const t of targets) {
                                this.chainArcs.push({ x1: prevX, y1: prevY, x2: t.x, y2: t.y, life: 0.18 });
                                game.hazards.damageEnemy(t, Math.round(def.damage * lvMult), game, 0.45);
                                t.slowTimer = Math.max(t.slowTimer || 0, 2.2);
                                prevX = t.x;
                                prevY = t.y;
                            }
                            game.audio.play('arc');
                        }
                    }
                }

                if (b.type === 'repairbay') {
                    const range = def.healRange * (1 + (b.level - 1) * 0.12);
                    const rate = def.healRate * lvMult * this.powerEfficiency;
                    let healedTarget = null;
                    for (const other of this.buildings) {
                        if (other.hp < other.maxHp && RC.Physics.dist(b.x, b.y, other.x, other.y) <= range) {
                            other.hp = Math.min(other.maxHp, other.hp + rate * dt);
                            if (!healedTarget) healedTarget = other;
                        }
                    }
                    if (!healedTarget && player.hp < player.maxHp && RC.Physics.dist(b.x, b.y, player.x, player.y) <= range) {
                        player.hp = Math.min(player.maxHp, player.hp + rate * dt);
                        healedTarget = player;
                    }
                    if (healedTarget) {
                        this.repairBeams.push({ x1: b.x, y1: b.y, x2: healedTarget.x, y2: healedTarget.y });
                    }
                }
            }

            // 3. Update Turret Projectiles
            for (let i = this.projectiles.length - 1; i >= 0; i--) {
                const proj = this.projectiles[i];
                proj.life -= dt;
                proj.x += proj.vx * dt;
                proj.y += proj.vy * dt;

                if (proj.life <= 0) {
                    this.projectiles.splice(i, 1);
                    continue;
                }

                // Hit obstacle?
                let hit = false;
                for (const obs of game.obstacles) {
                    if (RC.Physics.dist(proj.x, proj.y, obs.x, obs.y) < obs.radius + proj.radius) {
                        game.resources.spawnBurst(proj.x, proj.y, proj.color, 4, 65);
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    this.projectiles.splice(i, 1);
                    continue;
                }

                // Hit enemy?
                for (const enemy of enemies) {
                    if (RC.Physics.dist(proj.x, proj.y, enemy.x, enemy.y) < enemy.radius + proj.radius) {
                        game.hazards.damageEnemy(enemy, proj.damage, game, 1.0, proj.vx, proj.vy);
                        game.resources.spawnBurst(proj.x, proj.y, proj.color, 5, 90);
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    this.projectiles.splice(i, 1);
                }
            }

            // 4. Update Autonomous Harvester Drones
            this._updateDrones(dt, game);
        }

        _findNearestEnemy(x, y, range, enemies) {
            let best = null;
            let bestDistSq = range * range;
            for (const e of enemies) {
                const dSq = RC.Physics.distSq(x, y, e.x, e.y);
                if (dSq < bestDistSq) {
                    bestDistSq = dSq;
                    best = e;
                }
            }
            return best;
        }

        _updateDrones(dt, game) {
            for (const drone of this.drones) {
                const home = this.buildings.find((b) => b.id === drone.homeId) || this.hub;
                if (!home) continue;

                const levelMult = 1 + (home.level - 1) * 0.25;
                const speed = 135 * levelMult * this.powerEfficiency;
                const maxCargo = Math.round(12 * levelMult);

                if (drone.state === 'seeking') {
                    let target = game.resources.nodes.find((n) => n.id === drone.targetNodeId);
                    if (!target) {
                        // Find closest resource node to home harvester
                        let bestD = Infinity;
                        for (const node of game.resources.nodes) {
                            const d = RC.Physics.distSq(home.x, home.y, node.x, node.y);
                            if (d < bestD) {
                                bestD = d;
                                target = node;
                            }
                        }
                        drone.targetNodeId = target ? target.id : null;
                    }

                    if (target) {
                        const d = RC.Physics.dist(drone.x, drone.y, target.x, target.y);
                        const ang = RC.Physics.angle(drone.x, drone.y, target.x, target.y);
                        drone.angle = ang;
                        if (d > target.radius + 24) {
                            drone.x += Math.cos(ang) * speed * dt;
                            drone.y += Math.sin(ang) * speed * dt;
                        } else {
                            drone.state = 'mining';
                            drone.mineTimer = 0;
                        }
                    } else {
                        // Orbit home while waiting
                        const ang = RC.Physics.angle(drone.x, drone.y, home.x, home.y);
                        if (RC.Physics.dist(drone.x, drone.y, home.x, home.y) > 45) {
                            drone.x += Math.cos(ang) * speed * dt;
                            drone.y += Math.sin(ang) * speed * dt;
                        }
                    }
                } else if (drone.state === 'mining') {
                    const target = game.resources.nodes.find((n) => n.id === drone.targetNodeId);
                    if (!target || target.amount <= 0) {
                        drone.state = drone.cargoAmount > 0 ? 'returning' : 'seeking';
                        drone.targetNodeId = null;
                        continue;
                    }
                    drone.angle = RC.Physics.angle(drone.x, drone.y, target.x, target.y);
                    drone.mineTimer += dt;
                    if (drone.mineTimer >= 0.35) {
                        drone.mineTimer = 0;
                        const amt = game.resources.harvestNode(target, Math.min(4 * levelMult, maxCargo - drone.cargoAmount), 'drone', game, false);
                        drone.cargoType = target.type;
                        drone.cargoAmount += amt;
                        if (drone.cargoAmount >= maxCargo || target.amount <= 0) {
                            drone.state = 'returning';
                        }
                    }
                } else if (drone.state === 'returning') {
                    const ang = RC.Physics.angle(drone.x, drone.y, home.x, home.y);
                    drone.angle = ang;
                    const d = RC.Physics.dist(drone.x, drone.y, home.x, home.y);
                    if (d > 26) {
                        drone.x += Math.cos(ang) * speed * dt;
                        drone.y += Math.sin(ang) * speed * dt;
                    } else {
                        if (drone.cargoAmount > 0 && drone.cargoType) {
                            this.addResource(drone.cargoType, drone.cargoAmount);
                            const cfg = RC.CONFIG.RESOURCES[drone.cargoType];
                            game.resources.addFloatingText(home.x, home.y - 26, `+${Math.round(drone.cargoAmount)} ${cfg.name.split(' ')[0]}`, cfg.color);
                            game.storage.incrementStats({ totalResourcesMined: drone.cargoAmount });
                        }
                        drone.cargoAmount = 0;
                        drone.cargoType = null;
                        drone.state = 'seeking';
                    }
                }
            }
        }

        render(ctx, sprites, time, game) {
            const { BUILDINGS } = RC.CONFIG;

            // 1. Oxygen safe-zone rings & Power conduit lines
            ctx.save();
            for (const b of this.buildings) {
                const def = BUILDINGS[b.type];
                if (def.o2Radius) {
                    const mult = (this.isBrownout ? 0.78 : 1.0) * (1 + (b.level - 1) * 0.14);
                    const r = def.o2Radius * mult;
                    const grad = ctx.createRadialGradient(b.x, b.y, r * 0.55, b.x, b.y, r);
                    grad.addColorStop(0, 'rgba(34, 211, 238, 0.02)');
                    grad.addColorStop(1, 'rgba(34, 211, 238, 0.11)');
                    ctx.fillStyle = grad;
                    ctx.beginPath();
                    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
                    ctx.fill();

                    ctx.strokeStyle = 'rgba(34, 211, 238, 0.25)';
                    ctx.setLineDash([8, 8]);
                    ctx.lineWidth = 1.5;
                    ctx.beginPath();
                    ctx.arc(b.x, b.y, r, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                }

                // Power tether to hub if within 340px
                if (this.hub && b.id !== this.hub.id && b.type !== 'wall') {
                    if (RC.Physics.dist(b.x, b.y, this.hub.x, this.hub.y) < 380) {
                        ctx.strokeStyle = this.isBrownout ? 'rgba(244, 63, 94, 0.22)' : 'rgba(56, 189, 248, 0.18)';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(this.hub.x, this.hub.y);
                        ctx.lineTo(b.x, b.y);
                        ctx.stroke();
                    }
                }
            }
            ctx.restore();

            // 2. Buildings
            for (const b of this.buildings) {
                const def = BUILDINGS[b.type];
                const isSelected = b.id === this.selectedBuildingId;

                ctx.save();
                ctx.translate(b.x, b.y);

                const popScale = b.buildAnim > 0 ? 1 + Math.sin((b.buildAnim / 0.35) * Math.PI) * 0.16 : 1;
                ctx.scale(popScale, popScale);

                if (isSelected) {
                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius + 9, 0, Math.PI * 2);
                    ctx.stroke();

                    if (def.range) {
                        const rng = def.range * (1 + (b.level - 1) * 0.12);
                        ctx.strokeStyle = 'rgba(251, 191, 36, 0.28)';
                        ctx.setLineDash([6, 6]);
                        ctx.beginPath();
                        ctx.arc(0, 0, rng, 0, Math.PI * 2);
                        ctx.stroke();
                        ctx.setLineDash([]);
                    }
                }

                this._drawBuildingVisual(ctx, b, def, sprites, time);

                // Hit flash overlay
                if (b.hitFlash > 0) {
                    ctx.fillStyle = 'rgba(255, 255, 255, 0.45)';
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Level pips
                if (b.level > 1) {
                    for (let lv = 0; lv < b.level; lv++) {
                        ctx.fillStyle = '#fde047';
                        ctx.beginPath();
                        ctx.arc(-6 + lv * 6, b.radius + 5, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                    }
                }

                // Health bar when damaged or selected
                if (b.hp < b.maxHp || isSelected) {
                    const barW = Math.max(36, b.size * 0.85);
                    const pct = Math.max(0, b.hp / b.maxHp);
                    ctx.fillStyle = 'rgba(15, 23, 42, 0.85)';
                    ctx.fillRect(-barW / 2, -b.radius - 12, barW, 5);
                    ctx.fillStyle = pct > 0.5 ? '#22c55e' : pct > 0.25 ? '#f59e0b' : '#ef4444';
                    ctx.fillRect(-barW / 2, -b.radius - 12, barW * pct, 5);
                }

                ctx.restore();
            }

            // 3. Repair Beams & Chain Arcs
            ctx.save();
            for (const beam of this.repairBeams) {
                ctx.strokeStyle = 'rgba(52, 211, 153, 0.75)';
                ctx.lineWidth = 3;
                ctx.beginPath();
                ctx.moveTo(beam.x1, beam.y1);
                ctx.lineTo(beam.x2, beam.y2);
                ctx.stroke();
            }
            for (const arc of this.chainArcs) {
                ctx.strokeStyle = '#d8b4fe';
                ctx.lineWidth = 2.5;
                ctx.beginPath();
                ctx.moveTo(arc.x1, arc.y1);
                const mx = (arc.x1 + arc.x2) * 0.5 + (Math.random() - 0.5) * 18;
                const my = (arc.y1 + arc.y2) * 0.5 + (Math.random() - 0.5) * 18;
                ctx.lineTo(mx, my);
                ctx.lineTo(arc.x2, arc.y2);
                ctx.stroke();
            }
            ctx.restore();

            // 4. Autonomous Harvester Drones
            for (const drone of this.drones) {
                ctx.save();
                ctx.translate(drone.x, drone.y);
                ctx.rotate(drone.angle + Math.PI * 0.5);

                if (sprites.harvester && sprites.harvester.complete) {
                    ctx.drawImage(sprites.harvester, -14, -14, 28, 28);
                } else {
                    ctx.fillStyle = '#10b981';
                    ctx.beginPath();
                    ctx.arc(0, 0, 9, 0, Math.PI * 2);
                    ctx.fill();
                }

                if (drone.cargoAmount > 0 && drone.cargoType) {
                    ctx.fillStyle = RC.CONFIG.RESOURCES[drone.cargoType].color;
                    ctx.beginPath();
                    ctx.arc(0, 6, 4, 0, Math.PI * 2);
                    ctx.fill();
                }
                ctx.restore();

                // Drone mining beam
                if (drone.state === 'mining' && drone.targetNodeId) {
                    const node = game.resources.nodes.find((n) => n.id === drone.targetNodeId);
                    if (node) {
                        ctx.save();
                        ctx.strokeStyle = '#34d399';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.moveTo(drone.x, drone.y);
                        ctx.lineTo(node.x, node.y);
                        ctx.stroke();
                        ctx.restore();
                    }
                }
            }

            // 5. Turret Projectiles
            ctx.save();
            for (const proj of this.projectiles) {
                ctx.fillStyle = proj.color;
                ctx.beginPath();
                ctx.arc(proj.x, proj.y, proj.radius, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.restore();
        }

        _drawBuildingVisual(ctx, b, def, sprites, time) {
            const half = b.size * 0.5;
            switch (b.type) {
                case 'hub': {
                    if (sprites.hub && sprites.hub.complete) {
                        ctx.drawImage(sprites.hub, -half, -half, b.size, b.size);
                    } else {
                        ctx.fillStyle = '#0f172a';
                        ctx.strokeStyle = '#38bdf8';
                        ctx.lineWidth = 3;
                        ctx.beginPath();
                        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();
                    }
                    // Rotating core ring
                    ctx.rotate(time * 0.7);
                    ctx.strokeStyle = 'rgba(103, 232, 249, 0.55)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([10, 8]);
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius * 0.65, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    break;
                }
                case 'turret': {
                    ctx.save();
                    ctx.rotate(b.angle + Math.PI * 0.5);
                    if (sprites.turret && sprites.turret.complete) {
                        ctx.drawImage(sprites.turret, -half, -half, b.size, b.size);
                    } else {
                        ctx.fillStyle = '#1e293b';
                        ctx.strokeStyle = '#f59e0b';
                        ctx.lineWidth = 2;
                        ctx.beginPath();
                        ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
                        ctx.fill();
                        ctx.stroke();
                    }
                    ctx.restore();
                    break;
                }
                case 'solar': {
                    ctx.fillStyle = '#0f172a';
                    ctx.strokeStyle = '#38bdf8';
                    ctx.lineWidth = 2;
                    ctx.fillRect(-half + 2, -half + 2, b.size - 4, b.size - 4);
                    ctx.strokeRect(-half + 2, -half + 2, b.size - 4, b.size - 4);
                    // Solar cells
                    ctx.fillStyle = '#0369a1';
                    for (let r = 0; r < 2; r++) {
                        for (let c = 0; c < 2; c++) {
                            ctx.fillRect(-half + 6 + c * 19, -half + 6 + r * 19, 16, 16);
                        }
                    }
                    break;
                }
                case 'o2dome': {
                    ctx.fillStyle = '#083344';
                    ctx.strokeStyle = '#22d3ee';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = 'rgba(103, 232, 249, 0.35)';
                    ctx.beginPath();
                    ctx.arc(-5, -5, b.radius * 0.55, 0, Math.PI * 2);
                    ctx.fill();
                    break;
                }
                case 'harvester': {
                    ctx.fillStyle = '#064e3b';
                    ctx.strokeStyle = '#10b981';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.roundRect(-half + 3, -half + 3, b.size - 6, b.size - 6, 8);
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#34d399';
                    ctx.beginPath();
                    ctx.arc(0, 0, 9, 0, Math.PI * 2);
                    ctx.fill();
                    break;
                }
                case 'cryo': {
                    ctx.fillStyle = '#2e1065';
                    ctx.strokeStyle = '#a855f7';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius, 0, Math.PI * 2);
                    ctx.fill();
                    ctx.stroke();
                    const p = 6 + Math.sin(time * 5) * 2;
                    ctx.fillStyle = '#e9d5ff';
                    ctx.beginPath();
                    ctx.arc(0, 0, p, 0, Math.PI * 2);
                    ctx.fill();
                    break;
                }
                case 'reactor': {
                    ctx.fillStyle = '#1e1b4b';
                    ctx.strokeStyle = '#c084fc';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    for (let i = 0; i < 6; i++) {
                        const a = (i / 6) * Math.PI * 2;
                        const px = Math.cos(a) * b.radius;
                        const py = Math.sin(a) * b.radius;
                        if (i === 0) ctx.moveTo(px, py);
                        else ctx.lineTo(px, py);
                    }
                    ctx.closePath();
                    ctx.fill();
                    ctx.stroke();
                    ctx.fillStyle = '#e879f9';
                    ctx.beginPath();
                    ctx.arc(0, 0, 10 + Math.sin(time * 4) * 2, 0, Math.PI * 2);
                    ctx.fill();
                    break;
                }
                case 'repairbay': {
                    ctx.fillStyle = '#022c22';
                    ctx.strokeStyle = '#34d399';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.roundRect(-half + 3, -half + 3, b.size - 6, b.size - 6, 10);
                    ctx.fill();
                    ctx.stroke();
                    // Plus icon
                    ctx.fillStyle = '#6ee7b7';
                    ctx.fillRect(-10, -3, 20, 6);
                    ctx.fillRect(-3, -10, 6, 20);
                    break;
                }
                case 'wall': {
                    ctx.fillStyle = '#334155';
                    ctx.strokeStyle = '#94a3b8';
                    ctx.lineWidth = 2.5;
                    ctx.beginPath();
                    ctx.roundRect(-half + 1, -half + 1, b.size - 2, b.size - 2, 5);
                    ctx.fill();
                    ctx.stroke();
                    ctx.strokeStyle = '#475569';
                    ctx.beginPath();
                    ctx.moveTo(-half + 6, -half + 6);
                    ctx.lineTo(half - 6, half - 6);
                    ctx.moveTo(half - 6, -half + 6);
                    ctx.lineTo(-half + 6, half - 6);
                    ctx.stroke();
                    break;
                }
                default:
                    break;
            }
        }
    }

    RC.ColonyManager = ColonyManager;
})();
