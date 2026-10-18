// ==UserScript==
// @name         [ LITUISM : GOLU_TERMINAL : ULTIMATE v4.0 ]
// @version      4.0.0
// @description  YouTube → LITUISM | Ultimate Modular System with Extended API
// @author       _GOLU_Architect_ & _VoidWalker_
// @match        *://*.youtube.com/*
// @grant        GM_addStyle
// @grant        GM_setValue
// @grant        GM_getValue
// @grant        GM_deleteValue
// @grant        GM_xmlhttpRequest
// @run-at       document-start
// ==/UserScript==

(function() {
    'use strict';

    // =====================================================================
    //  ██████   ЯДРО СИСТЕМЫ МОДУЛЕЙ  ██████
    // =====================================================================

    /**
     * Базовый класс для всех модулей эффектов
     * @class EffectModule
     * @description Предоставляет основу для создания любых эффектов
     */
    class EffectModule {
        /**
         * @param {string} name - Уникальное имя модуля
         * @param {Object} config - Конфигурация модуля
         * @param {boolean} config.enabled - Включен ли модуль (default: true)
         * @param {number} config.priority - Приоритет выполнения (0-999, выше = позже)
         * @param {number} config.interval - Интервал выполнения в мс (null = не выполнять)
         * @param {number} config.timeout - Таймаут выполнения в мс (null = не выполнять)
         * @param {string} config.dependencies - Массив имен модулей, от которых зависит
         * @param {Object} config.customData - Пользовательские данные
         */
        constructor(name, config = {}) {
            this.name = name;
            this.enabled = config.enabled !== undefined ? config.enabled : true;
            this.priority = config.priority || 0;
            this.interval = config.interval || null;
            this.timeout = config.timeout || null;
            this.dependencies = config.dependencies || [];
            this.customData = config.customData || {};

            this._intervalId = null;
            this._timeoutId = null;
            this._isRunning = false;
            this._startTime = null;
            this._executionCount = 0;
            this._lastExecution = null;
            this._errors = [];

            // Хранилище для созданных элементов
            this._elements = [];
        }

        // --- ЖИЗНЕННЫЙ ЦИКЛ ---

        /** Инициализация модуля (вызывается при старте) */
        init() {
            this._log('init', 'Initializing module');
            return this;
        }

        /** Применение эффекта (вызывается при старте и по интервалу) */
        apply() {
            this._log('apply', 'Applying effect');
            return this;
        }

        /** Очистка ресурсов (вызывается при остановке) */
        cleanup() {
            this._log('cleanup', 'Cleaning up');
            // Удаляем все сохраненные элементы
            this._elements.forEach(el => {
                if (el.parentNode) el.remove();
            });
            this._elements = [];
            return this;
        }

        /** Действие по интервалу */
        onInterval() {
            this._log('interval', `Interval execution #${this._executionCount + 1}`);
            this.apply();
        }

        /** Действие по таймауту */
        onTimeout() {
            this._log('timeout', 'Timeout triggered');
            this.apply();
        }

        // --- УПРАВЛЕНИЕ СОСТОЯНИЕМ ---

        /** Запуск модуля */
        start() {
            if (!this.enabled || this._isRunning) return this;

            this._isRunning = true;
            this._startTime = Date.now();
            this._log('start', 'Module started');

            try {
                this.init();
                this.apply();

                if (this.interval) {
                    this._intervalId = setInterval(() => {
                        this._executionCount++;
                        this._lastExecution = Date.now();
                        try {
                            this.onInterval();
                        } catch (e) {
                            this._handleError(e);
                        }
                    }, this.interval);
                }

                if (this.timeout) {
                    this._timeoutId = setTimeout(() => {
                        try {
                            this.onTimeout();
                        } catch (e) {
                            this._handleError(e);
                        }
                    }, this.timeout);
                }
            } catch (e) {
                this._handleError(e);
            }

            return this;
        }

        /** Остановка модуля */
        stop() {
            if (!this._isRunning) return this;

            this._log('stop', 'Module stopped');

            if (this._intervalId) {
                clearInterval(this._intervalId);
                this._intervalId = null;
            }
            if (this._timeoutId) {
                clearTimeout(this._timeoutId);
                this._timeoutId = null;
            }

            try {
                this.cleanup();
            } catch (e) {
                this._handleError(e);
            }

            this._isRunning = false;
            return this;
        }

        /** Переключение состояния */
        toggle() {
            this.enabled = !this.enabled;
            this._log('toggle', `Module ${this.enabled ? 'enabled' : 'disabled'}`);
            return this.enabled ? this.start() : this.stop();
        }

        /** Перезапуск модуля */
        restart() {
            this._log('restart', 'Restarting module');
            this.stop();
            return this.start();
        }

        // --- ВСПОМОГАТЕЛЬНЫЕ МЕТОДЫ ---

        /** Получение статистики модуля */
        getStats() {
            return {
                name: this.name,
                enabled: this.enabled,
                isRunning: this._isRunning,
                startTime: this._startTime,
                executionCount: this._executionCount,
                lastExecution: this._lastExecution,
                errors: this._errors.length,
                priority: this.priority,
                interval: this.interval,
                timeout: this.timeout,
                dependencies: this.dependencies,
                customData: this.customData
            };
        }

        /** Сохранение элемента для последующей очистки */
        _addElement(el) {
            this._elements.push(el);
            return el;
        }

        /** Логирование */
        _log(type, message) {
            if (window.LituismDebug) {
                console.log(`[${this.name}] ${type}: ${message}`);
            }
        }

        /** Обработка ошибок */
        _handleError(error) {
            this._errors.push({
                time: Date.now(),
                error: error.message || error,
                stack: error.stack
            });
            console.error(`[${this.name}] Error:`, error);
        }

        /** Проверка зависимостей */
        checkDependencies(manager) {
            if (!this.dependencies.length) return true;
            const missing = this.dependencies.filter(dep => !manager.get(dep));
            if (missing.length) {
                console.warn(`[${this.name}] Missing dependencies:`, missing);
                return false;
            }
            return true;
        }
    }

    // =====================================================================
    //  ██████   РАСШИРЕННЫЙ МЕНЕДЖЕР ЭФФЕКТОВ  ██████
    // =====================================================================

    /**
     * Расширенный менеджер эффектов с полным контролем
     * @class EffectManager
     */
    class EffectManager {
        constructor() {
            this.effects = new Map();
            this.running = false;
            this._startTime = null;
            this._eventListeners = new Map();
            this._globalState = {};
            this._initialized = false;
        }

        // --- РЕГИСТРАЦИЯ МОДУЛЕЙ ---

        /**
         * Регистрация одного модуля
         * @param {Class} EffectClass - Класс модуля
         * @param {Object} config - Конфигурация для модуля
         * @returns {EffectManager} this для цепочки
         */
        register(EffectClass, config = {}) {
            const effect = new EffectClass(config);
            // Проверяем, что имя уникально
            if (this.effects.has(effect.name)) {
                console.warn(`Module "${effect.name}" already registered, overwriting`);
            }
            this.effects.set(effect.name, effect);
            this._emit('register', { name: effect.name, module: effect });
            return this;
        }

        /**
         * Регистрация нескольких модулей
         * @param {Array} modules - Массив [Класс, конфиг] или [Класс]
         * @returns {EffectManager} this для цепочки
         */
        registerMany(modules) {
            modules.forEach(item => {
                if (Array.isArray(item)) {
                    this.register(item[0], item[1] || {});
                } else {
                    this.register(item);
                }
            });
            return this;
        }

        /**
         * Регистрация модуля с проверкой зависимостей
         * @param {Class} EffectClass - Класс модуля
         * @param {Object} config - Конфигурация
         * @param {boolean} force - Принудительная регистрация
         * @returns {EffectManager} this для цепочки
         */
        registerSafe(EffectClass, config = {}, force = false) {
            const tempModule = new EffectClass(config);
            if (!force && tempModule.dependencies) {
                const missing = tempModule.dependencies.filter(dep => !this.effects.has(dep));
                if (missing.length) {
                    console.warn(`[${tempModule.name}] Dependencies missing: ${missing.join(', ')}, skipping`);
                    return this;
                }
            }
            return this.register(EffectClass, config);
        }

        // --- УПРАВЛЕНИЕ ЗАПУСКОМ ---

        /** Запуск всех модулей */
        start() {
            if (this.running) return this;

            this.running = true;
            this._startTime = Date.now();
            this._emit('start', { timestamp: this._startTime });

            // Сортируем по приоритету
            const sorted = this.getByPriority();
            sorted.forEach(effect => {
                if (effect.enabled) {
                    try {
                        effect.start();
                    } catch (e) {
                        console.error(`[${effect.name}] Start error:`, e);
                    }
                }
            });

            this._initialized = true;
            this._emit('started', { modules: sorted.length });
            return this;
        }

        /** Остановка всех модулей */
        stop() {
            if (!this.running) return this;

            this._emit('stop', {});
            this.effects.forEach(effect => {
                try {
                    effect.stop();
                } catch (e) {
                    console.error(`[${effect.name}] Stop error:`, e);
                }
            });

            this.running = false;
            this._emit('stopped', {});
            return this;
        }

        /** Перезапуск всех модулей */
        restart() {
            this._emit('restart', {});
            this.stop();
            return this.start();
        }

        // --- УПРАВЛЕНИЕ ОТДЕЛЬНЫМИ МОДУЛЯМИ ---

        /** Получение модуля по имени */
        get(name) {
            return this.effects.get(name);
        }

        /** Получение всех модулей */
        getAll() {
            return Array.from(this.effects.values());
        }

        /** Получение модулей по приоритету */
        getByPriority() {
            return this.getAll().sort((a, b) => a.priority - b.priority);
        }

        /** Получение модулей по фильтру */
        getFiltered(filter) {
            return this.getAll().filter(filter);
        }

        /** Включение/выключение модуля */
        toggle(name) {
            const effect = this.effects.get(name);
            if (effect) {
                const result = effect.toggle();
                this._emit('toggle', { name, enabled: effect.enabled });
                return result;
            }
            return false;
        }

        /** Включение модуля */
        enable(name) {
            const effect = this.effects.get(name);
            if (effect && !effect.enabled) {
                effect.enabled = true;
                if (this.running) effect.start();
                this._emit('enable', { name });
                return true;
            }
            return false;
        }

        /** Выключение модуля */
        disable(name) {
            const effect = this.effects.get(name);
            if (effect && effect.enabled) {
                effect.enabled = false;
                if (this.running) effect.stop();
                this._emit('disable', { name });
                return true;
            }
            return false;
        }

        /** Проверка наличия модуля */
        has(name) {
            return this.effects.has(name);
        }

        /** Получение статистики модуля */
        getStats(name) {
            const effect = this.effects.get(name);
            return effect ? effect.getStats() : null;
        }

        /** Получение общей статистики */
        getGlobalStats() {
            const modules = this.getAll();
            return {
                totalModules: modules.length,
                runningModules: modules.filter(m => m._isRunning).length,
                enabledModules: modules.filter(m => m.enabled).length,
                totalErrors: modules.reduce((sum, m) => sum + m._errors.length, 0),
                startTime: this._startTime,
                running: this.running,
                initialized: this._initialized
            };
        }

        // --- СОБЫТИЯ ---

        /** Подписка на события */
        on(event, callback) {
            if (!this._eventListeners.has(event)) {
                this._eventListeners.set(event, []);
            }
            this._eventListeners.get(event).push(callback);
            return this;
        }

        /** Отписка от событий */
        off(event, callback) {
            if (this._eventListeners.has(event)) {
                const listeners = this._eventListeners.get(event);
                const index = listeners.indexOf(callback);
                if (index !== -1) {
                    listeners.splice(index, 1);
                }
            }
            return this;
        }

        /** Одноразовая подписка */
        once(event, callback) {
            const wrapper = (...args) => {
                callback(...args);
                this.off(event, wrapper);
            };
            return this.on(event, wrapper);
        }

        /** Внутренний эмиттер событий */
        _emit(event, data) {
            if (this._eventListeners.has(event)) {
                this._eventListeners.get(event).forEach(callback => {
                    try {
                        callback(data);
                    } catch (e) {
                        console.error('Event callback error:', e);
                    }
                });
            }
        }

        // --- ГЛОБАЛЬНОЕ СОСТОЯНИЕ ---

        /** Установка глобального состояния */
        setState(key, value) {
            this._globalState[key] = value;
            this._emit('stateChange', { key, value });
            return this;
        }

        /** Получение глобального состояния */
        getState(key) {
            return this._globalState[key];
        }

        /** Получение всего глобального состояния */
        getAllState() {
            return { ...this._globalState };
        }

        // --- УТИЛИТЫ ---

        /** Создание группы модулей */
        createGroup(name, modules) {
            const group = {
                name: name,
                modules: modules,
                start: () => {
                    modules.forEach(mod => {
                        const m = this.get(mod);
                        if (m) m.start();
                    });
                },
                stop: () => {
                    modules.forEach(mod => {
                        const m = this.get(mod);
                        if (m) m.stop();
                    });
                },
                toggle: () => {
                    const allEnabled = modules.every(mod => {
                        const m = this.get(mod);
                        return m && m.enabled;
                    });
                    modules.forEach(mod => {
                        const m = this.get(mod);
                        if (m) {
                            if (allEnabled) {
                                m.stop();
                                m.enabled = false;
                            } else {
                                m.enabled = true;
                                m.start();
                            }
                        }
                    });
                    return !allEnabled;
                }
            };
            this._emit('groupCreated', { name, group });
            return group;
        }

        /** Сброс всех модулей к начальному состоянию */
        reset() {
            this.stop();
            this.effects.forEach(effect => {
                effect._errors = [];
                effect._executionCount = 0;
            });
            this._startTime = null;
            this._emit('reset', {});
            return this;
        }

        /** Загрузка конфигурации модулей */
        loadConfig(configs) {
            Object.entries(configs).forEach(([name, config]) => {
                const effect = this.get(name);
                if (effect) {
                    Object.assign(effect, config);
                    this._emit('configLoaded', { name, config });
                }
            });
            return this;
        }

        /** Экспорт конфигурации */
        exportConfig() {
            const config = {};
            this.effects.forEach((effect, name) => {
                config[name] = {
                    enabled: effect.enabled,
                    priority: effect.priority,
                    interval: effect.interval,
                    timeout: effect.timeout,
                    customData: effect.customData
                };
            });
            return config;
        }

        /** Импорт конфигурации */
        importConfig(config) {
            return this.loadConfig(config);
        }
    }

    // =====================================================================
    //  ██████   БАЗОВЫЕ КОМПОНЕНТЫ  ██████
    // =====================================================================

    // --- ГЕНЕРАТОР ПАЛИТР ---
    function generatePalette() {
        const reds = ['#cc0033', '#ff0033', '#aa0022', '#dd0044', '#bb0033', '#ff1133', '#cc1144', '#ee0033', '#ff2244'];
        const darks = ['#0a0505', '#080303', '#0d0606', '#050202', '#100808', '#0c0404', '#090303'];
        const redAccents = ['#ff2244', '#ff3344', '#ff1144', '#ff0033', '#ff0055', '#ff4466', '#ff2255'];
        const textColors = ['#aa8888', '#997777', '#bb9999', '#886666', '#ccaaaa', '#ddbbbb', '#998888'];

        return {
            name: 'LITUISM_' + Math.floor(Math.random() * 999),
            bg: darks[Math.floor(Math.random() * darks.length)],
            primary: '#1a0a0a',
            accent: reds[Math.floor(Math.random() * reds.length)],
            text: textColors[Math.floor(Math.random() * textColors.length)],
            glitch: redAccents[Math.floor(Math.random() * redAccents.length)],
            blood: '#880011',
            rust: '#3d1a0a',
            terminal: '#ff0033',
            darkRed: '#440000',
            code: '#ff2244',
            terminalBg: '#0a0303'
        };
    }

    let COLORS = generatePalette();
    GM_setValue('lituism_palette', JSON.stringify(COLORS));

    // --- СЛОВАРИ ---
    const TERMINAL_SYMBOLS = ['⧫', '◈', '⬡', '⍟', '⧩', '⌘', '⏣', '⧨', '⬢', '⎔', '⧪', '⟡', '⤉', '⤈', '⨯', '⛧', '☿', '♆', '⫷', '⫸', '⟳', '▣', '⚡', '⍟', '⍟', '⧫', '◈', '⬡'];

    const GCODE = {
        'Главная': 'G00 HOME',
        'Shorts': 'G01 SHORT',
        'Подписки': 'G02 SUBSCRIBE',
        'Вы': 'G03 PROFILE',
        'История': 'G04 LOG',
        'Навигатор': 'G05 NAV',
        'Музыка': 'G06 AUDIO',
        'Фильмы': 'G07 VIDEO',
        'Трансляции': 'G08 LIVE',
        'Войти': 'LOGIN',
        'Подписаться': 'SUBSCRIBE',
        'Поделиться': 'SHARE',
        'Скачать': 'DOWNLOAD',
        'Поиск': 'SCAN',
        'Настройки': 'CONFIG',
        'О сервисе': 'ABOUT',
        'Прессе': 'PRESS',
        'Авторские права': 'COPYRIGHT',
        'Связаться с нами': 'CONTACT',
        'Авторам': 'CREATORS',
        'Рекламодателям': 'ADS',
        'Разработчикам': 'DEVELOPERS',
        'Условия использования': 'TERMS',
        'Конфиденциальность': 'PRIVACY',
        'Правила и безопасность': 'POLICY',
        'Как работает YouTube': 'HOWTO',
        'Тестирование новых функций': 'BETA',
        'Жалобы': 'REPORT',
        'YouTube Music': 'AUDIO_STREAM',
        'YouTube Детям': 'KIDS_MODE',
        'Создать': 'NEW',
        'Уведомления': 'NOTIFY',
        'Голосовой поиск': 'VOICE_SCAN',
        'Пропустить': 'SKIP',
        'Комментарий': 'COMMENT',
        'Добавить': 'ADD',
        'Отменить': 'CANCEL',
        'Регистрация': 'REGISTER',
        'Назад': 'BACK',
        'Гид': 'GUIDE',
        'Фильмы': 'MOVIES',
        'Трансляции': 'LIVE'
    };

    const CHAR_MAP = {
        'а': 'α', 'б': 'β', 'в': 'ν', 'г': 'γ', 'д': 'δ',
        'е': 'Σ', 'ё': 'Σ', 'ж': 'Ж', 'з': 'Ζ', 'и': '¡',
        'й': 'Й', 'к': 'κ', 'л': 'λ', 'м': 'μ', 'н': 'Ħ',
        'о': 'ø', 'п': 'π', 'р': 'ρ', 'с': '§', 'т': '†',
        'у': 'υ', 'ф': 'φ', 'х': '╳', 'ц': 'Ц', 'ч': 'Ч',
        'ш': 'Ш', 'щ': 'Щ', 'ъ': 'Ъ', 'ы': 'Ы', 'ь': 'Ь',
        'э': 'Э', 'ю': 'Ю', 'я': 'Я',
        'a': 'α', 'b': 'β', 'c': '¢', 'd': 'δ', 'e': 'Σ',
        'f': 'ƒ', 'g': 'Ğ', 'h': 'ħ', 'i': '¡', 'j': 'ĵ',
        'k': 'κ', 'l': 'λ', 'm': 'μ', 'n': 'η', 'o': 'ø',
        'p': 'ρ', 'q': 'φ', 'r': 'я', 's': '§', 't': '†',
        'u': 'υ', 'v': 'ν', 'w': 'ω', 'x': '╳', 'y': '¥',
        'z': 'ζ'
    };

    const HEX_VALUES = ['0x00', '0x01', '0x02', '0x03', '0x04', '0x05', '0x06', '0x07', '0x08', '0x09', '0x0A', '0x0B', '0x0C', '0x0D', '0x0E', '0x0F'];
    const ASSEMBLY_INSTRUCTIONS = ['MOV', 'ADD', 'SUB', 'MUL', 'DIV', 'JMP', 'CMP', 'JE', 'JNE', 'JG', 'JL', 'PUSH', 'POP', 'CALL', 'RET', 'NOP', 'HLT'];

    // =====================================================================
    //  ██████   СОЗДАНИЕ МЕНЕДЖЕРА  ██████
    // =====================================================================

    const effectManager = new EffectManager();

    // =====================================================================
    //  ██████   МОДУЛИ ЭФФЕКТОВ  ██████
    // =====================================================================

    // ========== 1. СТИЛИ (БАЗОВЫЙ МОДУЛЬ) ==========
    class StylesModule extends EffectModule {
        constructor(config) {
            super('Styles', {
                priority: 0,
                ...config
            });
            this.styleElement = null;
        }

        init() {
            this.injectStyles();
        }

        injectStyles() {
            if (this.styleElement) {
                this.styleElement.remove();
            }

            this.styleElement = document.createElement('style');
            this.styleElement.textContent = `
                @import url('https://fonts.googleapis.com/css2?family=Share+Tech+Mono&family=Orbitron:wght@400;700;900&family=Special+Elite&display=swap');

                * {
                    font-family: 'Share Tech Mono', 'Orbitron', monospace !important;
                    transition: all 0.25s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                    box-sizing: border-box !important;
                }

                body, ytd-app {
                    background: ${COLORS.bg} !important;
                    background-image:
                        linear-gradient(rgba(136, 0, 17, 0.04) 1px, transparent 1px),
                        linear-gradient(90deg, rgba(136, 0, 17, 0.04) 1px, transparent 1px),
                        radial-gradient(ellipse at 20% 50%, ${COLORS.accent}08 0%, transparent 50%),
                        radial-gradient(ellipse at 80% 50%, ${COLORS.blood}08 0%, transparent 50%);
                    background-size: 15px 15px, 15px 15px, 100% 100%, 100% 100% !important;
                    cursor: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="28" height="28" viewBox="0 0 28 28"><text y="24" font-size="24" fill="${COLORS.accent}" font-family="monospace">⧫</text></svg>') 14 14, crosshair !important;
                    min-height: 100vh !important;
                    position: relative !important;
                    overflow-x: hidden !important;
                    padding-top: 22px !important;
                }

                body::before {
                    content: "⧫ SYSTEM: ONLINE ⧫ GOLU_ACTIVE ⧫ NODE: ${Math.floor(Math.random() * 999)} ⧫";
                    position: fixed;
                    top: 0;
                    left: 0;
                    right: 0;
                    padding: 2px 15px;
                    background: ${COLORS.terminalBg}ee;
                    color: ${COLORS.accent}77;
                    font-family: 'Share Tech Mono', monospace;
                    font-size: 8px;
                    letter-spacing: 2px;
                    z-index: 99999;
                    pointer-events: none;
                    border-bottom: 1px solid ${COLORS.accent}33;
                    text-shadow: 0 0 5px ${COLORS.accent}22;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                }

                body::after {
                    content: "⧫ GOLU_TERMINAL v4.0 ⧫ | ⧫ ${HEX_VALUES[Math.floor(Math.random() * HEX_VALUES.length)]} ${HEX_VALUES[Math.floor(Math.random() * HEX_VALUES.length)]} ⧫";
                    position: fixed;
                    bottom: 2px;
                    left: 50%;
                    transform: translateX(-50%);
                    color: ${COLORS.accent}55;
                    font-family: 'Share Tech Mono', monospace;
                    font-size: 8px;
                    letter-spacing: 2px;
                    z-index: 99999;
                    pointer-events: none;
                    text-shadow: 0 0 10px ${COLORS.accent}22;
                    background: ${COLORS.terminalBg}88;
                    padding: 2px 15px;
                    border: 1px solid ${COLORS.accent}22;
                    white-space: nowrap;
                }

                #masthead {
                    background: ${COLORS.primary}ee !important;
                    border-bottom: 2px solid ${COLORS.accent}33 !important;
                    backdrop-filter: blur(10px) !important;
                    margin-top: 20px !important;
                    box-shadow: 0 2px 30px ${COLORS.accent}11 !important;
                }

                ytd-topbar-logo-renderer::after {
                    content: "⧫ GOLU_TUBE ⧫";
                    font-family: 'Orbitron', monospace;
                    font-size: 16px;
                    font-weight: 900;
                    color: ${COLORS.accent};
                    text-shadow: 0 0 20px ${COLORS.accent}44, 0 0 40px ${COLORS.blood}33, 0 0 60px ${COLORS.accent}22;
                    letter-spacing: 4px;
                    padding: 0 15px;
                    animation: logoGlow 3s infinite alternate;
                }

                @keyframes logoGlow {
                    0% { text-shadow: 0 0 20px ${COLORS.accent}44, 0 0 40px ${COLORS.blood}33; }
                    100% { text-shadow: 0 0 30px ${COLORS.accent}66, 0 0 60px ${COLORS.blood}44, 0 0 80px ${COLORS.accent}33; }
                }

                /* Квадратные картинки */
                img, .ytThumbnailViewModelImage img, ytd-thumbnail img, #thumbnail img,
                .yt-core-image, .yt-img-shadow img, img[src*="yt3"], img[src*="yt3.ggpht.com"],
                .ytd-thumbnail img, .ytd-video-renderer img, #avatar img,
                .ytd-channel-avatar-renderer img, .ytd-video-owner-renderer img {
                    border-radius: 0 !important;
                    clip-path: inset(0) !important;
                    image-rendering: pixelated !important;
                    image-rendering: crisp-edges !important;
                    object-fit: cover !important;
                    aspect-ratio: 1/1 !important;
                    width: 100% !important;
                    height: 100% !important;
                    min-width: 50px !important;
                    min-height: 50px !important;
                    transition: all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                }

                /* Постэффекты на превью */
                .ytThumbnailViewModelImage::before, ytd-thumbnail::before, #thumbnail::before {
                    content: "";
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background:
                        repeating-linear-gradient(45deg, transparent, transparent 5px, ${COLORS.accent}08 5px, ${COLORS.accent}08 6px, transparent 6px, transparent 12px),
                        repeating-linear-gradient(-45deg, transparent, transparent 5px, ${COLORS.glitch}06 5px, ${COLORS.glitch}06 6px, transparent 6px, transparent 12px);
                    pointer-events: none;
                    z-index: 10;
                    animation: glassEffect 3s infinite linear;
                    mix-blend-mode: screen;
                }

                @keyframes glassEffect {
                    0% { background-position: 0 0, 0 0; }
                    100% { background-position: 50px 50px, -50px -50px; }
                }

                .ytThumbnailViewModelImage::after, ytd-thumbnail::after, #thumbnail::after {
                    content: "";
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background: linear-gradient(0deg, ${COLORS.accent}22 0%, transparent 50%, ${COLORS.glitch}22 100%);
                    pointer-events: none;
                    z-index: 9;
                    mix-blend-mode: overlay;
                    animation: rgbShift 2s infinite alternate;
                }

                @keyframes rgbShift {
                    0% { filter: hue-rotate(0deg) opacity(0.3); transform: scale(1); }
                    50% { filter: hue-rotate(30deg) opacity(0.6); transform: scale(1.05); }
                    100% { filter: hue-rotate(60deg) opacity(0.3); transform: scale(1); }
                }

                .ytThumbnailViewModelImage img, ytd-thumbnail img, #thumbnail img {
                    filter:
                        contrast(1.8) saturate(2.2) brightness(0.9) hue-rotate(${Math.random() * 30}deg)
                        drop-shadow(0 0 30px ${COLORS.accent}44) drop-shadow(0 0 60px ${COLORS.glitch}33) !important;
                    transform: scale(1.02) !important;
                    animation: thumbnailGlitch 2.5s infinite alternate !important;
                }

                @keyframes thumbnailGlitch {
                    0%, 100% { filter: contrast(1.8) saturate(2.2) brightness(0.9) hue-rotate(0deg); transform: scale(1.02) translate(0, 0); }
                    10% { filter: contrast(2.5) saturate(3.5) brightness(0.6) hue-rotate(30deg); transform: scale(1.05) translate(-3px, 2px); }
                    20% { filter: contrast(1.2) saturate(1.5) brightness(1.2) hue-rotate(-20deg); transform: scale(0.98) translate(3px, -2px); }
                    30% { filter: contrast(3) saturate(4) brightness(0.5) hue-rotate(60deg); transform: scale(1.08) translate(-2px, -3px); }
                }

                .ytThumbnailViewModelImage:hover img, ytd-thumbnail:hover img, #thumbnail:hover img {
                    filter: contrast(3) saturate(5) brightness(0.5) hue-rotate(${Math.random() * 360}deg)
                        drop-shadow(0 0 50px ${COLORS.glitch}) drop-shadow(0 0 100px ${COLORS.accent}) blur(2px) !important;
                    transform: scale(1.15) rotate(${Math.random() * 10 - 5}deg) !important;
                }

                /* Кнопки */
                ytd-button-renderer, button, .ytSpecButtonShapeNextHost {
                    background: transparent !important;
                    border: 1px solid ${COLORS.accent}44 !important;
                    border-radius: 0 !important;
                    color: ${COLORS.text} !important;
                    font-family: 'Share Tech Mono', monospace !important;
                    text-transform: uppercase !important;
                    letter-spacing: 1px !important;
                    padding: 5px 14px !important;
                    transition: all 0.3s ease !important;
                    position: relative !important;
                    overflow: hidden !important;
                }

                ytd-button-renderer:hover, button:hover {
                    background: ${COLORS.accent}22 !important;
                    border-color: ${COLORS.accent} !important;
                    box-shadow: 0 0 30px ${COLORS.accent}33 !important;
                    color: ${COLORS.accent} !important;
                    transform: translateY(-1px) !important;
                }

                /* Поиск */
                yt-searchbox {
                    background: ${COLORS.primary} !important;
                    border: 1px solid ${COLORS.accent}44 !important;
                    border-radius: 0 !important;
                }

                yt-searchbox:hover {
                    border-color: ${COLORS.accent} !important;
                    box-shadow: 0 0 30px ${COLORS.accent}22 !important;
                }

                .ytSearchboxComponentInput {
                    color: ${COLORS.accent} !important;
                    font-family: 'Share Tech Mono', monospace !important;
                }

                /* Боковая панель */
                #guide-renderer {
                    background: ${COLORS.primary}ee !important;
                    border-right: 1px solid ${COLORS.accent}33 !important;
                    backdrop-filter: blur(10px) !important;
                }

                ytd-guide-entry-renderer tp-yt-paper-item {
                    background: transparent !important;
                    border-left: 2px solid transparent !important;
                    padding: 6px 16px !important;
                    transition: all 0.3s ease !important;
                }

                ytd-guide-entry-renderer tp-yt-paper-item:hover {
                    background: ${COLORS.accent}11 !important;
                    border-left-color: ${COLORS.accent} !important;
                    box-shadow: -5px 0 20px ${COLORS.accent}22 !important;
                    transform: translateX(3px) !important;
                }

                ytd-guide-entry-renderer[active] tp-yt-paper-item {
                    background: ${COLORS.accent}11 !important;
                    border-left: 2px solid ${COLORS.accent} !important;
                }

                /* Карточки видео */
                yt-lockup-view-model, ytd-rich-item-renderer, ytd-video-renderer {
                    background: ${COLORS.primary}88 !important;
                    border: 1px solid ${COLORS.accent}22 !important;
                    border-radius: 0 !important;
                    padding: 8px !important;
                    margin: 8px !important;
                    transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                    backdrop-filter: blur(5px) !important;
                    position: relative !important;
                    overflow: hidden !important;
                }

                yt-lockup-view-model:hover, ytd-rich-item-renderer:hover {
                    border-color: ${COLORS.accent} !important;
                    box-shadow: 0 0 40px ${COLORS.accent}22, inset 0 0 40px ${COLORS.accent}11 !important;
                    transform: translateY(-3px) scale(1.005) !important;
                }

                /* Прогресс-бар */
                .ytp-play-progress {
                    background: ${COLORS.accent} !important;
                    box-shadow: 0 0 30px ${COLORS.accent}44, 0 0 60px ${COLORS.blood}33 !important;
                }

                .ytp-scrubber-button {
                    background: ${COLORS.accent} !important;
                    box-shadow: 0 0 30px ${COLORS.accent}66, 0 0 60px ${COLORS.accent}44 !important;
                }

                /* Аватарки */
                img[src*="yt3"], img[src*="yt3.ggpht.com"], yt-img-shadow #img {
                    border: 1px solid ${COLORS.accent}44 !important;
                    filter: contrast(1.1) saturate(0.7) hue-rotate(-10deg) drop-shadow(0 0 10px ${COLORS.accent}11) !important;
                }

                /* Комментарии */
                ytd-comment-renderer {
                    border-left: 2px solid ${COLORS.accent}22 !important;
                    padding-left: 12px !important;
                    margin: 5px 0 !important;
                }

                ytd-comment-renderer:hover {
                    border-left-color: ${COLORS.accent} !important;
                    background: ${COLORS.accent}05 !important;
                    box-shadow: -5px 0 20px ${COLORS.accent}11 !important;
                }

                #contenteditable-root, [contenteditable="true"] {
                    background: ${COLORS.primary}88 !important;
                    color: ${COLORS.text} !important;
                    border: 1px solid ${COLORS.accent}33 !important;
                    padding: 10px !important;
                    font-family: 'Share Tech Mono', monospace !important;
                }

                #contenteditable-root:focus, [contenteditable="true"]:focus {
                    border-color: ${COLORS.accent} !important;
                    box-shadow: 0 0 40px ${COLORS.accent}22 !important;
                }

                /* Скроллбар */
                ::-webkit-scrollbar {
                    width: 8px;
                    background: ${COLORS.bg};
                }
                ::-webkit-scrollbar-thumb {
                    background: ${COLORS.accent}44;
                    border: 1px solid ${COLORS.accent}22;
                }
                ::-webkit-scrollbar-track {
                    background: ${COLORS.primary};
                    border-left: 1px solid ${COLORS.accent}11;
                }

                /* Дополнительные анимации */
                @keyframes scanlineAnim {
                    0% { top: -5%; opacity: 0; }
                    10% { opacity: 1; }
                    90% { opacity: 1; }
                    100% { top: 105%; opacity: 0; }
                }

                @keyframes cursorBlink {
                    0%, 100% { opacity: 1; }
                    50% { opacity: 0; }
                }

                @keyframes artifactFloat {
                    0% { opacity: 0; transform: translateY(20px) scale(0.5) rotate(0deg); }
                    20% { opacity: 0.6; }
                    80% { opacity: 0.6; }
                    100% { opacity: 0; transform: translateY(-50px) scale(1.5) rotate(360deg); }
                }
            `;
            document.head.appendChild(this.styleElement);
        }

        cleanup() {
            if (this.styleElement) {
                this.styleElement.remove();
                this.styleElement = null;
            }
        }
    }

    // ========== 2. ПРОКЛЯТИЕ ТЕКСТА ==========
    class CurseTextModule extends EffectModule {
        constructor(config) {
            super('CurseText', {
                priority: 10,
                interval: 5000,
                ...config
            });
            this.observer = null;
        }

        curseText(text) {
            if (!text || text.length < 1) return text;

            for (let key in GCODE) {
                if (text.toLowerCase().includes(key.toLowerCase())) {
                    return GCODE[key];
                }
            }

            let result = '';
            for (let char of text) {
                const lower = char.toLowerCase();
                result += CHAR_MAP[lower] || char;
            }

            if (Math.random() > 0.85 && result.length > 3) {
                const pos = Math.floor(Math.random() * result.length);
                const symbol = TERMINAL_SYMBOLS[Math.floor(Math.random() * TERMINAL_SYMBOLS.length)];
                result = result.slice(0, pos) + symbol + result.slice(pos);
            }

            return result;
        }

        scanAndCorrupt(node) {
            if (!node) return;

            if (node.nodeType === 3 && node.textContent?.trim().length > 0) {
                const cursed = this.curseText(node.textContent);
                if (cursed !== node.textContent) {
                    node.textContent = cursed;
                }
            } else if (node.nodeType === 1 &&
                      !['SCRIPT', 'STYLE', 'NOSCRIPT', 'IFRAME', 'VIDEO', 'AUDIO'].includes(node.tagName)) {
                node.childNodes.forEach(child => this.scanAndCorrupt(child));
            }
        }

        init() {
            this.apply();

            this.observer = new MutationObserver((mutations) => {
                mutations.forEach(m => {
                    m.addedNodes.forEach(node => {
                        if (node.nodeType === 1) {
                            this.scanAndCorrupt(node);
                        }
                    });
                });
            });

            this.observer.observe(document.body, {
                childList: true,
                subtree: true,
                characterData: true
            });
        }

        apply() {
            this.scanAndCorrupt(document.body);
        }

        onInterval() {
            this.apply();
        }

        cleanup() {
            if (this.observer) {
                this.observer.disconnect();
                this.observer = null;
            }
        }
    }

    // ========== 3. АРТЕФАКТЫ ==========
    class ArtifactModule extends EffectModule {
        constructor(config) {
            super('Artifacts', {
                priority: 20,
                interval: 8000,
                ...config
            });
        }

        createArtifact() {
            const art = document.createElement('div');
            const symbols = TERMINAL_SYMBOLS;
            art.textContent = symbols[Math.floor(Math.random() * symbols.length)];
            art.style.cssText = `
                position: fixed;
                top: ${Math.random() * 100}vh;
                left: ${Math.random() * 100}vw;
                font-size: ${20 + Math.random() * 40}px;
                color: ${COLORS.accent}22;
                font-family: 'Orbitron', monospace;
                pointer-events: none;
                z-index: 9996;
                text-shadow: 0 0 30px ${COLORS.accent}22;
                animation: artifactFloat ${3 + Math.random() * 4}s ease-in-out forwards;
            `;
            document.body.appendChild(art);
            this._addElement(art);
            setTimeout(() => {
                if (art.parentNode) art.remove();
            }, 5000);
        }

        onInterval() {
            if (Math.random() > 0.6) {
                this.createArtifact();
            }
            if (Math.random() > 0.8) {
                setTimeout(() => this.createArtifact(), 500);
            }
        }
    }

    // ========== 4. СКАНИРУЮЩИЕ ЛИНИИ ==========
    class ScanlineModule extends EffectModule {
        constructor(config) {
            super('Scanlines', {
                priority: 30,
                interval: 8000,
                ...config
            });
        }

        createScanline() {
            const line = document.createElement('div');
            line.className = 'scanline-effect';
            const height = 1 + Math.random() * 3;
            line.style.cssText = `
                position: fixed;
                width: ${80 + Math.random() * 20}%;
                height: ${height}px;
                left: ${Math.random() * 10}%;
                top: -5%;
                background: linear-gradient(90deg,
                    transparent 0%,
                    ${COLORS.accent}22 20%,
                    ${COLORS.accent}44 50%,
                    ${COLORS.accent}22 80%,
                    transparent 100%
                );
                box-shadow: 0 0 20px ${COLORS.accent}33;
                pointer-events: none;
                z-index: 9999;
                animation: scanlineAnim 2.5s ease-in-out forwards;
                opacity: 0;
            `;
            document.body.appendChild(line);
            this._addElement(line);
            setTimeout(() => {
                if (line.parentNode) line.remove();
            }, 2500);
        }

        onInterval() {
            if (Math.random() > 0.5) {
                this.createScanline();
                if (Math.random() > 0.8) {
                    setTimeout(() => this.createScanline(), 500);
                }
            }
        }
    }

    // ========== 5. АНОМАЛЬНЫЕ ЗОНЫ ==========
    class AnomalyZoneModule extends EffectModule {
        constructor(config) {
            super('AnomalyZones', {
                priority: 40,
                interval: 15000,
                ...config
            });
        }

        createZone() {
            const zone = document.createElement('div');
            const size = 100 + Math.random() * 300;
            zone.style.cssText = `
                position: fixed;
                width: ${size}px;
                height: ${size}px;
                top: ${Math.random() * 100}vh;
                left: ${Math.random() * 100}vw;
                pointer-events: none;
                z-index: 9995;
                border-radius: 50%;
                background: radial-gradient(circle, ${COLORS.accent}22, transparent 70%);
                animation: anomalyPulse ${5 + Math.random() * 5}s infinite alternate;
                mix-blend-mode: screen;
                box-shadow: 0 0 100px ${COLORS.accent}22;
            `;
            document.body.appendChild(zone);
            this._addElement(zone);

            setTimeout(() => {
                zone.style.transition = 'all 2s';
                zone.style.opacity = '0';
                zone.style.transform = 'scale(2)';
                setTimeout(() => {
                    if (zone.parentNode) zone.remove();
                }, 2000);
            }, 10000 + Math.random() * 15000);
        }

        onInterval() {
            this.createZone();
        }
    }

    // ========== 6. ГЛИТЧ-ВСПЫШКИ ==========
    class GlitchFlashModule extends EffectModule {
        constructor(config) {
            super('GlitchFlashes', {
                priority: 50,
                interval: 12000,
                ...config
            });
        }

        createFlash() {
            const flash = document.createElement('div');
            flash.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100vh;
                pointer-events: none;
                z-index: 9998;
                background: ${COLORS.accent}22;
                animation: flashAnim 0.3s ease-out forwards;
            `;
            document.body.appendChild(flash);
            this._addElement(flash);
            setTimeout(() => {
                if (flash.parentNode) flash.remove();
            }, 300);
        }

        onInterval() {
            if (Math.random() > 0.5) {
                this.createFlash();
                if (Math.random() > 0.7) {
                    setTimeout(() => this.createFlash(), 200);
                }
            }
        }
    }

    // ========== 8. HEX-ДИСПЛЕЙ ==========
    class HexDisplayModule extends EffectModule {
        constructor(config) {
            super('HexDisplay', {
                priority: 70,
                interval: 5000,
                ...config
            });
            this.display = null;
        }

        init() {
            this.display = document.createElement('div');
            this.display.style.cssText = `
                position: fixed;
                top: 30px;
                right: 10px;
                color: ${COLORS.accent}22;
                font-family: 'Share Tech Mono', monospace;
                font-size: 7px;
                letter-spacing: 1px;
                pointer-events: none;
                z-index: 9997;
                text-align: right;
                line-height: 1.8;
                opacity: 0.5;
                text-shadow: 0 0 5px ${COLORS.accent}11;
            `;
            this.updateDisplay();
            document.body.appendChild(this.display);
            this._addElement(this.display);
        }

        updateDisplay() {
            if (!this.display) return;
            const lines = [];
            for (let i = 0; i < 4; i++) {
                const hex = HEX_VALUES[Math.floor(Math.random() * HEX_VALUES.length)];
                const asm = ASSEMBLY_INSTRUCTIONS[Math.floor(Math.random() * ASSEMBLY_INSTRUCTIONS.length)];
                lines.push(`${asm} ${hex}${HEX_VALUES[Math.floor(Math.random() * HEX_VALUES.length)]}`);
            }
            this.display.textContent = lines.join('\n');
        }

        onInterval() {
            this.updateDisplay();
        }

        cleanup() {
            if (this.display) {
                this.display.remove();
                this.display = null;
            }
        }
    }

    // ========== 9. G-CODE СТРОКА ==========
    class GCodeLineModule extends EffectModule {
        constructor(config) {
            super('GCodeLine', {
                priority: 80,
                interval: 3000,
                ...config
            });
            this.line = null;
        }

        init() {
            this.line = document.createElement('div');
            this.line.className = 'gcode-line';
            this.line.style.cssText = `
                position: fixed;
                bottom: 25px;
                left: 10px;
                color: ${COLORS.accent}33;
                font-family: 'Share Tech Mono', monospace;
                font-size: 7px;
                letter-spacing: 1px;
                pointer-events: none;
                z-index: 9997;
                opacity: 0.4;
                text-shadow: 0 0 5px ${COLORS.accent}11;
            `;
            this.updateLine();
            document.body.appendChild(this.line);
            this._addElement(this.line);
        }

        updateLine() {
            if (!this.line) return;
            const gcodes = ['G00', 'G01', 'G02', 'G03', 'G04', 'G17', 'G21', 'G28', 'G40', 'G90', 'G91', 'M03', 'M05', 'M30'];
            const coords = ['X0.000', 'Y0.000', 'Z0.000', 'F1000', 'S10000'];
            const selectedG = gcodes[Math.floor(Math.random() * gcodes.length)];
            const selectedCoords = [];
            for (let i = 0; i < 2 + Math.floor(Math.random() * 3); i++) {
                selectedCoords.push(coords[Math.floor(Math.random() * coords.length)]);
            }
            this.line.textContent = `${selectedG} ${selectedCoords.join(' ')}`;
        }

        onInterval() {
            this.updateLine();
        }

        cleanup() {
            if (this.line) {
                this.line.remove();
                this.line = null;
            }
        }
    }

    // ========== 10. ДЕКОРАЦИИ ==========
    class DecorationsModule extends EffectModule {
        constructor(config) {
            super('Decorations', {
                priority: 90,
                ...config
            });
        }

        init() {
            this.addHexCorners();
            this.addCogs();
        }

        addHexCorners() {
            const corners = [
                { pos: 'top-left', style: 'top: 25px; left: 10px;' },
                { pos: 'top-right', style: 'top: 25px; right: 10px;' },
                { pos: 'bottom-left', style: 'bottom: 25px; left: 10px;' },
                { pos: 'bottom-right', style: 'bottom: 25px; right: 10px;' }
            ];

            corners.forEach(corner => {
                const el = document.createElement('div');
                el.className = 'hex-corner';
                el.textContent = TERMINAL_SYMBOLS[Math.floor(Math.random() * TERMINAL_SYMBOLS.length)];
                el.style.cssText = `
                    position: fixed;
                    ${corner.style}
                    color: ${COLORS.accent}11;
                    font-size: 32px;
                    font-family: 'Orbitron', monospace;
                    pointer-events: none;
                    z-index: 9998;
                    text-shadow: 0 0 20px ${COLORS.accent}11;
                    animation: hexPulse ${3 + Math.random() * 4}s infinite alternate;
                `;
                document.body.appendChild(el);
                this._addElement(el);
            });
        }

        addCogs() {
            const cogs = ['⚙', '⚙', '⚙', '⬡', '⍟', '⧩'];
            for (let i = 0; i < 5; i++) {
                const cog = document.createElement('div');
                cog.className = 'cog-decoration';
                cog.textContent = cogs[Math.floor(Math.random() * cogs.length)];
                cog.style.cssText = `
                    position: fixed;
                    top: ${10 + Math.random() * 80}%;
                    left: ${5 + Math.random() * 90}%;
                    font-size: ${30 + Math.random() * 50}px;
                    color: ${COLORS.accent}06;
                    pointer-events: none;
                    z-index: 9997;
                    animation: cogSpin ${15 + Math.random() * 40}s linear infinite;
                    opacity: 0.3;
                `;
                document.body.appendChild(cog);
                this._addElement(cog);
            }
        }

        cleanup() {
            // Элементы будут удалены через _addElement
        }
    }

    // ========== 11. МОДУЛЬ КОММЕНТАРИЕВ ==========
    class CommentsModule extends EffectModule {
        constructor(config) {
            super('Comments', {
                priority: 100,
                interval: 2000,
                ...config
            });
            this.intercepted = new Set();
        }

        init() {
            this.interceptComments();
        }

        curseText(text) {
            if (!text || text.length < 1) return text;
            let result = '';
            for (let char of text) {
                const lower = char.toLowerCase();
                result += CHAR_MAP[lower] || char;
            }
            if (Math.random() > 0.5 && result.length > 3) {
                const pos = Math.floor(Math.random() * result.length);
                const symbol = TERMINAL_SYMBOLS[Math.floor(Math.random() * TERMINAL_SYMBOLS.length)];
                result = result.slice(0, pos) + symbol + result.slice(pos);
            }
            return result;
        }

        interceptComments() {
            const commentInputs = document.querySelectorAll('#contenteditable-root, [contenteditable="true"]');

            commentInputs.forEach(input => {
                if (!this.intercepted.has(input)) {
                    this.intercepted.add(input);

                    input.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            const text = input.textContent;
                            if (text && text.length > 0) {
                                const cursed = this.curseText(text);
                                if (cursed !== text) {
                                    input.textContent = cursed;
                                    setTimeout(() => {
                                        input.dispatchEvent(new Event('input', { bubbles: true }));
                                    }, 10);
                                }
                            }
                        }
                    });
                }
            });
        }

        onInterval() {
            this.interceptComments();
        }

        cleanup() {
            this.intercepted.clear();
        }
    }

    // ========== 12. МОДУЛЬ КНОПОК ==========
    class ButtonsModule extends EffectModule {
        constructor(config) {
            super('Buttons', {
                priority: 110,
                ...config
            });
            this.buttons = [];
        }

        init() {
            this.addStrangeButtons();
            this.replaceIcons();
        }

        addStrangeButtons() {
            const endButtons = document.querySelector('#end #buttons');
            if (endButtons && !document.querySelector('.gcode-exec-btn')) {
                const btn = document.createElement('button');
                btn.className = 'gcode-exec-btn';
                btn.textContent = '⧫ EXEC';
                btn.style.cssText = `
                    background: ${COLORS.accent}22;
                    color: ${COLORS.accent};
                    border: 1px solid ${COLORS.accent}44;
                    padding: 6px 14px;
                    margin: 0 5px;
                    font-family: 'Share Tech Mono', monospace;
                    font-size: 11px;
                    cursor: pointer;
                    transition: all 0.3s;
                    letter-spacing: 2px;
                `;
                btn.onmouseover = () => {
                    btn.style.background = COLORS.accent;
                    btn.style.color = COLORS.bg;
                    btn.style.boxShadow = `0 0 30px ${COLORS.accent}44`;
                };
                btn.onmouseout = () => {
                    btn.style.background = COLORS.accent + '22';
                    btn.style.color = COLORS.accent;
                    btn.style.boxShadow = 'none';
                };
                btn.onclick = () => {
                    const messages = [
                        '⧫ G-CODE EXECUTED ⧫',
                        '⧫ SYSTEM: OK ⧫',
                        '⧫ GOLU_RESPONSE ⧫',
                        '⧫ NODE_ACTIVE ⧫',
                        '⧫ MACHINE_SPIRIT ⧫'
                    ];
                    alert(messages[Math.floor(Math.random() * messages.length)]);
                    const flash = new GlitchFlashModule();
                    const scanline = new ScanlineModule();
                    const artifact = new ArtifactModule();
                    flash.createFlash();
                    scanline.createScanline();
                    setTimeout(() => artifact.createArtifact(), 200);
                    setTimeout(() => artifact.createArtifact(), 400);
                };
                endButtons.appendChild(btn);
                this.buttons.push(btn);
                this._addElement(btn);
            }
        }

        replaceIcons() {
            const iconMap = {
                'home': '⧫',
                'shorts': '◈',
                'subscriptions': '⬡',
                'library': '⍟',
                'history': '⌘',
                'like': '⏣',
                'dislike': '⧨',
                'share': '⬢',
                'save': '⎔',
                'search': '⧩',
                'settings': '⚙',
                'notifications': '⧪',
                'music': '♆',
                'movies': '▣',
                'live': '⚡'
            };

            document.querySelectorAll('.guide-icon, yt-icon, .yt-icon-shape, [class*="icon"]').forEach(el => {
                const parent = el.closest('a, ytd-guide-entry-renderer, button, ytd-button-renderer');
                if (parent) {
                    const text = parent.textContent?.trim().toLowerCase() || '';
                    for (let [key, symbol] of Object.entries(iconMap)) {
                        if (text.includes(key) || parent.id?.toLowerCase().includes(key)) {
                            el.textContent = symbol;
                            el.style.fontFamily = 'Share Tech Mono, monospace';
                            el.style.color = COLORS.accent;
                            el.style.fontSize = '16px';
                            break;
                        }
                    }
                }
            });
        }

        cleanup() {
            this.buttons.forEach(btn => btn.remove());
            this.buttons = [];
        }
    }

    // ========== 13. ЭФФЕКТ WARP ==========
    class WarpEffectModule extends EffectModule {
        constructor(config) {
            super('WarpEffect', {
                priority: 120,
                interval: 15000,
                ...config
            });
        }

        createWarp() {
            const warp = document.createElement('div');
            const size = 50 + Math.random() * 200;
            warp.style.cssText = `
                position: fixed;
                width: ${size}px;
                height: ${size}px;
                top: ${Math.random() * 100}vh;
                left: ${Math.random() * 100}vw;
                pointer-events: none;
                z-index: 9994;
                background: radial-gradient(circle, ${COLORS.accent}44, ${COLORS.glitch}22, transparent);
                border-radius: ${Math.random() > 0.5 ? '50%' : '0'};
                box-shadow: 0 0 100px ${COLORS.accent}33;
                animation: warpAnim ${2 + Math.random() * 2}s ease-out forwards;
            `;
            document.body.appendChild(warp);
            this._addElement(warp);
            setTimeout(() => {
                if (warp.parentNode) warp.remove();
            }, 3000);
        }

        onInterval() {
            if (Math.random() > 0.6) {
                this.createWarp();
            }
        }
    }

    // ========== 14. ШУМОВАЯ МАСКА ==========
    class NoiseMaskModule extends EffectModule {
        constructor(config) {
            super('NoiseMask', {
                priority: 130,
                interval: 30000,
                ...config
            });
            this.mask = null;
        }

        createMask() {
            if (this.mask) {
                this.mask.remove();
            }
            this.mask = document.createElement('div');
            this.mask.style.cssText = `
                position: fixed;
                top: 0;
                left: 0;
                width: 100vw;
                height: 100vh;
                pointer-events: none;
                z-index: 9993;
                background-image: url('data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" width="100" height="100"><filter id="n"><feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves="4"/></filter><rect width="100" height="100" filter="url(#n)" opacity="0.05"/></svg>');
                opacity: 0.3;
                animation: noiseAnim 0.1s infinite;
            `;
            document.body.appendChild(this.mask);
            this._addElement(this.mask);

            setTimeout(() => {
                if (this.mask) {
                    this.mask.style.transition = 'opacity 1s';
                    this.mask.style.opacity = '0';
                    setTimeout(() => {
                        if (this.mask) {
                            this.mask.remove();
                            this.mask = null;
                        }
                    }, 1000);
                }
            }, 5000 + Math.random() * 5000);
        }

        onInterval() {
            if (Math.random() > 0.5) {
                this.createMask();
            }
        }

        cleanup() {
            if (this.mask) {
                this.mask.remove();
                this.mask = null;
            }
        }
    }

    // ========== 15. АНОМАЛЬНЫЙ ТЕКСТ ==========
    class AnomalousTextModule extends EffectModule {
        constructor(config) {
            super('AnomalousText', {
                priority: 140,
                interval: 5000,
                ...config
            });
        }

        apply() {
            const elements = document.querySelectorAll('.title, #video-title, yt-formatted-string, .yt-core-attributed-string');
            elements.forEach(el => {
                if (Math.random() > 0.85 && el.textContent.length > 3) {
                    const symbols = ['⧫', '◈', '⬡', '⍟', '⧩', '⌘', '⏣', '⧨'];
                    const text = el.textContent;
                    const positions = [];
                    for (let i = 0; i < Math.min(3, text.length / 5); i++) {
                        positions.push(Math.floor(Math.random() * text.length));
                    }
                    let newText = text;
                    positions.sort((a, b) => b - a);
                    positions.forEach(pos => {
                        const symbol = symbols[Math.floor(Math.random() * symbols.length)];
                        newText = newText.slice(0, pos) + symbol + newText.slice(pos);
                    });
                    if (newText !== text) {
                        el.textContent = newText;
                        setTimeout(() => {
                            el.textContent = text;
                        }, 2000 + Math.random() * 3000);
                    }
                }
            });
        }

        onInterval() {
            this.apply();
        }
    }

    // ========== 16. МОДУЛЬ БОКОВОЙ ПАНЕЛИ ==========
    class SidebarModule extends EffectModule {
        constructor(config) {
            super('Sidebar', {
                priority: 45,
                interval: 10000,
                ...config
            });
            this.sidebarData = null;
            this.panelStyles = null;
        }

        getSidebarTransformations() {
            return {
                'Главная': { icon: '⧫', label: 'G00 HOME', description: 'RETURN TO ORIGIN', color: COLORS.accent, glitch: true },
                'Shorts': { icon: '◈', label: 'G01 SHORT', description: 'FRAGMENTED REALITY', color: COLORS.glitch, glitch: true },
                'Подписки': { icon: '⬡', label: 'G02 SUBSCRIBE', description: 'SIGNAL TRACKING', color: COLORS.accent, glitch: false },
                'Вы': { icon: '⍟', label: 'G03 PROFILE', description: 'USER DATA CORRUPTED', color: COLORS.blood, glitch: true },
                'История': { icon: '⌘', label: 'G04 LOG', description: 'TEMPORAL ANOMALIES', color: COLORS.rust, glitch: false },
                'Навигатор': { icon: '⏣', label: 'G05 NAV', description: 'VOID NAVIGATION', color: COLORS.accent, glitch: true },
                'Музыка': { icon: '♆', label: 'G06 AUDIO', description: 'FREQUENCY SHIFT', color: COLORS.glitch, glitch: false },
                'Фильмы': { icon: '▣', label: 'G07 VIDEO', description: 'VISUAL DISTORTION', color: COLORS.blood, glitch: true },
                'Трансляции': { icon: '⚡', label: 'G08 LIVE', description: 'REAL-TIME ANOMALY', color: COLORS.accent, glitch: false },
                'YouTube Music': { icon: '♆', label: 'AUDIO_STREAM', description: 'DIGITAL FREQUENCY', color: COLORS.glitch, glitch: true },
                'YouTube Детям': { icon: '⎔', label: 'KIDS_MODE', description: 'CORRUPTED INNOCENCE', color: COLORS.rust, glitch: true },
                'Жалобы': { icon: '⨯', label: 'REPORT', description: 'SYSTEM ERROR LOG', color: COLORS.blood, glitch: true },
                'Настройки': { icon: '⚙', label: 'CONFIG', description: 'SYSTEM PARAMETERS', color: COLORS.accent, glitch: false }
            };
        }

        init() {
            this.transformSidebar();
            this.addSidebarEffects();
            this.injectSidebarStyles();

            const observer = new MutationObserver(() => {
                this.transformSidebar();
                this.addSidebarEffects();
            });

            const guide = document.querySelector('#guide-renderer');
            if (guide) {
                observer.observe(guide, { childList: true, subtree: true, characterData: true });
            }
        }

        injectSidebarStyles() {
            if (this.panelStyles) return;

            this.panelStyles = document.createElement('style');
            this.panelStyles.textContent = `
                #guide-renderer {
                    background: ${COLORS.primary}ee !important;
                    border-right: 2px solid ${COLORS.accent}44 !important;
                    box-shadow: inset -10px 0 50px ${COLORS.accent}11 !important;
                    backdrop-filter: blur(15px) !important;
                    padding: 0 !important;
                    position: relative !important;
                    overflow: hidden !important;
                }

                #guide-renderer::before {
                    content: "⧫ SIDEBAR_TERMINAL v1.0 ⧫";
                    position: absolute;
                    top: 5px;
                    left: 50%;
                    transform: translateX(-50%);
                    color: ${COLORS.accent}33;
                    font-family: 'Share Tech Mono', monospace;
                    font-size: 7px;
                    letter-spacing: 2px;
                    pointer-events: none;
                    text-shadow: 0 0 10px ${COLORS.accent}22;
                    white-space: nowrap;
                }

                ytd-guide-entry-renderer {
                    position: relative !important;
                    margin: 2px 0 !important;
                    transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                }

                ytd-guide-entry-renderer .sidebar-glow {
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    pointer-events: none;
                    z-index: 0;
                    background: radial-gradient(ellipse at left, ${COLORS.accent}11, transparent 70%);
                    opacity: 0;
                    transition: opacity 0.5s;
                }

                ytd-guide-entry-renderer:hover .sidebar-glow {
                    opacity: 1;
                }

                ytd-guide-entry-renderer tp-yt-paper-item {
                    background: transparent !important;
                    border-left: 3px solid transparent !important;
                    padding: 8px 16px !important;
                    margin: 0 !important;
                    transition: all 0.4s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                    position: relative !important;
                    z-index: 1 !important;
                    min-height: 40px !important;
                    display: flex !important;
                    align-items: center !important;
                }

                ytd-guide-entry-renderer tp-yt-paper-item::before {
                    content: "";
                    position: absolute;
                    top: 0;
                    left: 0;
                    width: 100%;
                    height: 100%;
                    background: linear-gradient(90deg, ${COLORS.accent}11, transparent);
                    opacity: 0;
                    transition: opacity 0.4s;
                    pointer-events: none;
                }

                ytd-guide-entry-renderer tp-yt-paper-item:hover::before {
                    opacity: 1;
                }

                ytd-guide-entry-renderer tp-yt-paper-item:hover {
                    background: ${COLORS.accent}11 !important;
                    border-left-color: ${COLORS.accent} !important;
                    transform: translateX(5px) !important;
                    box-shadow: -5px 0 30px ${COLORS.accent}22 !important;
                }

                ytd-guide-entry-renderer[active] tp-yt-paper-item {
                    background: ${COLORS.accent}11 !important;
                    border-left: 3px solid ${COLORS.accent} !important;
                    box-shadow: -5px 0 30px ${COLORS.accent}33 !important;
                }

                ytd-guide-entry-renderer .guide-icon {
                    font-size: 18px !important;
                    font-family: 'Share Tech Mono', monospace !important;
                    margin-right: 12px !important;
                    transition: all 0.4s !important;
                    color: ${COLORS.accent} !important;
                    text-shadow: 0 0 20px ${COLORS.accent}22 !important;
                }

                ytd-guide-entry-renderer:hover .guide-icon {
                    transform: scale(1.2) rotate(10deg) !important;
                    text-shadow: 0 0 40px ${COLORS.accent}44 !important;
                }

                ytd-guide-entry-renderer .title {
                    font-family: 'Share Tech Mono', monospace !important;
                    font-size: 12px !important;
                    letter-spacing: 1px !important;
                    color: ${COLORS.text} !important;
                    transition: all 0.4s !important;
                    text-shadow: 0 0 10px ${COLORS.accent}11 !important;
                }

                ytd-guide-entry-renderer:hover .title {
                    color: ${COLORS.accent} !important;
                    text-shadow: 0 0 30px ${COLORS.accent}33 !important;
                    letter-spacing: 2px !important;
                }

                .sidebar-gcode {
                    font-family: 'Share Tech Mono', monospace;
                    font-size: 7px;
                    color: ${COLORS.accent}33;
                    letter-spacing: 1px;
                    margin-left: 8px;
                    opacity: 0;
                    transition: all 0.4s;
                    text-shadow: 0 0 10px ${COLORS.accent}11;
                }

                ytd-guide-entry-renderer:hover .sidebar-gcode {
                    opacity: 0.8;
                    color: ${COLORS.accent};
                }

                .sidebar-description {
                    font-family: 'Share Tech Mono', monospace;
                    font-size: 6px;
                    color: ${COLORS.accent}22;
                    letter-spacing: 1px;
                    margin-left: 8px;
                    opacity: 0;
                    transition: all 0.4s;
                    text-transform: uppercase;
                }

                ytd-guide-entry-renderer:hover .sidebar-description {
                    opacity: 0.6;
                    color: ${COLORS.glitch};
                }

                .sidebar-anomaly {
                    position: absolute;
                    width: 100%;
                    height: 1px;
                    background: ${COLORS.accent}11;
                    pointer-events: none;
                    animation: sidebarAnomaly ${3 + Math.random() * 4}s infinite;
                }

                @keyframes sidebarAnomaly {
                    0% { opacity: 0; transform: translateX(-100%); }
                    50% { opacity: 1; transform: translateX(0); }
                    100% { opacity: 0; transform: translateX(100%); }
                }

                .sidebar-glitch {
                    position: absolute;
                    pointer-events: none;
                    z-index: 0;
                    background: ${COLORS.accent}08;
                    animation: sidebarGlitch ${0.5 + Math.random() * 0.5}s infinite;
                }

                @keyframes sidebarGlitch {
                    0%, 100% { opacity: 0.1; transform: translate(0, 0); }
                    25% { opacity: 0.3; transform: translate(-2px, 2px); }
                    75% { opacity: 0.2; transform: translate(2px, -2px); }
                }

                ytd-guide-section-renderer h3 {
                    font-family: 'Share Tech Mono', monospace !important;
                    font-size: 8px !important;
                    color: ${COLORS.accent}44 !important;
                    letter-spacing: 3px !important;
                    text-transform: uppercase !important;
                    padding: 10px 16px 5px !important;
                    border-bottom: 1px solid ${COLORS.accent}11 !important;
                    text-shadow: 0 0 10px ${COLORS.accent}11 !important;
                }

                ytd-guide-section-renderer h3::before {
                    content: "⧫ ";
                    color: ${COLORS.accent}22;
                }

                ytd-guide-section-renderer h3::after {
                    content: " ⧫";
                    color: ${COLORS.accent}22;
                }

                .sidebar-divider {
                    height: 1px;
                    margin: 5px 16px;
                    background: linear-gradient(90deg, ${COLORS.accent}11, ${COLORS.accent}33, ${COLORS.accent}11);
                    opacity: 0.3;
                }

                .sidebar-counter {
                    position: absolute;
                    bottom: 10px;
                    right: 10px;
                    font-family: 'Share Tech Mono', monospace;
                    font-size: 6px;
                    color: ${COLORS.accent}11;
                    letter-spacing: 1px;
                    pointer-events: none;
                }

                .sidebar-pulse {
                    animation: sidebarPulse 3s infinite;
                }

                @keyframes sidebarPulse {
                    0%, 100% { opacity: 0.5; }
                    50% { opacity: 1; }
                }
            `;
            document.head.appendChild(this.panelStyles);
            this._addElement(this.panelStyles);
        }

        transformSidebar() {
            const guide = document.querySelector('#guide-renderer');
            if (!guide) return;

            const items = guide.querySelectorAll('ytd-guide-entry-renderer');
            const transformations = this.getSidebarTransformations();

            items.forEach((item, index) => {
                const titleEl = item.querySelector('.title, yt-formatted-string');
                if (!titleEl) return;

                const originalText = titleEl.textContent?.trim() || '';
                const transformed = transformations[originalText];

                if (transformed) {
                    const iconEl = item.querySelector('.guide-icon, yt-icon');
                    if (iconEl) {
                        iconEl.textContent = transformed.icon;
                        iconEl.style.fontFamily = 'Share Tech Mono, monospace';
                        iconEl.style.color = transformed.color;
                        iconEl.style.textShadow = `0 0 20px ${transformed.color}44`;
                    }

                    titleEl.textContent = transformed.label;
                    titleEl.style.color = transformed.color;

                    let descEl = item.querySelector('.sidebar-description');
                    if (!descEl) {
                        descEl = document.createElement('span');
                        descEl.className = 'sidebar-description';
                        item.querySelector('tp-yt-paper-item')?.appendChild(descEl);
                        this._addElement(descEl);
                    }
                    descEl.textContent = transformed.description;

                    let gcodeEl = item.querySelector('.sidebar-gcode');
                    if (!gcodeEl) {
                        gcodeEl = document.createElement('span');
                        gcodeEl.className = 'sidebar-gcode';
                        item.querySelector('tp-yt-paper-item')?.appendChild(gcodeEl);
                        this._addElement(gcodeEl);
                    }
                    const gcodes = ['G00', 'G01', 'G02', 'G03', 'G04', 'G05', 'G06', 'G07', 'G08'];
                    gcodeEl.textContent = gcodes[index % gcodes.length];

                    let glowEl = item.querySelector('.sidebar-glow');
                    if (!glowEl) {
                        glowEl = document.createElement('div');
                        glowEl.className = 'sidebar-glow';
                        item.prepend(glowEl);
                        this._addElement(glowEl);
                    }

                    if (transformed.glitch) {
                        let glitchEl = item.querySelector('.sidebar-glitch');
                        if (!glitchEl) {
                            glitchEl = document.createElement('div');
                            glitchEl.className = 'sidebar-glitch';
                            item.appendChild(glitchEl);
                            this._addElement(glitchEl);
                        }
                    }
                }
            });

            this.addAnomalyLines(guide);
            this.addCounter(guide);
        }

        addAnomalyLines(guide) {
            guide.querySelectorAll('.sidebar-anomaly').forEach(el => el.remove());

            for (let i = 0; i < 3; i++) {
                const line = document.createElement('div');
                line.className = 'sidebar-anomaly';
                line.style.cssText = `
                    top: ${20 + Math.random() * 60}%;
                    animation-duration: ${3 + Math.random() * 4}s;
                    animation-delay: ${Math.random() * 3}s;
                    background: linear-gradient(90deg, transparent, ${COLORS.accent}33, transparent);
                `;
                guide.appendChild(line);
                this._addElement(line);
            }
        }

        addCounter(guide) {
            let counter = guide.querySelector('.sidebar-counter');
            if (!counter) {
                counter = document.createElement('div');
                counter.className = 'sidebar-counter';
                guide.appendChild(counter);
                this._addElement(counter);
            }

            const items = guide.querySelectorAll('ytd-guide-entry-renderer');
            const symbols = ['⧫', '◈', '⬡', '⍟', '⧩', '⌘', '⏣', '⧨'];
            counter.textContent = `⧫ ${items.length} NODES ⧫ ${symbols[Math.floor(Math.random() * symbols.length)]}`;
        }

        addSidebarEffects() {
            document.querySelectorAll('ytd-guide-entry-renderer[active]').forEach(el => {
                el.classList.add('sidebar-pulse');
            });

            const sections = document.querySelectorAll('ytd-guide-section-renderer');
            sections.forEach((section, i) => {
                if (i > 0 && !section.querySelector('.sidebar-divider')) {
                    const divider = document.createElement('div');
                    divider.className = 'sidebar-divider';
                    section.before(divider);
                    this._addElement(divider);
                }
            });
        }

        onInterval() {
            this.transformSidebar();
            this.addSidebarEffects();
        }
    }

    // ========== 17. МОДУЛЬ TITLE И FAVICON ==========
    class TitleFaviconModule extends EffectModule {
        constructor(config) {
            super('TitleFavicon', {
                priority: 85,
                interval: 8000,
                ...config
            });
            this.originalTitle = document.title;
            this.originalFavicon = null;
            this.titleHistory = [];
        }

        getTitles() {
            const titles = [
                '⧫ GOLU_TERMINAL v4.0 ⧫',
                '⧫ LITUISM_ACTIVE ⧫',
                '⧫ SYSTEM: ONLINE ⧫',
                '⧫ GOLU_TUBE ⧫',
                '⧫ MACHINE_SPIRIT ⧫',
                '⧫ NODE_' + Math.floor(Math.random() * 999),
                '⧫ GOLU_NEXUS ⧫',
                '⧫ TERMINAL_' + HEX_VALUES[Math.floor(Math.random() * HEX_VALUES.length)],
                '☿ THEY_ARE_WATCHING',
                '⛧ VOID_IS_HERE',
                '◈ REALITY_BREAK',
                '✧ SCREAM_IN_VOID',
                '⟡ ABYSS_EYES',
                '⫷ PORTAL_OPEN',
                '⤉ DIMENSIONAL_RIFT',
                '⨯ SYSTEM_FAILURE',
                '⌘ MEMORY_CORRUPTED',
                '▣ VISUAL_ANOMALY',
                '⚡ SIGNAL_LOST',
                '♆ FREQUENCY_SHIFT',
                '⏣ TIME_DISTORTION',
                '⬡ FRAGMENTED_SOUL',
                '⍟ INFINITE_LOOP',
                '⧩ VOID_SCREAM',
                '👁 OBSERVER_PROTOCOL',
                '⛤ DARK_MATRIX',
                '☥ ANCIENT_CODE',
                '⍟ DIGITAL_GHOST',
                '⛧ MACHINE_ELDRITCH',
                '◈ CYBER_DEMON',
                '✧ GLITCH_GOD',
                '⟡ NEURAL_CORRUPTION'
            ];

            return titles.sort(() => Math.random() - 0.5);
        }

        generateFavicon() {
            const symbols = ['⧫', '◈', '⬡', '⍟', '⧩', '⌘', '⏣', '⧨', '⬢', '⎔', '⧪', '⟡', '⤉', '⤈', '⨯', '⛧', '☿', '♆', '⫷', '⫸', '⟳', '▣', '⚡', '⍟'];
            const colors = [COLORS.accent, COLORS.glitch, COLORS.blood, COLORS.rust, '#ff0033', '#cc0033', '#ff2244'];

            const symbol = symbols[Math.floor(Math.random() * symbols.length)];
            const color = colors[Math.floor(Math.random() * colors.length)];
            const bgColor = COLORS.bg;

            return `data:image/svg+xml;utf8,<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 100 100"><rect width="100" height="100" fill="${bgColor}" rx="5"/><text x="50" y="72" font-size="65" text-anchor="middle" fill="${color}" font-family="monospace">${symbol}</text></svg>`;
        }

        init() {
            const favicon = document.querySelector('link[rel="icon"]');
            if (favicon) {
                this.originalFavicon = favicon.href;
            }

            this.updateTitle();
            this.updateFavicon();

            const observer = new MutationObserver(() => {
                if (!this.titleHistory.includes(document.title)) {
                    this.updateTitle();
                }
            });

            observer.observe(document.querySelector('title') || document.head, {
                childList: true,
                subtree: true,
                characterData: true
            });
        }

        updateTitle() {
            const titles = this.getTitles();
            const title = titles[Math.floor(Math.random() * titles.length)];
            document.title = title;
            this.titleHistory.push(title);

            if (this.titleHistory.length > 50) {
                this.titleHistory.shift();
            }

            if (Math.random() > 0.7) {
                const symbols = ['⧫', '◈', '⬡', '⍟', '⧩', '⌘'];
                const randomSymbol = symbols[Math.floor(Math.random() * symbols.length)];
                if (Math.random() > 0.5) {
                    document.title = randomSymbol + ' ' + document.title;
                } else {
                    document.title = document.title + ' ' + randomSymbol;
                }
            }
        }

        updateFavicon() {
            const favicon = document.querySelector('link[rel="icon"]');
            if (favicon) {
                const newFavicon = this.generateFavicon();
                favicon.href = newFavicon;
                favicon.style.transition = 'all 0.5s';
                favicon.style.filter = 'hue-rotate(' + (Math.random() * 360) + 'deg)';
                setTimeout(() => {
                    favicon.style.filter = 'none';
                }, 500);
            }
        }

        onInterval() {
            this.updateTitle();
            this.updateFavicon();

            if (Math.random() > 0.8) {
                const titles = this.getTitles();
                const glitchTitle = titles[Math.floor(Math.random() * titles.length)];
                document.title = glitchTitle + ' ⧫ ' + HEX_VALUES[Math.floor(Math.random() * HEX_VALUES.length)];
            }
        }

        cleanup() {
            if (this.originalTitle) {
                document.title = this.originalTitle;
            }

            const favicon = document.querySelector('link[rel="icon"]');
            if (favicon && this.originalFavicon) {
                favicon.href = this.originalFavicon;
            }

            this.titleHistory = [];
        }
    }

    // ========== 18. МОДУЛЬ СТРАШНЫХ КОММЕНТАРИЕВ ==========
    class HorrorCommentsModule extends EffectModule {
        constructor(config) {
            super('HorrorComments', {
                priority: 105,
                interval: 3000,
                ...config
            });
            this.intercepted = new Set();
            this.commentModifiers = this.getCommentModifiers();
        }

        getCommentModifiers() {
            return [
                {
                    type: 'suffix',
                    patterns: [
                        ' ☿ ШЕПОТ_ИЗ_БЕЗДНЫ',
                        ' ⛧ ПЕЧАТЬ_ТЬМЫ',
                        ' ◈ ГЛАЗ_ВОЙДА',
                        ' ✧ ЗОВ_БЕЗДНЫ',
                        ' ♆ ВИБРАЦИИ_ЭФИРА',
                        ' ⫷ ТЬМА_ПРИБЛИЖАЕТСЯ',
                        ' ⟡ ПРОКЛЯТИЕ_АКТИВИРОВАНО',
                        ' ⤉ ДВЕРЬ_ОТКРЫТА',
                        ' ⨯ РЕАЛЬНОСТЬ_РАЗРУШЕНА',
                        ' ⌘ ПАМЯТЬ_СТЕРТА'
                    ]
                },
                {
                    type: 'prefix',
                    patterns: ['☿ ', '⛧ ', '◈ ', '✧ ', '♆ ', '⫷ ', '⟡ ', '⤉ ', '⨯ ', '⌘ ']
                },
                {
                    type: 'wordReplace',
                    patterns: [
                        { from: /я/g, to: '⛧' },
                        { from: /ты/g, to: '☿' },
                        { from: /он/g, to: '◈' },
                        { from: /она/g, to: '✧' },
                        { from: /мы/g, to: '♆' },
                        { from: /вы/g, to: '⫷' },
                        { from: /смотр/g, to: 'наблюда' },
                        { from: /говор/g, to: 'шепч' },
                        { from: /дума/g, to: 'коррупци' }
                    ]
                },
                {
                    type: 'insertSymbols',
                    patterns: ['⧫', '◈', '⬡', '⍟', '⧩', '⌘', '⏣', '⧨']
                }
            ];
        }

        curseComment(text) {
            if (!text || text.length < 2) return text;

            let cursed = text;
            const shuffledModifiers = [...this.commentModifiers].sort(() => Math.random() - 0.5);
            const numModifiers = 2 + Math.floor(Math.random() * 3);

            for (let i = 0; i < Math.min(numModifiers, shuffledModifiers.length); i++) {
                const modifier = shuffledModifiers[i];

                switch (modifier.type) {
                    case 'suffix': {
                        const suffix = modifier.patterns[Math.floor(Math.random() * modifier.patterns.length)];
                        cursed = cursed + suffix;
                        break;
                    }
                    case 'prefix': {
                        const prefix = modifier.patterns[Math.floor(Math.random() * modifier.patterns.length)];
                        cursed = prefix + cursed;
                        break;
                    }
                    case 'wordReplace': {
                        modifier.patterns.forEach(({from, to}) => {
                            cursed = cursed.replace(from, to);
                        });
                        break;
                    }
                    case 'insertSymbols': {
                        const symbol = modifier.patterns[Math.floor(Math.random() * modifier.patterns.length)];
                        const pos = Math.floor(Math.random() * cursed.length);
                        cursed = cursed.slice(0, pos) + symbol + cursed.slice(pos);
                        break;
                    }
                }
            }

            if (Math.random() > 0.5 && cursed.length > 5) {
                const symbols = ['☿', '⛧', '◈', '✧', '♆', '⫷', '⫸', '⟡'];
                const numSymbols = 1 + Math.floor(Math.random() * 3);
                for (let i = 0; i < numSymbols; i++) {
                    const symbol = symbols[Math.floor(Math.random() * symbols.length)];
                    const pos = Math.floor(Math.random() * cursed.length);
                    cursed = cursed.slice(0, pos) + symbol + cursed.slice(pos);
                }
            }

            if (Math.random() > 0.85) {
                const messages = [
                    ' ☍ ТЫ_СЛЫШИШЬ_МЕНЯ?',
                    ' ☿ ОНИ_ЗНАЮТ',
                    ' ◈ ВОЙД_СМОТРИТ',
                    ' ✧ ТВОЯ_ДУША_ПРИНАДЛЕЖИТ_НАМ',
                    ' ♆ МЫ_ВСЮДУ',
                    ' ⫷ НЕ_ОГЛЯДЫВАЙСЯ',
                    ' ⟡ РЕАЛЬНОСТЬ_РАЗРУШАЕТСЯ'
                ];
                cursed = cursed + messages[Math.floor(Math.random() * messages.length)];
            }

            return cursed;
        }

        init() {
            this.interceptComments();

            const observer = new MutationObserver(() => {
                this.interceptComments();
            });

            observer.observe(document.body, {
                childList: true,
                subtree: true
            });
        }

        interceptComments() {
            const commentInputs = document.querySelectorAll(
                '#contenteditable-root, [contenteditable="true"], ' +
                'ytd-comment-simplebox-renderer #contenteditable-root, ' +
                'ytd-comment-renderer #contenteditable-root'
            );

            commentInputs.forEach(input => {
                if (!this.intercepted.has(input)) {
                    this.intercepted.add(input);

                    input.addEventListener('keydown', (e) => {
                        if (e.key === 'Enter' && !e.shiftKey) {
                            const text = input.textContent;
                            if (text && text.length > 0) {
                                const cursed = this.curseComment(text);
                                if (cursed !== text) {
                                    input.textContent = cursed;
                                    setTimeout(() => {
                                        input.dispatchEvent(new Event('input', { bubbles: true }));
                                        this.createCommentEffect(input);
                                    }, 10);
                                }
                            }
                        }
                    });

                    const observer = new MutationObserver(() => {
                        if (input.textContent && input.textContent.length > 0 &&
                            !input.textContent.includes('☿') && !input.textContent.includes('⛧')) {
                            const cursed = this.curseComment(input.textContent);
                            if (cursed !== input.textContent) {
                                input.textContent = cursed;
                                input.dispatchEvent(new Event('input', { bubbles: true }));
                            }
                        }
                    });
                    observer.observe(input, {
                        childList: true,
                        subtree: true,
                        characterData: true
                    });
                }
            });
        }

        createCommentEffect(input) {
            const rect = input.getBoundingClientRect();
            const effect = document.createElement('div');
            const symbols = ['☿', '⛧', '◈', '✧', '♆', '⫷', '⫸', '⟡'];

            effect.style.cssText = `
                position: fixed;
                top: ${rect.top - 20}px;
                left: ${rect.left + Math.random() * rect.width}px;
                color: ${COLORS.accent};
                font-size: ${20 + Math.random() * 30}px;
                font-family: 'Share Tech Mono', monospace;
                pointer-events: none;
                z-index: 99999;
                animation: commentCurse ${2 + Math.random() * 2}s ease-out forwards;
                text-shadow: 0 0 30px ${COLORS.accent}44;
            `;
            effect.textContent = symbols[Math.floor(Math.random() * symbols.length)];

            document.body.appendChild(effect);
            this._addElement(effect);

            setTimeout(() => {
                if (effect.parentNode) effect.remove();
            }, 3000);
        }

        onInterval() {
            this.interceptComments();

            if (Math.random() > 0.9) {
                const comments = document.querySelectorAll('ytd-comment-renderer .yt-core-attributed-string');
                comments.forEach(comment => {
                    if (Math.random() > 0.95 && comment.textContent.length > 5) {
                        const cursed = this.curseComment(comment.textContent);
                        if (cursed !== comment.textContent) {
                            comment.textContent = cursed;
                        }
                    }
                });
            }
        }

        cleanup() {
            this.intercepted.clear();
        }
    }

    // ========== 19. МОДУЛЬ ХАОТИЧНЫХ КОНТРОЛОВ И ПРЕВЬЮ ==========
