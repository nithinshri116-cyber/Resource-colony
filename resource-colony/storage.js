/**
 * storage.js
 * Persistent local storage manager for campaign progress, records, and user settings.
 */
(() => {
    const RC = (window.RC = window.RC || {});

    const STORAGE_KEY = 'resource_colony_save_v1';

    const DEFAULT_SAVE = {
        unlockedLevel: 1,
        completedLevels: {}, // { [levelId]: { stars, bestScore, bestTime } }
        endlessBest: {
            wave: 0,
            score: 0,
            time: 0
        },
        settings: {
            masterVolume: 0.7,
            sfxVolume: 0.85,
            musicEnabled: true,
            envMuted: false,
            screenShake: true,
            showGrid: true,
            difficulty: 'normal' // 'casual' | 'normal' | 'hard'
        },
        stats: {
            totalResourcesMined: 0,
            totalEnemiesDefeated: 0,
            totalBuildingsBuilt: 0,
            gamesPlayed: 0
        }
    };

    class StorageManager {
        constructor() {
            this.data = this._load();
        }

        _load() {
            try {
                const raw = window.localStorage.getItem(STORAGE_KEY);
                if (!raw) return structuredCloneCompat(DEFAULT_SAVE);
                const parsed = JSON.parse(raw);
                return {
                    ...structuredCloneCompat(DEFAULT_SAVE),
                    ...parsed,
                    settings: {
                        ...DEFAULT_SAVE.settings,
                        ...(parsed.settings || {})
                    },
                    endlessBest: {
                        ...DEFAULT_SAVE.endlessBest,
                        ...(parsed.endlessBest || {})
                    },
                    stats: {
                        ...DEFAULT_SAVE.stats,
                        ...(parsed.stats || {})
                    },
                    completedLevels: parsed.completedLevels || {}
                };
            } catch (err) {
                console.warn('Storage load failed, using defaults:', err);
                return structuredCloneCompat(DEFAULT_SAVE);
            }
        }

        save() {
            try {
                window.localStorage.setItem(STORAGE_KEY, JSON.stringify(this.data));
                return true;
            } catch (err) {
                console.warn('Storage save failed:', err);
                return false;
            }
        }

        getSettings() {
            return this.data.settings;
        }

        updateSettings(partial) {
            this.data.settings = { ...this.data.settings, ...partial };
            this.save();
            return this.data.settings;
        }

        isLevelUnlocked(levelId) {
            if (levelId === 'endless') {
                return this.data.unlockedLevel >= 2 || Object.keys(this.data.completedLevels).length >= 1;
            }
            return Number(levelId) <= this.data.unlockedLevel;
        }

        recordLevelVictory(levelId, { score, time, stars }) {
            const key = String(levelId);
            const prev = this.data.completedLevels[key] || { stars: 0, bestScore: 0, bestTime: Infinity };
            this.data.completedLevels[key] = {
                stars: Math.max(prev.stars, stars),
                bestScore: Math.max(prev.bestScore, score),
                bestTime: Math.min(prev.bestTime, time)
            };
            const numericId = Number(levelId);
            if (!Number.isNaN(numericId) && numericId >= this.data.unlockedLevel) {
                this.data.unlockedLevel = Math.min(5, numericId + 1);
            }
            this.save();
        }

        recordEndlessRun({ wave, score, time }) {
            const prev = this.data.endlessBest;
            this.data.endlessBest = {
                wave: Math.max(prev.wave, wave),
                score: Math.max(prev.score, score),
                time: Math.max(prev.time, time)
            };
            this.save();
        }

        incrementStats(deltas) {
            for (const [k, v] of Object.entries(deltas)) {
                this.data.stats[k] = (this.data.stats[k] || 0) + v;
            }
            this.save();
        }

        resetAll() {
            this.data = structuredCloneCompat(DEFAULT_SAVE);
            this.save();
        }
    }

    function structuredCloneCompat(obj) {
        return JSON.parse(JSON.stringify(obj));
    }

    RC.StorageManager = StorageManager;
})();
