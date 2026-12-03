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
                'menu-stat-sectors', 'menu-stat-total-score', 'menu-stat-mined', 'menu-stat-kills',
                'levels-total-score', 'levels-total-stars',
                'level-grid', 'hud', 'hud-ore', 'hud-crystal', 'hud-biomass', 'hud-cargo', 'hud-cargo-pill',
                'hud-food-card', 'hud-food-val', 'hud-food-bar', 'hud-food-rate', 'hud-food-warn',
                'hud-energy-card', 'hud-energy-val', 'hud-energy-bar', 'hud-energy-rate', 'hud-energy-warn',
                'hud-pop-card', 'hud-pop-val', 'hud-pop-bar', 'hud-pop-rate', 'hud-pop-warn',
                'hud-hp-bar', 'hud-hp-text',
                'hud-o2-bar', 'hud-o2-text', 'hud-o2-zone', 'hud-hub-card', 'hud-hub-bar', 'hud-hub-text', 'hud-hub-warn',
                'hud-score', 'hud-best-score', 'hud-timer-label', 'hud-timer', 'hud-objective', 'hud-warning-strip', 'hud-warning-text',
                'modal-tutorial', 'btn-start-tutorial', 'tutorial-tracker',
                'tut-step-1', 'tut-step-2', 'tut-step-3', 'tut-step-4',
                'dual-target-tracker', 'dual-food-text', 'dual-food-bar', 'dual-energy-text', 'dual-energy-bar', 'dual-stability-text',
                'weather-event-tracker', 'weather-state-badge', 'weather-next-text', 'weather-solar-val', 'weather-food-val', 'weather-vis-val', 'weather-events-text',
                'expansion-tracker', 'exp-tracker-title', 'exp-outpost-badge', 'exp-weather-row', 'exp-weather-badge', 'exp-weather-summary',
                'exp-mission-event-row', 'exp-event-badge', 'exp-event-detail',
                'exp-deliveries-row', 'exp-deliv-food', 'exp-deliv-energy',
                'exp-main-status', 'exp-main-stats', 'exp-outpost-status', 'exp-outpost-stats',
                'exp-progress-label', 'exp-progress-pct', 'exp-progress-bar',
                'btn-prio-food', 'btn-prio-energy', 'btn-prio-auto', 'btn-dir-to-outpost', 'btn-dir-to-main', 'btn-dir-auto',
                'exp-shuttle-status', 'btn-dispatch-shuttle', 'exp-win-status',
                'hud-cycle-icon', 'hud-cycle-label', 'hud-wave-label', 'hud-sector-name',
                'btn-call-wave', 'btn-pause', 'btn-mute', 'btn-env-mute', 'btn-suit-upgrade', 'suit-upgrade-label',
                'build-hotbar', 'inspector-panel', 'inspector-title', 'inspector-level',
                'inspector-hp', 'inspector-desc', 'btn-upgrade-bld', 'btn-repair-bld', 'btn-demolish-bld',
                'touch-joystick', 'touch-stick-knob', 'btn-touch-mine', 'btn-touch-fire', 'btn-touch-dash',
                'toast-banner', 'gameover-card', 'gameover-badge', 'gameover-reason-box', 'gameover-title', 'gameover-subtitle',
                'gameover-stats', 'btn-next-level', 'btn-retry-level', 'btn-gameover-menu',
                'btn-open-manual', 'btn-open-settings', 'btn-close-manual', 'btn-close-settings',
                'pause-level-label', 'btn-pause-mute-toggle', 'pause-master-val', 'pause-sfx-val',
                'pause-setting-master', 'pause-setting-sfx', 'pause-setting-music', 'pause-setting-env-audio',
                'btn-resume', 'btn-restart-pause', 'btn-quit-pause',
                'setting-master', 'setting-sfx', 'setting-music', 'setting-env-audio', 'setting-shake', 'setting-grid',
                'setting-difficulty', 'btn-reset-save'
            ];
            for (const id of ids) {
                this.els[id] = document.getElementById(id);
            }
        }

        _bindEvents() {
            this.els['btn-pause'].addEventListener('click', () => this.game.togglePause());
            this.els['btn-mute'].addEventListener('click', () => this.toggleSoundMute());
            this.els['btn-env-mute'].addEventListener('click', () => this.toggleEnvMute());
            this.els['btn-menu-sound'].addEventListener('click', () => this.toggleSoundMute());

            // Level 4 Inter-Zone Transport Controls
            this.els['btn-prio-food'].addEventListener('click', () => {
                this.game.colony.setTransportPriority('food');
                this.updateHUD();
            });
            this.els['btn-prio-energy'].addEventListener('click', () => {
                this.game.colony.setTransportPriority('energy');
                this.updateHUD();
            });
            this.els['btn-prio-auto'].addEventListener('click', () => {
                this.game.colony.setTransportPriority('auto');
                this.updateHUD();
            });
            this.els['btn-dir-to-outpost'].addEventListener('click', () => {
                this.game.colony.setTransportDirection('to_outpost');
                this.updateHUD();
            });
            this.els['btn-dir-to-main'].addEventListener('click', () => {
                this.game.colony.setTransportDirection('to_main');
                this.updateHUD();
            });
            this.els['btn-dir-auto'].addEventListener('click', () => {
                this.game.colony.setTransportDirection('auto');
                this.updateHUD();
            });
            this.els['btn-dispatch-shuttle'].addEventListener('click', () => {
                this.game.colony.dispatchTransportShuttle(this.game, true);
                this.updateHUD();
            });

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
            this.els['btn-start-tutorial'].addEventListener('click', () => this.game.dismissTutorial());
            this.els['btn-open-settings'].addEventListener('click', () => this.toggleModal('modal-settings', true));
            this.els['btn-close-settings'].addEventListener('click', () => this.toggleModal('modal-settings', false));

            this.els['btn-resume'].addEventListener('click', () => this.game.togglePause(false));
            this.els['btn-restart-pause'].addEventListener('click', () => {
                this.toggleModal('screen-pause', false);
                this.game.startLevel(this.game.currentLevel.id);
            });
            this.els['btn-quit-pause'].addEventListener('click', () => this.game.returnToMenu());

            // Inline Pause Sound Controls (bidirectionally synced with Settings modal)
            this.els['btn-pause-mute-toggle'].addEventListener('click', () => this.toggleSoundMute());
            this.els['pause-setting-master'].addEventListener('input', (e) => {
                this.game.storage.updateSettings({ masterVolume: parseFloat(e.target.value) });
                this.game.audio.syncVolumes();
                this.syncSettingsUI();
            });
            this.els['pause-setting-sfx'].addEventListener('input', (e) => {
                this.game.storage.updateSettings({ sfxVolume: parseFloat(e.target.value) });
                this.game.audio.syncVolumes();
                this.syncSettingsUI();
            });
            this.els['pause-setting-music'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ musicEnabled: e.target.checked });
                this.game.audio.syncVolumes();
                this.syncSettingsUI();
            });
            this.els['pause-setting-env-audio'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ envMuted: !e.target.checked });
                this.game.audio.syncVolumes();
                this.syncSettingsUI();
            });

            this.els['btn-retry-level'].addEventListener('click', () => {
                this.toggleModal('screen-gameover', false);
                this.game.startLevel(this.game.currentLevel.id);
            });
            this.els['btn-next-level'].addEventListener('click', () => {
                this.toggleModal('screen-gameover', false);
                const nextId = Number(this.game.currentLevel.id) + 1;
                if (nextId <= 5) this.game.startLevel(nextId);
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
                this.syncSettingsUI();
            });
            this.els['setting-music'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ musicEnabled: e.target.checked });
                this.game.audio.syncVolumes();
                this.syncSettingsUI();
            });
            this.els['setting-env-audio'].addEventListener('change', (e) => {
                this.game.storage.updateSettings({ envMuted: !e.target.checked });
                this.game.audio.syncVolumes();
                this.syncSettingsUI();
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

            // Tactile UI click feedback on every enabled button (skips muted state automatically)
            document.addEventListener('click', (e) => {
                const btn = e.target && e.target.closest ? e.target.closest('button') : null;
                if (!btn || btn.disabled) return;
                this.game.audio.play('click');
            });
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

        toggleEnvMute() {
            this.game.audio.unlock();
            const s = this.game.storage.getSettings();
            const nextMuted = !s.envMuted;
            this.game.storage.updateSettings({ envMuted: nextMuted });
            this.game.audio.syncVolumes();
            this.syncSettingsUI();
            this.showToast(nextMuted ? '🌪 Environmental weather audio muted.' : '🌪 Environmental weather audio enabled.', 'info');
        }

        syncSettingsUI() {
            const s = this.game.storage.getSettings();
            const isOn = s.masterVolume > 0;
            const envOn = !s.envMuted && isOn;
            this.els['setting-master'].value = s.masterVolume;
            this.els['setting-sfx'].value = s.sfxVolume;
            this.els['setting-music'].checked = s.musicEnabled;
            this.els['setting-env-audio'].checked = !s.envMuted;
            this.els['setting-shake'].checked = s.screenShake;
            this.els['setting-grid'].checked = s.showGrid;
            this.els['setting-difficulty'].value = s.difficulty;
            this.els['btn-mute'].textContent = isOn ? '🔊' : '🔇';
            this.els['btn-env-mute'].textContent = envOn ? '🌪' : '🔕';
            this.els['btn-env-mute'].title = envOn ? 'Environmental SFX: ON (Click to Mute)' : 'Environmental SFX: MUTED (Click to Enable)';

            if (this.els['menu-sound-state']) {
                this.els['menu-sound-state'].textContent = isOn ? 'ON' : 'OFF';
                this.els['menu-sound-icon'].textContent = isOn ? '🔊' : '🔇';
                this.els['menu-sound-led'].className = `sound-led ${isOn ? 'on' : 'off'}`;
            }

            if (this.els['pause-setting-master']) {
                this.els['pause-setting-master'].value = s.masterVolume;
                this.els['pause-master-val'].textContent = `${Math.round(s.masterVolume * 100)}%`;
            }
            if (this.els['pause-setting-sfx']) {
                this.els['pause-setting-sfx'].value = s.sfxVolume;
                this.els['pause-sfx-val'].textContent = `${Math.round(s.sfxVolume * 100)}%`;
            }
            if (this.els['pause-setting-music']) {
                this.els['pause-setting-music'].checked = s.musicEnabled;
            }
            if (this.els['pause-setting-env-audio']) {
                this.els['pause-setting-env-audio'].checked = !s.envMuted;
            }
            if (this.els['btn-pause-mute-toggle']) {
                this.els['btn-pause-mute-toggle'].textContent = isOn ? 'Mute All' : 'Unmute';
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
            if (this.els['menu-stat-total-score']) {
                this.els['menu-stat-total-score'].textContent = this.game.storage.getTotalScore().toLocaleString();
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
            this.clearToast();
            this.renderLevelSelect();
            this.syncMenuTelemetry();
            this.syncSettingsUI();
            this.els['screen-menu'].classList.remove('hidden');
            this.els['hud'].classList.add('hidden');
            this.els['screen-pause'].classList.add('hidden');
            this.els['screen-gameover'].classList.add('hidden');
            this.els['modal-levels'].classList.add('hidden');
            this.els['modal-tutorial'].classList.add('hidden');
            this.els['modal-settings'].classList.add('hidden');
            this.els['inspector-panel'].classList.add('hidden');
        }

        showGameHUD() {
            this.clearToast();
            this.syncSettingsUI();
            this.els['screen-menu'].classList.add('hidden');
            this.els['modal-levels'].classList.add('hidden');
            this.els['modal-manual'].classList.add('hidden');
            this.els['modal-settings'].classList.add('hidden');
            this.els['modal-tutorial'].classList.add('hidden');
            this.els['hud'].classList.remove('hidden');
            this.els['screen-pause'].classList.add('hidden');
            this.els['screen-gameover'].classList.add('hidden');
            this.els['inspector-panel'].classList.add('hidden');
            this.buildHotbar();
        }

        clearToast() {
            clearTimeout(this.toastTimeout);
            if (this.els['toast-banner']) {
                this.els['toast-banner'].classList.add('hidden');
            }
        }

        renderLevelSelect() {
            const container = this.els['level-grid'];
            if (!container) return;
            container.innerHTML = '';
            const levels = RC.LevelManager.getLevels();
            const save = this.game.storage.data;

            if (this.els['levels-total-score']) {
                this.els['levels-total-score'].textContent = this.game.storage.getTotalScore().toLocaleString();
            }
            if (this.els['levels-total-stars']) {
                const totalStars = levels.reduce((acc, lvl) => acc + this.game.storage.getBestStars(lvl.id), 0);
                this.els['levels-total-stars'].textContent = `★ ${totalStars} / ${levels.length * 3}`;
            }

            for (const lvl of levels) {
                const unlocked = this.game.storage.isLevelUnlocked(lvl.id);
                const record = save.completedLevels[String(lvl.id)];
                const card = document.createElement('button');
                card.className = `level-card ${unlocked ? 'unlocked' : 'locked'}`;
                card.disabled = !unlocked;

                const statusText = !unlocked
                    ? '🔒 LOCKED'
                    : record
                        ? '✓ CLEARED'
                        : '● UNLOCKED';
                const statusClass = !unlocked ? 'locked' : record ? 'cleared' : 'unlocked';

                const modeLabel = lvl.mode === 'ultimate_survival'
                    ? `${lvl.durationSeconds || 150}s Final Crisis`
                    : lvl.mode === 'expansion_outpost'
                        ? '2-Zone Expansion'
                        : lvl.mode === 'weather_survival'
                            ? `${lvl.durationSeconds || 135}s Storm Crisis`
                            : lvl.mode === 'dual_targets'
                                ? 'Dual Targets'
                                : lvl.mode === 'timed_survival'
                                    ? `${lvl.durationSeconds || 90}s Tutorial`
                                    : `${lvl.waves} Waves`;
                const starsHtml = record
                    ? `<span class="stars">${'★'.repeat(record.stars)}${'☆'.repeat(3 - record.stars)}</span>`
                    : `<span class="waves-tag">${modeLabel}</span>`;

                const bestScoreText = record
                    ? `Best Score: <strong>${record.bestScore.toLocaleString()}</strong>`
                    : 'Best Score: <strong>—</strong>';

                card.innerHTML = `
                    <div class="level-card-top">
                        <span class="level-num-pill">LEVEL ${String(lvl.levelNumber || lvl.id).padStart(2, '0')}</span>
                        <span class="diff-badge ${lvl.difficultyTier || 'normal'}">${(lvl.difficulty || 'Normal').toUpperCase()}</span>
                        <span class="level-status ${statusClass}">${statusText}</span>
                    </div>
                    <div class="level-title">${lvl.name}</div>
                    <p class="level-sub">${lvl.description}</p>
                    <div class="level-meta">
                        <span class="best-score-tag">${bestScoreText}</span>
                        <div>${starsHtml}</div>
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

            // Score, Best Score, Countdown Timer, Level & Mission Objective
            if (this.els['hud-score']) {
                this.els['hud-score'].textContent = this.game.score.toLocaleString();
            }
            if (this.els['hud-best-score']) {
                const savedBest = this.game.storage.getBestScore(currentLevel.id);
                const liveBest = Math.max(savedBest, this.game.score);
                this.els['hud-best-score'].textContent = liveBest > 0 ? liveBest.toLocaleString() : '—';
            }
            const isTimed = currentLevel.mode === 'timed_survival';
            const isDual = currentLevel.mode === 'dual_targets';
            const isWeather = currentLevel.mode === 'weather_survival';
            const isExpansion = currentLevel.mode === 'expansion_outpost';
            const isUltimate = currentLevel.mode === 'ultimate_survival';
            if (this.els['hud-timer'] && this.els['hud-timer-label']) {
                if (isTimed || isWeather || isUltimate) {
                    this.els['hud-timer-label'].textContent = isUltimate ? '⏱ FINAL' : (isWeather ? '⏱ SURVIVE' : '⏱ MISSION');
                    this.els['hud-timer'].textContent = this._formatClock(Math.ceil(this.game.missionTimer));
                } else if (isExpansion) {
                    const holdReq = currentLevel.stabilityHoldSeconds || 20;
                    const remHold = Math.max(0, holdReq - this.game.expansionHoldTimer);
                    this.els['hud-timer-label'].textContent = colony.outpost && colony.outpost.established ? '⏱ HOLD' : '⏱ TIME';
                    this.els['hud-timer'].textContent = colony.outpost && colony.outpost.established
                        ? this._formatClock(Math.ceil(remHold))
                        : this._formatClock(Math.floor(this.game.elapsedTime));
                } else if (isDual) {
                    this.els['hud-timer-label'].textContent = '⏱ TIME';
                    this.els['hud-timer'].textContent = this._formatClock(Math.floor(this.game.elapsedTime));
                } else if (hazards.waveState === 'prep') {
                    this.els['hud-timer-label'].textContent = '⏱ WAVE IN';
                    this.els['hud-timer'].textContent = this._formatClock(Math.ceil(hazards.waveTimer));
                } else {
                    this.els['hud-timer-label'].textContent = hazards.waveState === 'all_cleared' ? '⏱ CLEAR' : '⏱ TIME';
                    this.els['hud-timer'].textContent = this._formatClock(Math.floor(this.game.elapsedTime));
                }
            }
            if (this.els['hud-objective']) {
                if (isTimed) {
                    const req = currentLevel.minRequirements || { food: 35, energy: 45, population: 5 };
                    this.els['hud-objective'].textContent =
                        `Objective: Maintain Food ≥${req.food}, Energy ≥${req.energy}, Pop ≥${req.population} until 00:00`;
                } else if (isWeather) {
                    const req = currentLevel.minRequirements || { food: 45, energy: 50, population: 6 };
                    this.els['hud-objective'].textContent =
                        `Objective: Survive ${hazards.totalWeatherEvents} Events (${hazards.eventsSurvived}/${hazards.totalWeatherEvents}) & Hold Food ≥${req.food}, Energy ≥${req.energy}, Pop ≥${req.population}`;
                } else if (isUltimate) {
                    const t = currentLevel.deliveryTargets || { food: 75, energy: 75 };
                    const dp = this.game.deliveryProgress || { food: 0, energy: 0 };
                    const outAct = colony.outpost && colony.outpost.activated;
                    if (this.game.state === 'completing') {
                        this.els['hud-objective'].textContent =
                            '✓ ALL OBJECTIVES ACHIEVED — DUAL-ZONE SURVIVAL CONFIRMED!';
                    } else if (hazards.activeMissionEvent) {
                        const ev = hazards.activeMissionEvent;
                        const rem = Math.ceil(hazards.missionEventRemaining);
                        const extra = ev.type === 'emergency_supply' && ev.supplyReq
                            ? ` (${Math.round(ev.progFood)}/${ev.supplyReq.food}F, ${Math.round(ev.progEnergy)}/${ev.supplyReq.energy}E)`
                            : '';
                        this.els['hud-objective'].textContent =
                            `EVENT ACTIVE (${rem}s): ${ev.title}${extra} · Deliv ${Math.min(t.food, Math.round(dp.food))}/${t.food}F ${Math.min(t.energy, Math.round(dp.energy))}/${t.energy}E`;
                    } else {
                        this.els['hud-objective'].textContent =
                            `Final Crisis: Outpost ${outAct ? 'ACTIVE' : 'NEEDED'} · Deliv ${Math.min(t.food, Math.round(dp.food))}/${t.food}F ${Math.min(t.energy, Math.round(dp.energy))}/${t.energy}E · Events ${hazards.missionEventsResolved}/${(hazards.missionEvents || []).length} · Hold to 00:00`;
                    }
                } else if (isExpansion) {
                    const outEst = colony.outpost && colony.outpost.established;
                    const outAct = colony.outpost && colony.outpost.activated;
                    this.els['hud-objective'].textContent = !outEst
                        ? 'Objective: Drive to East Pad (◆40 ❖20) to Establish Secondary Outpost'
                        : !outAct
                            ? `Objective: Supply Outpost (F ${Math.round(colony.outpost.food)}/25, E ${Math.round(colony.outpost.energy)}/30) to Activate`
                            : `Objective: Stabilize Main & Outpost Territories (${Math.floor(this.game.expansionHoldTimer)}/${currentLevel.stabilityHoldSeconds || 20}s)`;
                } else if (isDual) {
                    const t = currentLevel.deliveryTargets || { food: 90, energy: 90 };
                    this.els['hud-objective'].textContent =
                        `Objective: Deliver ${Math.min(t.food, Math.round(this.game.deliveryProgress.food))}/${t.food} Food & ${Math.min(t.energy, Math.round(this.game.deliveryProgress.energy))}/${t.energy} Energy + Keep Colony Stable`;
                } else {
                    this.els['hud-objective'].textContent =
                        `Objective: Survive ${currentLevel.waves} Waves (${hazards.waveNumber}/${currentLevel.waves}) & Protect Colony Base`;
                }
            }

            // Guided Tutorial Tracker (Level 1), Dual Target Tracker (Level 2), Weather Monitor (Level 3), Expansion HUD (Level 4)
            this._updateTutorialTracker(isTimed);
            this._updateDualTracker(isDual, currentLevel, resourceSystem);
            this._updateWeatherTracker(isWeather, currentLevel, resourceSystem, hazards);
            this._updateExpansionTracker(isExpansion || isUltimate, isUltimate, currentLevel, resourceSystem, colony, hazards);

            // Persistent Resource Warning Strip
            this._updateWarningStrip(resourceSystem, hubPct, player, currentLevel);

            // Day / Night & Wave
            this.els['hud-sector-name'].textContent = `Level ${currentLevel.levelNumber || currentLevel.id}: ${currentLevel.name}`;
            if ((isWeather || isUltimate) && hazards.weatherState === 'extreme_weather') {
                this.els['hud-cycle-icon'].textContent = '⛈';
                this.els['hud-cycle-label'].textContent = 'EXTREME';
            } else if ((isWeather || isUltimate) && hazards.weatherState === 'sandstorm') {
                this.els['hud-cycle-icon'].textContent = '🌪';
                this.els['hud-cycle-label'].textContent = 'SANDSTORM';
            } else {
                this.els['hud-cycle-icon'].textContent = this.game.isNight ? '🌙' : '☀';
                this.els['hud-cycle-label'].textContent = hazards.stormIntensity > 0.3
                    ? 'STORM'
                    : (this.game.isNight ? 'NIGHT' : 'DAY');
            }

            if (isTimed) {
                this.els['hud-wave-label'].textContent = 'Peaceful · No Hazards';
                this.els['btn-call-wave'].classList.add('hidden');
            } else if (isDual) {
                this.els['hud-wave-label'].textContent = `Dynamic Hazards · Shift ${Math.ceil(hazards.pathShiftTimer)}s`;
                this.els['btn-call-wave'].classList.add('hidden');
            } else if (isWeather) {
                this.els['hud-wave-label'].textContent = `Weather: ${hazards.weatherLabel}`;
                this.els['btn-call-wave'].classList.add('hidden');
            } else if (isUltimate) {
                this.els['hud-wave-label'].textContent = `${hazards.weatherShortLabel || 'CLEAR'} · Shift ${Math.ceil(hazards.pathShiftTimer)}s`;
                this.els['btn-call-wave'].classList.add('hidden');
            } else if (isExpansion) {
                const prioLabel = colony.transport.priority === 'food' ? 'Food First' : colony.transport.priority === 'energy' ? 'Energy First' : 'Auto';
                this.els['hud-wave-label'].textContent = `Transport: ${prioLabel} · ${hazards.weatherLabel}`;
                this.els['btn-call-wave'].classList.add('hidden');
            } else if (hazards.waveState === 'prep') {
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

        _updateDualTracker(isDual, currentLevel, resourceSystem) {
            const tracker = this.els['dual-target-tracker'];
            if (!tracker) return;
            tracker.classList.toggle('hidden', !isDual);
            if (!isDual || !this.game.deliveryProgress) return;

            const targets = currentLevel.deliveryTargets || { food: 90, energy: 90 };
            const req = currentLevel.minRequirements || { food: 25, energy: 30, population: 5 };
            const dp = this.game.deliveryProgress;
            const { food, energy, population } = resourceSystem.main;

            const fCur = Math.min(targets.food, Math.round(dp.food));
            const eCur = Math.min(targets.energy, Math.round(dp.energy));
            this.els['dual-food-text'].textContent = `${fCur} / ${targets.food}`;
            this.els['dual-food-bar'].style.width = `${(fCur / targets.food) * 100}%`;
            this.els['dual-energy-text'].textContent = `${eCur} / ${targets.energy}`;
            this.els['dual-energy-bar'].style.width = `${(eCur / targets.energy) * 100}%`;

            const stable = food.current >= req.food && energy.current >= req.energy && population.current >= req.population;
            this.els['dual-stability-text'].textContent = stable
                ? `✓ Stability Met (F≥${req.food}, E≥${req.energy}, P≥${req.population})`
                : `Need Stability: Food ≥${req.food}, Energy ≥${req.energy}, Pop ≥${req.population}`;
            this.els['dual-stability-text'].className = `dual-stability ${stable ? 'ok' : 'warn'}`;
        }

        _updateWeatherTracker(isWeather, currentLevel, resourceSystem, hazards) {
            const tracker = this.els['weather-event-tracker'];
            if (!tracker) return;
            tracker.classList.toggle('hidden', !isWeather);
            if (!isWeather) return;

            const req = currentLevel.minRequirements || { food: 45, energy: 50, population: 6 };
            const { food, energy, population } = resourceSystem.main;
            const mod = hazards.weatherModifiers || { solarMult: 1, foodMult: 1, visibilityDim: 0 };

            const isWarningSoon = (hazards.weatherState === 'clear' || hazards.weatherState === 'recovery') && hazards.weatherNextEventIn <= 10;
            const badgeClass = hazards.weatherState === 'extreme_weather'
                ? 'extreme'
                : hazards.weatherState === 'sandstorm'
                    ? 'sandstorm'
                    : isWarningSoon
                        ? 'warning'
                        : hazards.weatherState === 'recovery'
                            ? 'recovery'
                            : 'clear';
            const badgeText = isWarningSoon ? `IN ${Math.ceil(hazards.weatherNextEventIn)}S` : (hazards.weatherShortLabel || 'CLEAR');

            this.els['weather-state-badge'].className = `weather-badge ${badgeClass}`;
            this.els['weather-state-badge'].textContent = badgeText;

            if (hazards.weatherState === 'sandstorm' || hazards.weatherState === 'extreme_weather') {
                this.els['weather-next-text'].textContent =
                    `${hazards.weatherLabel}: ${Math.ceil(hazards.weatherPhaseRemaining)}s left`;
            } else if (hazards.weatherState === 'recovery' && hazards.weatherNextEventIn > 10) {
                this.els['weather-next-text'].textContent =
                    `Recovery (+15% Prod) · ${hazards.weatherNextEventLabel} in ${Math.ceil(hazards.weatherNextEventIn)}s`;
            } else if (hazards.weatherNextEventIn !== Infinity) {
                this.els['weather-next-text'].textContent =
                    `Prep: ${hazards.weatherNextEventLabel} in ${Math.ceil(hazards.weatherNextEventIn)}s`;
            } else {
                this.els['weather-next-text'].textContent =
                    `All weather events complete · Hold ${Math.ceil(this.game.missionTimer)}s`;
            }

            const solarPct = Math.round((this.game.isNight ? 0.3 : 1.0) * (mod.solarMult || 1) * 100);
            const foodPct = Math.round((mod.foodMult || 1) * 100);
            const visPct = Math.round((1 - (mod.visibilityDim || 0) * hazards.stormIntensity) * 100);
            this.els['weather-solar-val'].textContent = `☀ Solar ${solarPct}%`;
            this.els['weather-food-val'].textContent = `🌾 Crop ${foodPct}%`;
            this.els['weather-vis-val'].textContent = `👁 Vis ${visPct}%`;

            const reqMet = food.current >= req.food && energy.current >= req.energy && population.current >= req.population;
            this.els['weather-events-text'].textContent = reqMet
                ? `✓ Events ${hazards.eventsSurvived}/${hazards.totalWeatherEvents} · Hold F≥${req.food}, E≥${req.energy}, P≥${req.population}`
                : `Events ${hazards.eventsSurvived}/${hazards.totalWeatherEvents} · Need F≥${req.food}, E≥${req.energy}, P≥${req.population}`;
            this.els['weather-events-text'].className = `dual-stability ${reqMet ? 'ok' : 'warn'}`;
        }

        _updateExpansionTracker(showTracker, isUltimate, currentLevel, resourceSystem, colony, hazards) {
            const tracker = this.els['expansion-tracker'];
            if (!tracker) return;
            tracker.classList.toggle('hidden', !showTracker);
            if (!showTracker) return;

            const { food, energy, population } = resourceSystem.main;
            const out = colony.outpost;
            const t = colony.transport;
            const dp = this.game.deliveryProgress || { food: 0, energy: 0 };

            if (this.els['exp-tracker-title']) {
                this.els['exp-tracker-title'].textContent = isUltimate ? 'CRISIS OPS · BOTH ZONES' : 'TERRITORY & TRANSPORT';
            }
            if (this.els['exp-progress-label']) {
                this.els['exp-progress-label'].textContent = isUltimate ? 'Crisis Readiness' : 'Expansion Progress';
            }
            if (this.els['exp-weather-row']) {
                this.els['exp-weather-row'].classList.toggle('hidden', !isUltimate);
                if (isUltimate && hazards) {
                    const mod = hazards.weatherModifiers || { solarMult: 1, foodMult: 1 };
                    const isWarn = (hazards.weatherState === 'clear' || hazards.weatherState === 'recovery') && hazards.weatherNextEventIn <= 10;
                    const badgeClass = hazards.weatherState === 'extreme_weather'
                        ? 'extreme'
                        : hazards.weatherState === 'sandstorm'
                            ? 'sandstorm'
                            : isWarn ? 'warning' : hazards.weatherState === 'recovery' ? 'recovery' : 'clear';
                    this.els['exp-weather-badge'].className = `weather-badge ${badgeClass}`;
                    this.els['exp-weather-badge'].textContent = isWarn
                        ? `IN ${Math.ceil(hazards.weatherNextEventIn)}S`
                        : (hazards.weatherShortLabel || 'CLEAR');
                    const solarPct = Math.round((this.game.isNight ? 0.3 : 1.0) * (mod.solarMult || 1) * 100);
                    const foodPct = Math.round((mod.foodMult || 1) * 100);
                    const nextTxt = hazards.weatherState === 'sandstorm' || hazards.weatherState === 'extreme_weather'
                        ? `${Math.ceil(hazards.weatherPhaseRemaining)}s left`
                        : hazards.weatherNextEventIn !== Infinity
                            ? `Next ${Math.ceil(hazards.weatherNextEventIn)}s`
                            : `Events ${hazards.eventsSurvived}/${hazards.totalWeatherEvents}`;
                    this.els['exp-weather-summary'].textContent = `☀${solarPct}% · 🌾${foodPct}% · ${nextTxt}`;
                }
            }
            if (this.els['exp-mission-event-row']) {
                this.els['exp-mission-event-row'].classList.toggle('hidden', !isUltimate);
                if (isUltimate && hazards) {
                    const row = this.els['exp-mission-event-row'];
                    const activeEv = hazards.activeMissionEvent;
                    const warnEv = hazards.warningMissionEvent;
                    if (activeEv) {
                        const rem = Math.ceil(hazards.missionEventRemaining);
                        row.className = 'exp-event-strip active';
                        this.els['exp-event-badge'].className = 'weather-badge extreme';
                        this.els['exp-event-badge'].textContent = `${activeEv.shortLabel} · ${rem}S`;
                        if (activeEv.type === 'emergency_supply' && activeEv.supplyReq) {
                            this.els['exp-event-detail'].textContent =
                                `Deliver ${Math.round(activeEv.progFood)}/${activeEv.supplyReq.food}F · ${Math.round(activeEv.progEnergy)}/${activeEv.supplyReq.energy}E`;
                        } else if (activeEv.type === 'energy_shortage') {
                            this.els['exp-event-detail'].textContent = 'Grid -28% Prod · +25% Draw';
                        } else if (activeEv.type === 'food_interruption') {
                            this.els['exp-event-detail'].textContent = 'Passive Food -60% · Harvest Bio';
                        } else {
                            this.els['exp-event-detail'].textContent = `${activeEv.title} active`;
                        }
                    } else if (warnEv) {
                        const inSec = Math.max(1, Math.ceil(warnEv.start - this.game.elapsedTime));
                        row.className = 'exp-event-strip warn';
                        this.els['exp-event-badge'].className = 'weather-badge warning';
                        this.els['exp-event-badge'].textContent = `IN ${inSec}S`;
                        this.els['exp-event-detail'].textContent = `${warnEv.title} (${Math.round(warnEv.end - warnEv.start)}s)`;
                    } else {
                        row.className = 'exp-event-strip';
                        this.els['exp-event-badge'].className = 'weather-badge clear';
                        const totalEv = (hazards.missionEvents || []).length;
                        this.els['exp-event-badge'].textContent = `${hazards.missionEventsResolved}/${totalEv} EV`;
                        this.els['exp-event-detail'].textContent = hazards.missionEventWarnIn !== Infinity
                            ? `Next event in ${Math.ceil(hazards.missionEventWarnIn)}s`
                            : 'All scheduled events resolved';
                    }
                }
            }
            if (this.els['exp-deliveries-row']) {
                this.els['exp-deliveries-row'].classList.toggle('hidden', !isUltimate);
                if (isUltimate) {
                    const dtarg = currentLevel.deliveryTargets || { food: 75, energy: 75 };
                    const fCur = Math.min(dtarg.food, Math.round(dp.food));
                    const eCur = Math.min(dtarg.energy, Math.round(dp.energy));
                    this.els['exp-deliv-food'].textContent = `🌾 Deliv ${fCur}/${dtarg.food}`;
                    this.els['exp-deliv-food'].classList.toggle('done', dp.food >= dtarg.food);
                    this.els['exp-deliv-energy'].textContent = `⚡ Deliv ${eCur}/${dtarg.energy}`;
                    this.els['exp-deliv-energy'].classList.toggle('done', dp.energy >= dtarg.energy);
                }
            }

            this.els['exp-main-stats'].textContent =
                `F ${Math.round(food.current)}/${food.max} · E ${Math.round(energy.current)}/${energy.max} · P ${population.current}`;

            const mReq = currentLevel.mainMin || { food: 35, energy: 40, population: 5 };
            const oReq = currentLevel.outpostMin || { food: 35, energy: 40, population: 3 };
            const actReq = currentLevel.activationReq || { food: 25, energy: 30 };
            const holdReq = currentLevel.stabilityHoldSeconds || 20;

            // Main Base zone status indicator
            const mainFull = food.current >= food.max - 0.5 && energy.current >= energy.max - 0.5;
            if (food.current <= 0.1 || energy.current <= 0.1 || population.current <= 1) {
                this.els['exp-main-status'].className = 'zone-pill crit';
                this.els['exp-main-status'].textContent = 'CRITICAL';
            } else if (food.current < mReq.food || energy.current < mReq.energy || population.current < mReq.population) {
                this.els['exp-main-status'].className = 'zone-pill warn';
                this.els['exp-main-status'].textContent = 'LOW';
            } else if (mainFull) {
                this.els['exp-main-status'].className = 'zone-pill info';
                this.els['exp-main-status'].textContent = 'FULL CAP';
            } else {
                this.els['exp-main-status'].className = 'zone-pill ok';
                this.els['exp-main-status'].textContent = 'STABLE';
            }

            // Secondary Outpost zone stats & status indicator
            if (out && out.established) {
                this.els['exp-outpost-stats'].textContent =
                    `F ${Math.round(out.food)}/${out.foodMax} · E ${Math.round(out.energy)}/${out.energyMax} · P ${out.pop}`;
                const holdDone = Math.floor(this.game.expansionHoldTimer);
                if (!out.activated) {
                    this.els['exp-outpost-status'].className = 'zone-pill info';
                    this.els['exp-outpost-status'].textContent = 'DORMANT';
                    this.els['exp-outpost-badge'].className = 'weather-badge warning';
                    this.els['exp-outpost-badge'].textContent = 'DORMANT';
                } else {
                    const outFull = out.food >= out.foodMax - 0.5 && out.energy >= out.energyMax - 0.5;
                    if (out.food <= 0.1 || out.energy <= 0.1 || out.pop <= 1) {
                        this.els['exp-outpost-status'].className = 'zone-pill crit';
                        this.els['exp-outpost-status'].textContent = 'CRITICAL';
                    } else if (out.food < oReq.food || out.energy < oReq.energy || out.pop < oReq.population) {
                        this.els['exp-outpost-status'].className = 'zone-pill warn';
                        this.els['exp-outpost-status'].textContent = 'LOW';
                    } else if (outFull) {
                        this.els['exp-outpost-status'].className = 'zone-pill info';
                        this.els['exp-outpost-status'].textContent = 'FULL CAP';
                    } else {
                        this.els['exp-outpost-status'].className = 'zone-pill ok';
                        this.els['exp-outpost-status'].textContent = 'STABLE';
                    }
                    this.els['exp-outpost-badge'].className = `weather-badge ${(isUltimate ? (this.game.missionTimer <= 30) : holdDone > 0) ? 'recovery' : 'clear'}`;
                    this.els['exp-outpost-badge'].textContent = isUltimate
                        ? `⏱ ${this._formatClock(Math.ceil(this.game.missionTimer))}`
                        : (holdDone > 0 ? `HOLD ${holdDone}/${holdReq}S` : 'ACTIVE');
                }
            } else {
                const cost = currentLevel.outpostCost || { ore: 40, crystal: 20 };
                this.els['exp-outpost-stats'].textContent = `Need ◆${cost.ore} ❖${cost.crystal} at East Pad`;
                this.els['exp-outpost-status'].className = 'zone-pill warn';
                this.els['exp-outpost-status'].textContent = 'UNBUILT';
                this.els['exp-outpost-badge'].className = 'weather-badge warning';
                this.els['exp-outpost-badge'].textContent = isUltimate ? `⏱ ${this._formatClock(Math.ceil(this.game.missionTimer))}` : 'UNBUILT';
            }

            // Progress Bar (Level 4: establish + act + hold | Level 5: establish + act + deliveries + reserves)
            let progress = 0;
            if (isUltimate) {
                const dtarg = currentLevel.deliveryTargets || { food: 75, energy: 75 };
                const delivRatio = 0.5 * (Math.min(1, dp.food / dtarg.food) + Math.min(1, dp.energy / dtarg.energy));
                progress += 35 * delivRatio;
                if (out && out.established) {
                    progress += 15;
                    const actRatio = out.activated
                        ? 1
                        : 0.5 * (Math.min(1, out.food / actReq.food) + Math.min(1, out.energy / actReq.energy));
                    progress += 20 * actRatio;
                    if (out.activated) {
                        const mRatio = (Math.min(1, food.current / mReq.food) + Math.min(1, energy.current / mReq.energy) + Math.min(1, population.current / mReq.population)) / 3;
                        const oRatio = (Math.min(1, out.food / oReq.food) + Math.min(1, out.energy / oReq.energy) + Math.min(1, out.pop / oReq.population)) / 3;
                        progress += 30 * Math.min(1, (mRatio + oRatio) * 0.5);
                    }
                }
            } else if (out && out.established) {
                progress += 20;
                const actRatio = out.activated
                    ? 1
                    : 0.5 * (Math.min(1, out.food / actReq.food) + Math.min(1, out.energy / actReq.energy));
                progress += 25 * actRatio;
                if (out.activated) {
                    const mRatio = (Math.min(1, food.current / mReq.food) + Math.min(1, energy.current / mReq.energy) + Math.min(1, population.current / mReq.population)) / 3;
                    const oRatio = (Math.min(1, out.food / oReq.food) + Math.min(1, out.energy / oReq.energy) + Math.min(1, out.pop / oReq.population)) / 3;
                    progress += 25 * Math.min(1, (mRatio + oRatio) * 0.5);
                    progress += 30 * Math.min(1, this.game.expansionHoldTimer / holdReq);
                }
            }
            const pct = Math.min(100, Math.max(0, Math.round(progress)));
            this.els['exp-progress-pct'].textContent = `${pct}%`;
            this.els['exp-progress-bar'].style.width = `${pct}%`;

            this.els['btn-prio-food'].classList.toggle('active', t.priority === 'food');
            this.els['btn-prio-energy'].classList.toggle('active', t.priority === 'energy');
            this.els['btn-prio-auto'].classList.toggle('active', t.priority === 'auto');
            this.els['btn-dir-to-outpost'].classList.toggle('active', t.direction === 'to_outpost');
            this.els['btn-dir-to-main'].classList.toggle('active', t.direction === 'to_main');
            this.els['btn-dir-auto'].classList.toggle('active', t.direction === 'auto');

            if (t.shuttle && t.shuttle.active) {
                const s = t.shuttle;
                this.els['exp-shuttle-status'].textContent =
                    `In Transit: +${s.amount} ${s.cargoType === 'food' ? 'Food' : 'Energy'} → ${s.toZone === 'outpost' ? 'Outpost' : 'Main'}`;
            } else if (!out || !out.established) {
                this.els['exp-shuttle-status'].textContent = 'Build Outpost Pad first';
            } else if (t.manualCooldown > 0) {
                this.els['exp-shuttle-status'].textContent = `Refueling (${t.manualCooldown.toFixed(1)}s)`;
            } else {
                this.els['exp-shuttle-status'].textContent = 'Ready · Click Send or [G]';
            }

            const bothOk = !!(out && out.established && out.activated &&
                food.current >= mReq.food && energy.current >= mReq.energy && population.current >= mReq.population &&
                out.food >= oReq.food && out.energy >= oReq.energy && out.pop >= oReq.population);
            if (isUltimate) {
                const dtarg = currentLevel.deliveryTargets || { food: 75, energy: 75 };
                const delivOk = dp.food >= dtarg.food && dp.energy >= dtarg.energy;
                const allGood = bothOk && delivOk;
                this.els['exp-win-status'].textContent = !out || !out.established
                    ? `1) Establish East Outpost (◆${(currentLevel.outpostCost || {}).ore || 35} ❖${(currentLevel.outpostCost || {}).crystal || 20})`
                    : !out.activated
                        ? `2) Activate Outpost (F ${Math.round(out.food)}/${actReq.food}, E ${Math.round(out.energy)}/${actReq.energy})`
                        : !delivOk
                            ? `3) Complete Deliveries (F ${Math.round(dp.food)}/${dtarg.food}, E ${Math.round(dp.energy)}/${dtarg.energy})`
                            : allGood
                                ? `✓ All Targets Met! Survive until 00:00 (${Math.ceil(this.game.missionTimer)}s)`
                                : `4) Hold Reserves: Main(≥${mReq.food}F/${mReq.energy}E/${mReq.population}P) & Outpost(≥${oReq.food}F/${oReq.energy}E/${oReq.population}P)`;
                this.els['exp-win-status'].className = `dual-stability ${allGood ? 'ok' : 'warn'}`;
            } else {
                this.els['exp-win-status'].textContent = !out || !out.established
                    ? '1) Drive to East Pad to establish Outpost'
                    : !out.activated
                        ? `2) Supply Outpost (F ${Math.round(out.food)}/${actReq.food}, E ${Math.round(out.energy)}/${actReq.energy}) to activate`
                        : bothOk
                            ? `✓ Both Zones Stabilized! Holding ${Math.floor(this.game.expansionHoldTimer)}/${holdReq}s`
                            : `3) Stabilize Main (F≥${mReq.food},E≥${mReq.energy},P≥${mReq.population}) & Outpost (F≥${oReq.food},E≥${oReq.energy},P≥${oReq.population})`;
                this.els['exp-win-status'].className = `dual-stability ${bothOk ? 'ok' : 'warn'}`;
            }
        }

        _updateTutorialTracker(isTimed) {
            const tracker = this.els['tutorial-tracker'];
            if (!tracker) return;
            tracker.classList.toggle('hidden', !isTimed);
            if (!isTimed || !this.game.tutorialState) return;

            const t = this.game.tutorialState;
            const steps = [
                { el: this.els['tut-step-1'], done: t.collectedFood, text: '1. Collect Food (West Zone · E / Click)' },
                { el: this.els['tut-step-2'], done: t.depositedFood, text: '2. Deposit Food at Central Base' },
                { el: this.els['tut-step-3'], done: t.collectedEnergy, text: '3. Collect Energy (East Zone · E / Click)' },
                { el: this.els['tut-step-4'], done: t.depositedEnergy, text: '4. Deposit Energy & hold until 00:00' }
            ];
            for (const s of steps) {
                if (!s.el) continue;
                s.el.textContent = `${s.done ? '☑' : '☐'} ${s.text}`;
                s.el.classList.toggle('done', s.done);
            }
        }

        _updateWarningStrip(resourceSystem, hubPct, player, currentLevel) {
            const strip = this.els['hud-warning-strip'];
            const textEl = this.els['hud-warning-text'];
            if (!strip || !textEl) return;

            const { food, energy, population } = resourceSystem.main;
            let msg = '';
            let level = '';

            if (food.status === 'critical') {
                msg = 'CRITICAL: FOOD DEPLETED — Population declining! Harvest Food (West) or build Oxygen/Bio-Domes.';
                level = 'critical';
            } else if (energy.status === 'critical') {
                msg = 'CRITICAL: ENERGY BLACKOUT — Operations slowed! Harvest Energy (East) or build Solar Arrays.';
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
            } else if (currentLevel && (currentLevel.mode === 'expansion_outpost' || currentLevel.mode === 'ultimate_survival') && this.game.criticalShortageTimer > 1.5) {
                const rem = Math.max(0, Math.ceil((currentLevel.criticalShortageLimit || 18) - this.game.criticalShortageTimer));
                msg = `CRITICAL RESOURCE SHORTAGE — Collapse in ${rem}s! Dispatch Transport Shuttle (G) or deposit cargo!`;
                level = 'critical';
            } else if (currentLevel && currentLevel.mode === 'ultimate_survival' && this.game.hazards.activeMissionEvent) {
                const ev = this.game.hazards.activeMissionEvent;
                const rem = Math.ceil(this.game.hazards.missionEventRemaining);
                if (ev.type === 'emergency_supply' && ev.supplyReq) {
                    msg = `EMERGENCY SUPPLY (${rem}s left): Deliver ${Math.round(ev.progFood)}/${ev.supplyReq.food} Food & ${Math.round(ev.progEnergy)}/${ev.supplyReq.energy} Energy!`;
                    level = 'critical';
                } else if (ev.type === 'energy_shortage') {
                    msg = `ENERGY SHORTAGE (${rem}s left): Grid draw +25%, output -28% — deliver Crystal or build Solar/Reactor!`;
                    level = 'critical';
                } else if (ev.type === 'food_interruption') {
                    msg = `FOOD INTERRUPTION (${rem}s left): Passive Food -60% — harvest Biomass & deliver!`;
                    level = 'low';
                } else {
                    msg = `${ev.title.toUpperCase()} (${rem}s left): Protect Colony Health, Energy & visibility!`;
                    level = 'low';
                }
            } else if (currentLevel && currentLevel.mode === 'ultimate_survival' && this.game.hazards.warningMissionEvent) {
                const wEv = this.game.hazards.warningMissionEvent;
                const inSec = Math.max(1, Math.ceil(wEv.start - this.game.elapsedTime));
                msg = `EVENT WARNING (${inSec}s): ${wEv.title} (${Math.round(wEv.end - wEv.start)}s duration) incoming — prepare!`;
                level = 'low';
            } else if (currentLevel && (currentLevel.mode === 'weather_survival' || currentLevel.mode === 'ultimate_survival') && this.game.hazards.weatherState === 'extreme_weather') {
                msg = 'EXTREME WEATHER: Solar -70% & Crop output cut, low visibility — guard Colony Health & Energy!';
                level = 'critical';
            } else if (currentLevel && (currentLevel.mode === 'weather_survival' || currentLevel.mode === 'ultimate_survival') && this.game.hazards.weatherState === 'sandstorm') {
                msg = 'SANDSTORM ACTIVE: Solar & Crop output reduced, limited visibility — protect stability!';
                level = 'low';
            } else if (currentLevel && (currentLevel.mode === 'weather_survival' || currentLevel.mode === 'ultimate_survival') && this.game.hazards.weatherNextEventIn <= 6) {
                msg = `WEATHER ALERT: ${this.game.hazards.weatherNextEventLabel} in ${Math.ceil(this.game.hazards.weatherNextEventIn)}s — deposit cargo now!`;
                level = 'low';
            } else if (currentLevel && (currentLevel.mode === 'timed_survival' || currentLevel.mode === 'weather_survival') && this.game.missionTimer <= 30) {
                const req = currentLevel.minRequirements || { food: 35, energy: 45, population: 5 };
                if (food.current < req.food || energy.current < req.energy || population.current < req.population) {
                    msg = `TIME RUNNING OUT: Reach Food ≥${req.food}, Energy ≥${req.energy}, Pop ≥${req.population} before 00:00!`;
                    level = 'low';
                }
            } else if (currentLevel && currentLevel.mode === 'ultimate_survival' && this.game.missionTimer <= 30) {
                msg = `FINAL COUNTDOWN (${Math.ceil(this.game.missionTimer)}s): Secure deliveries, Outpost & both zone minimums before 00:00!`;
                level = 'low';
            } else if (food.status === 'low') {
                msg = 'WARNING: FOOD RESERVE LOW — Collect Food in West Zone & deposit at Base.';
                level = 'low';
            } else if (energy.status === 'low') {
                msg = 'WARNING: ENERGY RESERVE LOW — Collect Energy in East Zone & deposit at Base.';
                level = 'low';
            } else if (player.getCargoTotal() >= player.cargoCapacity) {
                msg = 'ROVER CARGO FULL — Drive to Central Colony Base Deposit Point to unload.';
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

        showGameOver(victory, reason, summary = null) {
            const { hazards, currentLevel, kills, elapsedTime, colony, resourceSystem } = this.game;
            const res = summary || {
                victory,
                levelScore: this.game.score,
                bestScore: this.game.storage.getBestScore(currentLevel.id),
                totalScore: this.game.storage.getTotalScore(),
                stars: this.game.scoreData ? this.game.scoreData.stars : 0,
                isNewBest: false,
                breakdown: this.game.scoreData || {}
            };
            const stars = res.stars || 0;
            const b = res.breakdown || {};
            const newBestBadge = res.isNewBest ? '<span class="new-best-tag">NEW BEST!</span>' : '';

            this.toggleModal('screen-gameover', true);
            if (this.els['gameover-card']) {
                this.els['gameover-card'].className = `modal-card state-card ${victory ? 'win' : 'lose'}`;
            }
            if (this.els['gameover-badge']) {
                this.els['gameover-badge'].className = `state-badge ${victory ? 'win' : 'lose'}`;
                this.els['gameover-badge'].textContent = victory
                    ? `SECTOR ${currentLevel.levelNumber || currentLevel.id} // MISSION COMPLETED`
                    : `SECTOR ${currentLevel.levelNumber || currentLevel.id} // MISSION FAILED`;
            }
            if (this.els['gameover-reason-box']) {
                this.els['gameover-reason-box'].className = `reason-callout ${victory ? 'win' : 'lose'}`;
            }
            this.els['gameover-title'].textContent = victory ? 'MISSION COMPLETED' : 'MISSION FAILED';
            this.els['gameover-title'].className = victory ? 'victory-text' : 'defeat-text';
            this.els['gameover-subtitle'].textContent = victory ? reason : `Reason for Failure: ${reason}`;

            const { food, energy, population } = resourceSystem.main;
            const out = colony.outpost;
            const hasOutpost = !!(out && out.established);
            const totalPop = population.current + (hasOutpost && out.activated ? out.pop : 0);
            const maxPop = population.max + (hasOutpost && out.activated ? out.popMax : 0);

            const hubHp = colony.hub ? Math.max(0, Math.ceil(colony.hub.hp)) : 0;
            const hubMaxHp = colony.hub ? colony.hub.maxHp : 900;
            const hpPct = Math.round(((res.avgHpRatio !== undefined ? res.avgHpRatio : (hubHp / Math.max(1, hubMaxHp))) * 100));
            const colonyHealthStr = hasOutpost
                ? `${hpPct}% (Hub ${hubHp}/${hubMaxHp} · Out ${Math.max(0, Math.ceil(out.hp))}/${out.maxHp})`
                : `${hubHp}/${hubMaxHp} (${hpPct}%)`;

            let timeRemainingLabel = 'Time Remaining';
            let timeRemainingVal = '00:00';
            if (['timed_survival', 'weather_survival', 'ultimate_survival'].includes(currentLevel.mode)) {
                timeRemainingVal = this._formatClock(Math.ceil(this.game.missionTimer || 0));
            } else if (currentLevel.mode === 'expansion_outpost') {
                const holdReq = currentLevel.stabilityHoldSeconds || 20;
                const remHold = Math.max(0, holdReq - (this.game.expansionHoldTimer || 0));
                timeRemainingLabel = 'Hold Remaining';
                timeRemainingVal = this._formatClock(Math.ceil(remHold));
            } else if (currentLevel.parTimeSeconds) {
                const remPar = Math.max(0, currentLevel.parTimeSeconds - elapsedTime);
                timeRemainingLabel = 'Par Time Left';
                timeRemainingVal = this._formatClock(Math.ceil(remPar));
            } else {
                timeRemainingLabel = 'Time Elapsed';
                timeRemainingVal = this._formatClock(Math.floor(elapsedTime));
            }

            const breakdownHtml = `
                <div class="score-breakdown-box">
                    <div class="sb-item"><span>Collecting</span><strong class="pos">+${Math.round(b.collecting || 0)}</strong></div>
                    <div class="sb-item"><span>Delivering</span><strong class="pos">+${Math.round(b.delivering || 0)}</strong></div>
                    <div class="sb-item"><span>Population</span><strong class="pos">+${Math.round(b.population || 0)}</strong></div>
                    <div class="sb-item"><span>Colony Health</span><strong class="pos">+${Math.round(b.colonyHealth || 0)}</strong></div>
                    <div class="sb-item"><span>Objectives</span><strong class="pos">+${Math.round(b.objectives || 0)}</strong></div>
                    <div class="sb-item"><span>Efficiency</span><strong class="pos">+${Math.round(b.efficiency || 0)}</strong></div>
                    <div class="sb-item"><span>Resource Waste</span><strong class="neg">-${Math.round(b.wastePenalty || 0)}</strong></div>
                    <div class="sb-item"><span>Shortages / Failed</span><strong class="neg">-${Math.round((b.shortagePenalty || 0) + (b.failedObjectivesPenalty || 0))}</strong></div>
                </div>
            `;

            if (victory) {
                const dp = this.game.deliveryProgress || { food: 0, energy: 0 };
                let extraRow = '';
                if (currentLevel.mode === 'weather_survival') {
                    extraRow = `<div class="stat-box"><span>Events Survived</span><strong>${hazards.eventsSurvived} / ${hazards.totalWeatherEvents}</strong></div>`;
                } else if (currentLevel.mode === 'ultimate_survival') {
                    const evTotal = (hazards.missionEvents || []).length || hazards.totalWeatherEvents;
                    extraRow = `<div class="stat-box"><span>Deliveries &amp; Events</span><strong>${Math.round(dp.food)}F · ${Math.round(dp.energy)}E · ${hazards.missionEventsResolved}/${evTotal}</strong></div>`;
                } else if (!['timed_survival', 'dual_targets', 'expansion_outpost'].includes(currentLevel.mode)) {
                    extraRow = `<div class="stat-box"><span>Waves &amp; Kills</span><strong>${hazards.waveNumber} Waves · ${kills} Kills</strong></div>`;
                }

                this.els['gameover-stats'].innerHTML = `
                    <div class="stat-box"><span>Final Score</span><strong>${res.levelScore.toLocaleString()}${newBestBadge}</strong></div>
                    <div class="stat-box"><span>Remaining Population</span><strong>${totalPop} / ${maxPop}</strong></div>
                    <div class="stat-box"><span>Colony Health</span><strong>${colonyHealthStr}</strong></div>
                    <div class="stat-box"><span>${timeRemainingLabel}</span><strong>${timeRemainingVal}</strong></div>
                    <div class="stat-box"><span>Best Score / Total</span><strong>${res.bestScore.toLocaleString()} / ${res.totalScore.toLocaleString()}</strong></div>
                    <div class="stat-box"><span>Final Food / Energy</span><strong>${Math.round(food.current)} / ${Math.round(energy.current)}</strong></div>
                    ${extraRow}
                    ${breakdownHtml}
                    <div class="stat-box full"><span>Star Rating (${stars} / 3 Stars)</span><strong class="stars rating-stars">${'★'.repeat(stars)}${'☆'.repeat(3 - stars)}</strong></div>
                `;
            } else {
                this.els['gameover-stats'].innerHTML = `
                    <div class="stat-box"><span>Final Score</span><strong>${res.levelScore.toLocaleString()}</strong></div>
                    <div class="stat-box"><span>Best Score</span><strong>${res.bestScore.toLocaleString()}</strong></div>
                    <div class="stat-box"><span>Remaining Population</span><strong>${totalPop} / ${maxPop}</strong></div>
                    <div class="stat-box"><span>Colony Health</span><strong>${colonyHealthStr}</strong></div>
                    <div class="stat-box"><span>${timeRemainingLabel}</span><strong>${timeRemainingVal}</strong></div>
                    <div class="stat-box"><span>Time Survived</span><strong>${this._formatClock(Math.floor(elapsedTime))}</strong></div>
                    ${breakdownHtml}
                `;
            }

            const showNext = victory && Number(currentLevel.id) < 5;
            this.els['btn-next-level'].classList.toggle('hidden', !showNext);
            this.els['btn-next-level'].textContent = `Next Level (Level ${Number(currentLevel.id) + 1}) →`;
            this.els['btn-retry-level'].textContent = '↻ Restart';
            this.els['btn-retry-level'].className = victory ? 'btn-secondary' : 'btn-primary';
            this.els['btn-gameover-menu'].textContent = '⌂ Main Menu';
        }
    }

    RC.UIManager = UIManager;
})();