// =====================================================================
//  ██████   ИСПРАВЛЕННЫЙ МОДУЛЬ CHAOS CONTROLS  ██████
// =====================================================================


// =====================================================================
//  ██████   ОБНОВЛЁННЫЙ МОДУЛЬ РАНДОМИЗАЦИИ (ЕЩЁ РЕЖЕ)  ██████
// =====================================================================

class RandomizeDesignModule extends EffectModule {
    constructor(config) {
        super('RandomizeDesign', {
            priority: 60,
            interval: 60000, // Теперь раз в минуту
            ...config
        });
        this.isAnimating = false;
        this.animationCount = 0;
    }

    apply() {
        if (this.isAnimating) return;
        this.isAnimating = true;
        this.animationCount++;

        // Очень редко и очень слабо
        if (this.animationCount % 2 === 0) { // Каждую 2-ю минуту
            document.querySelectorAll('yt-lockup-view-model, ytd-rich-item-renderer, ytd-video-renderer').forEach((card) => {
                if (Math.random() > 0.9) { // Только 10% карточек
                    const rotation = (Math.random() * 1 - 0.5); // ±0.5 градуса
                    card.style.transition = 'all 1.5s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                    card.style.transform = `rotate(${rotation}deg)`;
                    setTimeout(() => {
                        card.style.transform = '';
                    }, 1500);
                }
            });
        }

        // Очень редкая смена цветов (раз в 5 минут)
        if (this.animationCount % 5 === 0) {
            document.querySelectorAll('.title, #video-title, yt-formatted-string').forEach(el => {
                if (Math.random() > 0.95) {
                    const colors = [COLORS.accent, COLORS.glitch, COLORS.blood];
                    const color = colors[Math.floor(Math.random() * colors.length)];
                    el.style.transition = 'color 2s ease';
                    el.style.color = color;
                    setTimeout(() => {
                        el.style.color = '';
                    }, 3000);
                }
            });
        }

        setTimeout(() => {
            this.isAnimating = false;
        }, 2000);
    }

