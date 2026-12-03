/**
 * colony.js
 * Colony Hub, buildings, power grid, oxygen domes, turrets, autonomous harvester drones,
 * repair bays, and building upgrades/demolition.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class ColonyManager {
        constructor(resourceSystem = null) {
            this.resourceSystem = resourceSystem || new RC.CentralResourceSystem();
            this.reset();
        }

        reset(startingResources = { ore: 90, crystal: 20, biomass: 20 }, colonyConfig = null) {
            this.resourceSystem.reset(startingResources, colonyConfig);
            this.inventory = this.resourceSystem.materials;
            this.buildings = [];
            this.drones = [];
            this.projectiles = [];
            this.chainArcs = [];
            this.repairBeams = [];
            this.selectedBuildingId = null;
            this.depositRadius = 105;
            this.depositFlash = 0;

            this.powerSupply = 0;
            this.powerDemand = 0;
            this.powerEfficiency = 1;
            this.isBrownout = false;
            this.o2Capacity = 0;
            this.hub = null;
            this.outpost = null;
            this.transport = {
                priority: 'auto',
                direction: 'auto',
                autoTimer: 7.0,
                manualCooldown: 0,
                lastNoticeTime: -10,
                shuttle: null
            };
        }

        initHub(x, y) {
            const hub = this._createBuilding('hub', x, y);
            this.buildings.push(hub);
            this.hub = hub;
            return hub;
        }

        initOutpost(x, y, outpostBaseCap = null) {
            const outpost = this._createBuilding('outpost', x, y);
            const baseF = (outpostBaseCap && outpostBaseCap.food) || 85;
            const baseE = (outpostBaseCap && outpostBaseCap.energy) || 100;
            const baseP = (outpostBaseCap && outpostBaseCap.pop) || 6;
            outpost.established = false;
            outpost.activated = false;
            outpost.food = 0;
            outpost.baseFoodMax = baseF;
            outpost.foodMax = baseF;
            outpost.energy = 0;
            outpost.baseEnergyMax = baseE;
            outpost.energyMax = baseE;
            outpost.pop = 0;
            outpost.popExact = 0;
            outpost.basePopMax = baseP;
            outpost.popMax = baseP;
            outpost.foodRate = 0;
            outpost.energyRate = 0;
            outpost.depositFlash = 0;
            this.buildings.push(outpost);
            this.outpost = outpost;
            return outpost;
        }

        setTransportPriority(priority) {
            if (['food', 'energy', 'auto'].includes(priority)) {
                this.transport.priority = priority;
            }
        }

        setTransportDirection(direction) {
            if (['to_outpost', 'to_main', 'auto'].includes(direction)) {
                this.transport.direction = direction;
            }
        }

        establishOutpost(game) {
            if (!this.outpost || this.outpost.established) return false;
            const cost = (game.currentLevel && game.currentLevel.outpostCost) || { ore: 40, crystal: 20 };
            if (!this.spend(cost)) {
                if (game.elapsedTime - this.transport.lastNoticeTime > 2.5) {
                    this.transport.lastNoticeTime = game.elapsedTime;
                    game.resources.addFloatingText(
                        this.outpost.x,
                        this.outpost.y - 44,
                        `Need ◆${cost.ore} Ore & ❖${cost.crystal} Crystal!`,
                        '#fbbf24'
                    );
                    game.audio.play('error');
                }
                return false;
            }
            this.outpost.established = true;
            this.outpost.activated = false;
            this.outpost.pop = 0;
            this.outpost.popExact = 0;
            this.outpost.food = 0;
            this.outpost.energy = 0;
            this.outpost.buildAnim = 0.45;
            if (game.addScorePoints) game.addScorePoints('objectives', 150);
            game.resources.spawnBurst(this.outpost.x, this.outpost.y, '#fbbf24', 20, 145, 4);
            game.resources.addFloatingText(this.outpost.x, this.outpost.y - 48, 'OUTPOST FRAME BUILT!', '#fde047');
            const actReq = (game.currentLevel && game.currentLevel.activationReq) || { food: 25, energy: 30 };
            game.ui.showToast(`🛰 Secondary Outpost frame built! Deliver/transport ≥${actReq.food} Food & ≥${actReq.energy} Energy to activate it!`, 'info');
            game.audio.play('build');
            return true;
        }

        checkOutpostActivation(game) {
            if (!this.outpost || !this.outpost.established || this.outpost.activated) return false;
            const actReq = (game.currentLevel && game.currentLevel.activationReq) || { food: 25, energy: 30 };
            if (this.outpost.food >= actReq.food && this.outpost.energy >= actReq.energy) {
                this.outpost.activated = true;
                this.outpost.pop = 3;
                this.outpost.popExact = 3;
                this.outpost.buildAnim = 0.45;
                if (game.addScorePoints) game.addScorePoints('objectives', 220);
                game.resources.spawnBurst(this.outpost.x, this.outpost.y, '#34d399', 26, 165, 4.5);
                game.resources.addFloatingText(this.outpost.x, this.outpost.y - 52, 'OUTPOST ACTIVATED!', '#34d399');
                game.ui.showToast('⚡ Secondary Outpost Activated! Life support online — stabilize both zones!', 'success');
                game.audio.play('upgrade');
                return true;
            }
            return false;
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
            this.resourceSystem.addMaterial(type, amount);
        }

        canAfford(cost) {
            return this.resourceSystem.canAfford(cost);
        }

        spend(cost) {
            return this.resourceSystem.spend(cost);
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
            if (building.type === 'outpost' && this.outpost) {
                this.outpost.foodMax += 40;
                this.outpost.energyMax += 45;
                this.outpost.popMax += 3;
            }

            game.resources.spawnBurst(building.x, building.y, '#fde047', 16, 140);
            game.resources.spawnRingWave(building.x, building.y, building.radius * 0.7, building.radius * 2.4, '#fde047', 2.8);
            game.resources.addFloatingText(building.x, building.y - 32, `Upgraded Lv.${building.level}!`, '#fde047');
            game.audio.play('upgrade');
            return true;
        }

        demolishBuilding(building, game) {
            if (!building || building.type === 'hub' || building.type === 'outpost') return false;
            const def = RC.CONFIG.BUILDINGS[building.type];
            // Refund 50% of base cost; penalize the 50% discarded material waste
            const refOre = Math.floor((def.cost.ore || 0) * 0.5);
            const refCry = Math.floor((def.cost.crystal || 0) * 0.5);
            const refBio = Math.floor((def.cost.biomass || 0) * 0.5);
            this.addResource('ore', refOre);
            this.addResource('crystal', refCry);
            this.addResource('biomass', refBio);

            const lostUnits = ((def.cost.ore || 0) - refOre) + ((def.cost.crystal || 0) - refCry) + ((def.cost.biomass || 0) - refBio);
            if (lostUnits > 0 && game.recordResourceWaste) {
                game.recordResourceWaste(lostUnits, 1.5);
            }

            this.drones = this.drones.filter((d) => d.homeId !== building.id);
            this.buildings = this.buildings.filter((b) => b.id !== building.id);
            if (this.selectedBuildingId === building.id) this.selectedBuildingId = null;

            game.resources.spawnBurst(building.x, building.y, '#94a3b8', 12, 100);
            game.resources.addFloatingText(building.x, building.y - 20, `Salvaged (+50%, -${Math.round(lostUnits * 1.5)} Score)`, '#cbd5e1');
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
                if (b.type === 'outpost' && !b.activated) continue;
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
                } else if (building.type === 'outpost') {
                    this.outpost = null;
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

            // 1. Sync Energy & Operational Efficiency from CentralResourceSystem
            if (this.depositFlash > 0) this.depositFlash = Math.max(0, this.depositFlash - dt);
            let o2 = 0;
            for (const b of this.buildings) {
                const def = BUILD_DEFS[b.type];
                const lvScale = 1 + (b.level - 1) * 0.35;
                if (def.o2Delta) o2 += Math.round(def.o2Delta * lvScale);
                if (b.hitFlash > 0) b.hitFlash = Math.max(0, b.hitFlash - dt);
                if (b.buildAnim > 0) b.buildAnim = Math.max(0, b.buildAnim - dt);
            }

            const energyState = this.resourceSystem.main.energy;
            this.powerSupply = Math.round(energyState.productionRate * 10) / 10;
            this.powerDemand = Math.round(energyState.consumptionRate * 10) / 10;
            this.o2Capacity = o2;
            this.isBrownout = this.resourceSystem.isBrownout;
            this.powerEfficiency = this.resourceSystem.operationalEfficiency * this.resourceSystem.workforceEfficiency;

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

            // 3. Advance Turret Projectiles (collisions resolved in Physics.resolveAllCollisions)
            for (let i = this.projectiles.length - 1; i >= 0; i--) {
                const proj = this.projectiles[i];
                proj.life -= dt;
                proj.x += proj.vx * dt;
                proj.y += proj.vy * dt;

                if (proj.life <= 0) {
                    this.projectiles.splice(i, 1);
                }
            }

            // 4. Update Autonomous Harvester Drones
            this._updateDrones(dt, game);

            // 5. Update Secondary Outpost & Inter-Zone Transport Shuttles (Level 4)
            this._updateOutpostAndTransport(dt, isNight, game);
        }

        _updateOutpostAndTransport(dt, isNight, game) {
            if (!this.outpost) return;
            if (this.outpost.depositFlash > 0) this.outpost.depositFlash = Math.max(0, this.outpost.depositFlash - dt);

            if (this.outpost.established) {
                const { BUILDINGS, COLONY_RESOURCES } = RC.CONFIG;
                const lvBonus = this.outpost.level - 1;
                let eastFoodMax = (this.outpost.baseFoodMax || 85) + lvBonus * 40;
                let eastFoodProd = 0; // Zero passive generation until player builds generators
                let eastEnergyMax = (this.outpost.baseEnergyMax || 100) + lvBonus * 45;
                let eastEnergyProd = 0;
                let eastEnergyCons = 0;
                let eastPopMax = (this.outpost.basePopMax || 6) + lvBonus * 3;

                const wMod = (game.hazards && game.hazards.weatherModifiers) || { solarMult: 1, foodMult: 1, energyConsMult: 1 };
                const mMod = (game.hazards && game.hazards.missionEventModifiers) || { energyProdMult: 1, energyConsMult: 1, foodProdMult: 1 };
                const solarMult = typeof wMod.solarMult === 'number' ? wMod.solarMult : 1.0;
                const foodMult = typeof wMod.foodMult === 'number' ? wMod.foodMult : 1.0;
                const evEProdMult = typeof mMod.energyProdMult === 'number' ? mMod.energyProdMult : 1.0;
                const evEConsMult = typeof mMod.energyConsMult === 'number' ? mMod.energyConsMult : 1.0;
                const evFProdMult = typeof mMod.foodProdMult === 'number' ? mMod.foodProdMult : 1.0;

                for (const b of this.buildings) {
                    if (b.type === 'outpost' || b.x <= 640) continue;
                    const def = BUILDINGS[b.type];
                    if (!def) continue;
                    const lvScale = 1 + (b.level - 1) * 0.35;
                    if (def.foodCap) eastFoodMax += Math.round(def.foodCap * lvScale);
                    if (def.foodProd) eastFoodProd += def.foodProd * lvScale;
                    if (def.energyCap) eastEnergyMax += Math.round(def.energyCap * lvScale);
                    if (def.energyProd) {
                        const eBase = isNight && typeof def.energyNightProd === 'number' ? def.energyNightProd : def.energyProd;
                        eastEnergyProd += eBase * lvScale * (b.type === 'solar' ? solarMult : 1.0);
                    }
                    if (def.energyCons) eastEnergyCons += def.energyCons;
                    if (def.popCap) eastPopMax += Math.round(def.popCap * lvScale);
                }

                this.outpost.foodMax = eastFoodMax;
                this.outpost.energyMax = eastEnergyMax;
                this.outpost.popMax = eastPopMax;
                this.outpost.food = Math.min(this.outpost.food, this.outpost.foodMax);
                this.outpost.energy = Math.min(this.outpost.energy, this.outpost.energyMax);

                if (this.outpost.activated) {
                    const pop = Math.max(0, this.outpost.pop);
                    const cfg = this.resourceSystem.colonyConfig;
                    const stormFactor = Math.max(game.hazards && game.hazards.stormIntensity > 0.25 ? 1.2 : 1.0, wMod.energyConsMult || 1.0);

                    const eCons = (eastEnergyCons + pop * COLONY_RESOURCES.energy.perPopConsumption * cfg.energyConsScale) * stormFactor * evEConsMult;
                    const adjEastEnergyProd = eastEnergyProd * evEProdMult;
                    this.outpost.energyRate = adjEastEnergyProd - eCons;
                    const rawOutE = this.outpost.energy + this.outpost.energyRate * dt;
                    const spillOutE = rawOutE > this.outpost.energyMax ? (rawOutE - this.outpost.energyMax) : 0;
                    this.outpost.energy = RC.Physics.clamp(rawOutE, 0, this.outpost.energyMax);

                    const eastEff = (this.outpost.energy <= 0.1 && adjEastEnergyProd < eCons) ? 0.45 : 1.0;
                    const fProd = eastFoodProd * eastEff * foodMult * evFProdMult;
                    const fCons = pop * COLONY_RESOURCES.food.perPopConsumption * cfg.foodConsScale;
                    this.outpost.foodRate = fProd - fCons;
                    const rawOutF = this.outpost.food + this.outpost.foodRate * dt;
                    const spillOutF = rawOutF > this.outpost.foodMax ? (rawOutF - this.outpost.foodMax) : 0;
                    this.outpost.food = RC.Physics.clamp(rawOutF, 0, this.outpost.foodMax);
                    if ((spillOutE > 0 || spillOutF > 0) && game && game.recordResourceWaste && game.elapsedTime > 2) {
                        game.recordResourceWaste(spillOutE + spillOutF, 0.55);
                    }

                    let popDelta = 0;
                    if (this.outpost.food <= 0.05 || this.outpost.energy <= 0.05) {
                        if (this.outpost.food <= 0.05) popDelta -= cfg.popDecayRate;
                        if (this.outpost.energy <= 0.05) popDelta -= cfg.popDecayRate * 0.75;
                    } else if (this.outpost.food >= 28 && this.outpost.energy >= 32 && this.outpost.popExact < this.outpost.popMax) {
                        popDelta += cfg.popGrowthRate;
                    }
                    const prevPop = this.outpost.pop;
                    this.outpost.popExact = RC.Physics.clamp(this.outpost.popExact + popDelta * dt, 0, this.outpost.popMax);
                    this.outpost.pop = RC.Physics.clamp(Math.round(this.outpost.popExact), 0, this.outpost.popMax);
                    if (this.outpost.pop > prevPop) {
                        game.resources.addFloatingText(this.outpost.x, this.outpost.y - 40, '+1 Outpost Pop', '#38bdf8');
                    } else if (this.outpost.pop < prevPop) {
                        game.resources.addFloatingText(this.outpost.x, this.outpost.y - 40, '-1 Outpost Pop!', '#f43f5e');
                    }
                } else {
                    this.checkOutpostActivation(game);
                }
            }

            // Player-initiated Transport Shuttle movement (no automatic background transfers)
            if (this.transport.manualCooldown > 0) {
                this.transport.manualCooldown = Math.max(0, this.transport.manualCooldown - dt);
            }
            const s = this.transport.shuttle;
            if (s && s.active) {
                const target = s.waypoints[s.wpIdx];
                const d = RC.Physics.dist(s.x, s.y, target.x, target.y);
                if (d < 10) {
                    s.wpIdx += 1;
                    if (s.wpIdx >= s.waypoints.length) {
                        this._deliverShuttleCargo(s, game);
                        this.transport.shuttle = null;
                    }
                } else {
                    const ang = RC.Physics.angle(s.x, s.y, target.x, target.y);
                    s.angle = ang;
                    s.x += Math.cos(ang) * s.speed * dt;
                    s.y += Math.sin(ang) * s.speed * dt;
                }
            }
        }

        dispatchTransportShuttle(game, isManual = false) {
            if (!this.outpost || !this.outpost.established || !this.hub) return false;
            if (this.transport.shuttle && this.transport.shuttle.active) {
                if (isManual) game.ui.showToast('Transport Shuttle currently in transit!', 'info');
                return false;
            }
            if (isManual && this.transport.manualCooldown > 0) return false;

            const main = this.resourceSystem.main;
            const out = this.outpost;
            const dir = this.transport.direction;
            const prio = this.transport.priority;

            // Decide route direction (which zone needs resources vs donor zone)
            let toZone = 'outpost';
            if (dir === 'to_main') {
                toZone = 'main';
            } else if (dir === 'to_outpost') {
                toZone = 'outpost';
            } else {
                const mainRatio = Math.min(main.food.current / 40, main.energy.current / 45);
                const outRatio = Math.min(out.food / 40, out.energy / 45);
                toZone = outRatio <= mainRatio ? 'outpost' : 'main';
            }

            const getLevel = (zone, res) => {
                if (zone === 'main') return res === 'food' ? main.food.current : main.energy.current;
                return res === 'food' ? out.food : out.energy;
            };
            const getMax = (zone, res) => {
                if (zone === 'main') return res === 'food' ? main.food.max : main.energy.max;
                return res === 'food' ? out.foodMax : out.energyMax;
            };
            const addZone = (zone, res, delta) => {
                if (zone === 'main') {
                    if (res === 'food') main.food.current = RC.Physics.clamp(main.food.current + delta, 0, main.food.max);
                    else main.energy.current = RC.Physics.clamp(main.energy.current + delta, 0, main.energy.max);
                } else {
                    if (res === 'food') out.food = RC.Physics.clamp(out.food + delta, 0, out.foodMax);
                    else out.energy = RC.Physics.clamp(out.energy + delta, 0, out.energyMax);
                }
            };

            const fromZone = toZone === 'outpost' ? 'main' : 'outpost';
            const foodNeedScore = getMax(toZone, 'food') > getLevel(toZone, 'food') ? (40 - getLevel(toZone, 'food')) : -999;
            const energyNeedScore = getMax(toZone, 'energy') > getLevel(toZone, 'energy') ? (45 - getLevel(toZone, 'energy')) : -999;
            const firstChoice = prio === 'food'
                ? 'food'
                : prio === 'energy'
                    ? 'energy'
                    : (foodNeedScore >= energyNeedScore ? 'food' : 'energy');
            const choices = [firstChoice, firstChoice === 'food' ? 'energy' : 'food'];

            let chosen = null;
            let sendAmt = 0;
            for (const res of choices) {
                const availSender = getLevel(fromZone, res) - 14;
                const freeDest = getMax(toZone, res) - getLevel(toZone, res);
                const amt = Math.floor(Math.min(18, availSender, freeDest));
                if (amt >= 5) {
                    chosen = res;
                    sendAmt = amt;
                    break;
                }
            }

            if (!chosen) {
                if (isManual) {
                    game.ui.showToast('Cannot dispatch: sender reserve too low or destination tank full!', 'warning');
                    game.audio.play('error');
                }
                return false;
            }

            addZone(fromZone, chosen, -sendAmt);
            const paths = game.transportPaths || [];
            const corridor = chosen === 'food' ? paths[0] : (paths[1] || paths[0]);
            const rawPts = corridor ? corridor.points.map((p) => ({ x: p.x, y: p.y })) : [
                { x: this.hub.x, y: this.hub.y },
                { x: this.outpost.x, y: this.outpost.y }
            ];
            const pts = toZone === 'outpost' ? rawPts : [...rawPts].reverse();

            this.transport.shuttle = {
                active: true,
                x: pts[0].x,
                y: pts[0].y,
                angle: 0,
                speed: isManual ? 310 : 250,
                cargoType: chosen,
                amount: sendAmt,
                toZone,
                waypoints: pts,
                wpIdx: 1
            };
            if (isManual) this.transport.manualCooldown = 3.5;

            const origin = fromZone === 'main' ? this.hub : this.outpost;
            game.resources.addFloatingText(
                origin.x,
                origin.y - 40,
                `Shuttle -${sendAmt} ${chosen === 'food' ? 'Food' : 'Energy'} →`,
                chosen === 'food' ? '#34d399' : '#38bdf8'
            );
            game.audio.play('dash');
            return true;
        }

        _deliverShuttleCargo(shuttle, game) {
            if (!this.hub || !this.outpost) return;
            const main = this.resourceSystem.main;
            const isOut = shuttle.toZone === 'outpost';
            if (isOut) {
                if (shuttle.cargoType === 'food') {
                    this.outpost.food = Math.min(this.outpost.foodMax, this.outpost.food + shuttle.amount);
                } else {
                    this.outpost.energy = Math.min(this.outpost.energyMax, this.outpost.energy + shuttle.amount);
                }
                this.outpost.depositFlash = 0.6;
                this.checkOutpostActivation(game);
            } else {
                if (shuttle.cargoType === 'food') {
                    main.food.current = Math.min(main.food.max, main.food.current + shuttle.amount);
                } else {
                    main.energy.current = Math.min(main.energy.max, main.energy.current + shuttle.amount);
                }
                this.depositFlash = 0.6;
            }
            const dest = isOut ? this.outpost : this.hub;
            const dCol = shuttle.cargoType === 'food' ? '#34d399' : '#38bdf8';
            game.resources.spawnBurst(dest.x, dest.y, dCol, 12, 110);
            game.resources.spawnRingWave(dest.x, dest.y, 16, this.depositRadius + 10, dCol, 2.5);
            game.resources.addFloatingText(
                dest.x,
                dest.y - 44,
                `Shuttle +${shuttle.amount} ${shuttle.cargoType === 'food' ? 'Food' : 'Energy'}`,
                shuttle.cargoType === 'food' ? '#6ee7b7' : '#7dd3fc'
            );
            game.audio.play('delivery');
        }

        _getEmergencySupplyRemaining(game) {
            const ev = game && game.hazards && game.hazards.activeMissionEvent;
            if (!ev || ev.type !== 'emergency_supply' || ev.completed || !ev.supplyReq) {
                return { food: 0, energy: 0 };
            }
            return {
                food: Math.max(0, (ev.supplyReq.food || 25) - (ev.progFood || 0)),
                energy: Math.max(0, (ev.supplyReq.energy || 25) - (ev.progEnergy || 0))
            };
        }

        _depositZoneResources(player, game, isOutpost) {
            const parts = [];
            const depositedTypes = [];
            let depositedTotal = 0;
            const fRatio = RC.CONFIG.COLONY_RESOURCES.food.biomassToFoodRatio;
            const eRatio = RC.CONFIG.COLONY_RESOURCES.energy.crystalToEnergyRatio;
            const emRem = this._getEmergencySupplyRemaining(game);
            const dtarg = game && game.currentLevel && game.currentLevel.deliveryTargets;
            const dp = (game && game.deliveryProgress) || { food: 0, energy: 0 };
            const targetRemFood = dtarg ? Math.max(0, (dtarg.food || 0) - dp.food) : 0;
            const targetRemEnergy = dtarg ? Math.max(0, (dtarg.energy || 0) - dp.energy) : 0;
            const anchor = isOutpost ? this.outpost : this.hub;

            if (player.cargo.biomass > 0) {
                const freeF = isOutpost
                    ? Math.max(0, this.outpost.foodMax - this.outpost.food)
                    : Math.max(0, this.resourceSystem.main.food.max - this.resourceSystem.main.food.current);
                const maxAcceptFood = Math.max(freeF, emRem.food, targetRemFood);
                const usedBio = Math.min(player.cargo.biomass, maxAcceptFood / fRatio);
                if (usedBio > 0.1) {
                    const fg = usedBio * fRatio;
                    if (freeF > 0.1) {
                        const tankBio = Math.min(usedBio, freeF / fRatio);
                        if (isOutpost) {
                            this.outpost.food = Math.min(this.outpost.foodMax, this.outpost.food + tankBio * fRatio);
                        } else {
                            this.addResource('biomass', tankBio);
                        }
                    }
                    player.cargo.biomass = Math.max(0, player.cargo.biomass - usedBio);
                    depositedTotal += usedBio;
                    depositedTypes.push({ color: '#10b981', count: Math.min(7, Math.max(3, Math.ceil(usedBio / 4))) });
                    if (!isOutpost && game.tutorialState) {
                        if (!game.tutorialState.depositedFood && game.addScorePoints) game.addScorePoints('objectives', 45);
                        game.tutorialState.depositedFood = true;
                    }
                    if (game.deliveryProgress) game.deliveryProgress.food += fg;
                    if (game.hazards) game.hazards.recordSupplyDelivery(fg, 0, game);
                    parts.push(`+${Math.round(fg)} Food`);
                } else if (game.elapsedTime - this.transport.lastNoticeTime > 2.2) {
                    this.transport.lastNoticeTime = game.elapsedTime;
                    if (game.penalizeScore) game.penalizeScore('wastePenalty', 4);
                    game.resources.addFloatingText(
                        anchor.x,
                        anchor.y - 56,
                        isOutpost ? 'Outpost Food Full! Upgrade!' : 'Main Food Full! Expand or Route East!',
                        '#fbbf24'
                    );
                }
            }

            if (player.cargo.crystal > 0) {
                const freeE = isOutpost
                    ? Math.max(0, this.outpost.energyMax - this.outpost.energy)
                    : Math.max(0, this.resourceSystem.main.energy.max - this.resourceSystem.main.energy.current);
                const maxAcceptEnergy = Math.max(freeE, emRem.energy, targetRemEnergy);
                const usedCry = Math.min(player.cargo.crystal, maxAcceptEnergy / eRatio);
                if (usedCry > 0.1) {
                    const eg = usedCry * eRatio;
                    if (freeE > 0.1) {
                        const tankCry = Math.min(usedCry, freeE / eRatio);
                        if (isOutpost) {
                            this.outpost.energy = Math.min(this.outpost.energyMax, this.outpost.energy + tankCry * eRatio);
                        } else {
                            this.addResource('crystal', tankCry);
                        }
                    }
                    player.cargo.crystal = Math.max(0, player.cargo.crystal - usedCry);
                    depositedTotal += usedCry;
                    depositedTypes.push({ color: '#c084fc', count: Math.min(7, Math.max(3, Math.ceil(usedCry / 4))) });
                    if (!isOutpost && game.tutorialState) {
                        if (!game.tutorialState.depositedEnergy && game.addScorePoints) game.addScorePoints('objectives', 45);
                        game.tutorialState.depositedEnergy = true;
                    }
                    if (game.deliveryProgress) game.deliveryProgress.energy += eg;
                    if (game.hazards) game.hazards.recordSupplyDelivery(0, eg, game);
                    parts.push(`+${Math.round(eg)} Energy`);
                } else if (game.elapsedTime - this.transport.lastNoticeTime > 2.2) {
                    this.transport.lastNoticeTime = game.elapsedTime;
                    if (game.penalizeScore) game.penalizeScore('wastePenalty', 4);
                    game.resources.addFloatingText(
                        anchor.x,
                        anchor.y - 56,
                        isOutpost ? 'Outpost Energy Full! Upgrade!' : 'Main Energy Full! Expand or Route East!',
                        '#fbbf24'
                    );
                }
            }

            if (player.cargo.ore > 0) {
                const oreAmt = player.cargo.ore;
                this.addResource('ore', oreAmt);
                player.cargo.ore = 0;
                depositedTotal += oreAmt;
                depositedTypes.push({ color: '#f59e0b', count: Math.min(7, Math.max(3, Math.ceil(oreAmt / 4))) });
                parts.push(`+${Math.round(oreAmt)} Ore`);
            }

            return { parts, depositedTotal, depositedTypes };
        }

        depositFromPlayer(player, game, target = 'hub') {
            if (!player) return false;
            if (target === 'outpost') {
                if (!this.outpost) return false;
                if (!this.outpost.established) {
                    this.establishOutpost(game);
                    return false;
                }
                if (player.getCargoTotal() <= 0) return false;
                const { parts, depositedTotal, depositedTypes } = this._depositZoneResources(player, game, true);
                if (depositedTotal > 0) {
                    if (game.addScorePoints) game.addScorePoints('delivering', depositedTotal * 2.5);
                    this.outpost.depositFlash = 0.55;
                    for (const dtItem of depositedTypes) {
                        game.resources.spawnTransferOrbs(player.x, player.y, this.outpost.x, this.outpost.y, dtItem.color, dtItem.count, 1.0);
                    }
                    game.resources.spawnBurst(this.outpost.x, this.outpost.y, '#34d399', 14, 125);
                    game.resources.spawnRingWave(this.outpost.x, this.outpost.y, 18, this.depositRadius + 14, '#34d399', 2.8);
                    game.resources.addFloatingText(this.outpost.x, this.outpost.y - 44, `Outpost: ${parts.join(' ')}`, '#6ee7b7');
                    game.audio.play('delivery');
                    this.checkOutpostActivation(game);
                    return true;
                }
                return false;
            }

            if (!this.hub) return false;
            if (player.getCargoTotal() <= 0) return false;
            const { parts, depositedTotal, depositedTypes } = this._depositZoneResources(player, game, false);
            if (depositedTotal > 0) {
                if (game.addScorePoints) game.addScorePoints('delivering', depositedTotal * 2.5);
                this.depositFlash = 0.55;
                for (const dtItem of depositedTypes) {
                    game.resources.spawnTransferOrbs(player.x, player.y, this.hub.x, this.hub.y, dtItem.color, dtItem.count, 1.0);
                }
                game.resources.spawnBurst(this.hub.x, this.hub.y, '#38bdf8', 14, 125);
                game.resources.spawnRingWave(this.hub.x, this.hub.y, 20, this.depositRadius + 16, '#38bdf8', 3);
                game.resources.addFloatingText(this.hub.x, this.hub.y - 46, `Deposited: ${parts.join(' ')}`, '#67e8f9');
                game.audio.play('delivery');
                return true;
            }
            return false;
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

            // 1. Oxygen safe-zone rings, Base Deposit Point & Power conduit lines
            ctx.save();
            if (this.hub) {
                const hasCargo = game.player && game.player.getCargoTotal() > 0.2;
                const dR = this.depositRadius;
                ctx.save();
                ctx.translate(this.hub.x, this.hub.y);

                // Resource Deposit Point Ring
                const pulse = 0.55 + Math.sin(time * 4) * 0.25;
                ctx.strokeStyle = this.depositFlash > 0
                    ? 'rgba(52, 211, 153, 0.95)'
                    : hasCargo
                        ? `rgba(253, 224, 71, ${pulse})`
                        : 'rgba(56, 189, 248, 0.34)';
                ctx.lineWidth = hasCargo || this.depositFlash > 0 ? 2.8 : 1.6;
                ctx.setLineDash([10, 8]);
                ctx.beginPath();
                ctx.arc(0, 0, dR, time * 0.4, time * 0.4 + Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = hasCargo ? '#fde047' : 'rgba(125, 211, 252, 0.72)';
                ctx.fillText(hasCargo ? '▼ DEPOSIT CARGO HERE ▼' : 'RESOURCE DEPOSIT POINT', 0, dR + 13);

                if (this.outpost) {
                    const { food, energy } = this.resourceSystem.main;
                    const mMin = (game.currentLevel && game.currentLevel.mainMin) || { food: 35, energy: 40 };
                    const mainState = food.current <= 0.1 || energy.current <= 0.1
                        ? { lbl: 'CRITICAL', col: '#fda4af' }
                        : (food.current < mMin.food || energy.current < mMin.energy)
                            ? { lbl: 'LOW SUPPLY', col: '#fcd34d' }
                            : { lbl: 'STABLE', col: '#6ee7b7' };
                    ctx.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
                    ctx.fillStyle = mainState.col;
                    ctx.fillText(`ZONE A · ${mainState.lbl}`, 0, -this.hub.radius - 18);
                }
                ctx.restore();
            }

            if (this.outpost) {
                const hasCargo = game.player && game.player.getCargoTotal() > 0.2;
                const dR = this.depositRadius;
                ctx.save();
                ctx.translate(this.outpost.x, this.outpost.y);
                const pulse = 0.55 + Math.sin(time * 4) * 0.25;
                ctx.strokeStyle = !this.outpost.established
                    ? `rgba(251, 191, 36, ${pulse})`
                    : !this.outpost.activated
                        ? `rgba(56, 189, 248, ${pulse})`
                        : this.outpost.depositFlash > 0
                            ? 'rgba(52, 211, 153, 0.95)'
                            : hasCargo
                                ? `rgba(52, 211, 153, ${pulse})`
                                : 'rgba(16, 185, 129, 0.36)';
                ctx.lineWidth = !this.outpost.activated || hasCargo || this.outpost.depositFlash > 0 ? 2.8 : 1.6;
                ctx.setLineDash([10, 8]);
                ctx.beginPath();
                ctx.arc(0, 0, dR, -time * 0.4, -time * 0.4 + Math.PI * 2);
                ctx.stroke();
                ctx.setLineDash([]);

                ctx.font = '700 9.5px "Segoe UI", system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = !this.outpost.established
                    ? '#fde047'
                    : !this.outpost.activated
                        ? '#7dd3fc'
                        : hasCargo ? '#6ee7b7' : 'rgba(110, 231, 183, 0.78)';
                const oCost = (game.currentLevel && game.currentLevel.outpostCost) || { ore: 40, crystal: 20 };
                const oAct = (game.currentLevel && game.currentLevel.activationReq) || { food: 25, energy: 30 };
                const oMin = (game.currentLevel && game.currentLevel.outpostMin) || { food: 35, energy: 40 };
                ctx.fillText(
                    !this.outpost.established
                        ? `▶ DRIVE HERE TO ESTABLISH (◆${oCost.ore} ❖${oCost.crystal}) ◀`
                        : !this.outpost.activated
                            ? `SUPPLY F ${Math.round(this.outpost.food)}/${oAct.food} · E ${Math.round(this.outpost.energy)}/${oAct.energy} TO ACTIVATE`
                            : hasCargo
                                ? '▼ OUTPOST STORAGE DEPOSIT ▼'
                                : 'OUTPOST STORAGE RING',
                    0,
                    dR + 13
                );

                const outState = !this.outpost.established
                    ? { lbl: 'UNBUILT', col: '#fcd34d' }
                    : !this.outpost.activated
                        ? { lbl: 'DORMANT', col: '#7dd3fc' }
                        : (this.outpost.food <= 0.1 || this.outpost.energy <= 0.1)
                            ? { lbl: 'CRITICAL', col: '#fda4af' }
                            : (this.outpost.food < oMin.food || this.outpost.energy < oMin.energy)
                                ? { lbl: 'LOW SUPPLY', col: '#fcd34d' }
                                : { lbl: 'STABLE', col: '#6ee7b7' };
                ctx.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
                ctx.fillStyle = outState.col;
                ctx.fillText(`ZONE B · ${outState.lbl}`, 0, -this.outpost.radius - 18);
                ctx.restore();
            }

            let tetherIdx = 0;
            for (const b of this.buildings) {
                if (b.type === 'outpost' && !b.activated) continue;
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

                // Power tether to hub if within 380px + animated energy packet pip
                if (this.hub && b.id !== this.hub.id && b.type !== 'wall') {
                    if (RC.Physics.dist(b.x, b.y, this.hub.x, this.hub.y) < 380) {
                        ctx.strokeStyle = this.isBrownout ? 'rgba(244, 63, 94, 0.22)' : 'rgba(56, 189, 248, 0.18)';
                        ctx.lineWidth = 1.5;
                        ctx.beginPath();
                        ctx.moveTo(this.hub.x, this.hub.y);
                        ctx.lineTo(b.x, b.y);
                        ctx.stroke();

                        const flowDir = def.energyProd ? -1 : 1;
                        let flowT = ((time * 0.55 + tetherIdx * 0.27) % 1);
                        if (flowDir < 0) flowT = 1 - flowT;
                        const px = this.hub.x + (b.x - this.hub.x) * flowT;
                        const py = this.hub.y + (b.y - this.hub.y) * flowT;
                        ctx.fillStyle = this.isBrownout ? '#fb7185' : (def.energyProd ? '#fde047' : '#67e8f9');
                        ctx.beginPath();
                        ctx.arc(px, py, 2.2, 0, Math.PI * 2);
                        ctx.fill();
                        tetherIdx++;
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

                // Health bar when damaged, selected, or Command Hub (always shows Colony Health Indicator)
                if (b.type === 'hub') {
                    const barW = 86;
                    const pct = Math.max(0, b.hp / b.maxHp);
                    ctx.fillStyle = 'rgba(2, 6, 23, 0.88)';
                    ctx.fillRect(-barW / 2, -b.radius - 20, barW, 8);
                    ctx.fillStyle = pct > 0.5 ? '#22c55e' : pct > 0.25 ? '#f59e0b' : '#ef4444';
                    ctx.fillRect(-barW / 2 + 1, -b.radius - 19, (barW - 2) * pct, 6);
                    ctx.strokeStyle = 'rgba(148, 163, 184, 0.6)';
                    ctx.lineWidth = 1;
                    ctx.strokeRect(-barW / 2, -b.radius - 20, barW, 8);

                    ctx.font = '700 9px "Segoe UI", system-ui, sans-serif';
                    ctx.textAlign = 'center';
                    ctx.fillStyle = '#e0f2fe';
                    ctx.fillText(`COLONY HP ${Math.ceil(b.hp)}/${b.maxHp}`, 0, -b.radius - 24);

                    // Compact in-world Food Storage, Energy Storage & Population tracking gauges on Base
                    const main = this.resourceSystem.main;
                    const fPct = main.food.max > 0 ? main.food.current / main.food.max : 0;
                    const ePct = main.energy.max > 0 ? main.energy.current / main.energy.max : 0;
                    ctx.fillStyle = 'rgba(2, 6, 23, 0.84)';
                    ctx.fillRect(-44, b.radius + 9, 41, 5);
                    ctx.fillRect(3, b.radius + 9, 41, 5);
                    ctx.fillStyle = main.food.status === 'critical' ? '#ef4444' : '#4ade80';
                    ctx.fillRect(-44, b.radius + 9, 41 * fPct, 5);
                    ctx.fillStyle = main.energy.status === 'critical' ? '#ef4444' : '#fde047';
                    ctx.fillRect(3, b.radius + 9, 41 * ePct, 5);

                    ctx.font = '700 8.5px "Segoe UI", system-ui, sans-serif';
                    ctx.fillStyle = '#cbd5e1';
                    ctx.fillText(`F:${Math.round(main.food.current)}  E:${Math.round(main.energy.current)}  POP:${main.population.current}/${main.population.max}`, 0, b.radius + 24);
                } else if (b.hp < b.maxHp || isSelected) {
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

                // Animated rotor blades
                ctx.save();
                ctx.rotate(time * 18);
                ctx.strokeStyle = 'rgba(110, 231, 183, 0.55)';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.moveTo(-11, 0);
                ctx.lineTo(11, 0);
                ctx.moveTo(0, -11);
                ctx.lineTo(0, 11);
                ctx.stroke();
                ctx.restore();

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

            // 5. Inter-Zone Transport Shuttle (Level 4)
            if (this.transport && this.transport.shuttle && this.transport.shuttle.active) {
                const s = this.transport.shuttle;
                ctx.save();
                ctx.translate(s.x, s.y);
                ctx.rotate(s.angle);
                const cColor = s.cargoType === 'food' ? '#10b981' : '#38bdf8';

                // Thruster glow
                ctx.fillStyle = 'rgba(251, 191, 36, 0.65)';
                ctx.beginPath();
                ctx.arc(-14, 0, 5 + Math.sin(time * 24) * 1.5, 0, Math.PI * 2);
                ctx.fill();

                // Shuttle hull
                ctx.fillStyle = '#0f172a';
                ctx.strokeStyle = '#e2e8f0';
                ctx.lineWidth = 2;
                ctx.beginPath();
                ctx.moveTo(15, 0);
                ctx.lineTo(-11, -10);
                ctx.lineTo(-7, 0);
                ctx.lineTo(-11, 10);
                ctx.closePath();
                ctx.fill();
                ctx.stroke();

                // Glowing resource cargo pod
                ctx.fillStyle = cColor;
                ctx.beginPath();
                ctx.arc(1, 0, 5.5, 0, Math.PI * 2);
                ctx.fill();
                ctx.restore();

                ctx.save();
                ctx.font = '800 9.5px "Segoe UI", system-ui, sans-serif';
                ctx.textAlign = 'center';
                ctx.fillStyle = s.cargoType === 'food' ? '#6ee7b7' : '#7dd3fc';
                ctx.fillText(`${s.cargoType === 'food' ? '🌾' : '⚡'} +${s.amount}`, s.x, s.y - 16);
                ctx.restore();
            }

            // 6. Turret Projectiles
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
                case 'outpost': {
                    const built = b.established;
                    const active = b.activated;
                    ctx.fillStyle = active ? '#064e3b' : built ? '#0f172a' : '#1e293b';
                    ctx.strokeStyle = active ? '#34d399' : built ? '#38bdf8' : '#f59e0b';
                    ctx.lineWidth = 3;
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

                    ctx.rotate(-time * (active ? 1.1 : built ? 0.5 : 0.15));
                    ctx.strokeStyle = active ? 'rgba(110, 231, 183, 0.75)' : built ? 'rgba(56, 189, 248, 0.55)' : 'rgba(251, 191, 36, 0.45)';
                    ctx.lineWidth = 2;
                    ctx.setLineDash([7, 6]);
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius * 0.62, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);

                    ctx.fillStyle = active ? '#6ee7b7' : built ? '#7dd3fc' : '#fde047';
                    ctx.beginPath();
                    ctx.arc(0, 0, 7, 0, Math.PI * 2);
                    ctx.fill();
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
                    // Solar cells + animated photovoltaic shimmer
                    const solarPulse = 0.55 + Math.sin(time * 2.4 + b.x * 0.03) * 0.25;
                    ctx.fillStyle = '#0369a1';
                    for (let r = 0; r < 2; r++) {
                        for (let c = 0; c < 2; c++) {
                            const cx = -half + 6 + c * 19;
                            const cy = -half + 6 + r * 19;
                            ctx.fillStyle = '#0369a1';
                            ctx.fillRect(cx, cy, 16, 16);
                            ctx.fillStyle = `rgba(125, 211, 252, ${0.14 + solarPulse * 0.18})`;
                            ctx.fillRect(cx + 2, cy + 2, 12, 3);
                        }
                    }
                    // Live charge indicator LED
                    ctx.fillStyle = this.isBrownout ? '#fb7185' : (Math.sin(time * 4) > 0 ? '#fde047' : '#38bdf8');
                    ctx.beginPath();
                    ctx.arc(0, 0, 2.8, 0, Math.PI * 2);
                    ctx.fill();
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

                    // Breathing atmospheric dome glow + rising O2 bubbles
                    const breath = 0.28 + Math.sin(time * 2.8 + b.x * 0.02) * 0.12;
                    ctx.fillStyle = `rgba(103, 232, 249, ${breath})`;
                    ctx.beginPath();
                    ctx.arc(-4, -4, b.radius * 0.56, 0, Math.PI * 2);
                    ctx.fill();

                    for (let bi = 0; bi < 3; bi++) {
                        const phase = (time * 0.9 + bi * 0.33 + b.y * 0.01) % 1;
                        const bx = Math.sin(phase * Math.PI * 2 + bi) * 5 + (bi - 1) * 5;
                        const by = (b.radius * 0.45) - phase * (b.radius * 0.9);
                        ctx.fillStyle = `rgba(224, 242, 254, ${(1 - phase) * 0.7})`;
                        ctx.beginPath();
                        ctx.arc(bx, by, 1.8, 0, Math.PI * 2);
                        ctx.fill();
                    }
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

                    // Spinning extraction turbine
                    ctx.save();
                    ctx.rotate(time * 2.8);
                    ctx.strokeStyle = '#6ee7b7';
                    ctx.lineWidth = 2.2;
                    for (let ti = 0; ti < 3; ti++) {
                        const ta = (ti / 3) * Math.PI * 2;
                        ctx.beginPath();
                        ctx.moveTo(0, 0);
                        ctx.lineTo(Math.cos(ta) * 12, Math.sin(ta) * 12);
                        ctx.stroke();
                    }
                    ctx.restore();

                    ctx.fillStyle = Math.sin(time * 5) > 0 ? '#a7f3d0' : '#34d399';
                    ctx.beginPath();
                    ctx.arc(0, 0, 5.5, 0, Math.PI * 2);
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

                    ctx.save();
                    ctx.rotate(time * 1.9);
                    ctx.strokeStyle = 'rgba(216, 180, 254, 0.72)';
                    ctx.lineWidth = 1.8;
                    ctx.setLineDash([7, 7]);
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius * 0.7, 0, Math.PI * 2);
                    ctx.stroke();
                    ctx.setLineDash([]);
                    ctx.restore();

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

                    ctx.save();
                    ctx.rotate(-time * 2.2);
                    ctx.strokeStyle = 'rgba(240, 171, 252, 0.7)';
                    ctx.lineWidth = 1.8;
                    ctx.beginPath();
                    for (let i = 0; i < 3; i++) {
                        const a = (i / 3) * Math.PI * 2;
                        const px = Math.cos(a) * (b.radius * 0.72);
                        const py = Math.sin(a) * (b.radius * 0.72);
                        if (i === 0) ctx.moveTo(px, py);
                        else ctx.lineTo(px, py);
                    }
                    ctx.closePath();
                    ctx.stroke();
                    ctx.restore();

                    ctx.fillStyle = '#e879f9';
                    ctx.beginPath();
                    ctx.arc(0, 0, 9.5 + Math.sin(time * 4.5) * 2.2, 0, Math.PI * 2);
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

                    // Rotating nanite repair scanner arc
                    ctx.save();
                    ctx.rotate(time * 2.1);
                    ctx.strokeStyle = 'rgba(110, 231, 183, 0.65)';
                    ctx.lineWidth = 2;
                    ctx.beginPath();
                    ctx.arc(0, 0, b.radius * 0.68, 0, Math.PI * 1.15);
                    ctx.stroke();
                    ctx.restore();

                    // Pulsing emerald cross icon
                    const crossScale = 0.9 + Math.sin(time * 4.2) * 0.1;
                    ctx.save();
                    ctx.scale(crossScale, crossScale);
                    ctx.fillStyle = '#6ee7b7';
                    ctx.fillRect(-10, -3, 20, 6);
                    ctx.fillRect(-3, -10, 6, 20);
                    ctx.restore();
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
                    // Subtle reinforcement status rivet
                    ctx.fillStyle = Math.sin(time * 2 + b.x) > 0.3 ? '#38bdf8' : '#64748b';
                    ctx.beginPath();
                    ctx.arc(0, 0, 2.2, 0, Math.PI * 2);
                    ctx.fill();
                    break;
                }
                default:
                    break;
            }
        }
    }

    RC.ColonyManager = ColonyManager;
})();
