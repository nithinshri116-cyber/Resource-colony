/**
 * resources.js
 * Resource nodes (Ore, Crystal, Biomass), magnetic pickups, mining particles, and floating feedback text.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    const MAX_PARTICLES = 280;
    const MAX_FLYING_ORBS = 80;
    const MAX_RING_WAVES = 24;
    const MAX_FLOATING_TEXTS = 30;

    class ResourceManager {
        constructor() {
            this.nodes = [];
            this.pickups = [];
            this.particles = [];
            this.flyingOrbs = [];
            this.ringWaves = [];
            this.floatingTexts = [];
            this.respawnQueue = [];
        }

        reset() {
            this.nodes = [];
            this.pickups = [];
            this.particles = [];
            this.flyingOrbs = [];
            this.ringWaves = [];
            this.floatingTexts = [];
            this.respawnQueue = [];
        }

        spawnNode(type, x, y, amount = 120) {
            const radius = type === 'crystal' ? 19 : type === 'ore' ? 21 : 17;
            const node = {
                id: Math.random().toString(36).slice(2, 9),
                type,
                x,
                y,
                radius,
                amount,
                maxAmount: amount,
                hitFlash: 0,
                pulseOffset: Math.random() * Math.PI * 2,
                facets: this._generateFacets(type, radius)
            };
            this.nodes.push(node);
            return node;
        }

        _generateFacets(type, radius) {
            const count = type === 'crystal' ? 6 : type === 'ore' ? 7 : 5;
            const pts = [];
            for (let i = 0; i < count; i++) {
                const a = (i / count) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
                const r = radius * (0.72 + Math.random() * 0.34);
                pts.push({ x: Math.cos(a) * r, y: Math.sin(a) * r });
            }
            return pts;
        }

        harvestNode(node, amount, collector, game, dropPickups = false) {
            if (!node || node.amount <= 0) return 0;
            const taken = Math.min(node.amount, amount);
            node.amount -= taken;
            node.hitFlash = 0.14;

            const cfg = RC.CONFIG.RESOURCES[node.type];
            this.spawnBurst(node.x, node.y, cfg.color, 3, 75);

            if (dropPickups) {
                this.spawnPickup(node.type, node.x + (Math.random() - 0.5) * 18, node.y + (Math.random() - 0.5) * 18, taken);
            } else if (collector === 'player' && game && game.player) {
                const stored = game.player.addCargo(node.type, taken);
                if (stored > 0) {
                    this.spawnTransferOrbs(node.x, node.y, game.player.x, game.player.y, cfg.color, 3, 1.15);
                    game.storage.incrementStats({ totalResourcesMined: stored });
                    if (game.addScorePoints) game.addScorePoints('collecting', stored * 1.5);
                    if (game.tutorialState) {
                        if (node.type === 'biomass') {
                            if (!game.tutorialState.collectedFood && game.addScorePoints) game.addScorePoints('objectives', 45);
                            game.tutorialState.collectedFood = true;
                        }
                        if (node.type === 'crystal') {
                            if (!game.tutorialState.collectedEnergy && game.addScorePoints) game.addScorePoints('objectives', 45);
                            game.tutorialState.collectedEnergy = true;
                        }
                    }
                    if (Math.random() < 0.35) {
                        this.addFloatingText(node.x, node.y - 18, `+${Math.round(stored)} ${cfg.name.split(' ')[0]}`, cfg.color);
                    }
                } else {
                    if (game.scoreData && game.scoreData.wastedAttemptCooldown <= 0) {
                        game.scoreData.wastedAttemptCooldown = 2.5;
                        if (game.penalizeScore) game.penalizeScore('wastePenalty', 3);
                    }
                    this.addFloatingText(game.player.x, game.player.y - 24, 'Cargo Full — Return to Base!', '#fde047');
                }
            } else if ((collector === 'colony' || collector === 'drone') && game && game.colony) {
                if (collector === 'colony') game.colony.addResource(node.type, taken);
                if (game.addScorePoints) game.addScorePoints('collecting', taken * 1.0);
                game.storage.incrementStats({ totalResourcesMined: taken });
                if (Math.random() < 0.35) {
                    this.addFloatingText(node.x, node.y - 18, `+${Math.round(taken)} ${cfg.name.split(' ')[0]}`, cfg.color);
                }
            }

            if (node.amount <= 0) {
                this.spawnBurst(node.x, node.y, cfg.color, 14, 150);
                this.spawnRingWave(node.x, node.y, node.radius * 0.6, node.radius * 2.4, cfg.color, 2.5);
                this.addFloatingText(node.x, node.y - 24, `${cfg.name} Depleted`, '#cbd5e1');
                this.respawnQueue.push({
                    type: node.type,
                    maxAmount: node.maxAmount,
                    timer: 38 + Math.random() * 16
                });
                this.nodes = this.nodes.filter((n) => n.id !== node.id);
            }

            return taken;
        }

        spawnPickup(type, x, y, amount) {
            const angle = Math.random() * Math.PI * 2;
            const spd = 45 + Math.random() * 55;
            this.pickups.push({
                type,
                x,
                y,
                vx: Math.cos(angle) * spd,
                vy: Math.sin(angle) * spd,
                amount,
                radius: 8,
                life: 45,
                bob: Math.random() * Math.PI * 2
            });
        }

        spawnBurst(x, y, color, count = 8, maxSpeed = 120, size = 3.2) {
            const avail = Math.max(0, MAX_PARTICLES - this.particles.length);
            const emitCount = Math.min(count, avail > 0 ? count : 4);
            if (this.particles.length + emitCount > MAX_PARTICLES) {
                this.particles.splice(0, (this.particles.length + emitCount) - MAX_PARTICLES);
            }
            for (let i = 0; i < emitCount; i++) {
                const a = Math.random() * Math.PI * 2;
                const s = (0.25 + Math.random() * 0.75) * maxSpeed;
                const life = 0.25 + Math.random() * 0.4;
                this.particles.push({
                    x,
                    y,
                    vx: Math.cos(a) * s,
                    vy: Math.sin(a) * s,
                    color,
                    size: size * (0.6 + Math.random() * 0.7),
                    life,
                    maxLife: life
                });
            }
        }

        spawnTransferOrbs(x1, y1, x2, y2, color, count = 4, speedScale = 1.0) {
            if (this.flyingOrbs.length + count > MAX_FLYING_ORBS) {
                this.flyingOrbs.splice(0, Math.min(this.flyingOrbs.length, (this.flyingOrbs.length + count) - MAX_FLYING_ORBS));
            }
            const dx = x2 - x1;
            const dy = y2 - y1;
            const len = Math.max(1, Math.hypot(dx, dy));
            const nx = -dy / len;
            const ny = dx / len;
            for (let i = 0; i < count; i++) {
                const dur = (0.28 + Math.random() * 0.16) / Math.max(0.5, speedScale);
                const arcSign = i % 2 === 0 ? 1 : -1;
                this.flyingOrbs.push({
                    x1: x1 + (Math.random() - 0.5) * 10,
                    y1: y1 + (Math.random() - 0.5) * 10,
                    x2,
                    y2,
                    arcOffset: arcSign * (14 + Math.random() * 18),
                    nx,
                    ny,
                    color,
                    size: 3.6 + Math.random() * 1.8,
                    t: -i * 0.045,
                    dur
                });
            }
        }

        spawnRingWave(x, y, startR = 12, maxR = 64, color = '#38bdf8', lineWidth = 2.5) {
            if (this.ringWaves.length >= MAX_RING_WAVES) {
                this.ringWaves.shift();
            }
            this.ringWaves.push({
                x,
                y,
                startR,
                maxR,
                color,
                lineWidth,
                life: 0.42,
                maxLife: 0.42
            });
        }

        addFloatingText(x, y, text, color = '#f8fafc') {
            if (this.floatingTexts.length >= MAX_FLOATING_TEXTS) {
                this.floatingTexts.shift();
            }
            this.floatingTexts.push({
                x,
                y,
                text,
                color,
                life: 1.05,
                maxLife: 1.05
            });
        }

        updateTimers(dt, game) {
            for (const node of this.nodes) {
                if (node.hitFlash > 0) node.hitFlash = Math.max(0, node.hitFlash - dt);
            }

            for (let i = this.respawnQueue.length - 1; i >= 0; i--) {
                this.respawnQueue[i].timer -= dt;
                if (this.respawnQueue[i].timer <= 0) {
                    const item = this.respawnQueue.splice(i, 1)[0];
                    const pos = game.findClearSpot(120, 60);
                    if (pos) {
                        this.spawnNode(item.type, pos.x, pos.y, item.maxAmount);
                    }
                }
            }

            for (let i = this.particles.length - 1; i >= 0; i--) {
                const pt = this.particles[i];
                pt.life -= dt;
                if (pt.life <= 0) {
                    this.particles.splice(i, 1);
                    continue;
                }
                pt.x += pt.vx * dt;
                pt.y += pt.vy * dt;
                pt.vx *= Math.pow(0.15, dt);
                pt.vy *= Math.pow(0.15, dt);
            }

            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ft.life -= dt;
                ft.y -= 28 * dt;
                if (ft.life <= 0) {
                    this.floatingTexts.splice(i, 1);
                }
            }

            for (let i = this.flyingOrbs.length - 1; i >= 0; i--) {
                const o = this.flyingOrbs[i];
                o.t += dt;
                if (o.t >= o.dur) {
                    this.flyingOrbs.splice(i, 1);
                }
            }

            for (let i = this.ringWaves.length - 1; i >= 0; i--) {
                const rw = this.ringWaves[i];
                rw.life -= dt;
                if (rw.life <= 0) {
                    this.ringWaves.splice(i, 1);
                }
            }
        }

        updatePickups(dt, player) {
            const { Physics, CONFIG } = RC;
            const magnetR = CONFIG.PLAYER.PICKUP_MAGNET_RADIUS;
            for (let i = this.pickups.length - 1; i >= 0; i--) {
                const p = this.pickups[i];
                p.life -= dt;
                p.bob += dt * 4;
                p.vx *= Math.pow(0.08, dt);
                p.vy *= Math.pow(0.08, dt);

                const d = Physics.dist(p.x, p.y, player.x, player.y);
                if (d < magnetR) {
                    const pull = (1 - d / magnetR) * 460 + 180;
                    const ang = Physics.angle(p.x, p.y, player.x, player.y);
                    p.vx += Math.cos(ang) * pull * dt * 6;
                    p.vy += Math.sin(ang) * pull * dt * 6;
                }

                p.x += p.vx * dt;
                p.y += p.vy * dt;

                if (p.life <= 0) {
                    this.pickups.splice(i, 1);
                }
            }
        }

        update(dt, player, colony, game) {
            this.updateTimers(dt, game);
            this.updatePickups(dt, player);
        }

        render(ctx, sprites, time) {
            const { RESOURCES } = RC.CONFIG;

            // Render resource nodes
            for (const node of this.nodes) {
                const cfg = RESOURCES[node.type];
                const ratio = node.amount / node.maxAmount;
                const pulse = 0.85 + Math.sin(time * 2.5 + node.pulseOffset) * 0.15;

                ctx.save();
                ctx.translate(node.x, node.y);

                // Ground glow
                const grad = ctx.createRadialGradient(0, 0, 4, 0, 0, node.radius * 1.7);
                grad.addColorStop(0, cfg.glow);
                grad.addColorStop(1, 'rgba(0,0,0,0)');
                ctx.fillStyle = grad;
                ctx.beginPath();
                ctx.arc(0, 0, node.radius * 1.7, 0, Math.PI * 2);
                ctx.fill();

                if (node.type === 'crystal' && sprites.crystal && sprites.crystal.complete) {
                    const sz = node.radius * 2.1 * (0.65 + 0.35 * ratio);
                    ctx.globalAlpha = 0.92;
                    ctx.drawImage(sprites.crystal, -sz * 0.5, -sz * 0.5, sz, sz);
                } else {
                    ctx.scale(0.65 + 0.35 * ratio, 0.65 + 0.35 * ratio);
                    ctx.beginPath();
                    node.facets.forEach((pt, idx) => {
                        if (idx === 0) ctx.moveTo(pt.x, pt.y);
                        else ctx.lineTo(pt.x, pt.y);
                    });
                    ctx.closePath();

                    if (node.type === 'ore') {
                        ctx.fillStyle = node.hitFlash > 0 ? '#fde68a' : '#78350f';
                        ctx.strokeStyle = '#f59e0b';
                    } else if (node.type === 'biomass') {
                        ctx.fillStyle = node.hitFlash > 0 ? '#a7f3d0' : '#064e3b';
                        ctx.strokeStyle = '#10b981';
                    } else {
                        ctx.fillStyle = node.hitFlash > 0 ? '#ede9fe' : '#5b21b6';
                        ctx.strokeStyle = '#c084fc';
                    }
                    ctx.lineWidth = 2.5;
                    ctx.fill();
                    ctx.stroke();

                    // Inner gleam
                    ctx.fillStyle = cfg.color;
                    ctx.globalAlpha = 0.55 * pulse;
                    ctx.beginPath();
                    ctx.arc(-3, -3, node.radius * 0.38, 0, Math.PI * 2);
                    ctx.fill();
                }

                // Remaining indicator arc if partially mined
                if (ratio < 0.99) {
                    ctx.globalAlpha = 0.85;
                    ctx.strokeStyle = cfg.color;
                    ctx.lineWidth = 3;
                    ctx.beginPath();
                    ctx.arc(0, 0, node.radius + 6, -Math.PI * 0.5, -Math.PI * 0.5 + Math.PI * 2 * ratio);
                    ctx.stroke();
                }

                ctx.restore();
            }

            // Render pickups
            for (const p of this.pickups) {
                const cfg = RESOURCES[p.type];
                const yOff = Math.sin(p.bob) * 3;
                ctx.save();
                ctx.translate(p.x, p.y + yOff);
                ctx.fillStyle = cfg.glow;
                ctx.beginPath();
                ctx.arc(0, 0, 12, 0, Math.PI * 2);
                ctx.fill();

                ctx.fillStyle = cfg.color;
                ctx.strokeStyle = '#ffffff';
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(0, 0, 6, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
                ctx.restore();
            }

            // Render expanding shockwave rings
            for (const rw of this.ringWaves) {
                const prog = 1 - Math.max(0, rw.life / rw.maxLife);
                const r = rw.startR + (rw.maxR - rw.startR) * prog;
                ctx.globalAlpha = Math.max(0, (1 - prog) * 0.78);
                ctx.strokeStyle = rw.color;
                ctx.lineWidth = rw.lineWidth * (1 - prog * 0.5);
                ctx.beginPath();
                ctx.arc(rw.x, rw.y, r, 0, Math.PI * 2);
                ctx.stroke();
            }

            // Render siphoned / deposited transfer orbs
            for (const o of this.flyingOrbs) {
                if (o.t < 0) continue;
                const p = Math.min(1, o.t / o.dur);
                const ease = p * (2 - p);
                const arc = Math.sin(p * Math.PI) * o.arcOffset;
                const ox = o.x1 + (o.x2 - o.x1) * ease + o.nx * arc;
                const oy = o.y1 + (o.y2 - o.y1) * ease + o.ny * arc;
                ctx.globalAlpha = 0.28;
                ctx.fillStyle = o.color;
                ctx.beginPath();
                ctx.arc(ox, oy, o.size * 1.9, 0, Math.PI * 2);
                ctx.fill();

                ctx.globalAlpha = 0.95;
                ctx.fillStyle = '#ffffff';
                ctx.beginPath();
                ctx.arc(ox, oy, o.size * 0.55, 0, Math.PI * 2);
                ctx.fill();
            }

            // Render particles
            for (const pt of this.particles) {
                const alpha = Math.max(0, pt.life / pt.maxLife);
                ctx.globalAlpha = alpha;
                ctx.fillStyle = pt.color;
                ctx.beginPath();
                ctx.arc(pt.x, pt.y, pt.size, 0, Math.PI * 2);
                ctx.fill();
            }
            ctx.globalAlpha = 1;
        }

        renderFloatingTexts(ctx) {
            ctx.save();
            ctx.font = 'bold 13px "Segoe UI", system-ui, sans-serif';
            ctx.textAlign = 'center';
            for (const ft of this.floatingTexts) {
                const alpha = Math.min(1, (ft.life / ft.maxLife) * 1.4);
                ctx.globalAlpha = alpha;
                ctx.fillStyle = 'rgba(2, 6, 23, 0.75)';
                ctx.fillText(ft.text, ft.x + 1, ft.y + 1);
                ctx.fillStyle = ft.color;
                ctx.fillText(ft.text, ft.x, ft.y);
            }
            ctx.restore();
        }
    }

    /**
     * Centralized Resource Management System
     * Owns the three main colony survival resources (Food, Energy, Population)
     * plus construction materials (Ore, Crystal, Biomass) and enforces all
     * capacities, production rates, consumption rates, and interdependencies.
     */
    class CentralResourceSystem {
        constructor() {
            this.onChange = null;
            this.reset();
        }

        reset(startingMaterials = { ore: 100, crystal: 25, biomass: 25 }, colonyConfig = null) {
            const cr = RC.CONFIG.COLONY_RESOURCES;
            const cfg = colonyConfig || {};
            this.colonyConfig = {
                initialPop: cfg.initialPop ?? cr.population.initial,
                initialFood: cfg.initialFood ?? cr.food.initial,
                initialEnergy: cfg.initialEnergy ?? cr.energy.initial,
                foodThreshold: cfg.foodThreshold ?? cr.population.minFoodThreshold,
                energyThreshold: cfg.energyThreshold ?? cr.population.minEnergyThreshold,
                popGrowthRate: cfg.popGrowthRate ?? cr.population.growthRateBase,
                popDecayRate: cfg.popDecayRate ?? cr.population.starveLossRate,
                consumptionRampSeconds: cfg.consumptionRampSeconds ?? 0,
                foodConsScale: cfg.foodConsScale ?? 1.0,
                energyConsScale: cfg.energyConsScale ?? 1.0,
                hubFoodProdScale: cfg.hubFoodProdScale ?? 1.0,
                hubEnergyProdScale: cfg.hubEnergyProdScale ?? 1.0,
                storageCapScale: cfg.storageCapScale ?? 1.0
            };

            const capScale = this.colonyConfig.storageCapScale;
            this.materials = {
                ore: startingMaterials.ore || 0,
                crystal: startingMaterials.crystal || 0,
                biomass: startingMaterials.biomass || 0
            };

            this.main = {
                food: {
                    current: this.colonyConfig.initialFood,
                    max: Math.max(40, Math.round(120 * capScale)),
                    productionRate: 0,
                    consumptionRate: 0,
                    netRate: 0,
                    status: 'balanced'
                },
                energy: {
                    current: this.colonyConfig.initialEnergy,
                    max: Math.max(50, Math.round(150 * capScale)),
                    productionRate: 0,
                    consumptionRate: 0,
                    netRate: 0,
                    status: 'balanced'
                },
                population: {
                    current: this.colonyConfig.initialPop,
                    exact: this.colonyConfig.initialPop,
                    max: 12,
                    productionRate: 0,
                    consumptionRate: 0,
                    netRate: 0,
                    status: 'balanced'
                }
            };

            this.operationalEfficiency = 1.0;
            this.workforceEfficiency = 1.0;
            this.solarEfficiency = 1.0;
            this.foodWeatherEfficiency = 1.0;
            this.isBrownout = false;
            this._lastFoodWarn = -100;
            this._lastEnergyWarn = -100;
        }

        addMaterial(type, amount) {
            if (!this.materials.hasOwnProperty(type)) return;
            this.materials[type] = Math.round((this.materials[type] + amount) * 10) / 10;

            // Harvesting/depositing Biomass supplements Food; Crystal supplements Energy reserve
            if (type === 'biomass' && amount > 0) {
                const ratio = RC.CONFIG.COLONY_RESOURCES.food.biomassToFoodRatio;
                this.main.food.current = Math.min(this.main.food.max, this.main.food.current + amount * ratio);
            } else if (type === 'crystal' && amount > 0) {
                const eRatio = RC.CONFIG.COLONY_RESOURCES.energy.crystalToEnergyRatio;
                this.main.energy.current = Math.min(this.main.energy.max, this.main.energy.current + amount * eRatio);
            }
            if (this.onChange) this.onChange();
        }

        canAfford(cost) {
            return (
                this.materials.ore >= (cost.ore || 0) &&
                this.materials.crystal >= (cost.crystal || 0) &&
                this.materials.biomass >= (cost.biomass || 0)
            );
        }

        spend(cost) {
            if (!this.canAfford(cost)) return false;
            this.materials.ore -= cost.ore || 0;
            this.materials.crystal -= cost.crystal || 0;
            this.materials.biomass -= cost.biomass || 0;
            if (this.onChange) this.onChange();
            return true;
        }

        update(dt, buildings, isNight, hazards, game) {
            const { BUILDINGS, COLONY_RESOURCES } = RC.CONFIG;
            const { food, energy, population } = this.main;
            const wMod = (hazards && hazards.weatherModifiers) || { solarMult: 1, foodMult: 1, energyConsMult: 1 };
            const mMod = (hazards && hazards.missionEventModifiers) || { energyProdMult: 1, energyConsMult: 1, foodProdMult: 1 };
            const solarMult = typeof wMod.solarMult === 'number' ? wMod.solarMult : 1.0;
            const foodWeatherMult = typeof wMod.foodMult === 'number' ? wMod.foodMult : 1.0;
            const eventEnergyProdMult = typeof mMod.energyProdMult === 'number' ? mMod.energyProdMult : 1.0;
            const eventEnergyConsMult = typeof mMod.energyConsMult === 'number' ? mMod.energyConsMult : 1.0;
            const eventFoodProdMult = typeof mMod.foodProdMult === 'number' ? mMod.foodProdMult : 1.0;
            this.solarEfficiency = solarMult;
            this.foodWeatherEfficiency = foodWeatherMult;

            // 1. Aggregate capacities, production, and operational draw from all active buildings
            let foodMax = 0;
            let foodProd = 0;
            let energyMax = 0;
            let energyProd = 0;
            let buildingEnergyCons = 0;
            let popMax = 0;
            const isDualTerritory = !!(game && game.currentLevel &&
                (game.currentLevel.mode === 'expansion_outpost' || game.currentLevel.mode === 'ultimate_survival'));

            for (const b of buildings) {
                if (isDualTerritory && b.x > 640) continue; // East territory buildings supply Secondary Outpost
                const def = BUILDINGS[b.type];
                if (!def) continue;
                const lvScale = 1 + (b.level - 1) * 0.35;

                if (def.foodCap) foodMax += Math.round(def.foodCap * lvScale);
                if (def.foodProd) {
                    const fScale = b.type === 'hub' ? this.colonyConfig.hubFoodProdScale : 1.0;
                    foodProd += def.foodProd * lvScale * fScale;
                }

                if (def.energyCap) energyMax += Math.round(def.energyCap * lvScale);
                if (def.energyProd) {
                    const eBase = isNight && typeof def.energyNightProd === 'number'
                        ? def.energyNightProd
                        : def.energyProd;
                    const eScale = b.type === 'hub' ? this.colonyConfig.hubEnergyProdScale : 1.0;
                    const weatherSolarScale = b.type === 'solar'
                        ? solarMult
                        : b.type === 'hub'
                            ? (0.55 + 0.45 * solarMult)
                            : 1.0;
                    energyProd += eBase * lvScale * eScale * weatherSolarScale;
                }
                if (def.energyCons) buildingEnergyCons += def.energyCons;

                if (def.popCap) popMax += Math.round(def.popCap * (b.type === 'hub' ? (1 + (b.level - 1) * 0.5) : lvScale));
            }

            const capScale = this.colonyConfig.storageCapScale || 1.0;
            food.max = Math.max(40, Math.round(foodMax * capScale));
            energy.max = Math.max(50, Math.round(energyMax * capScale));
            population.max = Math.max(4, popMax);

            // 2. Population workforce multiplier (healthy extra colonists boost production/operations)
            const currentPop = Math.max(0, population.current);
            this.workforceEfficiency = 1 + Math.min(0.35, Math.max(0, currentPop - 4) * 0.025);

            // Gradual consumption ramp (e.g. Level 1 gently introduces resource consumption)
            const rampSec = this.colonyConfig.consumptionRampSeconds || 0;
            const rampFactor = rampSec > 0 && game
                ? RC.Physics.clamp(0.45 + 0.55 * (game.elapsedTime / rampSec), 0.45, 1.0)
                : 1.0;

            // 3. Calculate Energy consumption (buildings + colonist life support + storm filtration)
            const baseStormFactor = hazards && hazards.stormIntensity > 0.25 ? 1.2 : 1.0;
            const stormFactor = Math.max(baseStormFactor, wMod.energyConsMult || 1.0);
            const popEnergyCons = currentPop * COLONY_RESOURCES.energy.perPopConsumption * this.colonyConfig.energyConsScale;
            const totalEnergyCons = (buildingEnergyCons + popEnergyCons) * stormFactor * eventEnergyConsMult * rampFactor;
            energyProd *= eventEnergyProdMult;

            energy.productionRate = energyProd;
            energy.consumptionRate = totalEnergyCons;
            energy.netRate = energyProd - totalEnergyCons;

            // Update Energy store & track passive tank-cap overflow waste
            const rawNextE = energy.current + energy.netRate * dt;
            const spillE = rawNextE > energy.max ? (rawNextE - energy.max) : 0;
            energy.current = RC.Physics.clamp(rawNextE, 0, energy.max);

            // Energy supports colony operations: brownout occurs if reserve hits 0 while under-producing
            this.isBrownout = energy.current <= 0.1 && energyProd < totalEnergyCons;
            this.operationalEfficiency = this.isBrownout
                ? RC.Physics.clamp(energyProd / Math.max(0.1, totalEnergyCons), 0.35, 1.0)
                : 1.0;

            // 4. Calculate Food production & consumption (Food supports population survival)
            const effectiveFoodProd = foodProd * this.operationalEfficiency * this.workforceEfficiency * foodWeatherMult * eventFoodProdMult;
            const foodCons = currentPop * COLONY_RESOURCES.food.perPopConsumption * this.colonyConfig.foodConsScale * rampFactor;

            food.productionRate = effectiveFoodProd;
            food.consumptionRate = foodCons;
            food.netRate = effectiveFoodProd - foodCons;

            const rawNextF = food.current + food.netRate * dt;
            const spillF = rawNextF > food.max ? (rawNextF - food.max) : 0;
            food.current = RC.Physics.clamp(rawNextF, 0, food.max);
            if ((spillE > 0 || spillF > 0) && game && game.recordResourceWaste && game.elapsedTime > 2) {
                game.recordResourceWaste(spillE + spillF, 0.55);
            }

            // 5. Gradual, deterministic Population update driven by Food & Energy availability and level config
            const popCfg = this.colonyConfig;
            const hasSufficientFood = food.current >= popCfg.foodThreshold;
            const hasSufficientEnergy = energy.current >= popCfg.energyThreshold;

            let popProd = 0;
            let popCons = 0;

            if (food.current <= 0.05 || energy.current <= 0.05) {
                // Insufficient Food or Energy: population gradually decreases at deterministic rate
                if (food.current <= 0.05) popCons += popCfg.popDecayRate;
                if (energy.current <= 0.05) popCons += popCfg.popDecayRate * 0.75;
            } else if (hasSufficientFood && hasSufficientEnergy && population.exact < population.max) {
                // Sufficient resources: population grows gradually according to level configuration
                popProd = popCfg.popGrowthRate;
            }
            // Otherwise (at pop cap or in low-buffer state): population remains stable (popProd = 0, popCons = 0)

            population.productionRate = popProd;
            population.consumptionRate = popCons;
            population.netRate = popProd - popCons;

            const prevPopInt = population.current;
            population.exact = RC.Physics.clamp(population.exact + population.netRate * dt, 0, population.max);
            population.current = RC.Physics.clamp(Math.round(population.exact), 0, population.max);

            if (game && game.elapsedTime > 2) {
                if (population.current > prevPopInt && game.colony.hub) {
                    game.resources.addFloatingText(game.colony.hub.x, game.colony.hub.y - 42, '+1 Colonist', '#38bdf8');
                } else if (population.current < prevPopInt && game.colony.hub) {
                    game.resources.addFloatingText(game.colony.hub.x, game.colony.hub.y - 42, '-1 Colonist!', '#f43f5e');
                }

                if (food.current <= 0.1 && game.elapsedTime - this._lastFoodWarn > 14) {
                    this._lastFoodWarn = game.elapsedTime;
                    game.ui.showToast('⚠ Food Depleted! Build Oxygen/Bio-Domes or harvest Biomass!', 'danger');
                    game.audio.play('alarm');
                }
                if (this.isBrownout && game.elapsedTime - this._lastEnergyWarn > 14) {
                    this._lastEnergyWarn = game.elapsedTime;
                    game.ui.showToast('⚡ Energy Blackout! Build Solar Arrays or Crystal Reactors!', 'danger');
                    game.audio.play('alarm');
                }
            }

            // 6. Update status flags for HUD indicators
            food.status = food.current <= 0.1 ? 'critical' : food.current < food.max * 0.2 ? 'low' : food.netRate >= 0 ? 'surplus' : 'balanced';
            energy.status = this.isBrownout ? 'critical' : energy.current < energy.max * 0.2 ? 'low' : energy.netRate >= 0 ? 'surplus' : 'balanced';
            population.status = popCons > 0 ? 'critical' : population.current >= population.max ? 'surplus' : popProd > 0 ? 'surplus' : 'balanced';
        }
    }

    RC.CentralResourceSystem = CentralResourceSystem;
    RC.ResourceManager = ResourceManager;
})();