    onInterval() {
        this.apply();
    }
}

// ========== 20. МОДУЛЬ ДОПОЛНИТЕЛЬНЫХ ЭЛЕМЕНТОВ ИНТЕРФЕЙСА ==========
class ExtraUIElementsModule extends EffectModule {
    constructor(config) {
        super('ExtraUI', {
            priority: 95,
            interval: 10000,
            ...config
        });
        this.elements = [];
        this.gadgets = [];
    }

    init() {
        this.createFloatingGadgets();
        this.createSidePanels();
        this.createStatusIndicators();
        this.createMysteryBoxes();
    }

    createFloatingGadgets() {
        const gadgets = [
            { label: '⧫ CPU', value: Math.floor(Math.random() * 100) + '%' },
            { label: '◈ VOID', value: Math.floor(Math.random() * 100) + '%' },
            { label: '⬡ GOLU', value: Math.floor(Math.random() * 100) + '%' },
            { label: '⌘ ERRORS', value: Math.floor(Math.random() * 999) }
        ];

        gadgets.forEach((gadget, index) => {
            const el = document.createElement('div');
            el.style.cssText = `
                position: fixed;
                top: ${60 + index * 25}px;
                left: 10px;
                background: ${COLORS.primary}ee;
                border: 1px solid ${COLORS.accent}33;
                padding: 2px 8px;
                font-family: 'Share Tech Mono', monospace;
                font-size: 7px;
                color: ${COLORS.accent}66;
                z-index: 9997;
                backdrop-filter: blur(5px);
                letter-spacing: 1px;
                transition: all 0.3s;
            `;
            el.textContent = `${gadget.label}: ${gadget.value}`;
            el.onmouseover = () => {
                el.style.borderColor = COLORS.accent;
                el.style.color = COLORS.accent;
                el.style.boxShadow = `0 0 20px ${COLORS.accent}22`;
            };
            el.onmouseout = () => {
                el.style.borderColor = COLORS.accent + '33';
                el.style.color = COLORS.accent + '66';
                el.style.boxShadow = 'none';
            };
            document.body.appendChild(el);
            this._addElement(el);
            this.elements.push(el);
            this.gadgets.push(el);

            // Обновляем значения
            setInterval(() => {
                if (gadget.label === '⌘ ERRORS') {
                    el.textContent = `${gadget.label}: ${Math.floor(Math.random() * 999)}`;
                } else {
                    el.textContent = `${gadget.label}: ${Math.floor(Math.random() * 100)}%`;
                }
                // Случайное мерцание
                if (Math.random() > 0.8) {
                    el.style.color = COLORS.glitch;
                    setTimeout(() => {
                        el.style.color = COLORS.accent + '66';
                    }, 200);
                }
            }, 2000 + Math.random() * 3000);
        });
    }

