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

        resolveCircleCircle(mover, obstacle, pushMoverOnly = true) {
            const dx = mover.x - obstacle.x;
            const dy = mover.y - obstacle.y;
            const minDist = mover.radius + obstacle.radius;
            const dSq = dx * dx + dy * dy;
            if (dSq >= minDist * minDist) return false;

            const d = Math.sqrt(dSq) || 0.001;
            const overlap = minDist - d;
            const nx = dx / d;
            const ny = dy / d;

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
        }
    };

    RC.Physics = Physics;
})();
