/**
 * physics.js
 * 2D geometry, collision detection/resolution, steering separation, and spatial helpers.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    const Physics = {
        clamp(val, min, max) {
            return val < min ? min : val > max ? max : val;
        },

        lerp(a, b, t) {
            return a + (b - a) * t;
        },

        distSq(x1, y1, x2, y2) {
            const dx = x2 - x1;
            const dy = y2 - y1;
            return dx * dx + dy * dy;
        },

        dist(x1, y1, x2, y2) {
            return Math.hypot(x2 - x1, y2 - y1);
        },

        angle(x1, y1, x2, y2) {
            return Math.atan2(y2 - y1, x2 - x1);
        },

        circleOverlap(a, b) {
            const r = a.radius + b.radius;
            return this.distSq(a.x, a.y, b.x, b.y) < r * r;
        },

        rectOverlap(a, b) {
            return (
                Math.abs(a.x - b.x) < (a.w + b.w) * 0.5 &&
                Math.abs(a.y - b.y) < (a.h + b.h) * 0.5
            );
        },

        circleRectOverlap(circle, rect) {
            const halfW = rect.w * 0.5;
            const halfH = rect.h * 0.5;
            const closestX = this.clamp(circle.x, rect.x - halfW, rect.x + halfW);
            const closestY = this.clamp(circle.y, rect.y - halfH, rect.y + halfH);
            const dx = circle.x - closestX;
            const dy = circle.y - closestY;
            return dx * dx + dy * dy < circle.radius * circle.radius;
        },

        resolveCircleCircle(mover, obstacle, pushMoverOnly = true) {
            const dx = mover.x - obstacle.x;
            const dy = mover.y - obstacle.y;
            const minDist = mover.radius + obstacle.radius;
            const dSq = dx * dx + dy * dy;
            if (dSq >= minDist * minDist) return false;

            let nx = 1;
            let ny = 0;
            let overlap = minDist;
            if (dSq > 1e-8) {
                const d = Math.sqrt(dSq);
                overlap = minDist - d;
                nx = dx / d;
                ny = dy / d;
            }

            if (pushMoverOnly) {
                mover.x += nx * overlap;
                mover.y += ny * overlap;
            } else {
                mover.x += nx * overlap * 0.5;
                mover.y += ny * overlap * 0.5;
                obstacle.x -= nx * overlap * 0.5;
                obstacle.y -= ny * overlap * 0.5;
            }
            return true;
        },

        resolveCircleRect(circle, rect) {
            const halfW = rect.w * 0.5;
            const halfH = rect.h * 0.5;
            const closestX = this.clamp(circle.x, rect.x - halfW, rect.x + halfW);
            const closestY = this.clamp(circle.y, rect.y - halfH, rect.y + halfH);

            const dx = circle.x - closestX;
            const dy = circle.y - closestY;
            const dSq = dx * dx + dy * dy;

            if (dSq >= circle.radius * circle.radius) return false;

            const d = Math.sqrt(dSq);
            if (d > 0.0001) {
                const overlap = circle.radius - d;
                circle.x += (dx / d) * overlap;
                circle.y += (dy / d) * overlap;
            } else {
                // Center is inside rect: push out along shallowest axis
                const leftPen = circle.x - (rect.x - halfW);
                const rightPen = rect.x + halfW - circle.x;
                const topPen = circle.y - (rect.y - halfH);
                const bottomPen = rect.y + halfH - circle.y;
                const minPen = Math.min(leftPen, rightPen, topPen, bottomPen);
                if (minPen === leftPen) circle.x = rect.x - halfW - circle.radius;
                else if (minPen === rightPen) circle.x = rect.x + halfW + circle.radius;
                else if (minPen === topPen) circle.y = rect.y - halfH - circle.radius;
                else circle.y = rect.y + halfH + circle.radius;
            }
            return true;
        },

        clampToWorld(entity, worldWidth, worldHeight, margin = 10) {
            const pad = entity.radius + margin;
            entity.x = this.clamp(entity.x, pad, worldWidth - pad);
            entity.y = this.clamp(entity.y, pad, worldHeight - pad);
        },

        separateGroup(entities, radiusFactor = 1.0) {
            for (let i = 0; i < entities.length; i++) {
                const a = entities[i];
                for (let j = i + 1; j < entities.length; j++) {
                    const b = entities[j];
                    const minD = (a.radius + b.radius) * radiusFactor;
                    const dx = b.x - a.x;
                    const dy = b.y - a.y;
                    const dSq = dx * dx + dy * dy;
                    if (dSq > 0 && dSq < minD * minD) {
                        const d = Math.sqrt(dSq);
                        const push = (minD - d) * 0.35;
                        const nx = dx / d;
                        const ny = dy / d;
                        a.x -= nx * push;
                        a.y -= ny * push;
                        b.x += nx * push;
                        b.y += ny * push;
                    }
                }
            }
        },

        resolveAllCollisions(game) {
            const { WIDTH, HEIGHT } = RC.CONFIG.WORLD;
            const { player, colony, hazards, resources, obstacles } = game;

            // 1. Player-to-obstacle, Player-to-colony-building, Player-to-resource-node, & map bounds
            for (let pass = 0; pass < 2; pass++) {
                for (const obs of obstacles) {
                    this.resolveCircleCircle(player, obs, true);
                }
                for (const b of colony.buildings) {
                    this.resolveCircleCircle(player, b, true);
                }
                for (const node of resources.nodes) {
                    this.resolveCircleCircle(player, node, true);
                }
                if (hazards && hazards.blockedRoutes) {
                    for (const route of hazards.blockedRoutes) {
                        if (route.state === 'blocked') {
                            this.resolveCircleRect(player, route);
                        }
                    }
                }
                this.clampToWorld(player, WIDTH, HEIGHT, 10);
            }

            // 1b. Player-to-Moving-Hazard collision detection & knockback response
            if (hazards && hazards.movingHazards) {
                for (const mh of hazards.movingHazards) {
                    if (this.circleOverlap(player, mh)) {
                        this.resolveCircleCircle(player, mh, true);
                        const kbAng = this.angle(mh.x, mh.y, player.x, player.y);
                        player.vx = Math.cos(kbAng) * 285;
                        player.vy = Math.sin(kbAng) * 285;
                        player.takeDamage(mh.damage, game, 0.7);
                        this.clampToWorld(player, WIDTH, HEIGHT, 10);
                    }
                }
            }

            // 2. Enemy-to-obstacle, Enemy-to-building, World bounds & Enemy separation
            for (const e of hazards.enemies) {
                this.clampToWorld(e, WIDTH, HEIGHT, 6);
                for (const obs of obstacles) {
                    this.resolveCircleCircle(e, obs, true);
                }
                for (const b of colony.buildings) {
                    this.resolveCircleCircle(e, b, true);
                }
            }
            this.separateGroup(hazards.enemies, 0.95);

            // 3. Player projectile collisions (vs obstacles & enemies)
            this._resolveFriendlyProjectiles(player.projectiles, '#38bdf8', '#67e8f9', game);

            // 4. Colony turret projectile collisions (vs obstacles & enemies)
            this._resolveFriendlyProjectiles(colony.projectiles, null, null, game);

            // 5. Enemy projectile collisions (vs player & colony buildings)
            for (let i = hazards.enemyProjectiles.length - 1; i >= 0; i--) {
                const p = hazards.enemyProjectiles[i];
                if (this.circleOverlap(p, player)) {
                    player.takeDamage(p.damage, game);
                    hazards.enemyProjectiles.splice(i, 1);
                    continue;
                }
                let hitBld = false;
                for (const b of [...colony.buildings]) {
                    if (this.circleOverlap(p, b)) {
                        colony.damageBuilding(b, p.damage, game);
                        hitBld = true;
                        break;
                    }
                }
                if (hitBld) {
                    hazards.enemyProjectiles.splice(i, 1);
                }
            }
        },

        _resolveFriendlyProjectiles(list, obsBurstColor, enemyBurstColor, game) {
            const { obstacles, hazards, resources } = game;
            for (let i = list.length - 1; i >= 0; i--) {
                const p = list[i];
                let hit = false;
                for (const obs of obstacles) {
                    if (this.circleOverlap(p, obs)) {
                        resources.spawnBurst(p.x, p.y, obsBurstColor || p.color, 4, 65);
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    list.splice(i, 1);
                    continue;
                }
                for (const enemy of hazards.enemies) {
                    if (this.circleOverlap(p, enemy)) {
                        hazards.damageEnemy(enemy, p.damage, game, 1.05, p.vx, p.vy);
                        resources.spawnBurst(p.x, p.y, enemyBurstColor || p.color, 5, 90);
                        hit = true;
                        break;
                    }
                }
                if (hit) {
                    list.splice(i, 1);
                }
            }
        }
    };

    RC.Physics = Physics;
})();