    createSidePanels() {
        // Дополнительная панель слева
        const panel = document.createElement('div');
        panel.style.cssText = `
            position: fixed;
            left: 0;
            top: 50%;
            transform: translateY(-50%);
            background: ${COLORS.primary}ee;
            border: 1px solid ${COLORS.accent}33;
            border-left: none;
            padding: 10px 6px;
            z-index: 9997;
            backdrop-filter: blur(5px);
            display: flex;
            flex-direction: column;
            gap: 4px;
        `;

        const sideButtons = ['⧫', '◈', '⬡', '⍟', '⌘', '⏣'];
        sideButtons.forEach(symbol => {
            const btn = document.createElement('button');
            btn.textContent = symbol;
            btn.style.cssText = `
                background: transparent;
                color: ${COLORS.accent}66;
                border: 1px solid ${COLORS.accent}22;
                padding: 4px 6px;
                font-size: 14px;
                cursor: pointer;
                transition: all 0.3s;
                font-family: 'Orbitron', monospace;
            `;
            btn.onmouseover = () => {
                btn.style.color = COLORS.accent;
                btn.style.borderColor = COLORS.accent;
                btn.style.transform = 'scale(1.2)';
                btn.style.boxShadow = `0 0 20px ${COLORS.accent}22`;
            };
            btn.onmouseout = () => {
                btn.style.color = COLORS.accent + '66';
                btn.style.borderColor = COLORS.accent + '22';
                btn.style.transform = 'scale(1)';
                btn.style.boxShadow = 'none';
            };
            btn.onclick = () => {
                this.activateSideEffect(symbol);
            };
            panel.appendChild(btn);
            this._addElement(btn);
        });

        document.body.appendChild(panel);
        this._addElement(panel);
        this.elements.push(panel);
    }

