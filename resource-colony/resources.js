/**
 * resources.js
 * Resource nodes (Ore, Crystal, Biomass), magnetic pickups, mining particles, and floating feedback text.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class ResourceManager {
        constructor() {
            this.nodes = [];
            this.pickups = [];
            this.particles = [];
            this.floatingTexts = [];
            this.respawnQueue = [];
        }

        reset() {
            this.nodes = [];
            this.pickups = [];
            this.particles = [];
            this.floatingTexts = [];
            this.respawnQueue = [];
        }

        spawnNode(type, x, y, amount = 120) {
            const radius = type === 'crystal' ? 24 : type === 'ore' ? 26 : 21;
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
            } else if (collector === 'colony' && game && game.colony) {
                game.colony.addResource(node.type, taken);
                game.storage.incrementStats({ totalResourcesMined: taken });
                if (Math.random() < 0.35) {
                    this.addFloatingText(node.x, node.y - 18, `+${Math.round(taken)} ${cfg.name.split(' ')[0]}`, cfg.color);
                }
            }

            if (node.amount <= 0) {
                this.spawnBurst(node.x, node.y, cfg.color, 14, 150);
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
            for (let i = 0; i < count; i++) {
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

        addFloatingText(x, y, text, color = '#f8fafc') {
            this.floatingTexts.push({
                x,
                y,
                text,
                color,
                life: 1.05,
                maxLife: 1.05
            });
        }

        update(dt, player, colony, game) {
            const { Physics, CONFIG } = RC;

            // Update nodes flash
            for (const node of this.nodes) {
                if (node.hitFlash > 0) node.hitFlash = Math.max(0, node.hitFlash - dt);
            }

            // Respawn depleted nodes in clear spots so maps never soft-lock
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

            // Update pickups (damping + magnet pull toward player)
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

                if (d < player.radius + p.radius + 6) {
                    colony.addResource(p.type, p.amount);
                    game.storage.incrementStats({ totalResourcesMined: p.amount });
                    const cfg = CONFIG.RESOURCES[p.type];
                    this.addFloatingText(p.x, p.y - 10, `+${Math.round(p.amount)}`, cfg.color);
                    game.audio.play('pickup');
                    this.pickups.splice(i, 1);
                    continue;
                }

                if (p.life <= 0) {
                    this.pickups.splice(i, 1);
                }
            }

            // Update particles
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

            // Update floating texts
            for (let i = this.floatingTexts.length - 1; i >= 0; i--) {
                const ft = this.floatingTexts[i];
                ft.life -= dt;
                ft.y -= 28 * dt;
                if (ft.life <= 0) {
                    this.floatingTexts.splice(i, 1);
                }
            }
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

    RC.ResourceManager = ResourceManager;
})();
