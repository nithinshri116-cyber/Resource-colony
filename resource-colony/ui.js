/**
 * ui.js
 * Manages HUD telemetry, build hotbar, inspector card, minimap, campaign menu,
 * field manual, settings, pause, and victory/defeat modals.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    class UIManager {
        constructor(game) {
            this.game = game;
            this.els = {};
            this.toastTimeout = null;
            this._cacheElements();
            this._bindEvents();
            this.renderLevelSelect();
            this.syncSettingsUI();
            this.syncMenuTelemetry();
            if (this.game.resourceSystem) {
                this.game.resourceSystem.onChange = () => {
                    if (this.game.state === 'playing' || this.game.state === 'paused') {
                        this.updateHUD();
                    }
                };
            }
        }

        _cacheElements() {
            const ids = [
                'screen-menu', 'screen-gameover', 'screen-pause', 'modal-settings', 'modal-manual', 'modal-levels',
                'btn-play', 'btn-play-sub', 'btn-open-levels', 'btn-close-levels', 'btn-menu-sound',
                'menu-sound-icon', 'menu-sound-state', 'menu-sound-led', 'menu-diff-badge',
                'menu-stat-sectors', 'menu-stat-mined', 'menu-stat-kills',
                'level-grid', 'hud', 'hud-ore', 'hud-crystal', 'hud-biomass', 'hud-cargo', 'hud-cargo-pill',
                'hud-food-card', 'hud-food-val', 'hud-food-bar', 'hud-food-rate', 'hud-food-warn',
                'hud-energy-card', 'hud-energy-val', 'hud-energy-bar', 'hud-energy-rate', 'hud-energy-warn',
                'hud-pop-card', 'hud-pop-val', 'hud-pop-bar', 'hud-pop-rate', 'hud-pop-warn',
                'hud-hp-bar', 'hud-hp-text',
                'hud-o2-bar', 'hud-o2-text', 'hud-o2-zone', 'hud-hub-card', 'hud-hub-bar', 'hud-hub-text', 'hud-hub-warn',
                'hud-score', 'hud-timer-label', 'hud-timer', 'hud-objective', 'hud-warning-strip', 'hud-warning-text',
                'hud-cycle-icon', 'hud-cycle-label', 'hud-wave-label', 'hud-sector-name',
                'btn-call-wave', 'btn-pause', 'btn-mute', 'btn-suit-upgrade', 'suit-upgrade-label',
                'build-hotbar', 'inspector-panel', 'inspector-title', 'inspector-level',
                'inspector-hp', 'inspector-desc', 'btn-upgrade-bld', 'btn-repair-bld', 'btn-demolish-bld',
                'touch-joystick', 'touch-stick-knob', 'btn-touch-mine', 'btn-touch-fire', 'btn-touch-dash',
                'toast-banner', 'gameover-title', 'gameover-subtitle',
                'gameover-stats', 'btn-next-level', 'btn-retry-level', 'btn-gameover-menu',
                'btn-open-manual', 'btn-open-settings', 'btn-close-manual', 'btn-close-settings',
                'btn-resume', 'btn-restart-pause', 'btn-quit-pause',
                'setting-master', 'setting-sfx', 'setting-music', 'setting-shake', 'setting-grid',
                'setting-difficulty', 'btn-reset-save'
            ];
            for (const id of ids) {
                this.els[id] = document.getElementById(id);
            }
        }

        _bindEvents() {
            this.els['btn-pause'].addEventListener('click', () => this.game.togglePause());
            this.els['btn-mute'].addEventListener('click', () => this.toggleSoundMute());
            this.els['btn-menu-sound'].addEventListener('click', () => this.toggleSoundMute());

            this.els['btn-play'].addEventListener('click', () => {
                this.game.audio.unlock();
                this.game.audio.play('build');
                const targetSector = this.game.storage.data.unlockedLevel || 1;
                this.game.startLevel(targetSector);
            });

            this.els['btn-open-levels'].addEventListener('click', () => {
                this.renderLevelSelect();
                this.toggleModal('modal-levels', true);
            });
            this.els['btn-close-levels'].addEventListener('click', () => this.toggleModal('modal-levels', false));

            this.els['btn-call-wave'].addEventListener('click', () => {
                this.game.hazards.callWaveEarly(this.game);
            });

            this.els['btn-suit-upgrade'].addEventListener('click', () => {
                this.game.player.upgradeSuit(this.game.colony, this.game);
            });

            this.els['btn-upgrade-bld'].addEventListener('click', () => {
                const b = this.game.colony.getSelectedBuilding();
                if (b) this.game.colony.upgradeBuilding(b, this.game);
            });

            this.els['btn-repair-bld'].addEventListener('click', () => {
                const b = this.game.colony.getSelectedBuilding();
                if (!b || b.hp >= b.maxHp) return;
                const costOre = Math.max(4, Math.ceil((b.maxHp - b.hp) * 0.08));
                if (this.game.colony.spend({ ore: costOre })) {
                    b.hp = b.maxHp;
                    this.game.resources.addFloatingText(b.x, b.y - 24, 'Repaired!', '#34d399');
                    this.game.audio.play('build');
                } else {
                    this.game.audio.play('error');
                    this.showToast(`Need ${costOre} Ore for instant field repair`, 'warning');
                }
            });

            this.els['btn-demolish-bld'].addEventListener('click', () => {
                const b = this.game.colony.getSelectedBuilding();
                if (b) this.game.colony.demolishBuilding(b, this.game);
            });

            // Modals & Screens
            this.els['btn-open-manual'].addEventListener('click', () => this.toggleModal('modal-manual', true));
            this.els['btn-close-manual'].addEventListener('click', () => this.toggleModal('modal-manual', false));
            this.els['btn-open-settings'].addEventListener('click', () => this.toggleModal('modal-settings', true));
            this.els['btn-close-settings'].addEventListener('click', () => this.toggleModal('modal-settings', false));

            this.els['btn-resume'].addEventListener('click', () => this.game.togglePause(false));
            this.els['btn-restart-pause'].addEventListener('click', () => {
                this.toggleModal('screen-pause', false);
                this.game.startLevel(this.game.currentLevel.id);
            });
            this.els['btn-quit-pause'].addEventListener('click', () => this.game.returnToMenu());

            this.els['btn-retry-level'].addEventListener('click', () => {
                this.toggleModal('screen-gameover', false);
                this.game.startLevel(this.game.currentLevel.id);
            });
            this.els['btn-next-level'].addEventListener('click', () => {
                this.toggleModal('screen-gameover', false);
                const nextId = Number(this.game.currentLevel.id) + 1;
                if (nextId <= 5) this.game.startLevel(nextId);
                else this.game.startLevel('endless');
            });
            this.els['btn-gameover-menu'].addEventListener('click', () => this.game.returnToMenu());

            // Settings inputs
            this.els['setting-master'].addEventListener('input', (e) => {
                this.game.storage.updateSettings({ masterVolume: parseFloat(e.target.value) });
                this.game.audio.syncVolumes();
                this.syncSettingsUI();
            });
            this.els['setting-sfx'].addEventListener('input', (e) => {
                this.game.storage.updateSettings({ sfxVolume: parseFloat(e.target.value) });
                this.game.audio.syncVolumes();
            });
            this.els['setting-music'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ musicEnabled: e.target.checked });
                this.game.audio.syncVolumes();
            });
            this.els['setting-shake'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ screenShake: e.target.checked });
            });
            this.els['setting-grid'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ showGrid: e.target.checked });
            });
            this.els['setting-difficulty'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ difficulty: e.target.value });
                this.syncMenuTelemetry();
            });
            this.els['btn-reset-save'].addEventListener('click', () => {
                this.game.storage.resetAll();
                this.renderLevelSelect();
                this.syncSettingsUI();
                this.syncMenuTelemetry();
                this.showToast('Campaign progress & settings reset.', 'info');
            });

            this._bindTouchControls();
        }

        _bindTouchControls() {
            const stick = this.els['touch-joystick'];
            const knob = this.els['touch-stick-knob'];
            if (stick && knob) {
                let activeTouchId = null;
                const updateStick = (clientX, clientY) => {
                    const rect = stick.getBoundingClientRect();
                    const cx = rect.left + rect.width * 0.5;
                    const cy = rect.top + rect.height * 0.5;
                    const maxR = rect.width * 0.36;
                    let dx = clientX - cx;
                    let dy = clientY - cy;
                    const dist = Math.hypot(dx, dy);
                    if (dist > maxR) {
                        dx = (dx / dist) * maxR;
                        dy = (dy / dist) * maxR;
                    }
                    knob.style.transform = `translate(${dx}px, ${dy}px)`;
                    this.game.input.touchMoveX = dx / maxR;
                    this.game.input.touchMoveY = dy / maxR;
                };
                const resetStick = () => {
                    activeTouchId = null;
                    knob.style.transform = 'translate(0px, 0px)';
                    this.game.input.touchMoveX = 0;
                    this.game.input.touchMoveY = 0;
                };
                stick.addEventListener('touchstart', (e) => {
                    e.preventDefault();
                    this.game.audio.unlock();
                    if (activeTouchId === null && e.changedTouches.length) {
                        activeTouchId = e.changedTouches[0].identifier;
                        updateStick(e.changedTouches[0].clientX, e.changedTouches[0].clientY);
                    }
                }, { passive: false });
                window.addEventListener('touchmove', (e) => {
                    if (activeTouchId === null) return;
                    for (const t of e.changedTouches) {
                        if (t.identifier === activeTouchId) {
                            updateStick(t.clientX, t.clientY);
                            break;
                        }
                    }
                }, { passive: true });
                window.addEventListener('touchend', (e) => {
                    if (activeTouchId === null) return;
                    for (const t of e.changedTouches) {
                        if (t.identifier === activeTouchId) {
                            resetStick();
                            break;
                        }
                    }
                });
            }

            const bindHold = (el, key) => {
                if (!el) return;
                el.addEventListener('touchstart', (e) => {
                    e.preventDefault();
                    this.game.audio.unlock();
                    this.game.input[key] = true;
                }, { passive: false });
                el.addEventListener('touchend', () => { this.game.input[key] = false; });
                el.addEventListener('touchcancel', () => { this.game.input[key] = false; });
            };
            bindHold(this.els['btn-touch-mine'], 'touchMine');
            bindHold(this.els['btn-touch-fire'], 'touchFire');

            if (this.els['btn-touch-dash']) {
                this.els['btn-touch-dash'].addEventListener('touchstart', (e) => {
                    e.preventDefault();
                    this.game.audio.unlock();
                    this.game.player.triggerDash(this.game.input.touchMoveX || 0, this.game.input.touchMoveY || 0, this.game);
                }, { passive: false });
            }
        }

        toggleSoundMute() {
            this.game.audio.unlock();
            const s = this.game.storage.getSettings();
            const next = s.masterVolume > 0 ? 0 : (this._lastVolume || 0.7);
            if (s.masterVolume > 0) this._lastVolume = s.masterVolume;
            this.game.storage.updateSettings({ masterVolume: next });
            this.game.audio.syncVolumes();
            this.syncSettingsUI();
            if (next > 0) this.game.audio.play('pickup');
        }

        syncSettingsUI() {
            const s = this.game.storage.getSettings();
            const isOn = s.masterVolume > 0;
            this.els['setting-master'].value = s.masterVolume;
            this.els['setting-sfx'].value = s.sfxVolume;
            this.els['setting-music'].checked = s.musicEnabled;
            this.els['setting-shake'].checked = s.screenShake;
            this.els['setting-grid'].checked = s.showGrid;
            this.els['setting-difficulty'].value = s.difficulty;
            this.els['btn-mute'].textContent = isOn ? '🔊' : '🔇';

            if (this.els['menu-sound-state']) {
                this.els['menu-sound-state'].textContent = isOn ? 'ON' : 'OFF';
                this.els['menu-sound-icon'].textContent = isOn ? '🔊' : '🔇';
                this.els['menu-sound-led'].className = `sound-led ${isOn ? 'on' : 'off'}`;
            }
        }

        syncMenuTelemetry() {
            const data = this.game.storage.data;
            const unlocked = data.unlockedLevel || 1;
            const clearedCount = Object.keys(data.completedLevels || {}).filter((k) => k !== 'endless').length;
            const diff = (data.settings && data.settings.difficulty ? data.settings.difficulty : 'normal').toUpperCase();

            if (this.els['btn-play-sub']) {
                this.els['btn-play-sub'].textContent = clearedCount > 0 ? `CONTINUE · SECTOR ${unlocked}` : 'DEPLOY · SECTOR 1';
            }
            if (this.els['menu-diff-badge']) {
                this.els['menu-diff-badge'].textContent = `DIFFICULTY: ${diff}`;
            }
            if (this.els['menu-stat-sectors']) {
                this.els['menu-stat-sectors'].textContent = `${clearedCount} / 5`;
            }
            if (this.els['menu-stat-mined']) {
                this.els['menu-stat-mined'].textContent = Math.floor((data.stats && data.stats.totalResourcesMined) || 0).toLocaleString();
            }
            if (this.els['menu-stat-kills']) {
                this.els['menu-stat-kills'].textContent = Math.floor((data.stats && data.stats.totalEnemiesDefeated) || 0).toLocaleString();
            }
        }

        toggleModal(id, show) {
            const el = this.els[id];
            if (!el) return;
            el.classList.toggle('hidden', !show);
        }

        showMenu() {
            this.renderLevelSelect();
            this.syncMenuTelemetry();
            this.syncSettingsUI();
            this.els['screen-menu'].classList.remove('hidden');
            this.els['hud'].classList.add('hidden');
            this.els['screen-pause'].classList.add('hidden');
            this.els['screen-gameover'].classList.add('hidden');
            this.els['modal-levels'].classList.add('hidden');
        }

        showGameHUD() {
            this.els['screen-menu'].classList.add('hidden');
            this.els['modal-levels'].classList.add('hidden');
            this.els['modal-manual'].classList.add('hidden');
            this.els['modal-settings'].classList.add('hidden');
            this.els['hud'].classList.remove('hidden');
            this.els['screen-pause'].classList.add('hidden');
            this.els['screen-gameover'].classList.add('hidden');
            this.buildHotbar();
        }

        renderLevelSelect() {
            const container = this.els['level-grid'];
            if (!container) return;
            container.innerHTML = '';
            const levels = RC.LevelManager.getLevels();
            const save = this.game.storage.data;

            for (const lvl of levels) {
                const unlocked = this.game.storage.isLevelUnlocked(lvl.id);
                const record = save.completedLevels[String(lvl.id)];
                const card = document.createElement('button');
                card.className = `level-card ${unlocked ? '' : 'locked'}`;
                card.disabled = !unlocked;

                const badges = [];
                if (lvl.hasStorms) badges.push('🌪 Storms');
                if (lvl.hasMeteors) badges.push('☄ Meteors');
                if (lvl.hasVents) badges.push('☣ Vents');
                if (badges.length === 0) badges.push('☀ Standard');

                let recordHtml = '';
                if (lvl.id === 'endless') {
                    recordHtml = save.endlessBest.wave > 0
                        ? `<span class="record-tag">Best: Wave ${save.endlessBest.wave} (${save.endlessBest.score} pts)</span>`
                        : '<span class="record-tag">Endless Survival</span>';
                } else if (record) {
                    const stars = '★'.repeat(record.stars) + '☆'.repeat(3 - record.stars);
                    recordHtml = `<span class="stars">${stars}</span> <span class="record-tag">Best ${record.bestScore}</span>`;
                } else {
                    recordHtml = `<span class="record-tag">${lvl.waves} Waves</span>`;
                }

                card.innerHTML = `
                    <div class="level-card-top">
                        <span class="level-title">${lvl.name}</span>
                        <span class="level-status">${unlocked ? (record ? 'CLEARED' : 'READY') : '🔒 LOCKED'}</span>
                    </div>
                    <p class="level-sub">${lvl.subtitle}</p>
                    <div class="level-meta">
                        <span class="hazard-tags">${badges.join(' · ')}</span>
                        <div>${recordHtml}</div>
                    </div>
                `;

                if (unlocked) {
                    card.addEventListener('click', () => {
                        this.game.audio.unlock();
                        this.game.startLevel(lvl.id);
                    });
                }
                container.appendChild(card);
            }
        }

        buildHotbar() {
            const bar = this.els['build-hotbar'];
            bar.innerHTML = '';
            const levelId = this.game.currentLevel ? this.game.currentLevel.id : 1;

            for (const def of Object.values(RC.CONFIG.BUILDINGS)) {
                if (!def.buildable) continue;
                const locked = levelId !== 'endless' && def.unlockLevel > Number(levelId);
                const btn = document.createElement('button');
                btn.className = `hotbar-btn ${locked ? 'locked' : ''}`;
                btn.dataset.buildType = def.id;
                btn.title = `${def.name} (${def.hotkey}) — ${def.description}`;

                const costParts = [];
                if (def.cost.ore) costParts.push(`<span class="c-ore">◆${def.cost.ore}</span>`);
                if (def.cost.crystal) costParts.push(`<span class="c-cry">❖${def.cost.crystal}</span>`);
                if (def.cost.biomass) costParts.push(`<span class="c-bio">✦${def.cost.biomass}</span>`);

                btn.innerHTML = `
                    <span class="hotkey-badge">${def.hotkey}</span>
                    <span class="bld-name">${def.name}</span>
                    <span class="bld-cost">${locked ? `Sec ${def.unlockLevel}` : costParts.join(' ')}</span>
                `;

                if (!locked) {
                    btn.addEventListener('click', () => {
                        this.game.toggleBuildMode(def.id);
                    });
                }
                bar.appendChild(btn);
            }
        }

        showToast(message, tone = 'info') {
            const el = this.els['toast-banner'];
            if (!el) return;
            el.textContent = message;
            el.className = `toast-banner tone-${tone}`;
            el.classList.remove('hidden');
            clearTimeout(this.toastTimeout);
            this.toastTimeout = setTimeout(() => {
                el.classList.add('hidden');
            }, 3400);
        }

        updateHUD() {
            const { colony, player, hazards, currentLevel, resourceSystem } = this.game;
            if (!currentLevel) return;

            this.els['hud-ore'].textContent = Math.floor(colony.inventory.ore);
            this.els['hud-crystal'].textContent = Math.floor(colony.inventory.crystal);
            this.els['hud-biomass'].textContent = Math.floor(colony.inventory.biomass);

            const cargoCur = Math.round(player.getCargoTotal());
            this.els['hud-cargo'].textContent = `${cargoCur}/${player.cargoCapacity}`;
            if (this.els['hud-cargo-pill']) {
                this.els['hud-cargo-pill'].classList.toggle('full', cargoCur >= player.cargoCapacity);
            }

            // Centralized Main Colony Resources (Food, Energy, Population)
            this._updateMainResourceCard('food', resourceSystem.main.food, 0);
            this._updateMainResourceCard('energy', resourceSystem.main.energy, 0);
            this._updateMainResourceCard('pop', resourceSystem.main.population, 0, true);

            // Suit HP & O2
            const hpPct = Math.round((player.hp / player.maxHp) * 100);
            this.els['hud-hp-bar'].style.width = `${hpPct}%`;
            this.els['hud-hp-text'].textContent = `${Math.ceil(player.hp)}/${player.maxHp}`;

            const o2Pct = Math.round((player.o2 / player.maxO2) * 100);
            this.els['hud-o2-bar'].style.width = `${o2Pct}%`;
            this.els['hud-o2-text'].textContent = `${Math.ceil(player.o2)}%`;
            this.els['hud-o2-zone'].textContent = player.inOxygenZone ? 'O2 SAFE' : 'EXPOSED';
            this.els['hud-o2-zone'].className = `zone-badge ${player.inOxygenZone ? 'safe' : 'warn'}`;

            // Hub HP (Colony Health)
            const hub = colony.hub;
            const hubPct = hub ? Math.max(0, Math.round((hub.hp / hub.maxHp) * 100)) : 0;
            this.els['hud-hub-bar'].style.width = `${hubPct}%`;
            this.els['hud-hub-text'].textContent = hub ? `${Math.ceil(hub.hp)}/${hub.maxHp}` : '0/0';
            if (this.els['hud-hub-card']) {
                this.els['hud-hub-card'].classList.toggle('critical', hubPct <= 35);
            }
            if (this.els['hud-hub-warn']) {
                this.els['hud-hub-warn'].classList.toggle('hidden', hubPct > 35);
            }

            // Score, Countdown Timer, Level & Mission Objective
            if (this.els['hud-score']) {
                this.els['hud-score'].textContent = this.game.score.toLocaleString();
            }
            if (this.els['hud-timer'] && this.els['hud-timer-label']) {
                if (hazards.waveState === 'prep') {
                    this.els['hud-timer-label'].textContent = '⏱ WAVE IN';
                    this.els['hud-timer'].textContent = this._formatClock(Math.ceil(hazards.waveTimer));
                } else {
                    this.els['hud-timer-label'].textContent = hazards.waveState === 'all_cleared' ? '⏱ CLEAR' : '⏱ TIME';
                    this.els['hud-timer'].textContent = this._formatClock(Math.floor(this.game.elapsedTime));
                }
            }
            if (this.els['hud-objective']) {
                this.els['hud-objective'].textContent = currentLevel.id === 'endless'
                    ? `Objective: Survive Endless Frontier (Wave ${hazards.waveNumber}) & Protect Colony Base`
                    : `Objective: Survive ${currentLevel.waves} Waves (${hazards.waveNumber}/${currentLevel.waves}) & Protect Colony Base`;
            }

            // Persistent Resource Warning Strip
            this._updateWarningStrip(resourceSystem, hubPct, player);

            // Day / Night & Wave
            this.els['hud-sector-name'].textContent = currentLevel.name;
            this.els['hud-cycle-icon'].textContent = this.game.isNight ? '🌙' : '☀';
            this.els['hud-cycle-label'].textContent = hazards.stormIntensity > 0.3
                ? 'STORM'
                : (this.game.isNight ? 'NIGHT' : 'DAY');

            if (hazards.waveState === 'prep') {
                const waveTotal = hazards.maxWaves === Infinity ? '∞' : hazards.maxWaves;
                this.els['hud-wave-label'].textContent = `Next Wave ${hazards.waveNumber + 1}/${waveTotal} in ${Math.ceil(hazards.waveTimer)}s`;
                this.els['btn-call-wave'].classList.remove('hidden');
            } else if (hazards.waveState === 'active') {
                const rem = hazards.enemies.length + hazards.spawnQueue.length;
                const waveTotal = hazards.maxWaves === Infinity ? '∞' : hazards.maxWaves;
                this.els['hud-wave-label'].textContent = `Wave ${hazards.waveNumber}/${waveTotal} · ${rem} Hostiles`;
                this.els['btn-call-wave'].classList.add('hidden');
            } else {
                this.els['hud-wave-label'].textContent = 'Sector Secured!';
                this.els['btn-call-wave'].classList.add('hidden');
            }

            // Suit Upgrade button
            const suitCost = player.getSuitUpgradeCost();
            if (suitCost) {
                const canSuit = colony.canAfford(suitCost);
                this.els['btn-suit-upgrade'].disabled = !canSuit;
                this.els['suit-upgrade-label'].textContent = `Suit Lv.${player.suitLevel}→${player.suitLevel + 1} (◆${suitCost.ore} ❖${suitCost.crystal} ✦${suitCost.biomass})`;
            } else {
                this.els['btn-suit-upgrade'].disabled = true;
                this.els['suit-upgrade-label'].textContent = 'Suit MAX (Lv.4)';
            }

            // Hotbar affordability & active selection
            const buttons = this.els['build-hotbar'].querySelectorAll('.hotbar-btn');
            buttons.forEach((btn) => {
                const type = btn.dataset.buildType;
                const def = RC.CONFIG.BUILDINGS[type];
                const isSelected = this.game.buildMode === type;
                btn.classList.toggle('active', isSelected);
                if (!btn.classList.contains('locked')) {
                    btn.classList.toggle('unaffordable', !colony.canAfford(def.cost));
                }
            });

            // Inspector panel
            this._updateInspector();
        }

        _formatClock(totalSeconds) {
            const s = Math.max(0, Math.floor(totalSeconds));
            const mins = Math.floor(s / 60);
            const secs = s % 60;
            return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
        }

        _updateWarningStrip(resourceSystem, hubPct, player) {
            const strip = this.els['hud-warning-strip'];
            const textEl = this.els['hud-warning-text'];
            if (!strip || !textEl) return;

            const { food, energy, population } = resourceSystem.main;
            let msg = '';
            let level = '';

            if (food.status === 'critical') {
                msg = 'CRITICAL: FOOD DEPLETED — Population declining! Harvest Biomass or build Oxygen/Bio-Domes.';
                level = 'critical';
            } else if (energy.status === 'critical') {
                msg = 'CRITICAL: ENERGY BLACKOUT — Operations slowed! Build Solar Arrays or Crystal Reactors.';
                level = 'critical';
            } else if (hubPct <= 35) {
                msg = `CRITICAL: COLONY HEALTH LOW (${hubPct}%) — Repair Command Hub immediately!`;
                level = 'critical';
            } else if (!player.inOxygenZone && player.o2 < 30) {
                msg = `CRITICAL: SUIT OXYGEN LOW (${Math.ceil(player.o2)}%) — Return to O2 Safe Zone!`;
                level = 'critical';
            } else if (population.status === 'critical') {
                msg = 'CRITICAL: POPULATION DECLINING — Stabilize Food & Energy supplies!';
                level = 'critical';
            } else if (food.status === 'low') {
                msg = 'WARNING: FOOD RESERVE LOW — Harvest Biomass or build Oxygen/Bio-Domes.';
                level = 'low';
            } else if (energy.status === 'low') {
                msg = 'WARNING: ENERGY RESERVE LOW — Build Solar Arrays or Crystal Reactors.';
                level = 'low';
            } else if (player.getCargoTotal() >= player.cargoCapacity) {
                msg = 'ROVER CARGO FULL — Drive to Command Hub Deposit Point to unload.';
                level = 'low';
            }

            if (msg) {
                textEl.textContent = msg;
                strip.className = `warning-strip ${level}`;
            } else {
                strip.className = 'warning-strip hidden';
            }
        }

        _updateMainResourceCard(key, res, decimals = 0, isPop = false) {
            const card = this.els[`hud-${key}-card`];
            const valEl = this.els[`hud-${key}-val`];
            const barEl = this.els[`hud-${key}-bar`];
            const rateEl = this.els[`hud-${key}-rate`];
            const warnEl = this.els[`hud-${key}-warn`];
            if (!card || !valEl || !barEl || !rateEl) return;

            const cur = isPop ? res.current : Math.round(res.current);
            const max = Math.round(res.max);
            valEl.textContent = `${cur}/${max}`;

            const pct = max > 0 ? Math.max(0, Math.min(100, (res.current / max) * 100)) : 0;
            barEl.style.width = `${pct}%`;

            const net = res.netRate;
            const sign = net >= 0 ? '+' : '';
            rateEl.textContent = `${sign}${net.toFixed(1)}/s`;
            rateEl.className = `cres-rate ${net > 0.02 ? 'pos' : net < -0.02 ? 'neg' : 'flat'}`;

            card.title = `Prod: +${res.productionRate.toFixed(2)}/s | Cons: -${res.consumptionRate.toFixed(2)}/s | Cap: ${max}`;
            card.classList.toggle('critical', res.status === 'critical');
            card.classList.toggle('low', res.status === 'low');
            if (warnEl) {
                warnEl.classList.toggle('hidden', res.status !== 'critical' && res.status !== 'low');
            }
        }

        _updateInspector() {
            const b = this.game.colony.getSelectedBuilding();
            const panel = this.els['inspector-panel'];
            if (!b) {
                panel.classList.add('hidden');
                return;
            }
            panel.classList.remove('hidden');
            const def = RC.CONFIG.BUILDINGS[b.type];
            this.els['inspector-title'].textContent = def.name;
            this.els['inspector-level'].textContent = `Lv.${b.level}`;
            this.els['inspector-hp'].textContent = `HP ${Math.ceil(b.hp)} / ${b.maxHp}`;
            if (b.type === 'hub') {
                const { food, energy, population } = this.game.resourceSystem.main;
                const popStatus = population.netRate > 0.01 ? 'Growing' : population.netRate < -0.01 ? 'Declining' : 'Stable';
                const hpPct = Math.round((b.hp / b.maxHp) * 100);
                const colonyStatus = (hpPct < 35 || food.status === 'critical' || energy.status === 'critical')
                    ? 'CRITICAL'
                    : (hpPct < 70 || food.status === 'low' || energy.status === 'low')
                        ? 'STRAINED'
                        : 'HEALTHY';
                this.els['inspector-desc'].innerHTML =
                    `<strong>Central Management Hub (${colonyStatus})</strong><br/>` +
                    `Colony Health: ${Math.ceil(b.hp)}/${b.maxHp} (${hpPct}%)<br/>` +
                    `Food Storage: ${Math.round(food.current)}/${food.max} (${food.netRate >= 0 ? '+' : ''}${food.netRate.toFixed(1)}/s)<br/>` +
                    `Energy Storage: ${Math.round(energy.current)}/${energy.max} (${energy.netRate >= 0 ? '+' : ''}${energy.netRate.toFixed(1)}/s)<br/>` +
                    `Population: ${population.current}/${population.max} (${popStatus})`;
            } else {
                this.els['inspector-desc'].textContent = def.description;
            }

            const upgCost = this.game.colony.getUpgradeCost(b);
            const upgBtn = this.els['btn-upgrade-bld'];
            if (upgCost) {
                upgBtn.disabled = !this.game.colony.canAfford(upgCost);
                upgBtn.textContent = `Upgrade (◆${upgCost.ore}${upgCost.crystal ? ` ❖${upgCost.crystal}` : ''})`;
                upgBtn.classList.remove('hidden');
            } else {
                upgBtn.disabled = true;
                upgBtn.textContent = 'Max Level';
            }

            const repBtn = this.els['btn-repair-bld'];
            repBtn.disabled = b.hp >= b.maxHp;

            const demBtn = this.els['btn-demolish-bld'];
            demBtn.classList.toggle('hidden', b.type === 'hub');
        }

        showGameOver(victory, reason) {
            const { hazards, currentLevel, score, kills, elapsedTime, colony } = this.game;
            this.toggleModal('screen-gameover', true);
            this.els['gameover-title'].textContent = victory ? 'SECTOR SECURED!' : 'COLONY LOST';
            this.els['gameover-title'].className = victory ? 'victory-text' : 'defeat-text';
            this.els['gameover-subtitle'].textContent = reason;

            let stars = 0;
            if (victory && colony.hub) {
                const hubRatio = colony.hub.hp / colony.hub.maxHp;
                stars = hubRatio >= 0.75 ? 3 : hubRatio >= 0.4 ? 2 : 1;
            }

            this.els['gameover-stats'].innerHTML = `
                <div class="stat-box"><span>Waves Survived</span><strong>${hazards.waveNumber}</strong></div>
                <div class="stat-box"><span>Score</span><strong>${score}</strong></div>
                <div class="stat-box"><span>Hostiles Eliminated</span><strong>${kills}</strong></div>
                <div class="stat-box"><span>Time Elapsed</span><strong>${Math.floor(elapsedTime)}s</strong></div>
                ${victory ? `<div class="stat-box full"><span>Colony Rating</span><strong class="stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</strong></div>` : ''}
            `;

            const showNext = victory && currentLevel.id !== 'endless' && Number(currentLevel.id) <= 5;
            this.els['btn-next-level'].classList.toggle('hidden', !showNext);
            this.els['btn-next-level'].textContent = Number(currentLevel.id) < 5 ? 'Next Sector →' : 'Play Endless →';
        }
    }

    RC.UIManager = UIManager;
})();