    createStatusIndicators() {
        // Индикаторы статуса
        const statuses = [
            { label: 'GOLU', color: COLORS.accent },
            { label: 'VOID', color: COLORS.glitch },
            { label: 'NODE', color: COLORS.blood }
        ];

        statuses.forEach((status, index) => {
            const el = document.createElement('div');
            el.style.cssText = `
                position: fixed;
                top: ${60 + index * 20}px;
                right: 220px;
                font-family: 'Share Tech Mono', monospace;
                font-size: 6px;
                color: ${status.color}44;
                z-index: 9997;
                letter-spacing: 2px;
                transition: all 0.3s;
            `;
            el.textContent = `⧫ ${status.label}: ${Math.random() > 0.5 ? 'ACTIVE' : 'STANDBY'}`;
            document.body.appendChild(el);
            this._addElement(el);
            this.elements.push(el);

            // Меняем статус
            setInterval(() => {
                const states = ['ACTIVE', 'STANDBY', 'PROCESSING', 'ERROR', 'VOID'];
                el.textContent = `⧫ ${status.label}: ${states[Math.floor(Math.random() * states.length)]}`;
                if (Math.random() > 0.9) {
                    el.style.color = status.color + '88';
                    setTimeout(() => {
                        el.style.color = status.color + '44';
                    }, 500);
                }
            }, 3000 + Math.random() * 3000);
        });
    }

    createMysteryBoxes() {
        // Таинственные коробки на странице
        for (let i = 0; i < 3; i++) {
            const box = document.createElement('div');
            box.style.cssText = `
                position: fixed;
                top: ${20 + Math.random() * 60}%;
                left: ${20 + Math.random() * 60}%;
                width: ${30 + Math.random() * 30}px;
                height: ${30 + Math.random() * 30}px;
                background: ${COLORS.primary}88;
                border: 1px solid ${COLORS.accent}33;
                z-index: 9996;
                cursor: pointer;
                backdrop-filter: blur(5px);
                transition: all 0.5s cubic-bezier(0.175, 0.885, 0.32, 1.275);
                display: flex;
                align-items: center;
                justify-content: center;
                font-family: 'Orbitron', monospace;
                font-size: 12px;
                color: ${COLORS.accent}44;
                box-shadow: 0 0 20px ${COLORS.accent}11;
            `;
            const symbols = ['?', '⧫', '◈', '⬡', '⍟'];
            box.textContent = symbols[i % symbols.length];

            box.onmouseover = () => {
                box.style.transform = 'scale(1.3) rotate(45deg)';
                box.style.borderColor = COLORS.accent;
                box.style.boxShadow = `0 0 50px ${COLORS.accent}33`;
                box.style.color = COLORS.accent;
            };
            box.onmouseout = () => {
                box.style.transform = 'scale(1) rotate(0deg)';
                box.style.borderColor = COLORS.accent + '33';
                box.style.boxShadow = '0 0 20px ' + COLORS.accent + '11';
                box.style.color = COLORS.accent + '44';
            };
            box.onclick = () => {
                this.activateMysteryBox(box);
            };

            document.body.appendChild(box);
            this._addElement(box);
            this.elements.push(box);

            // Случайное перемещение
            setInterval(() => {
                if (Math.random() > 0.7) {
                    box.style.top = (20 + Math.random() * 60) + '%';
                    box.style.left = (20 + Math.random() * 60) + '%';
                    box.style.transition = 'all 2s cubic-bezier(0.175, 0.885, 0.32, 1.275)';
                }
            }, 5000 + Math.random() * 5000);
        }
    }

    activateSideEffect(symbol) {
        const effects = {
            '⧫': () => {
                this.createFloatingText('⧫ SYSTEM_PULSE');
                document.body.style.border = `2px solid ${COLORS.accent}`;
                setTimeout(() => {
                    document.body.style.border = '';
                }, 500);
            },
            '◈': () => {
                this.createFloatingText('◈ DIMENSIONAL_RIFT');
                const modules = effectManager.getAll();
                modules.forEach(m => {
                    if (Math.random() > 0.5) {
                        m.toggle();
                    }
                });
            },
            '⬡': () => {
                this.createFloatingText('⬡ REALITY_FLIP');
                document.body.style.transform = 'scaleX(-1)';
                setTimeout(() => {
                    document.body.style.transform = '';
                }, 500);
            },
            '⍟': () => {
                this.createFloatingText('⍟ INFINITE_LOOP');
                // Бесконечная анимация
                let count = 0;
                const interval = setInterval(() => {
                    count++;
                    document.body.style.filter = `hue-rotate(${count * 10}deg)`;
                    if (count > 36) {
                        clearInterval(interval);
                        document.body.style.filter = '';
                    }
                }, 100);
            },
            '⌘': () => {
                this.createFloatingText('⌘ SYSTEM_RESET');
                effectManager.restart();
            },
            '⏣': () => {
                this.createFloatingText('⏣ TIME_WARP');
                // Замедление анимаций
                document.querySelectorAll('*').forEach(el => {
                    el.style.animationDuration = (parseFloat(el.style.animationDuration || '1') * 2) + 's';
                    setTimeout(() => {
                        el.style.animationDuration = '';
                    }, 2000);
                });
            }
        };

        if (effects[symbol]) {
            effects[symbol]();
        }
    }

    activateMysteryBox(box) {
        // Эффект от таинственной коробки
        const effects = [
            () => {
                box.style.transform = 'scale(2) rotate(720deg)';
                setTimeout(() => {
                    box.style.transform = 'scale(1) rotate(0deg)';
                }, 1000);
                this.createFloatingText('⧫ MYSTERY_UNLOCKED');
            },
            () => {
                const flash = document.createElement('div');
                flash.style.cssText = `
                    position: fixed;
                    top: 0; left: 0;
                    width: 100vw; height: 100vh;
                    background: ${COLORS.glitch}44;
                    z-index: 99999;
                    pointer-events: none;
                    animation: flashEffect 0.5s ease-out forwards;
                `;
                document.body.appendChild(flash);
                this._addElement(flash);
                setTimeout(() => flash.remove(), 500);
                this.createFloatingText('✧ GLITCH_BURST');
            },
            () => {
                const symbols = ['⧫', '◈', '⬡', '⍟', '⌘', '⏣', '⧩'];
                const randomSymbol = symbols[Math.floor(Math.random() * symbols.length)];
                box.textContent = randomSymbol;
                box.style.color = COLORS.glitch;
                setTimeout(() => {
                    box.textContent = '?';
                    box.style.color = COLORS.accent + '44';
                }, 2000);
                this.createFloatingText(randomSymbol + ' SYMBOL_ABSORBED');
            },
            () => {
                // Телепортация коробки
                const newX = Math.random() * 80 + 10;
                const newY = Math.random() * 80 + 10;
                box.style.transition = 'all 0.1s';
                box.style.top = newX + '%';
                box.style.left = newY + '%';
                box.style.transform = 'scale(0)';
                setTimeout(() => {
                    box.style.transform = 'scale(1)';
                }, 300);
                this.createFloatingText('⏣ TELEPORTATION');
            }
        ];

        const effect = effects[Math.floor(Math.random() * effects.length)];
        effect();
    }

    createFloatingText(text) {
        const el = document.createElement('div');
        el.textContent = text;
        el.style.cssText = `
            position: fixed;
            top: 50%; left: 50%;
            transform: translate(-50%, -50%) scale(0);
            font-size: 24px;
            color: ${COLORS.glitch};
            font-family: 'Orbitron', monospace;
            z-index: 99999;
            pointer-events: none;
            text-shadow: 0 0 50px ${COLORS.glitch};
            opacity: 0;
            animation: floatingText 2s ease-out forwards;
        `;
        document.body.appendChild(el);
        this._addElement(el);
        setTimeout(() => el.remove(), 2000);
    }

    onInterval() {
        // Обновляем случайные элементы
        if (Math.random() > 0.8) {
            this.gadgets.forEach(el => {
                if (Math.random() > 0.5) {
                    el.style.borderColor = COLORS.glitch;
                    el.style.color = COLORS.glitch;
                    setTimeout(() => {
                        el.style.borderColor = COLORS.accent + '33';
                        el.style.color = COLORS.accent + '66';
                    }, 500);
                }
            });
        }
    }

    cleanup() {
        this.elements.forEach(el => {
            if (el.parentNode) el.remove();
        });
        this.elements = [];
        this.gadgets = [];
    }
}

// ========== 21. МОДУЛЬ 3D РЕНДЕРА (ИСПРАВЛЕННЫЙ) ==========
class ThreeDRenderModule extends EffectModule {
    constructor(config) {
        super('ThreeDRender', {
            priority: 150,
            interval: 30000,
            ...config
        });
        this.canvas = null;
        this.ctx = null;
        this.overlayElement = null;
        this.isActive = false;
        this.animationId = null;
        this.currentScene = 0;
        this.sceneTypes = [
            'rotatingCube', 'spinningTorus', 'floatingSphere',
            'spiralGalaxy', 'hexGrid', 'particleSystem',
            'wireframeWorld', 'glitchCube', 'voidPortal', 'neuralNetwork'
        ];
        this.scenes = [];
        this.startTime = Date.now();
        this.lastTime = 0;
        this.isVisible = false;
        this.overlayTimeout = null;
        this.overlayDuration = 8000;
        this.nextAppearance = 0;
        this.errorLog = [];
        this.errorDisplay = null;
        this.initialized = false;
        this.sceneReady = false;
        this.isRendering = false;
    }

    init() {
        try {
            this.log('Initializing 3D Overlay Render Module...');
            this.createErrorDisplay();
            this.createOverlay();
            this.initScenes();
            this.setupEventListeners();

            // Первое появление через 5-15 секунд
            this.scheduleAppearance();
            this.log('3D Overlay initialized');
        } catch (e) {
            this.logError('Init error', e);
        }
    }

    createErrorDisplay() {
        try {
            if (document.querySelector('.lituism-error-display')) return;

            this.errorDisplay = document.createElement('div');
            this.errorDisplay.className = 'lituism-error-display';
            this.errorDisplay.style.cssText = `
                position: fixed !important;
                bottom: 10px !important;
                left: 10px !important;
                max-width: 300px !important;
                max-height: 150px !important;
                overflow-y: auto !important;
                background: ${COLORS.primary}ee !important;
                border: 1px solid ${COLORS.blood} !important;
                padding: 6px 10px !important;
                z-index: 9999999 !important;
                font-family: 'Share Tech Mono', monospace !important;
                font-size: 8px !important;
                color: ${COLORS.glitch} !important;
                backdrop-filter: blur(10px) !important;
                box-shadow: 0 0 30px ${COLORS.blood}44 !important;
                opacity: 0.6 !important;
                border-radius: 0 !important;
                pointer-events: auto !important;
            `;
            this.errorDisplay.textContent = '⧫ 3D_OVERLAY ⧫\nWaiting...';
            document.body.appendChild(this.errorDisplay);
            this._addElement(this.errorDisplay);

            this.errorDisplay.onclick = () => {
                this.errorDisplay.style.opacity = this.errorDisplay.style.opacity === '0.15' ? '0.6' : '0.15';
            };
        } catch (e) {
            console.error('[3D Overlay] Error creating display:', e);
        }
    }

    log(message, ...args) {
        const timestamp = new Date().toLocaleTimeString();
        console.log(`[3D Overlay] ${message}`, ...args);

        this.errorLog.push(`[${timestamp}] ${message}`);
        if (this.errorLog.length > 10) {
            this.errorLog.shift();
        }

        if (this.errorDisplay) {
            const lines = this.errorLog.slice(-4).join('\n');
            this.errorDisplay.textContent = '⧫ 3D_OVERLAY ⧫\n' + lines;
        }
    }

    logError(message, error = null) {
        const errorMsg = error ? `${message}: ${error.message || error}` : message;
        this.log('ERROR: ' + errorMsg);
        if (this.errorDisplay) {
            this.errorDisplay.style.borderColor = COLORS.glitch;
            setTimeout(() => {
                this.errorDisplay.style.borderColor = COLORS.blood;
            }, 2000);
        }
    }

    createOverlay() {
        try {
            if (document.querySelector('.three-d-overlay')) {
                this.overlayElement = document.querySelector('.three-d-overlay');
                this.canvas = this.overlayElement.querySelector('canvas');
                if (this.canvas) {
                    this.ctx = this.canvas.getContext('2d');
                }
                return;
            }

            this.log('Creating 3D overlay...');

            this.overlayElement = document.createElement('div');
            this.overlayElement.className = 'three-d-overlay';
            this.overlayElement.style.cssText = `
                position: fixed !important;
                z-index: 99999 !important;
                width: 280px !important;
                height: 220px !important;
                background: ${COLORS.primary}ee !important;
                border: 2px solid ${COLORS.accent}66 !important;
                box-shadow: 0 0 60px ${COLORS.accent}44, inset 0 0 40px ${COLORS.accent}11 !important;
                overflow: hidden !important;
                font-family: 'Share Tech Mono', monospace !important;
                display: none !important;
                border-radius: 4px !important;
                backdrop-filter: blur(10px) !important;
                opacity: 0 !important;
                transition: all 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                pointer-events: none !important;
            `;

            // Заголовок
            const header = document.createElement('div');
            header.className = 'three-d-header';
            header.style.cssText = `
                background: ${COLORS.accent}22 !important;
                padding: 3px 10px !important;
                border-bottom: 1px solid ${COLORS.accent}44 !important;
                display: flex !important;
                justify-content: space-between !important;
                align-items: center !important;
                font-size: 8px !important;
                color: ${COLORS.accent} !important;
                letter-spacing: 2px !important;
                user-select: none !important;
                height: 22px !important;
                box-sizing: border-box !important;
                pointer-events: none !important;
            `;

            const titleSpan = document.createElement('span');
            titleSpan.textContent = '⧫ 3D_OVERLAY ⧫';
            titleSpan.style.cssText = `text-shadow: 0 0 20px ${COLORS.accent}44;`;
            header.appendChild(titleSpan);
            this.overlayElement.appendChild(header);

            // Canvas
            this.canvas = document.createElement('canvas');
            this.canvas.className = 'three-d-canvas';
            this.canvas.style.cssText = `
                width: 100% !important;
                height: calc(100% - 22px) !important;
                display: block !important;
                background: ${COLORS.bg} !important;
                image-rendering: pixelated !important;
            `;
            this.canvas.width = 280;
            this.canvas.height = 198;
            this.overlayElement.appendChild(this.canvas);
            this.ctx = this.canvas.getContext('2d');

            document.body.appendChild(this.overlayElement);
            this._addElement(this.overlayElement);

            this.log('Overlay created, canvas size:', this.canvas.width, 'x', this.canvas.height);
            this.initialized = true;

        } catch (e) {
            this.logError('Failed to create overlay', e);
        }
    }

    initScenes() {
        try {
            if (!this.ctx) {
                this.logError('No context available for scenes');
                return;
            }

            const width = this.canvas?.width || 280;
            const height = this.canvas?.height || 198;

            this.scenes = [];

            for (let index = 0; index < this.sceneTypes.length; index++) {
                const type = this.sceneTypes[index];
                try {
                    if (typeof type === 'string') {
                        const scene = this.createScene(type, width, height);
                        if (scene) {
                            this.scenes.push(scene);
                        }
                    }
                } catch (e) {
                    this.logError('Error loading scene ' + type, e);
                }
            }

            if (this.scenes.length > 0) {
                this.log('Total scenes loaded:', this.scenes.length);
                this.currentScene = 0;
                this.sceneReady = true;
            } else {
                this.logError('No scenes loaded!');
            }
        } catch (e) {
            this.logError('Error initializing scenes', e);
        }
    }

    createScene(type, width, height) {
        const ctx = this.ctx;
        if (!ctx) return null;

        function project3D(x, y, z, rotX = 0, rotY = 0, rotZ = 0) {
            let cos = Math.cos(rotX), sin = Math.sin(rotX);
            let y1 = y * cos - z * sin;
            let z1 = y * sin + z * cos;
            y = y1; z = z1;

            cos = Math.cos(rotY); sin = Math.sin(rotY);
            let x1 = x * cos + z * sin;
            z1 = -x * sin + z * cos;
            x = x1; z = z1;

            cos = Math.cos(rotZ); sin = Math.sin(rotZ);
            x1 = x * cos - y * sin;
            y1 = x * sin + y * cos;
            x = x1; y = y1;

            const fov = 400;
            const scale = fov / (fov + z);
            return {
                x: width / 2 + x * scale,
                y: height / 2 + y * scale,
                z: z,
                scale: scale
            };
        }

        function drawCube(ctx, x, y, z, size, rotation, color, alpha = 1) {
            const s = size / 2;
            const vertices = [
                [-s,-s,-s], [s,-s,-s], [s,s,-s], [-s,s,-s],
                [-s,-s,s], [s,-s,s], [s,s,s], [-s,s,s]
            ];
            const edges = [
                [0,1],[1,2],[2,3],[3,0],
                [4,5],[5,6],[6,7],[7,4],
                [0,4],[1,5],[2,6],[3,7]
            ];

            const projected = vertices.map(v => {
                return project3D(v[0] + x, v[1] + y, v[2] + z, rotation.x, rotation.y, rotation.z);
            });

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.2;

            edges.forEach(edge => {
                const p1 = projected[edge[0]];
                const p2 = projected[edge[1]];
                if (p1 && p2 && p1.z < 150 && p2.z < 150) {
                    const a = Math.max(0.1, 1 - Math.abs(p1.z + p2.z) / 400);
                    ctx.globalAlpha = alpha * a;
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            });

            ctx.restore();
        }

        function drawTorus(ctx, x, y, z, radius, tubeRadius, rotation, color, segments = 12) {
            const points = [];
            const R = radius;
            const r = tubeRadius;

            for (let i = 0; i <= segments; i++) {
                const u = (i / segments) * Math.PI * 2;
                for (let j = 0; j <= segments; j++) {
                    const v = (j / segments) * Math.PI * 2;
                    const px = (R + r * Math.cos(v)) * Math.cos(u);
                    const py = (R + r * Math.cos(v)) * Math.sin(u);
                    const pz = r * Math.sin(v);
                    const p = project3D(px + x, py + y, pz + z, rotation.x, rotation.y, rotation.z);
                    points.push(p);
                }
            }

            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = 0.5;
            ctx.globalAlpha = 0.2;

            for (let i = 0; i < segments; i++) {
                for (let j = 0; j < segments; j++) {
                    const idx1 = i * (segments + 1) + j;
                    const idx2 = i * (segments + 1) + j + 1;
                    const idx3 = (i + 1) * (segments + 1) + j;
                    const idx4 = (i + 1) * (segments + 1) + j + 1;

                    if (idx1 < points.length && idx2 < points.length && idx3 < points.length) {
                        const p1 = points[idx1];
                        const p2 = points[idx2];
                        const p3 = points[idx3];

                        if (p1 && p2 && p3 && p1.z < 150 && p2.z < 150 && p3.z < 150) {
                            const a = Math.max(0.05, 1 - Math.abs(p1.z + p2.z + p3.z) / 600);
                            ctx.globalAlpha = a * 0.2;
                            ctx.beginPath();
                            ctx.moveTo(p1.x, p1.y);
                            ctx.lineTo(p2.x, p2.y);
                            ctx.lineTo(p3.x, p3.y);
                            ctx.closePath();
                            ctx.stroke();
                        }
                    }
                }
            }

            ctx.restore();
        }

        function drawSphere(ctx, x, y, z, radius, rotation, color, segments = 10) {
            const points = [];

            for (let i = 0; i <= segments; i++) {
                const theta = (i / segments) * Math.PI;
                for (let j = 0; j <= segments; j++) {
                    const phi = (j / segments) * Math.PI * 2;
                    const px = radius * Math.sin(theta) * Math.cos(phi);
                    const py = radius * Math.cos(theta);
                    const pz = radius * Math.sin(theta) * Math.sin(phi);
                    const p = project3D(px + x, py + y, pz + z, rotation.x, rotation.y, rotation.z);
                    points.push(p);
                }
            }

            ctx.save();
            ctx.strokeStyle = color;
            ctx.lineWidth = 0.3;
            ctx.globalAlpha = 0.15;

            for (let i = 0; i < segments; i++) {
                for (let j = 0; j < segments; j++) {
                    const idx1 = i * (segments + 1) + j;
                    const idx2 = i * (segments + 1) + j + 1;
                    const idx3 = (i + 1) * (segments + 1) + j;
                    const idx4 = (i + 1) * (segments + 1) + j + 1;

                    if (idx1 < points.length && idx2 < points.length && idx3 < points.length) {
                        const p1 = points[idx1];
                        const p2 = points[idx2];
                        const p3 = points[idx3];

                        if (p1 && p2 && p3 && p1.z < 150 && p2.z < 150 && p3.z < 150) {
                            const a = Math.max(0.05, 1 - Math.abs(p1.z + p2.z + p3.z) / 600);
                            ctx.globalAlpha = a * 0.15;
                            ctx.beginPath();
                            ctx.moveTo(p1.x, p1.y);
                            ctx.lineTo(p2.x, p2.y);
                            ctx.lineTo(p3.x, p3.y);
                            ctx.closePath();
                            ctx.stroke();
                        }
                    }
                }
            }

            ctx.restore();
        }

        return {
            type: type,
            render: (time) => {
                if (!ctx || !this.canvas) return false;

                try {
                    ctx.clearRect(0, 0, width, height);

                    const grad = ctx.createRadialGradient(width/2, height/2, 0, width/2, height/2, Math.max(width, height)/2);
                    grad.addColorStop(0, COLORS.primary);
                    grad.addColorStop(1, COLORS.bg);
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, 0, width, height);

                    const colors = [COLORS.accent, COLORS.glitch, COLORS.blood, '#ff0033', '#cc0033', '#ff2244'];
                    const color = colors[Math.floor(Math.random() * colors.length)];
                    const color2 = colors[Math.floor(Math.random() * colors.length)];
                    const color3 = colors[Math.floor(Math.random() * colors.length)];

                    const rot = {
                        x: Math.sin(time * 0.001) * 0.3,
                        y: Math.cos(time * 0.0013) * 0.3,
                        z: Math.sin(time * 0.0007) * 0.1
                    };

                    switch(type) {
                        case 'rotatingCube':
                            drawCube(ctx, 0, 0, -50, 50, rot, color);
                            drawCube(ctx, 60, -25, -70, 25, {
                                x: Math.cos(time * 0.0015 + 1) * 0.4,
                                y: Math.sin(time * 0.0012 + 2) * 0.4,
                                z: Math.cos(time * 0.0009 + 3) * 0.3
                            }, color2);
                            break;

                        case 'spinningTorus':
                            drawTorus(ctx, 0, 0, -50, 50, 15, rot, color);
                            drawTorus(ctx, -50, -30, -70, 25, 8, {
                                x: Math.cos(time * 0.0011 + 1) * 0.4,
                                y: Math.sin(time * 0.0013 + 2) * 0.4,
                                z: Math.cos(time * 0.0007 + 3) * 0.3
                            }, color2, 10);
                            break;

                        case 'floatingSphere':
                            drawSphere(ctx, 0, 0, -40, 40, rot, color);
                            drawSphere(ctx, 60, -25, -60, 20, {
                                x: Math.cos(time * 0.001 + 1) * 0.3,
                                y: Math.sin(time * 0.0012 + 2) * 0.3,
                                z: Math.sin(time * 0.0008 + 3) * 0.2
                            }, color2);
                            break;

                        case 'spiralGalaxy':
                            for (let i = 0; i < 150; i++) {
                                const t = i / 150;
                                const angle = t * Math.PI * 8 + time * 0.001;
                                const radius = t * 80 + 10;
                                const px = Math.cos(angle) * radius;
                                const py = Math.sin(angle * 0.5) * radius * 0.3;
                                const pz = Math.sin(angle * 0.3) * 15;

                                const p = project3D(px, py, pz - 80, rot.x * 0.3, rot.y * 0.3, 0);

                                if (p && p.z < 150) {
                                    const a = Math.max(0.1, 1 - Math.abs(p.z) / 300);
                                    const size = 1 + (1 - t) * 2;
                                    ctx.globalAlpha = a * 0.6;
                                    ctx.beginPath();
                                    ctx.arc(p.x, p.y, size * p.scale, 0, Math.PI * 2);
                                    ctx.fillStyle = i % 2 === 0 ? color : color2;
                                    ctx.fill();
                                }
                            }
                            ctx.globalAlpha = 1;
                            break;

                        case 'hexGrid':
                            const hexSize = 15;
                            const rows = Math.ceil(height / (hexSize * 1.7));
                            const cols = Math.ceil(width / (hexSize * 1.5));
                            const offsetX = width / 2 - (cols * hexSize * 1.5) / 2;
                            const offsetY = height / 2 - (rows * hexSize * 1.7) / 2;

                            ctx.save();
                            ctx.globalAlpha = 0.15;
                            ctx.strokeStyle = color;
                            ctx.lineWidth = 0.5;

                            for (let row = 0; row < rows; row++) {
                                for (let col = 0; col < cols; col++) {
                                    const x = offsetX + col * hexSize * 1.5 + (row % 2) * hexSize * 0.75;
                                    const y = offsetY + row * hexSize * 1.7;
                                    const z = Math.sin(row * 0.5 + col * 0.3 + time * 0.001) * 15;

                                    const center = project3D(x - width/2, y - height/2, z, rot.x * 0.5, rot.y * 0.5, 0);

                                    if (center && center.z < 150) {
                                        const a = Math.max(0.05, 1 - Math.abs(center.z) / 300);
                                        ctx.globalAlpha = a * 0.15;

                                        const pts = [];
                                        for (let i = 0; i < 6; i++) {
                                            const angle = (i / 6) * Math.PI * 2 + time * 0.001;
                                            const px2 = center.x + hexSize * Math.cos(angle) * center.scale;
                                            const py2 = center.y + hexSize * Math.sin(angle) * center.scale;
                                            pts.push({x: px2, y: py2});
                                        }

                                        ctx.beginPath();
                                        ctx.moveTo(pts[0].x, pts[0].y);
                                        for (let i = 1; i < 6; i++) {
                                            ctx.lineTo(pts[i].x, pts[i].y);
                                        }
                                        ctx.closePath();
                                        ctx.stroke();
                                    }
                                }
                            }
                            ctx.restore();
                            break;

                        case 'particleSystem':
                            const particleCount = 100;
                            for (let i = 0; i < particleCount; i++) {
                                const angle = i * 0.1 + time * 0.001;
                                const radius = 40 + Math.sin(i * 0.5 + time * 0.002) * 30;
                                const px = Math.cos(angle) * radius;
                                const py = Math.sin(angle * 0.7 + time * 0.001) * radius * 0.6;
                                const pz = Math.sin(i * 0.3 + time * 0.003) * 25;
                                const size = 1.5 + Math.sin(i + time * 0.005) * 1;

                                const p = project3D(px, py, pz - 50, rot.x * 0.5, rot.y * 0.5, 0);

                                if (p && p.z < 150) {
                                    const a = Math.max(0.1, 1 - Math.abs(p.z) / 300);
                                    ctx.globalAlpha = a * 0.5;
                                    ctx.beginPath();
                                    ctx.arc(p.x, p.y, size * p.scale, 0, Math.PI * 2);
                                    ctx.fillStyle = i % 3 === 0 ? color : i % 3 === 1 ? color2 : color3;
                                    ctx.fill();
                                }
                            }
                            ctx.globalAlpha = 1;
                            break;

                        case 'wireframeWorld':
                            drawCube(ctx, -30, -20, -50, 35, rot, color);
                            drawSphere(ctx, 30, 15, -60, 25, {
                                x: Math.cos(time * 0.0008 + 1) * 0.2,
                                y: Math.sin(time * 0.0009 + 2) * 0.2,
                                z: 0
                            }, color2);
                            drawTorus(ctx, 0, -30, -80, 30, 10, {
                                x: Math.sin(time * 0.001 + 3) * 0.3,
                                y: Math.cos(time * 0.0012 + 4) * 0.3,
                                z: Math.sin(time * 0.0006 + 5) * 0.2
                            }, color3, 8);
                            break;

                        case 'glitchCube':
                            const positions = [[0,0,-40], [45,-25,-60], [-40,30,-70]];
                            positions.forEach((pos, i) => {
                                const size = 15 + Math.sin(time * 0.002 + i) * 8;
                                const col = i % 2 === 0 ? color : color2;
                                const r = {
                                    x: Math.sin(time * 0.001 + i * 1.5) * 0.5,
                                    y: Math.cos(time * 0.0013 + i * 1.7) * 0.5,
                                    z: Math.sin(time * 0.0007 + i * 2) * 0.3
                                };
                                drawCube(ctx, pos[0], pos[1], pos[2], size, r, col);
                            });
                            if (Math.random() > 0.995) {
                                ctx.save();
                                ctx.globalAlpha = 0.3;
                                ctx.strokeStyle = COLORS.glitch;
                                ctx.lineWidth = 2;
                                const startX = Math.random() * width;
                                const startY = Math.random() * height;
                                ctx.beginPath();
                                ctx.moveTo(startX, startY);
                                for (let i = 0; i < 5; i++) {
                                    ctx.lineTo(startX + Math.random() * 150 - 75, startY + Math.random() * 150 - 75);
                                }
                                ctx.stroke();
                                ctx.restore();
                            }
                            break;

                        case 'voidPortal':
                            const portalTime = time * 0.0005;
                            for (let i = 0; i < 10; i++) {
                                const angle = i / 10 * Math.PI * 2 + portalTime;
                                const radius = 30 + Math.sin(portalTime * 2 + i) * 20;
                                const px = Math.cos(angle) * radius;
                                const py = Math.sin(angle * 0.7 + portalTime) * radius * 0.6;
                                const pz = Math.sin(portalTime * 1.5 + i) * 25;

                                const p = project3D(px, py, pz - 50,
                                    Math.sin(portalTime * 0.3) * 0.1,
                                    Math.cos(portalTime * 0.4) * 0.1,
                                    portalTime * 0.2
                                );

                                if (p && p.z < 150) {
                                    const a = Math.max(0.1, 1 - Math.abs(p.z) / 300);
                                    const size = 2 + Math.sin(portalTime * 3 + i) * 1.5;
                                    ctx.globalAlpha = a * 0.6;
                                    const col = i % 2 === 0 ? color : color2;
                                    ctx.beginPath();
                                    ctx.arc(p.x, p.y, size * p.scale, 0, Math.PI * 2);
                                    ctx.fillStyle = col;
                                    ctx.fill();

                                    if (i % 2 === 0) {
                                        ctx.globalAlpha = a * 0.15;
                                        ctx.strokeStyle = col + '44';
                                        ctx.lineWidth = 0.5;
                                        ctx.beginPath();
                                        ctx.moveTo(width/2, height/2);
                                        ctx.lineTo(p.x, p.y);
                                        ctx.stroke();
                                    }
                                }
                            }

                            const grad2 = ctx.createRadialGradient(width/2, height/2, 0, width/2, height/2, 80);
                            grad2.addColorStop(0, color + '33');
                            grad2.addColorStop(1, 'transparent');
                            ctx.fillStyle = grad2;
                            ctx.beginPath();
                            ctx.arc(width/2, height/2, 80, 0, Math.PI * 2);
                            ctx.fill();
                            ctx.globalAlpha = 1;
                            break;

                        case 'neuralNetwork':
                            const nodes = 25;
                            const nodePositions = [];

                            for (let i = 0; i < nodes; i++) {
                                const angle = i / nodes * Math.PI * 2 + time * 0.0005;
                                const radius = 25 + Math.sin(i * 0.5 + time * 0.001) * 15;
                                const px = Math.cos(angle) * radius;
                                const py = Math.sin(angle * 0.8 + time * 0.0007) * radius * 0.7;
                                const pz = Math.sin(i * 0.3 + time * 0.001) * 15;
                                const p = project3D(px, py, pz - 60,
                                    Math.sin(time * 0.0003) * 0.05,
                                    Math.cos(time * 0.0004) * 0.05,
                                    0
                                );
                                nodePositions.push(p);
                            }

                            for (let i = 0; i < nodes; i++) {
                                for (let j = i + 1; j < nodes; j++) {
                                    if (Math.random() > 0.88 && j - i < 4) {
                                        const p1 = nodePositions[i];
                                        const p2 = nodePositions[j];
                                        if (p1 && p2 && p1.z < 150 && p2.z < 150) {
                                            const dist = Math.hypot(p1.x - p2.x, p1.y - p2.y);
                                            if (dist < 120) {
                                                const a = Math.max(0.05, 1 - dist / 120);
                                                ctx.globalAlpha = a * 0.2;
                                                ctx.strokeStyle = color;
                                                ctx.lineWidth = 0.5;
                                                ctx.beginPath();
                                                ctx.moveTo(p1.x, p1.y);
                                                ctx.lineTo(p2.x, p2.y);
                                                ctx.stroke();
                                            }
                                        }
                                    }
                                }
                            }

                            nodePositions.forEach((p, i) => {
                                if (p && p.z < 150) {
                                    const a = Math.max(0.1, 1 - Math.abs(p.z) / 300);
                                    const size = 1.5 + Math.sin(i + time * 0.003) * 1;
                                    ctx.globalAlpha = a * 0.5;
                                    const col = i % 3 === 0 ? color : i % 3 === 1 ? color2 : color3;
                                    ctx.beginPath();
                                    ctx.arc(p.x, p.y, size * p.scale, 0, Math.PI * 2);
                                    ctx.fillStyle = col;
                                    ctx.fill();
                                }
                            });
                            ctx.globalAlpha = 1;
                            break;
                    }
                } catch (e) {
                    this.logError('Render error in scene ' + type, e);
                    return false;
                }

                // Информация о сцене (маленькая)
                ctx.fillStyle = COLORS.accent + '33';
                ctx.font = '7px Share Tech Mono';
                ctx.textAlign = 'left';
                ctx.fillText('⧫ ' + type.toUpperCase() + ' ⧫', 8, 20);

                return true;
            }
        };
    }

    scheduleAppearance() {
        if (this.overlayTimeout) {
            clearTimeout(this.overlayTimeout);
        }

        // Случайный интервал 5-20 секунд
        const delay = 5000 + Math.random() * 15000;
        this.nextAppearance = Date.now() + delay;

        this.overlayTimeout = setTimeout(() => {
            this.showOverlay();
        }, delay);

        this.log('Next appearance in', Math.round(delay/1000), 'seconds');
    }

    showOverlay() {
        if (!this.overlayElement || !this.initialized) return;

        // Случайная позиция
        const positions = [
            { bottom: '20px', right: '20px', top: 'auto', left: 'auto' },
            { bottom: '20px', left: '20px', top: 'auto', right: 'auto' },
            { top: '80px', right: '20px', bottom: 'auto', left: 'auto' },
            { top: '80px', left: '20px', bottom: 'auto', right: 'auto' },
            { top: '50%', left: '50%', transform: 'translate(-50%, -50%)', bottom: 'auto', right: 'auto' }
        ];

        const pos = positions[Math.floor(Math.random() * positions.length)];

        // Случайный размер
        const sizes = [
            { w: 240, h: 180 },
            { w: 300, h: 220 },
            { w: 200, h: 160 },
            { w: 350, h: 250 }
        ];
        const size = sizes[Math.floor(Math.random() * sizes.length)];

        // Применяем позицию и размер
        this.overlayElement.style.cssText = `
            position: fixed !important;
            z-index: 99999 !important;
            width: ${size.w}px !important;
            height: ${size.h}px !important;
            ${pos.bottom !== undefined ? 'bottom: ' + pos.bottom + ' !important;' : ''}
            ${pos.top !== undefined ? 'top: ' + pos.top + ' !important;' : ''}
            ${pos.left !== undefined ? 'left: ' + pos.left + ' !important;' : ''}
            ${pos.right !== undefined ? 'right: ' + pos.right + ' !important;' : ''}
            ${pos.transform || ''}
            background: ${COLORS.primary}ee !important;
            border: 2px solid ${COLORS.accent}66 !important;
            box-shadow: 0 0 60px ${COLORS.accent}44, inset 0 0 40px ${COLORS.accent}11 !important;
            overflow: hidden !important;
            font-family: 'Share Tech Mono', monospace !important;
            display: block !important;
            border-radius: 4px !important;
            backdrop-filter: blur(10px) !important;
            opacity: 0 !important;
            transition: all 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
            pointer-events: none !important;
        `;

        // Обновляем canvas размер
        this.canvas.width = size.w;
        this.canvas.height = size.h - 22;
        this.canvas.style.width = size.w + 'px';
        this.canvas.style.height = (size.h - 22) + 'px';

        // Пересоздаём сцены с новым размером
        this.scenes = [];
        this.initScenes();
        this.currentScene = Math.floor(Math.random() * this.scenes.length);

        // Переключаем сцену каждые 2 секунды во время показа
        let sceneCounter = 0;
        const sceneInterval = setInterval(() => {
            if (!this.isVisible) {
                clearInterval(sceneInterval);
                return;
            }
            sceneCounter++;
            if (sceneCounter > 3) {
                this.switchScene();
                sceneCounter = 0;
            }
        }, 2500);

        // Показываем с анимацией
        this.isVisible = true;
        this.isRendering = true;

        // Запускаем рендеринг
        if (!this.animationId) {
            this.startRendering();
        }

        setTimeout(() => {
            this.overlayElement.style.opacity = '1';
            this.overlayElement.style.transform = 'scale(1)';
        }, 50);

        this.log('Overlay shown at position', pos);

        // Скрываем через 5-10 секунд
        const duration = 5000 + Math.random() * 5000;
        this.overlayDuration = duration;

        setTimeout(() => {
            this.hideOverlay(sceneInterval);
        }, duration);
    }

    hideOverlay(sceneInterval = null) {
        if (!this.overlayElement) return;

        if (sceneInterval) {
            clearInterval(sceneInterval);
        }

        this.overlayElement.style.opacity = '0';
        this.overlayElement.style.transform = 'scale(0.8)';

        setTimeout(() => {
            this.overlayElement.style.display = 'none';
            this.isVisible = false;
            this.isRendering = false;
            this.log('Overlay hidden');

            // Планируем следующее появление
            this.scheduleAppearance();
        }, 800);
    }

    startRendering() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }

        this.startTime = Date.now();
        this.lastTime = 0;

        const renderLoop = () => {
            if (!this.isRendering || !this.overlayElement || !this.canvas) {
                this.animationId = requestAnimationFrame(renderLoop);
                return;
            }

            if (this.overlayElement.style.display === 'none') {
                this.animationId = requestAnimationFrame(renderLoop);
                return;
            }

            const time = Date.now() - this.startTime;

            if (this.scenes.length > 0 && this.currentScene < this.scenes.length) {
                const scene = this.scenes[this.currentScene];
                if (scene) {
                    try {
                        scene.render(time);
                    } catch (e) {
                        this.logError('Render error', e);
                    }
                }
            }

            this.animationId = requestAnimationFrame(renderLoop);
        };

        renderLoop();
    }

    switchScene() {
        if (this.scenes.length === 0) return;

        let newScene;
        do {
            newScene = Math.floor(Math.random() * this.scenes.length);
        } while (newScene === this.currentScene && this.scenes.length > 1);

        this.currentScene = newScene;
        this.log('Switched to scene:', this.sceneTypes[this.currentScene]);
    }

    setupEventListeners() {
        // Следим за изменением размера окна
        window.addEventListener('resize', () => {
            if (this.isVisible && this.overlayElement) {
                // Небольшая адаптация
            }
        });
    }

    onInterval() {
        // Периодически проверяем, не пора ли показать
        if (!this.isVisible && Date.now() > this.nextAppearance) {
            // Если по какой-то причине таймер не сработал
            this.showOverlay();
        }
    }

    cleanup() {
        this.isActive = false;
        this.isRendering = false;
        this.isVisible = false;

        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        if (this.overlayTimeout) {
            clearTimeout(this.overlayTimeout);
            this.overlayTimeout = null;
        }
        if (this.overlayElement) {
            this.overlayElement.remove();
            this.overlayElement = null;
        }
        if (this.errorDisplay) {
            this.errorDisplay.remove();
            this.errorDisplay = null;
        }
        this.canvas = null;
        this.ctx = null;
        this.scenes = [];
        this.initialized = false;
    }
}

    class ScrollingTextModule extends EffectModule {
    constructor(config) {
        super('ScrollingText', {
            priority: 200,
            interval: 5000,
            ...config
        });
        this.tickers = [];
        this.messages = [
            '⧫ VOID_TERMINAL_ACTIVE ⧫',
            '☿ THEY_ARE_WATCHING ☿',
            '⛧ GOLU_IS_HERE ⛧',
            '◈ REALITY_IS_FRACTURING ◈',
            '✧ ABYSS_STARES_BACK ✧',
            '♆ FREQUENCY_SHIFT_DETECTED ♆',
            '⫷ PORTAL_OPENING ⫷',
            '⟡ NEURAL_CORRUPTION ⟡',
            '⤉ DIMENSIONAL_RIFT ⤉',
            '⨯ SYSTEM_FAILURE_LOOMING ⨯',
            '⌘ MEMORY_CORRUPTED ⌘',
            '▣ VISUAL_ANOMALY ▣',
            '⚡ SIGNAL_INTERFERENCE ⚡',
            '⏣ TIME_DISTORTION ⏣',
            '⬡ FRAGMENTED_REALITY ⬡',
            '⍟ INFINITE_LOOP_DETECTED ⍟',
            '⧩ VOID_SCREAM ⧩',
            '☥ ANCIENT_CODE_ACTIVATED ☥',
            '⛤ DARK_MATRIX_INITIALIZED ⛤',
            '◈ CYBER_DEMON_AWAKENED ◈'
        ];
    }

    init() {
        this.createTopTicker();
        this.createBottomTicker();
        this.createSideTickers();
    }

    createTopTicker() {
        const ticker = document.createElement('div');
        ticker.className = 'void-ticker-top';
        ticker.style.cssText = `
            position: fixed !important;
            top: 42px !important;
            left: 0 !important;
            width: 100% !important;
            height: 16px !important;
            background: ${COLORS.primary}ee !important;
            border-top: 1px solid ${COLORS.accent}33 !important;
            border-bottom: 1px solid ${COLORS.accent}33 !important;
            overflow: hidden !important;
            z-index: 99998 !important;
            backdrop-filter: blur(10px) !important;
            pointer-events: none !important;
        `;

        const inner = document.createElement('div');
        inner.className = 'ticker-inner';
        inner.style.cssText = `
            display: flex !important;
            white-space: nowrap !important;
            animation: tickerScroll ${25 + Math.random() * 20}s linear infinite !important;
            color: ${COLORS.accent} !important;
            font-family: 'Share Tech Mono', monospace !important;
            font-size: 10px !important;
            letter-spacing: 2px !important;
            text-shadow: 0 0 20px ${COLORS.accent}33 !important;
            padding-left: 100% !important;
        `;

        // Создаём длинную строку с повторяющимися сообщениями
        let text = '';
        for (let i = 0; i < 20; i++) {
            const msg = this.messages[Math.floor(Math.random() * this.messages.length)];
            text += msg + '  ⧫  ';
        }
        inner.textContent = text;

        ticker.appendChild(inner);
        document.body.appendChild(ticker);
        this.tickers.push(ticker);
        this._addElement(ticker);

        // Добавляем анимацию
        const style = document.createElement('style');
        style.textContent = `
            @keyframes tickerScroll {
                0% { transform: translateX(0); }
                100% { transform: translateX(-100%); }
            }
        `;
        document.head.appendChild(style);
        this._addElement(style);
    }

    createBottomTicker() {
        const ticker = document.createElement('div');
        ticker.className = 'void-ticker-bottom';
        ticker.style.cssText = `
            position: fixed !important;
            bottom: 22px !important;
            left: 0 !important;
            width: 100% !important;
            height: 16px !important;
            background: ${COLORS.primary}ee !important;
            border-top: 1px solid ${COLORS.accent}33 !important;
            border-bottom: 1px solid ${COLORS.accent}33 !important;
            overflow: hidden !important;
            z-index: 99998 !important;
            backdrop-filter: blur(10px) !important;
            pointer-events: none !important;
        `;

        const inner = document.createElement('div');
        inner.className = 'ticker-inner-bottom';
        inner.style.cssText = `
            display: flex !important;
            white-space: nowrap !important;
            animation: tickerScrollRight ${30 + Math.random() * 20}s linear infinite !important;
            color: ${COLORS.glitch} !important;
            font-family: 'Share Tech Mono', monospace !important;
            font-size: 10px !important;
            letter-spacing: 2px !important;
            text-shadow: 0 0 20px ${COLORS.glitch}33 !important;
            padding-right: 100% !important;
        `;

        let text = '';
        const symbols = ['☿', '⛧', '◈', '✧', '♆', '⫷', '⫸', '⟡', '⤉', '⤈', '⨯', '⏣', '⌛', '⚰', '⟳', '▣', '⚡'];
        for (let i = 0; i < 30; i++) {
            const msg = this.messages[Math.floor(Math.random() * this.messages.length)];
            const symbol = symbols[Math.floor(Math.random() * symbols.length)];
            text += symbol + ' ' + msg + '  ';
        }
        inner.textContent = text;

        ticker.appendChild(inner);
        document.body.appendChild(ticker);
        this.tickers.push(ticker);
        this._addElement(ticker);

        // Добавляем анимацию в обратную сторону
        const style = document.createElement('style');
        style.textContent = `
            @keyframes tickerScrollRight {
                0% { transform: translateX(-100%); }
                100% { transform: translateX(0); }
            }
        `;
        document.head.appendChild(style);
        this._addElement(style);
    }

    createSideTickers() {
        // Левая вертикальная бегущая строка
        const leftTicker = document.createElement('div');
        leftTicker.className = 'void-ticker-left';
        leftTicker.style.cssText = `
            position: fixed !important;
            left: 0 !important;
            top: 50% !important;
            transform: translateY(-50%) !important;
            width: 18px !important;
            height: 60vh !important;
            background: ${COLORS.primary}ee !important;
            border-left: 1px solid ${COLORS.accent}33 !important;
            border-right: 1px solid ${COLORS.accent}33 !important;
            overflow: hidden !important;
            z-index: 99997 !important;
            backdrop-filter: blur(10px) !important;
            pointer-events: none !important;
        `;

        const innerLeft = document.createElement('div');
        innerLeft.className = 'ticker-inner-left';
        innerLeft.style.cssText = `
            display: flex !important;
            flex-direction: column !important;
            white-space: nowrap !important;
            animation: tickerScrollVertical ${20 + Math.random() * 20}s linear infinite !important;
            color: ${COLORS.accent}66 !important;
            font-family: 'Share Tech Mono', monospace !important;
            font-size: 8px !important;
            letter-spacing: 2px !important;
            text-shadow: 0 0 10px ${COLORS.accent}22 !important;
            transform-origin: center !important;
            writing-mode: vertical-lr !important;
            padding-top: 100% !important;
        `;

        let textLeft = '';
        for (let i = 0; i < 30; i++) {
            const symbols = ['⧫', '◈', '⬡', '⍟', '⧩', '⌘', '⏣', '⧨'];
            textLeft += symbols[Math.floor(Math.random() * symbols.length)] + ' ';
        }
        innerLeft.textContent = textLeft;

        leftTicker.appendChild(innerLeft);
        document.body.appendChild(leftTicker);
        this.tickers.push(leftTicker);
        this._addElement(leftTicker);

        // Правая вертикальная бегущая строка
        const rightTicker = document.createElement('div');
        rightTicker.className = 'void-ticker-right';
        rightTicker.style.cssText = `
            position: fixed !important;
            right: 0 !important;
            top: 50% !important;
            transform: translateY(-50%) !important;
            width: 18px !important;
            height: 60vh !important;
            background: ${COLORS.primary}ee !important;
            border-left: 1px solid ${COLORS.accent}33 !important;
            border-right: 1px solid ${COLORS.accent}33 !important;
            overflow: hidden !important;
            z-index: 99997 !important;
            backdrop-filter: blur(10px) !important;
            pointer-events: none !important;
        `;

        const innerRight = document.createElement('div');
        innerRight.className = 'ticker-inner-right';
        innerRight.style.cssText = `
            display: flex !important;
            flex-direction: column !important;
            white-space: nowrap !important;
            animation: tickerScrollVerticalReverse ${20 + Math.random() * 20}s linear infinite !important;
            color: ${COLORS.glitch}66 !important;
            font-family: 'Share Tech Mono', monospace !important;
            font-size: 8px !important;
            letter-spacing: 2px !important;
            text-shadow: 0 0 10px ${COLORS.glitch}22 !important;
            writing-mode: vertical-lr !important;
            padding-top: 100% !important;
        `;

        let textRight = '';
        for (let i = 0; i < 30; i++) {
            const symbols = ['✧', '♆', '⫷', '⫸', '⟡', '⤉', '⤈', '⨯'];
            textRight += symbols[Math.floor(Math.random() * symbols.length)] + ' ';
        }
        innerRight.textContent = textRight;

        rightTicker.appendChild(innerRight);
        document.body.appendChild(rightTicker);
        this.tickers.push(rightTicker);
        this._addElement(rightTicker);

        // Добавляем вертикальные анимации
        const style = document.createElement('style');
        style.textContent = `
            @keyframes tickerScrollVertical {
                0% { transform: translateY(0); }
                100% { transform: translateY(-100%); }
            }
            @keyframes tickerScrollVerticalReverse {
                0% { transform: translateY(-100%); }
                100% { transform: translateY(0); }
            }
        `;
        document.head.appendChild(style);
        this._addElement(style);
    }

    cleanup() {
        this.tickers.forEach(el => {
            if (el.parentNode) el.remove();
        });
        this.tickers = [];
    }
}

    class Interactive3DRenderModule extends EffectModule {
    constructor(config) {
        super('Interactive3DRender', {
            priority: 150,
            interval: 30000,
            ...config
        });
        this.canvas = null;
        this.ctx = null;
        this.overlayElement = null;
        this.isActive = false;
        this.animationId = null;
        this.currentScene = 0;
        this.sceneTypes = [
            'rotatingCube', 'spinningTorus', 'floatingSphere',
            'spiralGalaxy', 'hexGrid', 'particleSystem',
            'wireframeWorld', 'glitchCube', 'voidPortal', 'neuralNetwork'
        ];
        this.scenes = [];
        this.startTime = Date.now();
        this.lastTime = 0;
        this.isVisible = false;
        this.overlayTimeout = null;
        this.mouseX = 0;
        this.mouseY = 0;
        this.isDragging = false;
        this.rotationX = 0;
        this.rotationY = 0;
        this.targetRotationX = 0;
        this.targetRotationY = 0;
        this.overlayDuration = 15000;
        this.nextAppearance = 0;
    }

    init() {
        try {
            console.log('[Interactive3D] Initializing...');
            this.createOverlay();
            this.initScenes();
            this.setupInteraction();
            this.scheduleAppearance();
        } catch (e) {
            console.error('[Interactive3D] Init error:', e);
        }
    }

    createOverlay() {
        try {
            if (document.querySelector('.interactive-3d-overlay')) {
                this.overlayElement = document.querySelector('.interactive-3d-overlay');
                this.canvas = this.overlayElement.querySelector('canvas');
                if (this.canvas) {
                    this.ctx = this.canvas.getContext('2d');
                }
                return;
            }

            this.overlayElement = document.createElement('div');
            this.overlayElement.className = 'interactive-3d-overlay';
            this.overlayElement.style.cssText = `
                position: fixed !important;
                z-index: 99998 !important;
                width: 320px !important;
                height: 260px !important;
                background: ${COLORS.primary}ee !important;
                border: 2px solid ${COLORS.accent}66 !important;
                box-shadow: 0 0 60px ${COLORS.accent}44, inset 0 0 40px ${COLORS.accent}11 !important;
                overflow: hidden !important;
                font-family: 'Share Tech Mono', monospace !important;
                display: none !important;
                border-radius: 4px !important;
                backdrop-filter: blur(10px) !important;
                opacity: 0 !important;
                transition: all 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
                cursor: grab !important;
                user-select: none !important;
            `;

            const header = document.createElement('div');
            header.className = 'interactive-3d-header';
            header.style.cssText = `
                background: ${COLORS.accent}22 !important;
                padding: 4px 10px !important;
                border-bottom: 1px solid ${COLORS.accent}44 !important;
                display: flex !important;
                justify-content: space-between !important;
                align-items: center !important;
                font-size: 8px !important;
                color: ${COLORS.accent} !important;
                letter-spacing: 2px !important;
                user-select: none !important;
                height: 24px !important;
                box-sizing: border-box !important;
                pointer-events: none !important;
            `;

            const titleSpan = document.createElement('span');
            titleSpan.textContent = '⧫ 3D_INTERACTIVE ⧫ (drag to rotate)';
            titleSpan.style.cssText = `text-shadow: 0 0 20px ${COLORS.accent}44; font-size: 7px;`;
            header.appendChild(titleSpan);
            this.overlayElement.appendChild(header);

            this.canvas = document.createElement('canvas');
            this.canvas.className = 'interactive-3d-canvas';
            this.canvas.style.cssText = `
                width: 100% !important;
                height: calc(100% - 24px) !important;
                display: block !important;
                background: ${COLORS.bg} !important;
                image-rendering: pixelated !important;
                cursor: grab !important;
            `;
            this.canvas.width = 320;
            this.canvas.height = 236;
            this.overlayElement.appendChild(this.canvas);
            this.ctx = this.canvas.getContext('2d');

            document.body.appendChild(this.overlayElement);
            this._addElement(this.overlayElement);

        } catch (e) {
            console.error('[Interactive3D] Failed to create overlay:', e);
        }
    }

    setupInteraction() {
        if (!this.overlayElement) return;

        // Drag to rotate
        this.overlayElement.addEventListener('mousedown', (e) => {
            if (e.target.tagName === 'BUTTON') return;
            this.isDragging = true;
            this.overlayElement.style.cursor = 'grabbing';
            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
        });

        document.addEventListener('mousemove', (e) => {
            if (!this.isDragging || !this.isVisible) return;
            const dx = e.clientX - this.mouseX;
            const dy = e.clientY - this.mouseY;

            this.targetRotationY += dx * 0.005;
            this.targetRotationX += dy * 0.005;

            this.mouseX = e.clientX;
            this.mouseY = e.clientY;
        });

        document.addEventListener('mouseup', () => {
            if (this.isDragging) {
                this.isDragging = false;
                if (this.overlayElement) {
                    this.overlayElement.style.cursor = 'grab';
                }
            }
        });

        // Колесо мыши для зума
        this.overlayElement.addEventListener('wheel', (e) => {
            e.preventDefault();
            this.zoom += e.deltaY * -0.001;
            this.zoom = Math.max(0.5, Math.min(2, this.zoom));
        });

        // Двойной клик для сброса
        this.overlayElement.addEventListener('dblclick', () => {
            this.targetRotationX = 0;
            this.targetRotationY = 0;
            this.zoom = 1;
        });
    }

    initScenes() {
        try {
            if (!this.ctx) return;

            const width = this.canvas?.width || 320;
            const height = this.canvas?.height || 236;

            this.scenes = [];
            this.zoom = 1;

            for (let index = 0; index < this.sceneTypes.length; index++) {
                const type = this.sceneTypes[index];
                try {
                    const scene = this.createScene(type, width, height);
                    if (scene) {
                        this.scenes.push(scene);
                    }
                } catch (e) {
                    console.error('Error loading scene', type, e);
                }
            }

            if (this.scenes.length > 0) {
                this.currentScene = 0;
            }
        } catch (e) {
            console.error('[Interactive3D] Error initializing scenes:', e);
        }
    }

    createScene(type, width, height) {
        const ctx = this.ctx;
        if (!ctx) return null;

        function project3D(x, y, z, rotX = 0, rotY = 0, rotZ = 0, zoom = 1) {
            let cos = Math.cos(rotX), sin = Math.sin(rotX);
            let y1 = y * cos - z * sin;
            let z1 = y * sin + z * cos;
            y = y1; z = z1;

            cos = Math.cos(rotY); sin = Math.sin(rotY);
            let x1 = x * cos + z * sin;
            z1 = -x * sin + z * cos;
            x = x1; z = z1;

            cos = Math.cos(rotZ); sin = Math.sin(rotZ);
            x1 = x * cos - y * sin;
            y1 = x * sin + y * cos;
            x = x1; y = y1;

            const fov = 400 * zoom;
            const scale = fov / (fov + z);
            return {
                x: width / 2 + x * scale,
                y: height / 2 + y * scale,
                z: z,
                scale: scale
            };
        }

        function drawCube(ctx, x, y, z, size, rotation, color, alpha = 1, zoom = 1) {
            const s = size / 2;
            const vertices = [
                [-s,-s,-s], [s,-s,-s], [s,s,-s], [-s,s,-s],
                [-s,-s,s], [s,-s,s], [s,s,s], [-s,s,s]
            ];
            const edges = [
                [0,1],[1,2],[2,3],[3,0],
                [4,5],[5,6],[6,7],[7,4],
                [0,4],[1,5],[2,6],[3,7]
            ];

            const projected = vertices.map(v => {
                return project3D(v[0] + x, v[1] + y, v[2] + z, rotation.x, rotation.y, rotation.z, zoom);
            });

            ctx.save();
            ctx.globalAlpha = alpha;
            ctx.strokeStyle = color;
            ctx.lineWidth = 1.5;

            edges.forEach(edge => {
                const p1 = projected[edge[0]];
                const p2 = projected[edge[1]];
                if (p1 && p2 && p1.z < 200 && p2.z < 200) {
                    const a = Math.max(0.1, 1 - Math.abs(p1.z + p2.z) / 400);
                    ctx.globalAlpha = alpha * a;
                    ctx.beginPath();
                    ctx.moveTo(p1.x, p1.y);
                    ctx.lineTo(p2.x, p2.y);
                    ctx.stroke();
                }
            });

            ctx.restore();
        }

        return {
            type: type,
            render: (time, rotX, rotY, zoom) => {
                if (!ctx || !this.canvas) return false;

                try {
                    ctx.clearRect(0, 0, width, height);

                    const grad = ctx.createRadialGradient(width/2, height/2, 0, width/2, height/2, Math.max(width, height)/2);
                    grad.addColorStop(0, COLORS.primary);
                    grad.addColorStop(1, COLORS.bg);
                    ctx.fillStyle = grad;
                    ctx.fillRect(0, 0, width, height);

                    const colors = [COLORS.accent, COLORS.glitch, COLORS.blood, '#ff0033', '#cc0033', '#ff2244'];
                    const color = colors[Math.floor(Math.random() * colors.length)];
                    const color2 = colors[Math.floor(Math.random() * colors.length)];

                    const rot = {
                        x: rotX + Math.sin(time * 0.0005) * 0.2,
                        y: rotY + Math.cos(time * 0.0007) * 0.2,
                        z: Math.sin(time * 0.0003) * 0.1
                    };

                    drawCube(ctx, 0, 0, -50, 50, rot, color, 1, zoom);
                    drawCube(ctx, 60, -30, -70, 30, {
                        x: rot.x + 0.5,
                        y: rot.y + 0.3,
                        z: rot.z + 0.2
                    }, color2, 0.7, zoom);

                } catch (e) {
                    return false;
                }

                // Информация
                ctx.fillStyle = COLORS.accent + '33';
                ctx.font = '7px Share Tech Mono';
                ctx.textAlign = 'left';
                ctx.fillText('⧫ DRAG TO ROTATE ⧫', 8, 20);

                ctx.fillStyle = COLORS.accent + '22';
                ctx.font = '7px Share Tech Mono';
                ctx.textAlign = 'right';
                ctx.fillText('⧫ SCROLL TO ZOOM ⧫', width - 8, 20);

                return true;
            }
        };
    }

    scheduleAppearance() {
        if (this.overlayTimeout) {
            clearTimeout(this.overlayTimeout);
        }

        const delay = 8000 + Math.random() * 20000;
        this.nextAppearance = Date.now() + delay;

        this.overlayTimeout = setTimeout(() => {
            this.showOverlay();
        }, delay);
    }

    showOverlay() {
        if (!this.overlayElement) return;

        const positions = [
            { bottom: '20px', right: '20px' },
            { bottom: '20px', left: '20px' },
            { top: '80px', right: '20px' },
            { top: '80px', left: '20px' }
        ];

        const pos = positions[Math.floor(Math.random() * positions.length)];
        const sizes = [
            { w: 320, h: 260 },
            { w: 400, h: 300 },
            { w: 280, h: 220 }
        ];
        const size = sizes[Math.floor(Math.random() * sizes.length)];

        this.overlayElement.style.cssText = `
            position: fixed !important;
            z-index: 99998 !important;
            width: ${size.w}px !important;
            height: ${size.h}px !important;
            ${pos.bottom !== undefined ? 'bottom: ' + pos.bottom + ' !important;' : ''}
            ${pos.top !== undefined ? 'top: ' + pos.top + ' !important;' : ''}
            ${pos.left !== undefined ? 'left: ' + pos.left + ' !important;' : ''}
            ${pos.right !== undefined ? 'right: ' + pos.right + ' !important;' : ''}
            background: ${COLORS.primary}ee !important;
            border: 2px solid ${COLORS.accent}66 !important;
            box-shadow: 0 0 60px ${COLORS.accent}44, inset 0 0 40px ${COLORS.accent}11 !important;
            overflow: hidden !important;
            font-family: 'Share Tech Mono', monospace !important;
            display: block !important;
            border-radius: 4px !important;
            backdrop-filter: blur(10px) !important;
            opacity: 0 !important;
            transition: all 0.8s cubic-bezier(0.175, 0.885, 0.32, 1.275) !important;
            cursor: grab !important;
            user-select: none !important;
        `;

        this.canvas.width = size.w;
        this.canvas.height = size.h - 24;
        this.canvas.style.width = size.w + 'px';
        this.canvas.style.height = (size.h - 24) + 'px';

        this.scenes = [];
        this.initScenes();
        this.currentScene = Math.floor(Math.random() * this.scenes.length);

        this.isVisible = true;
        this.rotationX = 0;
        this.rotationY = 0;
        this.targetRotationX = 0;
        this.targetRotationY = 0;

        if (!this.animationId) {
            this.startRendering();
        }

        setTimeout(() => {
            this.overlayElement.style.opacity = '1';
        }, 50);

        const duration = 10000 + Math.random() * 10000;
        this.overlayDuration = duration;

        setTimeout(() => {
            this.hideOverlay();
        }, duration);
    }

    hideOverlay() {
        if (!this.overlayElement) return;

        this.overlayElement.style.opacity = '0';
        this.overlayElement.style.transform = 'scale(0.9)';

        setTimeout(() => {
            this.overlayElement.style.display = 'none';
            this.isVisible = false;
            this.scheduleAppearance();
        }, 800);
    }

    startRendering() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
        }

        this.startTime = Date.now();

        const renderLoop = () => {
            if (!this.overlayElement || !this.canvas) {
                this.animationId = requestAnimationFrame(renderLoop);
                return;
            }

            if (this.overlayElement.style.display === 'none') {
                this.animationId = requestAnimationFrame(renderLoop);
                return;
            }

            const time = Date.now() - this.startTime;

            // Плавное следование за мышью
            this.rotationX += (this.targetRotationX - this.rotationX) * 0.05;
            this.rotationY += (this.targetRotationY - this.rotationY) * 0.05;

            if (this.scenes.length > 0 && this.currentScene < this.scenes.length) {
                const scene = this.scenes[this.currentScene];
                if (scene) {
                    try {
                        scene.render(time, this.rotationX, this.rotationY, this.zoom || 1);
                    } catch (e) {}
                }
            }

            this.animationId = requestAnimationFrame(renderLoop);
        };

        renderLoop();
    }

    cleanup() {
        if (this.animationId) {
            cancelAnimationFrame(this.animationId);
            this.animationId = null;
        }
        if (this.overlayTimeout) {
            clearTimeout(this.overlayTimeout);
            this.overlayTimeout = null;
        }
        if (this.overlayElement) {
            this.overlayElement.remove();
            this.overlayElement = null;
        }
        this.canvas = null;
        this.ctx = null;
        this.scenes = [];
    }
}

// =====================================================================
//  ██████   ОБНОВЛЁННАЯ РЕГИСТРАЦИЯ  ██████
// =====================================================================
    effectManager
        .register(StylesModule)
        .register(CurseTextModule)
        .register(ArtifactModule)
        .register(ScanlineModule)
        .register(AnomalyZoneModule)
        .register(GlitchFlashModule)
        .register(RandomizeDesignModule)
        .register(HexDisplayModule)
        .register(GCodeLineModule)
        .register(DecorationsModule)
        .register(CommentsModule)
        .register(ButtonsModule)
        .register(WarpEffectModule)
        .register(NoiseMaskModule)
        .register(AnomalousTextModule)
        .register(SidebarModule)
        .register(TitleFaviconModule)
        .register(HorrorCommentsModule)
        .register(ExtraUIElementsModule)
        .register(ThreeDRenderModule)
        .register(Interactive3DRenderModule)
        .register(ScrollingTextModule);

    // =====================================================================
    //  ██████   РАСШИРЕННЫЙ API  ██████
    // =====================================================================

    window.LituismAPI = {
        // --- УПРАВЛЕНИЕ МОДУЛЯМИ ---

        /** Добавить новый модуль */
        addModule: function(ModuleClass, config = {}) {
            effectManager.register(ModuleClass, config);
            if (effectManager.running) {
                const module = effectManager.get(ModuleClass.name);
                if (module) module.start();
            }
            console.log(`%c ⧫ Module "${ModuleClass.name}" added ⧫`,
                `color: ${COLORS.accent}; font-size: 12px;`);
            return this;
        },

        /** Добавить несколько модулей */
        addModules: function(modules) {
            modules.forEach(([ModuleClass, config]) => {
                this.addModule(ModuleClass, config);
            });
            return this;
        },

        /** Добавить простой модуль одной функцией */
        addSimpleModule: function(name, fn, interval = 5000) {
            class SimpleModule extends EffectModule {
                constructor(config) {
                    super(name, {
                        priority: 999,
                        interval: interval,
                        ...config
                    });
                    this.fn = fn;
                }

                apply() {
                    if (typeof this.fn === 'function') {
                        this.fn();
                    }
                }

                onInterval() {
                    this.apply();
                }
            }
            return this.addModule(SimpleModule);
        },

        /** Включить/выключить модуль */
        toggle: function(name) {
            return effectManager.toggle(name);
        },

        /** Включить модуль */
        enable: function(name) {
            return effectManager.enable(name);
        },

        /** Выключить модуль */
        disable: function(name) {
            return effectManager.disable(name);
        },

        /** Получить модуль */
        get: function(name) {
            return effectManager.get(name);
        },

        /** Получить все модули */
        getAll: function() {
            return effectManager.getAll();
        },

        /** Получить статистику модуля */
        getStats: function(name) {
            return effectManager.getStats(name);
        },

        /** Получить общую статистику */
        getGlobalStats: function() {
            return effectManager.getGlobalStats();
        },

        // --- ГРУППЫ МОДУЛЕЙ ---

        /** Создать группу модулей */
        createGroup: function(name, modules) {
            return effectManager.createGroup(name, modules);
        },

        /** Включить/выключить группу */
        toggleGroup: function(groupName) {
            const group = effectManager._groups?.get(groupName);
            if (group) {
                return group.toggle();
            }
            return false;
        },

        // --- УПРАВЛЕНИЕ СОСТОЯНИЕМ ---

        /** Сменить палитру */
        cyclePalette: function() {
            COLORS = generatePalette();
            GM_setValue('lituism_palette', JSON.stringify(COLORS));
            const styles = effectManager.get('Styles');
            if (styles) {
                styles.cleanup();
                styles.init();
            }
            console.log('%c ⧫ PALETTE CYCLED ⧫ ',
                `color: ${COLORS.accent}; background: ${COLORS.bg}; font-size: 14px; padding: 4px 12px; border: 1px solid ${COLORS.accent};`);
            return this;
        },

        /** Получить текущие цвета */
        getColors: function() {
            return {...COLORS};
        },

        /** Установить глобальное состояние */
        setState: function(key, value) {
            effectManager.setState(key, value);
            return this;
        },

        /** Получить глобальное состояние */
        getState: function(key) {
            return effectManager.getState(key);
        },

        /** Получить всё глобальное состояние */
        getAllState: function() {
            return effectManager.getAllState();
        },

        // --- УПРАВЛЕНИЕ СИСТЕМОЙ ---

        /** Перезагрузить систему */
        reload: function() {
            effectManager.stop();
            setTimeout(() => {
                effectManager.start();
                console.log('%c ⧫ SYSTEM RELOADED ⧫ ',
                    `color: ${COLORS.accent}; font-size: 14px;`);
            }, 100);
            return this;
        },

        /** Сбросить систему */
        reset: function() {
            effectManager.reset();
            return this;
        },

        /** Экспорт конфигурации */
        exportConfig: function() {
            return effectManager.exportConfig();
        },

        /** Импорт конфигурации */
        importConfig: function(config) {
            effectManager.importConfig(config);
            return this;
        },

        // --- СОБЫТИЯ ---

        /** Подписка на события */
        on: function(event, callback) {
            effectManager.on(event, callback);
            return this;
        },

        /** Отписка от событий */
        off: function(event, callback) {
            effectManager.off(event, callback);
            return this;
        },

        /** Одноразовая подписка */
        once: function(event, callback) {
            effectManager.once(event, callback);
            return this;
        },

        // --- ДЕБАГ ---

        /** Включить/выключить дебаг */
        setDebug: function(enabled) {
            window.LituismDebug = enabled;
            console.log(`%c ⧫ Debug ${enabled ? 'ON' : 'OFF'} ⧫`,
                `color: ${COLORS.accent}; font-size: 12px;`);
            return this;
        },

        /** Показать статус системы */
        status: function() {
            const stats = effectManager.getGlobalStats();
            console.log('%c ⧫ LITUISM SYSTEM STATUS ⧫',
                `color: ${COLORS.accent}; font-weight: bold; font-size: 14px; padding: 4px 12px; border: 1px solid ${COLORS.accent};`);
            console.log(`  Modules: ${stats.totalModules} (${stats.enabledModules} enabled, ${stats.runningModules} running)`);
            console.log(`  Errors: ${stats.totalErrors}`);
            console.log(`  Running: ${stats.running}`);
            console.log(`  Uptime: ${Math.floor((Date.now() - stats.startTime) / 1000)}s`);
            return stats;
        },

        /** Показать все модули */
        list: function() {
            const modules = effectManager.getAll();
            console.log('%c ⧫ ALL MODULES ⧫',
                `color: ${COLORS.accent}; font-weight: bold; font-size: 12px; padding: 2px 8px; border: 1px solid ${COLORS.accent};`);
            modules.forEach(m => {
                const status = m.enabled ? (m._isRunning ? '🟢' : '🟡') : '🔴';
                console.log(`  ${status} ${m.name} (p:${m.priority}) ${m.interval ? '⏱'+m.interval+'ms' : ''}`);
            });
            return modules;
        }
    };

    // =====================================================================
    //  ██████   ЗАПУСК  ██████
    // =====================================================================

    function init() {
        console.log('%c ⧫ GOLU_TERMINAL v4.0 ⧫ ',
            `color: ${COLORS.accent}; font-weight: bold; background: ${COLORS.bg}; font-size: 20px; padding: 10px 25px; border: 2px solid ${COLORS.accent};`);
        console.log('%c ' + effectManager.getAll().length + ' MODULES LOADED',
            `color: ${COLORS.text}; background: ${COLORS.primary}; font-size: 13px; padding: 4px 10px;`);
        console.log('%c ⧫ ' + effectManager.getAll().map(e => e.name).join(' + ') + ' ⧫',
            `color: ${COLORS.accent}88; font-size: 10px; letter-spacing: 1px;`);

        effectManager.start();

        console.log('%c ⧫ SYSTEM READY ⧫ ',
            `color: ${COLORS.accent}; font-size: 14px;`);
        console.log('%c ⧫ Use LituismAPI.list() to see all modules ⧫',
            `color: ${COLORS.text}66; font-size: 10px;`);
        console.log('%c ⧫ Use LituismAPI.status() for system stats ⧫',
            `color: ${COLORS.text}66; font-size: 10px;`);
        console.log('%c ⧫ Use LituismAPI.addSimpleModule("name", () => {}, 5000) to add effects ⧫',
            `color: ${COLORS.text}66; font-size: 10px;`);
    }

    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', init);
    } else {
        setTimeout(init, 100);
    }

    // Включаем дебаг по умолчанию
    window.LituismDebug = true;

})();