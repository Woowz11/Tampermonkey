// ==UserScript==
// @name         DOM Ecosystem v5 — живая экосистема с эрозией, норами и мутациями
// @namespace    eco.alive.v5
// @version      5.1
// @match        *://*/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
  'use strict';
  const EcoSim = {};
  window.EcoSim = EcoSim;

// ===== MODULE: Config =====
EcoSim.Config = (function(){

    const CANDIDATE_SELECTOR = [
        'img','picture','p','h1','h2','h3','h4','h5','h6','blockquote','article',
        'li','a','button','span','td','th','dt','dd','figcaption','label','summary',
        'div','section','nav','ul','ol','table','header','footer','aside','figure'
    ].join(', ');

    const CAPS_BASE = { flora: 18, herbivore: 30, carnivore: 10 };
    const CAPS_MAX  = { flora: 40, herbivore: 70, carnivore: 20 };

    function computeCaps(counts){
        const caps = {};
        ['flora','herbivore','carnivore'].forEach(k=>{
            const found = counts[k] || 0;
            const base = CAPS_BASE[k];
            const max = CAPS_MAX[k];
            let cap = Math.max(base, Math.min(max, Math.round(found * 0.6)));
            cap = Math.min(cap, found || cap);
            if(cap < 3 && found > 0) cap = Math.min(found, 3);
            caps[k] = cap;
        });
        return caps;
    }

    const WEATHER_TYPES = ['sunny','rain','night','storm'];

    function hashStr(s){
        let h = 2166136261;
        for(let i=0;i<s.length;i++){ h ^= s.charCodeAt(i); h = Math.imul(h, 16777619); }
        return h >>> 0;
    }
    function mulberry32(seed){
        return function(){
            seed |= 0; seed = seed + 0x6D2B79F5 | 0;
            let t = Math.imul(seed ^ seed >>> 15, 1 | seed);
            t = t + Math.imul(t ^ t >>> 7, 61 | t) ^ t;
            return ((t ^ t >>> 14) >>> 0) / 4294967296;
        };
    }
    const rand = mulberry32(hashStr(location.hostname || 'local'));
    function rr(min, max){ return min + rand() * (max - min); }
    function pick(arr){ return arr[Math.floor(rand() * arr.length)]; }

    const MUTATIONS = [
        { key:'speedy',    label:'⚡ Быстрый',       speedMult:1.8, drainMult:1.3, scaleMult:1,   capMult:1,   breedMult:1,   glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:0 },
        { key:'slow',      label:'🐌 Медленный',     speedMult:0.6, drainMult:0.7, scaleMult:1.1, capMult:1.1, breedMult:1,   glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:0 },
        { key:'giant',     label:'🦣 Гигант',        speedMult:0.8, drainMult:1.4, scaleMult:1.6, capMult:1.6, breedMult:0.7, glow:false, eyeCount:2, eyeSizeMult:1.3, legCountDelta:0 },
        { key:'tiny',      label:'🐭 Карлик',        speedMult:1.3, drainMult:0.6, scaleMult:0.6, capMult:0.6, breedMult:1.3, glow:false, eyeCount:2, eyeSizeMult:0.8, legCountDelta:0 },
        { key:'glowing',   label:'✨ Светящийся',    speedMult:1,   drainMult:1.1, scaleMult:1,   capMult:1,   breedMult:1,   glow:true,  eyeCount:2, eyeSizeMult:1,   legCountDelta:0 },
        { key:'fertile',   label:'🐣 Плодовитый',    speedMult:1,   drainMult:1.1, scaleMult:0.95,capMult:0.95,breedMult:1.8, glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:0 },
        { key:'hungry',    label:'🍖 Прожорливый',   speedMult:1.1, drainMult:1.5, scaleMult:1,   capMult:1,   breedMult:0.9, glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:0 },
        { key:'multieye',  label:'👀 Многоглазый',   speedMult:1,   drainMult:1.1, scaleMult:1,   capMult:1,   breedMult:1,   glow:false, eyeCount:5, eyeSizeMult:0.7, legCountDelta:0 },
        { key:'cyclops',   label:'👁️ Циклоп',       speedMult:1.05,drainMult:1,   scaleMult:1,   capMult:1,   breedMult:1,   glow:false, eyeCount:1, eyeSizeMult:1.8, legCountDelta:0 },
        { key:'centipede', label:'🐛 Многоножка',    speedMult:1.2, drainMult:1.2, scaleMult:1,   capMult:1,   breedMult:1,   glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:6 },
        { key:'legless',   label:'🪱 Безногий',      speedMult:0.5, drainMult:0.8, scaleMult:1,   capMult:1,   breedMult:1,   glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:-99 },
        { key:'colorful',  label:'🌈 Радужный',      speedMult:1,   drainMult:1,   scaleMult:1,   capMult:1,   breedMult:1,   glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:0, colorOverride: 180 },
        { key:'bigeyed',   label:'😳 Большеглазый',  speedMult:1,   drainMult:1,   scaleMult:1,   capMult:1,   breedMult:1,   glow:false, eyeCount:2, eyeSizeMult:2.2, legCountDelta:0 },
        { key:'armored',   label:'🛡️ Бронированный', speedMult:0.75,drainMult:0.7, scaleMult:1.2, capMult:1.3, breedMult:0.8, glow:false, eyeCount:2, eyeSizeMult:1,   legCountDelta:0 }
    ];

    const MUTATION_CHANCE = 0.07;

    const CREATURE_LIMITS = {
        MAX_WIDTH: 150,
        MAX_HEIGHT: 150,
        MAX_AREA: 150 * 150,
        MIN_WIDTH: 16,
        MIN_HEIGHT: 16,
        MIN_RENDER: 16
    };

    const PHYSICS = {
        ACCEL: 1200,
        FRICTION: 5,
        MAX_SPEED_CARNIVORE: 220,
        MAX_SPEED_OTHER: 170,
        BOUNCE_DAMPING: 0.6,
        EDGE_MARGIN: 4
    };

    const FLORA = {
        TREE_MIN_AREA: 9000,
        BUSH_MIN_AREA: 2000,
        FRUIT_INTERVAL_MIN: 4000,
        FRUIT_INTERVAL_MAX: 9000,
        MAX_FRUITS_PER_PLANT: 4,
        FRUIT_SIZE: 14
    };

    const EROSION = {
        CORPSE_TO_RUIN_TIME: 45000,
        RUIN_TO_GONE_TIME: 60000,
        WEAR_PATCH_THRESHOLD: 6,
        MAX_WEAR_PATCHES: 60
    };

    const TIME_SCALE = 0.45;

    const EXPLOSION = {
        RADIUS: 140,
        KILL_RADIUS: 70,
        KNOCKBACK: 900
    };

    // НОВОЕ: кровь при смерти/охоте
    const BLOOD = {
        PARTICLE_COUNT: 14,
        PUDDLE_MIN_R: 8,
        PUDDLE_MAX_R: 16,
        PUDDLE_LIFE: 30,
        MEAT_EMOJI: ['🍖','🥩']
    };

    // НОВОЕ: эффекты шторма (ветер)
    const WIND = {
        STORM_FORCE: 260,
        STORM_STREAK_RATE: 0.4,
        GUST_FREQ: 1.6
    };

    return {
        CANDIDATE_SELECTOR, CAPS_BASE, CAPS_MAX, computeCaps,
        WEATHER_TYPES, rand, rr, pick,
        MUTATIONS, MUTATION_CHANCE, PHYSICS, FLORA, EROSION, CREATURE_LIMITS,
        TIME_SCALE, EXPLOSION, BLOOD, WIND
    };
})();
// ===== END MODULE: Config =====


// ===== MODULE: Debug =====
EcoSim.Debug = (function () {
    let panel, logList, toggleWrap, checkbox;
    let manualVisible = false, errorForced = false;
    const history = [];

    function build() {
        panel = document.createElement('div');
        panel.dataset.ecoUi = '1';
        Object.assign(panel.style, {
            position:'fixed', top:'10px', left:'10px', width:'340px', maxHeight:'220px',
            overflowY:'auto', background:'rgba(0,0,0,0.85)', color:'#0f0', font:'11px monospace',
            padding:'8px', borderRadius:'8px', zIndex:2147483647, whiteSpace:'pre-wrap',
            border:'1px solid #333', display:'none'
        });
        const title = document.createElement('div');
        title.textContent = '🟢 EcoSim debug log';
        Object.assign(title.style, { color:'#fff', marginBottom:'4px', fontWeight:'bold' });
        panel.appendChild(title);
        logList = document.createElement('div');
        panel.appendChild(logList);
        document.documentElement.appendChild(panel);

        toggleWrap = document.createElement('label');
        toggleWrap.dataset.ecoUi = '1';
        Object.assign(toggleWrap.style, {
            position:'fixed', top:'10px', left:'10px', zIndex:2147483647,
            background:'rgba(0,0,0,0.6)', color:'#fff', font:'11px sans-serif',
            padding:'4px 8px', borderRadius:'6px', display:'flex', alignItems:'center',
            gap:'5px', cursor:'pointer'
        });
        checkbox = document.createElement('input');
        checkbox.type = 'checkbox';
        checkbox.onchange = () => { manualVisible = checkbox.checked; updateVisibility(); };
        toggleWrap.appendChild(checkbox);
        toggleWrap.appendChild(document.createTextNode('🐞 показывать лог'));
        document.documentElement.appendChild(toggleWrap);

        updateVisibility();
    }

    function updateVisibility() {
        if (!panel) return;
        const show = manualVisible || errorForced;
        panel.style.display = show ? 'block' : 'none';
        toggleWrap.style.top = show ? '240px' : '10px';
    }

    function log(a, b) {
        let level = 'info', msg = a;
        if (b !== undefined) { level = a; msg = b; }
        const colors = { info:'#8f8', warn:'#fd8', error:'#f55' };
        const line = document.createElement('div');
        line.style.color = colors[level] || '#8f8';
        line.textContent = `[${new Date().toLocaleTimeString()}] ${msg}`;
        history.push(line.textContent);
        if (logList) {
            logList.appendChild(line);
            logList.scrollTop = logList.scrollHeight;
            while (logList.children.length > 80) logList.removeChild(logList.firstChild);
        }
        if (level === 'error') { errorForced = true; updateVisibility(); }
        (level === 'error' ? console.error : level === 'warn' ? console.warn : console.log)('[EcoSim]', msg);
    }

    window.addEventListener('error', e => log('error', `${e.message} (${e.filename}:${e.lineno})`));
    window.addEventListener('unhandledrejection', e => log('error', `Promise rejection: ${e.reason}`));

    return { build, log };
})();
// ===== END MODULE: Debug =====


// ===== MODULE: State =====
EcoSim.State = {
    started: false,
    enabled: true,
    ctxMenuMode: false,
    creatures: [],
    reserve: { flora: [], herbivore: [], carnivore: [] },
    caps: { flora: 0, herbivore: 0, carnivore: 0 },
    corpses: [],
    marks: [],
    particles: [],
    mouse: { x: innerWidth/2, y: innerHeight/2, speed:0, idle:false, t: performance.now(), idleTimeout:null },
    weather: { type:'sunny', timer:10, growth:1, speedMult:1, wind:0 },
    rainActive: false,
    drag: { active:false, creature:null, offX:0, offY:0, moved:false, startX:0, startY:0 },
    stats: { fps:0, frames:0, fpsTimer:0, avgSpeed:'0', mutCount:{} }
};
// ===== END MODULE: State =====


// ===== MODULE: Audio =====
EcoSim.Audio = (function () {
    let actx = null;
    function ensure() { if (!actx) actx = new (window.AudioContext || window.webkitAudioContext)(); }
    function tone(freq, dur, type='sine', vol=0.05) {
        if (!actx) return;
        const o = actx.createOscillator(), g = actx.createGain();
        o.type = type; o.frequency.value = freq;
        g.gain.value = vol;
        g.gain.exponentialRampToValueAtTime(0.0001, actx.currentTime + dur);
        o.connect(g); g.connect(actx.destination);
        o.start(); o.stop(actx.currentTime + dur);
    }
    const sfxMap = {
        eat: () => tone(880, 0.12, 'triangle', 0.06),
        death: () => tone(120, 0.25, 'sawtooth', 0.07),
        breed: () => { tone(660,0.08,'sine',0.05); setTimeout(()=>tone(990,0.1,'sine',0.05),80); },
        mutate: () => { [440,550,660,880].forEach((f,i)=>setTimeout(()=>tone(f,0.08,'square',0.04), i*60)); },
        feed: () => tone(500, 0.08, 'sine', 0.04),
        grab: () => tone(300, 0.05, 'triangle', 0.04),
        drop: () => tone(200, 0.08, 'triangle', 0.04),
        explosion: () => { tone(55,0.5,'sawtooth',0.15); tone(90,0.35,'square',0.1); setTimeout(()=>tone(40,0.3,'sine',0.08), 80); },
        thunder: () => { tone(60,0.6,'sawtooth',0.12); setTimeout(()=>tone(35,0.8,'square',0.1), 150); },
    };
    function play(name) { ensure(); const fn = sfxMap[name]; if (fn) fn(); }
    const sfx = {};
    Object.keys(sfxMap).forEach(k => sfx[k] = () => play(k));
    return { ensure, play, sfx };
})();
// ===== END MODULE: Audio =====


// ===== MODULE: DOMScan =====
EcoSim.DOMScan = (function(){
    const Cfg = EcoSim.Config;

    function isEcoUI(el){
        if(!el) return false;
        if(el.dataset && el.dataset.ecoUi === '1') return true;
        return !!(el.closest && el.closest('[data-eco-ui="1"]'));
    }

    function isVisible(el){
        const style = getComputedStyle(el);
        if(style.display==='none' || style.visibility==='hidden' || parseFloat(style.opacity)===0) return false;
        const r = el.getBoundingClientRect();
        return r.width >= Cfg.CREATURE_LIMITS.MIN_WIDTH && r.height >= Cfg.CREATURE_LIMITS.MIN_HEIGHT;
    }

    function classify(el, rect){
        const tag = el.tagName.toLowerCase();
        const area = rect.width * rect.height;
        const style = getComputedStyle(el);
        const hasBg = style.backgroundImage && style.backgroundImage !== 'none';

        if(tag==='img' || tag==='picture' || hasBg) return 'carnivore';
        if(['h1','h2','h3','h4','h5','h6','blockquote','article'].includes(tag)) return 'flora';
        if(tag==='p' && (el.textContent||'').length > 80) return 'flora';
        if(['div','section'].includes(tag) && area > Cfg.FLORA.BUSH_MIN_AREA && el.children.length >= 2) return 'flora';
        return 'herbivore';
    }

    function classifySpecies(el){ return classify(el, el.getBoundingClientRect()); }

    function isEligible(el){
        if(!el || el.dataset.ecoId || el.dataset.ecoReserved) return false;
        if(isEcoUI(el)) return false;
        if(!el.matches || !el.matches(Cfg.CANDIDATE_SELECTOR)) return false;
        return isVisible(el);
    }

    function scanAsync(onProgress, onDone){
        const all = Array.from(document.querySelectorAll(Cfg.CANDIDATE_SELECTOR));
        const pools = { flora: [], herbivore: [], carnivore: [] };
        let i = 0;
        const CHUNK = 200;

        function step(){
            const end = Math.min(i + CHUNK, all.length);
            for(; i < end; i++){
                const el = all[i];
                if(el.dataset.ecoId || el.dataset.ecoReserved) continue;
                if(isEcoUI(el)) continue;
                if(!isVisible(el)) continue;
                const rect = el.getBoundingClientRect();
                const kind = classify(el, rect);
                el.dataset.ecoReserved = '1';
                pools[kind].push({ el, rect: { w: rect.width, h: rect.height, top: rect.top, left: rect.left } });
            }
            onProgress && onProgress(i / all.length);
            if(i < all.length){ requestAnimationFrame(step); }
            else { onDone && onDone(pools); }
        }
        requestAnimationFrame(step);
    }

    function refillReserve(){
        const pools = { flora: [], herbivore: [], carnivore: [] };
        document.querySelectorAll(Cfg.CANDIDATE_SELECTOR).forEach(el=>{
            if(el.dataset.ecoId || el.dataset.ecoReserved) return;
            if(isEcoUI(el)) return;
            if(!isVisible(el)) return;
            const rect = el.getBoundingClientRect();
            const kind = classify(el, rect);
            el.dataset.ecoReserved = '1';
            pools[kind].push({ el, rect: { w: rect.width, h: rect.height, top: rect.top, left: rect.left } });
        });
        let total = 0;
        ['flora','herbivore','carnivore'].forEach(k=>{
            EcoSim.State.reserve[k].push(...pools[k]);
            total += pools[k].length;
        });
        if(total > 0) EcoSim.Debug.log(`Резерв пополнен: +${total}`);
    }

    return { isVisible, classify, classifySpecies, isEligible, isEcoUI, scanAsync, refillReserve };
})();
// ===== END MODULE: DOMScan =====


// ===== MODULE: Creatures =====
EcoSim.Creatures = (function(){
    const Cfg = EcoSim.Config;
    let nextId = 1;
    let nextFamilyId = 1;

    function randomFamily(){
        return { id: nextFamilyId++, hue: Math.floor(Cfg.rand() * 360) };
    }
    function childFamily(parentFamily){
        if(!parentFamily) return randomFamily();
        const hue = ((parentFamily.hue + (Math.random()*30 - 15)) % 360 + 360) % 360;
        return { id: parentFamily.id, hue };
    }

    function makeFloraTier(rect){
        const area = rect.w * rect.h;
        if(area >= Cfg.FLORA.TREE_MIN_AREA) return 'tree';
        if(area >= Cfg.FLORA.BUSH_MIN_AREA) return 'bush';
        return 'sprout';
    }

    function baseMaxEnergy(kind){
        return kind==='carnivore' ? 140 : (kind==='flora' ? 200 : 100);
    }

    function isSaneSize(rect){
        const L = Cfg.CREATURE_LIMITS;
        const area = rect.w * rect.h;
        return rect.w >= L.MIN_WIDTH && rect.h >= L.MIN_HEIGHT &&
               rect.w <= L.MAX_WIDTH*1.6 && rect.h <= L.MAX_HEIGHT*1.6 &&
               area <= L.MAX_AREA*2.5;
    }

    function createFromElement(el, kind, rect, family){
        const id = nextId++;
        el.dataset.ecoId = id;
        el.classList.add('eco-creature', 'eco-' + kind);

        const L = Cfg.CREATURE_LIMITS;
        const w = Math.min(rect.w, L.MAX_WIDTH);
        const h = Math.min(rect.h, L.MAX_HEIGHT);

        // ВАЖНО: явно фиксируем left/top от снимка позиции.
        // Без этого position:fixed без left/top использует "статическую"
        // позицию, которая плывёт при реflow — это и была причина
        // "невидимых существ с глазами без тела, съехавших вправо".
        el.style.position = 'fixed';
        el.style.left = rect.left + 'px';
        el.style.top = rect.top + 'px';
        el.style.width = w + 'px';
        el.style.height = h + 'px';
        el.style.maxWidth = L.MAX_WIDTH + 'px';
        el.style.maxHeight = L.MAX_HEIGHT + 'px';
        el.style.margin = '0';
        if(!el.style.overflow) el.style.overflow = 'hidden';

        const c = {
            id, el, kind, species: kind,
            tier: kind==='flora' ? makeFloraTier({w,h}) : null,
            baseX: rect.left, baseY: rect.top,
            baseRect: { left: rect.left, top: rect.top, width: w, height: h },
            width: w, height: h,
            x:0, y:0, vx:0, vy:0, scale:1,
            family: family || randomFamily(),
            energy: baseMaxEnergy(kind) * 0.7,
            maxEnergy: baseMaxEnergy(kind),
            age: 0, mutation: null,
            state: 'idle', alive: true, hidden:false, dragging:false,
            isCorpse: false, corpseTimer: 0,
            isRuin: false, ruinTimer: 0,
            legPhase: Math.random() * Math.PI * 2,
            eyeEls: [], legEls: [],
            fruits: [],
            lastFruitAt: performance.now() + Math.random() * 4000,
            _lastBreed: 0, _lastFootprint: 0, _prevState: 'idle', _lastGreet: 0, _lastSay: 0
        };
        EcoSim.Render.decorate(c);
        return c;
    }

    function moveTo(c, x, y){
        c.baseX = x; c.baseY = y;
        c.x = 0; c.y = 0;
        c.el.style.left = x + 'px';
        c.el.style.top = y + 'px';
    }

    function center(c){
        return { cx: c.baseX + c.x + c.width/2, cy: c.baseY + c.y + c.height/2 };
    }

    function spawnInitial(pools){
        const counts = { flora: pools.flora.length, herbivore: pools.herbivore.length, carnivore: pools.carnivore.length };
        const caps = Cfg.computeCaps(counts);
        EcoSim.State.caps = caps;
        EcoSim.Debug.log(`Лимиты: flora=${caps.flora} herb=${caps.herbivore} carn=${caps.carnivore} (найдено ${counts.flora}/${counts.herbivore}/${counts.carnivore})`);

        const creatures = [];
        ['flora','herbivore','carnivore'].forEach(kind=>{
            const pool = pools[kind].filter(item => isSaneSize(item.rect));
            const cap = caps[kind];
            const used = pool.slice(0, cap);
            const rest = pool.slice(cap);
            used.forEach(item=> creatures.push(createFromElement(item.el, kind, item.rect)));
            EcoSim.State.reserve[kind] = rest;
        });
        EcoSim.State.creatures = creatures;
        EcoSim.Debug.log(`Создано существ: ${creatures.length}`);
        return creatures;
    }

    function updateMovement(c, dt){
        if(!c.alive || c.isCorpse || c.isRuin || c.kind==='flora') return;
        const P = Cfg.PHYSICS;
        const weather = EcoSim.Weather.current ? EcoSim.Weather.current() : { speedMult: 1, wind: 0 };
        const mut = c.mutation;
        const speedMult = (weather.speedMult || 1) * ((mut && mut.speedMult) || 1);
        const maxSpeed = (c.kind==='carnivore' ? P.MAX_SPEED_CARNIVORE : P.MAX_SPEED_OTHER) * speedMult;

        // Ветер шторма толкает существ
        if(weather.wind) c.vx += weather.wind * dt * 0.6;

        const decay = Math.exp(-P.FRICTION * dt);
        c.vx *= decay; c.vy *= decay;

        const speed = Math.hypot(c.vx, c.vy);
        if(speed > maxSpeed){
            const k = maxSpeed / speed;
            c.vx *= k; c.vy *= k;
        }

        let nx = c.x + c.vx * dt;
        let ny = c.y + c.vy * dt;

        const margin = P.EDGE_MARGIN;
        const effW = Math.min(c.width, window.innerWidth  - margin*2);
        const effH = Math.min(c.height, window.innerHeight - margin*2);
        const minX = margin, minY = margin;
        const maxX = Math.max(minX, window.innerWidth  - effW - margin);
        const maxY = Math.max(minY, window.innerHeight - effH - margin);

        const absX = c.baseX + nx;
        const absY = c.baseY + ny;

        if(absX < minX){ nx = minX - c.baseX; c.vx = Math.abs(c.vx) * P.BOUNCE_DAMPING; }
        else if(absX > maxX){ nx = maxX - c.baseX; c.vx = -Math.abs(c.vx) * P.BOUNCE_DAMPING; }

        if(absY < minY){ ny = minY - c.baseY; c.vy = Math.abs(c.vy) * P.BOUNCE_DAMPING; }
        else if(absY > maxY){ ny = maxY - c.baseY; c.vy = -Math.abs(c.vy) * P.BOUNCE_DAMPING; }

        const nearLeft   = absX <= minX + 2;
        const nearRight  = absX >= maxX - 2;
        const nearTop    = absY <= minY + 2;
        const nearBottom = absY >= maxY - 2;
        if(nearLeft  && c.vx <= 0) c.vx = Math.abs(c.vx) + 40;
        if(nearRight && c.vx >= 0) c.vx = -Math.abs(c.vx) - 40;
        if(nearTop   && c.vy <= 0) c.vy = Math.abs(c.vy) + 40;
        if(nearBottom&& c.vy >= 0) c.vy = -Math.abs(c.vy) - 40;

        c.x = nx; c.y = ny;
        c.legPhase += dt * (speed * 0.05 + 1);
    }

    function applyAccel(c, ax, ay, dt){
        const P = Cfg.PHYSICS;
        c.vx += ax * P.ACCEL * dt;
        c.vy += ay * P.ACCEL * dt;
    }

    function applyMutation(c, mutation){
        const ratio = c.maxEnergy > 0 ? c.energy / c.maxEnergy : 1;
        c.mutation = mutation;
        const baseMax = baseMaxEnergy(c.kind);
        c.maxEnergy = Math.max(30, baseMax * (mutation.capMult || 1));
        c.energy = Math.max(10, c.maxEnergy * ratio);

        const L = Cfg.CREATURE_LIMITS;
        let scale = mutation.scaleMult || 1;
        scale = Math.min(scale, L.MAX_WIDTH / c.width, L.MAX_HEIGHT / c.height);
        scale = Math.max(scale, L.MIN_RENDER / c.width, L.MIN_RENDER / c.height, 0.3);
        c.scale = scale;

        EcoSim.Render.decorate(c);
        EcoSim.State.stats.mutCount[mutation.key] = (EcoSim.State.stats.mutCount[mutation.key] || 0) + 1;
        EcoSim.Debug.log(`✨ #${c.id} мутировал: ${mutation.label}`);
        EcoSim.Audio.play('mutate');
        if(EcoSim.Social) EcoSim.Social.say(c, mutation.label.split(' ')[0]);
    }

    function forceMutate(c){
        const mutation = Cfg.MUTATIONS[Math.floor(Math.random()*Cfg.MUTATIONS.length)];
        applyMutation(c, mutation);
    }

    function spawnChildNear(parent){
        const reservePool = EcoSim.State.reserve[parent.kind];
        let el, rect;
        if(reservePool && reservePool.length){
            const item = reservePool.shift();
            el = item.el; rect = item.rect;
        } else {
            el = parent.el.cloneNode(true);
            el.removeAttribute('id');
            el.querySelectorAll('[id]').forEach(n => n.removeAttribute('id'));
            parent.el.parentNode.insertBefore(el, parent.el.nextSibling);
            const r = parent.el.getBoundingClientRect();
            rect = { w: parent.width, h: parent.height, top: r.top, left: r.left };
        }
        const child = createFromElement(el, parent.kind, rect, childFamily(parent.family));
        moveTo(child, parent.baseX + (Math.random() - 0.5) * 40, parent.baseY + (Math.random() - 0.5) * 40);
        child.energy = child.maxEnergy * 0.5;
        EcoSim.State.creatures.push(child);
        return child;
    }

    function activate(el, kind){
        if(!el || el.dataset.ecoId) return null;
        const rect = el.getBoundingClientRect();
        const c = createFromElement(el, kind, { w: rect.width, h: rect.height, top: rect.top, left: rect.left });
        EcoSim.State.creatures.push(c);
        EcoSim.Debug.log(`🌱 #${c.id} оживлён вручную (${kind})`);
        return c;
    }

    function deactivate(c){ EcoSim.Corpses.kill(c); }

    return {
        createFromElement, spawnInitial, updateMovement, applyAccel,
        applyMutation, forceMutate, spawnChildNear, activate, deactivate,
        center, moveTo, baseMaxEnergy, makeFloraTier, randomFamily, childFamily
    };
})();
// ===== END MODULE: Creatures =====


// ===== MODULE: Food =====
EcoSim.Food = (function(){
    const Cfg = EcoSim.Config.FLORA;
    let nextFruitId = 1;
    const fruits = [];

    function tierStyle(c){
        const map = { tree:{wobble:4}, bush:{wobble:7}, sprout:{wobble:10} };
        return map[c.tier] || map.sprout;
    }

    function makeFruitEl(x, y){
        const el = document.createElement('div');
        el.dataset.ecoUi = '1';
        el.className = 'eco-fruit';
        el.style.cssText = `
            position:fixed; left:${x}px; top:${y}px;
            width:${Cfg.FRUIT_SIZE}px; height:${Cfg.FRUIT_SIZE}px;
            border-radius:50%; z-index:50; pointer-events:none;
            background: radial-gradient(circle at 35% 35%, #ffe08a, #e05b4a);
            box-shadow:0 0 6px rgba(255,160,80,0.8);
            transform: scale(0); transition: transform .4s ease-out;
        `;
        document.body.appendChild(el);
        requestAnimationFrame(() => el.style.transform = 'scale(1)');
        return el;
    }

    function spawnFruit(plant){
        if(plant.fruits.length >= Cfg.MAX_FRUITS_PER_PLANT) return;
        const angle = Math.random() * Math.PI * 2;
        const r = 10 + Math.random() * Math.max(plant.width, plant.height) / 2;
        const x = plant.baseX + plant.x + plant.width / 2 + Math.cos(angle) * r;
        const y = plant.baseY + plant.y + plant.height / 2 + Math.sin(angle) * r;
        const el = makeFruitEl(x, y);
        const fruit = { id: nextFruitId++, el, x, y, parentId: plant.id, eaten: false };
        fruits.push(fruit);
        plant.fruits.push(fruit.id);
        return fruit;
    }

    function spawnAt(x, y){
        const el = makeFruitEl(x - Cfg.FRUIT_SIZE/2, y - Cfg.FRUIT_SIZE/2);
        const fruit = { id: nextFruitId++, el, x, y, parentId: null, eaten: false };
        fruits.push(fruit);
        return fruit;
    }

    function eat(fruit, eater){
        if(fruit.eaten) return;
        fruit.eaten = true;
        fruit.el.style.transform = 'scale(0)';
        setTimeout(() => fruit.el.remove(), 400);
        eater.energy = Math.min(eater.maxEnergy, eater.energy + 35);
        EcoSim.Audio.play('eat');
        if(fruit.parentId != null){
            const plant = EcoSim.State.creatures.find(c => c.id === fruit.parentId);
            if(plant) plant.fruits = plant.fruits.filter(id => id !== fruit.id);
        }
    }

    function update(dt, now){
        const wind = EcoSim.State.weather.wind || 0;
        EcoSim.State.creatures.forEach(c => {
            if(c.kind !== 'flora' || !c.alive || c.isCorpse) return;
            if(now > c.lastFruitAt){
                spawnFruit(c);
                c.lastFruitAt = now + Cfg.FRUIT_INTERVAL_MIN + Math.random() * (Cfg.FRUIT_INTERVAL_MAX - Cfg.FRUIT_INTERVAL_MIN);
            }
            const style = tierStyle(c);
            const gust = wind * 0.04;
            const sway = Math.sin(now / 1000 + c.id) * style.wobble + gust;
            c.el.style.transform = `translate(${c.x}px, ${c.y}px) rotate(${sway}deg)`;
        });
    }

    function all(){ return fruits.filter(f => !f.eaten); }

    return { spawnFruit, spawn: spawnAt, eat, update, all, tierStyle };
})();
// ===== END MODULE: Food =====


// ===== MODULE: Corpses =====
EcoSim.Corpses = (function(){
    const Cfg = EcoSim.Config;

    function kill(c){
        if(c.isCorpse) return;
        c.alive = false;
        c.isCorpse = true;
        c.corpseTimer = 0;
        c.el.classList.add('eco-corpse');
        c.vx = 0; c.vy = 0;
        EcoSim.State.corpses.push(c);
        EcoSim.Debug.log(`☠️ #${c.id} (${c.kind}) умер`);
        EcoSim.Audio.play('death');

        if(c.kind !== 'flora'){
            const { cx, cy } = EcoSim.Creatures.center(c);
            EcoSim.Blood.burst(cx, cy);
        }
    }

    function update(dt){
        EcoSim.State.creatures.forEach(c => {
            if(!c.isCorpse || c.isRuin) return;
            c.corpseTimer += dt * 1000;
            const rotT = Math.min(1, c.corpseTimer / Cfg.EROSION.CORPSE_TO_RUIN_TIME);
            c.el.style.filter = `saturate(${1 - rotT * 0.7}) sepia(${rotT * 0.5})`;
            c.el.style.opacity = String(1 - rotT * 0.3);
            if(rotT >= 1){
                EcoSim.Erosion.turnToRuin(c);
            }
        });
    }

    return { kill, update };
})();
// ===== END MODULE: Corpses =====


// ===== MODULE: Blood =====
EcoSim.Blood = (function(){
    function burst(x, y){
        const Cfg = EcoSim.Config.BLOOD;
        EcoSim.Render.spawnParticle(x, y, '#9e1b1b', Cfg.PARTICLE_COUNT, { gravity: 200 });
        EcoSim.Environment.bloodPool(x, y);
        EcoSim.Render.spawnMeatEmoji(x, y);
    }
    return { burst };
})();
// ===== END MODULE: Blood =====

// ===== MODULE: Erosion =====
EcoSim.Erosion = (function(){
    const ruins = [];
    const wearGrid = {};
    const wearPatches = [];
    const GRID = 80;

    function cfg(){ return EcoSim.Config.EROSION; }
    function key(x,y){ return Math.round(x/GRID) + '_' + Math.round(y/GRID); }

    function registerWear(x, y){
        const k = key(x, y);
        wearGrid[k] = (wearGrid[k] || 0) + 1;
        if(wearGrid[k] === cfg().WEAR_PATCH_THRESHOLD && wearPatches.length < cfg().MAX_WEAR_PATCHES){
            spawnWearPatch(x, y);
        }
    }

    function spawnWearPatch(x, y){
        const div = document.createElement('div');
        div.dataset.ecoUi = '1';
        div.className = 'eco-wear-patch';
        div.style.cssText = `
            position:fixed; left:${x - GRID/2}px; top:${y - GRID/2}px;
            width:${GRID}px; height:${GRID}px; border-radius:40%;
            background: radial-gradient(circle, rgba(90,70,40,0.35), transparent 70%);
            pointer-events:none; z-index:2; opacity:0; transition: opacity 3s;
        `;
        document.body.appendChild(div);
        requestAnimationFrame(() => div.style.opacity = '1');
        wearPatches.push(div);
    }

    function turnToRuin(c){
        if(c.isRuin) return;
        c.isRuin = true;
        c.ruinTimer = 0;
        c.el.classList.add('eco-ruin');
        c.el.classList.remove('eco-corpse');
        EcoSim.Debug.log(`💀 #${c.id} стал руиной, начинает исчезать с сайта`);
        ruins.push(c);
    }

    function update(dt){
        for(let i = ruins.length - 1; i >= 0; i--){
            const c = ruins[i];
            c.ruinTimer += dt * 1000;
            const t = Math.min(1, c.ruinTimer / cfg().RUIN_TO_GONE_TIME);

            c.el.style.filter = `grayscale(${t}) blur(${t*3}px) brightness(${1 - t*0.6})`;
            c.el.style.transform = `translate(${c.x}px, ${c.y}px) scale(${1 - t*0.9}) rotate(${t*25}deg)`;
            c.el.style.opacity = String(1 - t);

            if(t >= 1){
                c.el.style.margin = '0';
                c.el.style.padding = '0';
                c.el.style.border = 'none';
                c.el.style.width = '0px';
                c.el.style.height = '0px';
                c.el.style.overflow = 'hidden';
                c.el.setAttribute('aria-hidden', 'true');
                EcoSim.Render.removeParts(c);
                EcoSim.State.creatures = EcoSim.State.creatures.filter(x => x.id !== c.id);
                EcoSim.State.corpses = EcoSim.State.corpses.filter(x => x.id !== c.id);
                ruins.splice(i, 1);
                EcoSim.Debug.log(`🕳️ #${c.id} полностью эрозировал и исчез с сайта`);
            }
        }
    }

    function stats(){ return { ruins: ruins.length, wearPatches: wearPatches.length }; }

    return { registerWear, turnToRuin, update, stats };
})();
// ===== END MODULE: Erosion =====


// ===== MODULE: Nuke =====
window.EcoSim = window.EcoSim || {};
EcoSim.Nuke = (function(){
    let detonated = false;

    function detonate(){
        if(detonated) return;
        detonated = true;
        EcoSim.Debug.log('warn', '☢️ ЯДЕРНАЯ БОМБА СБРОШЕНА — экосистема уничтожена');
        EcoSim.Audio.ensure();

        const flash = document.createElement('div');
        flash.dataset.ecoUi = '1';
        Object.assign(flash.style, {
            position:'fixed', inset:'0', background:'#fff', zIndex:2147483646,
            pointerEvents:'none', opacity:'1', transition:'opacity 2.5s ease-out'
        });
        document.documentElement.appendChild(flash);
        requestAnimationFrame(() => { flash.style.opacity = '0'; });
        setTimeout(() => flash.remove(), 3000);

        EcoSim.Audio.sfx.explosion && EcoSim.Audio.sfx.explosion();

        EcoSim.State.creatures.slice().forEach(c => {
            if(c.alive && !c.isCorpse && !c.isRuin){
                EcoSim.Corpses.kill(c);
                c.corpseTimer = EcoSim.Config.EROSION.CORPSE_TO_RUIN_TIME;
            }
        });

        EcoSim.Loop.stop();

        setTimeout(() => {
            detonated = false;
            EcoSim.Debug.log('info', '☢️ Радиация спала — можно запустить заново');
        }, 60000);
    }

    function isDetonated(){ return detonated; }

    return { detonate, isDetonated };
})();
// ===== END MODULE: Nuke =====

// ===== MODULE: Environment =====
EcoSim.Environment = (function () {
    function footprint(x, y, color) {
        const list = EcoSim.State.marks;
        if (list.length > 400) list.shift();
        list.push({ type: 'footprint', x, y, color, life: 6, maxLife: 6, r: 3 });
        EcoSim.Erosion.registerWear(x, y);
    }
    function poop(x, y) {
        EcoSim.State.marks.push({ type: 'poop', x, y, life: 25, maxLife: 25, r: 5 });
    }
    function puddle(x, y) {
        EcoSim.State.marks.push({ type: 'puddle', x, y, life: 9999, maxLife: 9999, r: EcoSim.Config.rr(10, 22) });
        EcoSim.Erosion.registerWear(x, y);
    }
    function bloodPool(x, y) {
        const Cfg = EcoSim.Config.BLOOD;
        EcoSim.State.marks.push({
            type: 'blood', x, y,
            r: EcoSim.Config.rr(Cfg.PUDDLE_MIN_R, Cfg.PUDDLE_MAX_R),
            life: Cfg.PUDDLE_LIFE, maxLife: Cfg.PUDDLE_LIFE
        });
    }
    const MAX_BURROWS = 10;
    function burrow(x, y) {
        const existing = EcoSim.State.marks.filter(m => m.type === 'burrow');
        if (existing.length >= MAX_BURROWS) return null;
        if (existing.some(m => Math.hypot(m.x - x, m.y - y) < 80)) return null;
        const b = { type: 'burrow', x, y, life: 9999, maxLife: 9999, r: 14 };
        EcoSim.State.marks.push(b);
        return b;
    }
    function getBurrows(){ return EcoSim.State.marks.filter(m => m.type === 'burrow'); }

    function crater(x, y, r) {
        EcoSim.State.marks.push({ type: 'crater', x, y, life: 9999, maxLife: 9999, r: r || 70 });
    }

    function update(dt) {
        const w = EcoSim.State.weather;
        if (w.type === 'rain' && EcoSim.Config.rand() < 0.02) {
            puddle(EcoSim.Config.rand() * innerWidth, EcoSim.Config.rand() * innerHeight);
        }
        const list = EcoSim.State.marks;
        for (let i = list.length - 1; i >= 0; i--) {
            const m = list[i];
            if (m.type === 'puddle') {
                if (w.type === 'rain' || w.type === 'storm') m.r = Math.min(30, m.r + dt * 2);
                else m.r -= dt * 1.2;
                if (m.r <= 2) { list.splice(i, 1); continue; }
            } else if (m.type === 'burrow' || m.type === 'crater') {
                continue;
            } else {
                m.life -= dt;
                if (m.life <= 0) { list.splice(i, 1); continue; }
            }
        }
    }

    function draw(ctx) {
        EcoSim.State.marks.forEach(m => {
            ctx.save();
            const alpha = (m.type === 'puddle' || m.type === 'burrow' || m.type === 'crater') ? 0.55 : Math.max(0, m.life / m.maxLife);
            ctx.globalAlpha = alpha;
            if (m.type === 'footprint') {
                ctx.fillStyle = m.color || '#654321';
                ctx.beginPath(); ctx.arc(m.x, m.y, m.r, 0, 7); ctx.fill();
            } else if (m.type === 'poop') {
                ctx.font = '14px serif'; ctx.fillText('💩', m.x - 7, m.y + 5);
            } else if (m.type === 'puddle') {
                ctx.fillStyle = 'rgba(100,160,255,0.45)';
                ctx.beginPath(); ctx.ellipse(m.x, m.y, m.r, m.r * 0.5, 0, 0, 7); ctx.fill();
            } else if (m.type === 'blood') {
                ctx.fillStyle = 'rgba(120,10,10,0.55)';
                ctx.beginPath(); ctx.ellipse(m.x, m.y, m.r, m.r * 0.6, 0, 0, 7); ctx.fill();
            } else if (m.type === 'burrow') {
                ctx.fillStyle = 'rgba(40,25,15,0.8)';
                ctx.beginPath(); ctx.ellipse(m.x, m.y, m.r, m.r * 0.6, 0, 0, 7); ctx.fill();
                ctx.strokeStyle = 'rgba(80,50,30,0.9)'; ctx.lineWidth = 2; ctx.stroke();
            } else if (m.type === 'crater') {
                ctx.fillStyle = 'rgba(40,30,25,0.55)';
                ctx.beginPath(); ctx.ellipse(m.x, m.y, m.r, m.r * 0.7, 0, 0, 7); ctx.fill();
                ctx.strokeStyle = 'rgba(20,15,10,0.6)'; ctx.lineWidth = 3; ctx.stroke();
            }
            ctx.restore();
        });
    }

    return { footprint, poop, puddle, bloodPool, burrow, getBurrows, crater, update, draw };
})();
// ===== END MODULE: Environment =====


// ===== MODULE: Behavior =====
EcoSim.Behavior = (function(){
    const Cfg = EcoSim.Config;

    function dist(x1,y1,x2,y2){ return Math.hypot(x1-x2, y1-y2); }

    function pickWanderTarget(c){
        c._wanderAngle = (c._wanderAngle || Math.random()*Math.PI*2) + (Math.random()-0.5)*1.2;
    }
    function wander(c){
        if(!c._wanderAngle || Math.random() < 0.015) pickWanderTarget(c);
        let ax = Math.cos(c._wanderAngle);
        let ay = Math.sin(c._wanderAngle);

        const cx = c.baseX + c.x + c.width/2;
        const cy = c.baseY + c.y + c.height/2;
        const margin = 60;
        if(cx < margin)             ax = Math.abs(ax) + 0.3;
        if(cx > innerWidth - margin) ax = -Math.abs(ax) - 0.3;
        if(cy < margin)             ay = Math.abs(ay) + 0.3;
        if(cy > innerHeight - margin) ay = -Math.abs(ay) - 0.3;

        const len = Math.hypot(ax, ay) || 1;
        c._ax = ax/len; c._ay = ay/len;
    }

    function findNearestPrey(c){
        let best = null, bd = Infinity;
        const cx = c.baseX+c.x+c.width/2, cy = c.baseY+c.y+c.height/2;
        EcoSim.State.creatures.forEach(t => {
            if(t.kind!=='herbivore' || !t.alive || t.isCorpse || t.hidden) return;
            const tx=t.baseX+t.x+t.width/2, ty=t.baseY+t.y+t.height/2;
            const d = dist(cx,cy,tx,ty);
            if(d<250 && d<bd){ bd=d; best={c:t,cx:tx,cy:ty}; }
        });
        return best;
    }
    function findNearestCorpse(c){
        let best = null, bd = Infinity;
        const cx = c.baseX+c.x+c.width/2, cy = c.baseY+c.y+c.height/2;
        EcoSim.State.creatures.forEach(t => {
            if(!t.isCorpse || t.isRuin) return;
            const tx=t.baseX+t.x+t.width/2, ty=t.baseY+t.y+t.height/2;
            const d = dist(cx,cy,tx,ty);
            if(d<300 && d<bd){ bd=d; best={c:t,cx:tx,cy:ty}; }
        });
        return best;
    }
    function findNearestThreat(c){
        let best = null, bd = Infinity;
        const cx = c.baseX+c.x+c.width/2, cy = c.baseY+c.y+c.height/2;
        EcoSim.State.creatures.forEach(t => {
            if(t.kind!=='carnivore' || !t.alive) return;
            const tx=t.baseX+t.x+t.width/2, ty=t.baseY+t.y+t.height/2;
            const d = dist(cx,cy,tx,ty);
            if(d<160 && d<bd){ bd=d; best={cx:tx,cy:ty}; }
        });
        return best;
    }
    function findNearestFruit(c){
        let best = null, bd = Infinity;
        const cx = c.baseX+c.x+c.width/2, cy = c.baseY+c.y+c.height/2;
        EcoSim.Food.all().forEach(f => {
            const d = dist(cx,cy,f.x,f.y);
            if(d<300 && d<bd){ bd=d; best=f; }
        });
        return best;
    }
    function findNearestBurrow(c, maxDist){
        let best = null, bd = Infinity;
        const cx = c.baseX+c.x+c.width/2, cy = c.baseY+c.y+c.height/2;
        EcoSim.Environment.getBurrows().forEach(b => {
            const d = dist(cx,cy,b.x,b.y);
            if(d<maxDist && d<bd){ bd=d; best=b; }
        });
        return best;
    }

    function maybeGreet(c, cx, cy){
        if(c._lastGreet && performance.now() - c._lastGreet < 4000) return;
        for(const t of EcoSim.State.creatures){
            if(t === c || t.kind !== c.kind || !t.alive || t.isCorpse) continue;
            const tx = t.baseX+t.x+t.width/2, ty = t.baseY+t.y+t.height/2;
            if(dist(cx,cy,tx,ty) < 45){
                c._lastGreet = performance.now();
                EcoSim.Social.say(c, '👋');
                break;
            }
        }
    }

    function tryBreed(c, now){
        if(c.kind === 'flora') return;
        if(c.energy < c.maxEnergy * 0.75) return;
        if(c._lastBreed && now - c._lastBreed < 25000) return;
        const cap = EcoSim.State.caps[c.kind];
        const alive = EcoSim.State.creatures.filter(x => x.kind===c.kind && x.alive).length;
        if(alive >= cap) return;

        c._lastBreed = now;
        c.energy *= 0.5;
        const child = EcoSim.Creatures.spawnChildNear(c);
        if(!child) return;

        const fertileBonus = (c.mutation && c.mutation.breedMult) || 1;
        const chance = Cfg.MUTATION_CHANCE * fertileBonus;
        if(Math.random() < chance){
            const mutation = Cfg.MUTATIONS[Math.floor(Math.random()*Cfg.MUTATIONS.length)];
            EcoSim.Creatures.applyMutation(child, mutation);
        }
        EcoSim.Audio.play('breed');
        EcoSim.Social.say(c, '❤️');
        EcoSim.Debug.log(`🐣 #${c.id} родил #${child.id}`);
    }

    function update(dt, now){
        const mouse = EcoSim.State.mouse;
        const fast = mouse.speed > 600;

        EcoSim.State.creatures.forEach(c => {
            if(!c.alive || c.isCorpse || c.isRuin) return;
            c.age += dt;

            const drain = Math.min(1.6, (c.mutation && c.mutation.drainMult) || 1);
            c.energy -= dt * 2.2 * drain;

            if(c.energy <= 0){
                EcoSim.Corpses.kill(c);
                return;
            }
            if(c.kind === 'flora') return;

            let ax = 0, ay = 0;
            const cx = c.baseX+c.x+c.width/2, cy = c.baseY+c.y+c.height/2;

            if(fast && dist(cx,cy,mouse.x,mouse.y) < 180){
                c.state = 'fleeing';
                const a = Math.atan2(cy-mouse.y, cx-mouse.x);
                ax = Math.cos(a); ay = Math.sin(a);
            } else if(c.kind === 'carnivore'){
                const prey = findNearestPrey(c);
                if(prey){
                    c.state = 'hunting';
                    const a = Math.atan2(prey.cy-cy, prey.cx-cx);
                    ax = Math.cos(a); ay = Math.sin(a);
                    if(dist(cx,cy,prey.cx,prey.cy) < 20){
                        EcoSim.Corpses.kill(prey.c);
                        c.energy = Math.min(c.maxEnergy, c.energy + 50);
                        EcoSim.Social.say(c, '🍗');
                    }
                } else {
                    const corpse = findNearestCorpse(c);
                    if(corpse){
                        c.state = 'scavenging';
                        const a = Math.atan2(corpse.cy-cy, corpse.cx-cx);
                        ax = Math.cos(a); ay = Math.sin(a);
                        if(dist(cx,cy,corpse.cx,corpse.cy) < 20){
                            EcoSim.Erosion.turnToRuin(corpse.c);
                            c.energy = Math.min(c.maxEnergy, c.energy + 25);
                            EcoSim.Social.say(c, '🦴');
                        }
                    } else {
                        wander(c); ax=c._ax; ay=c._ay; c.state='wander';
                    }
                }
            } else {
                if(c.hidden){
                    c._hideTimer -= dt;
                    if(c._hideTimer <= 0){ c.hidden = false; }
                    return;
                }
                const threat = findNearestThreat(c);
                if(threat){
                    const b = findNearestBurrow(c, 220);
                    if(b && dist(cx,cy,b.x,b.y) < 18){
                        c.hidden = true; c._hideTimer = 4 + Math.random()*3;
                        c.state = 'hiding'; c.vx = 0; c.vy = 0;
                        EcoSim.Social.say(c, '🙈');
                        EcoSim.Debug.log(`🕳️ #${c.id} спрятался в норе`);
                    } else if(b){
                        c.state = 'hiding';
                        const a = Math.atan2(b.y-cy, b.x-cx);
                        ax = Math.cos(a); ay = Math.sin(a);
                    } else {
                        c.state = 'fleeing';
                        const a = Math.atan2(cy-threat.cy, cx-threat.cx);
                        ax = Math.cos(a); ay = Math.sin(a);
                    }
                } else {
                    const fruit = findNearestFruit(c);
                    if(fruit){
                        c.state = 'seeking_food';
                        const a = Math.atan2(fruit.y-cy, fruit.x-cx);
                        ax = Math.cos(a); ay = Math.sin(a);
                        if(dist(cx,cy,fruit.x,fruit.y) < 16){
                            EcoSim.Food.eat(fruit, c);
                            EcoSim.Social.say(c, '😋');
                        }
                    } else if(mouse.idle && c.kind==='herbivore' && dist(cx,cy,mouse.x,mouse.y) < 150){
                        c.state = 'wander';
                        const a = Math.atan2(mouse.y-cy, mouse.x-cx);
                        ax = Math.cos(a)*0.3; ay = Math.sin(a)*0.3;
                    } else {
                        wander(c); ax=c._ax; ay=c._ay; c.state='wander';
                        if(Math.random() < 0.0004) EcoSim.Environment.burrow(cx, cy);
                        if(Math.random() < 0.002) maybeGreet(c, cx, cy);
                    }
                }
            }

            if(c.state !== c._prevState){
                if(c.state === 'fleeing') EcoSim.Social.say(c, '😱');
                else if(c.state === 'hunting') EcoSim.Social.say(c, '😠');
                c._prevState = c.state;
            }

            EcoSim.Creatures.applyAccel(c, ax, ay, dt);
            tryBreed(c, now);
        });
    }

    return { update };
})();
// ===== END MODULE: Behavior =====


// ===== MODULE: Weather =====
EcoSim.Weather = (function () {
    let windPhase = 0;
    let nextThunderAt = 0;

    function init() {
        const { Config, State } = EcoSim;
        State.weather.type = Config.pick(Config.WEATHER_TYPES);
        State.weather.timer = Config.rr(25, 45);
        State.weather.wind = 0;
        applyStyle();
    }
    function applyStyle() {
        const w = EcoSim.State.weather;
        EcoSim.Render.setNight(w.type === 'night' ? 0.45 : 0);
        EcoSim.State.rainActive = (w.type === 'rain' || w.type === 'storm');
        if (w.type === 'storm') nextThunderAt = performance.now() + 1000 + Math.random()*4000;
    }
    function setWeather(type) {
        const { Config, State } = EcoSim;
        if (Config.WEATHER_TYPES.indexOf(type) === -1) return;
        State.weather.type = type;
        State.weather.timer = Config.rr(25, 50);
        applyStyle();
        EcoSim.Debug.log(`🌦️ Погода изменена вручную: ${type}`);
    }
    function update(dt) {
        const { Config, State } = EcoSim;
        const w = State.weather;
        w.timer -= dt;
        if (w.timer <= 0) { w.type = Config.pick(Config.WEATHER_TYPES); w.timer = Config.rr(25, 50); applyStyle(); }
        w.growth = w.type === 'rain' ? 1.6 : w.type === 'sunny' ? 1.2 : 0.8;
        w.speedMult = w.type === 'storm' ? 1.4 : w.type === 'rain' ? 0.75 : 1;

        if (w.type === 'storm') {
            windPhase += dt * Config.WIND.GUST_FREQ;
            w.wind = Math.sin(windPhase) * Config.WIND.STORM_FORCE;
            const now = performance.now();
            if (now > nextThunderAt) {
                nextThunderAt = now + 3000 + Math.random()*6000;
                EcoSim.Render.lightningFlash();
                EcoSim.Audio.play('thunder');
            }
        } else {
            w.wind = 0;
        }
    }
    function current(){ return EcoSim.State.weather; }
    return { init, update, current, setWeather };
})();
// ===== END MODULE: Weather =====


// ===== MODULE: Render =====
EcoSim.Render = (function(){
    const Cfg = EcoSim.Config;
    let stylesInjected = false, canvas, ctx, nightOverlay, flashOverlay;
    let windStreaks = [];

    function injectStyles(){
        if(stylesInjected) return;
        stylesInjected = true;
        const L = Cfg.CREATURE_LIMITS;
        const css = `
        .eco-creature{ position:fixed !important; z-index:30; will-change:transform; transition: filter .3s; }
        .eco-herbivore{ filter: drop-shadow(0 0 2px rgba(255,255,255,0.3)); }
        .eco-carnivore{ filter: contrast(1.1) saturate(1.2); }
        .eco-corpse{ filter: grayscale(0.4) saturate(0.4) !important; }
        .eco-ruin{ pointer-events:none !important; }

        .eco-creature {
            outline: 2px solid rgba(255,255,255,0.55);
            outline-offset: 2px;
            border-radius: 6px;
            box-sizing: border-box;
            max-width: ${L.MAX_WIDTH}px;
            max-height: ${L.MAX_HEIGHT}px;
            overflow: hidden;
        }
        .eco-herbivore { outline-color: rgba(120,255,160,0.7); }
        .eco-carnivore { outline-color: rgba(255,110,110,0.8); }
        .eco-flora     { outline-color: rgba(140,220,120,0.6); }
        .eco-corpse    { outline-color: rgba(120,120,120,0.4); }
        .eco-ruin      { outline-color: rgba(80,80,80,0.2); }
        `;
        const style = document.createElement('style');
        style.textContent = css;
        document.head.appendChild(style);
    }

    function build(){
        injectStyles();
        canvas = document.createElement('canvas');
        canvas.dataset.ecoUi = '1';
        Object.assign(canvas.style, { position:'fixed', left:0, top:0, zIndex:5, pointerEvents:'none' });
        document.body.appendChild(canvas);
        ctx = canvas.getContext('2d');
        resize();

        nightOverlay = document.createElement('div');
        nightOverlay.dataset.ecoUi = '1';
        Object.assign(nightOverlay.style, {
            position:'fixed', left:0, top:0, width:'100%', height:'100%',
            background:'#000316', zIndex:6, pointerEvents:'none', opacity:0, transition:'opacity 2s'
        });
        document.body.appendChild(nightOverlay);

        flashOverlay = document.createElement('div');
        flashOverlay.dataset.ecoUi = '1';
        Object.assign(flashOverlay.style, {
            position:'fixed', left:0, top:0, width:'100%', height:'100%',
            background:'#fff', zIndex:7, pointerEvents:'none', opacity:0, transition:'opacity .08s'
        });
        document.body.appendChild(flashOverlay);
    }

    function lightningFlash(){
        if(!flashOverlay) return;
        flashOverlay.style.opacity = '0.55';
        setTimeout(()=> flashOverlay.style.opacity = '0', 90);
        setTimeout(()=> {
            flashOverlay.style.opacity = '0.25';
            setTimeout(()=> flashOverlay.style.opacity = '0', 120);
        }, 180);
    }

    function resize(){ if(canvas){ canvas.width = innerWidth; canvas.height = innerHeight; } }
    function setNight(opacity){ if(nightOverlay) nightOverlay.style.opacity = String(opacity); }

    function spawnParticle(x, y, color, count=10, opts){
        const gravity = (opts && opts.gravity !== undefined) ? opts.gravity : 120;
        for(let i=0;i<count;i++){
            const a = Math.random()*Math.PI*2, sp = 40+Math.random()*80;
            EcoSim.State.particles.push({ x, y, vx:Math.cos(a)*sp, vy:Math.sin(a)*sp, life:0.6+Math.random()*0.4, color, gravity });
        }
    }
    function updateParticles(dt){
        const list = EcoSim.State.particles;
        for(let i=list.length-1;i>=0;i--){
            const p = list[i];
            p.x += p.vx*dt; p.y += p.vy*dt;
            p.vy += (p.gravity !== undefined ? p.gravity : 120)*dt;
            p.life -= dt;
            if(p.life <= 0) list.splice(i,1);
        }
    }
    function drawParticles(){
        EcoSim.State.particles.forEach(p=>{
            ctx.save(); ctx.globalAlpha = Math.max(0,p.life); ctx.fillStyle = p.color;
            ctx.beginPath(); ctx.arc(p.x,p.y,3,0,7); ctx.fill(); ctx.restore();
        });
    }

    function spawnMeatEmoji(x, y){
        const emoji = Cfg.BLOOD.MEAT_EMOJI[Math.floor(Math.random()*Cfg.BLOOD.MEAT_EMOJI.length)];
        const el = document.createElement('div');
        el.dataset.ecoUi = '1';
        el.textContent = emoji;
        el.style.cssText = `position:fixed; left:${x-10}px; top:${y-10}px; font-size:18px; z-index:120; pointer-events:none; transition: transform 1s ease-out, opacity 1s ease-out;`;
        document.body.appendChild(el);
        requestAnimationFrame(() => {
            el.style.transform = 'translateY(-40px)';
            el.style.opacity = '0';
        });
        setTimeout(() => el.remove(), 1050);
    }

    function updateWind(dt){
        const w = EcoSim.State.weather;
        if(w.type === 'storm' && Math.random() < Cfg.WIND.STORM_STREAK_RATE){
            windStreaks.push({
                x: -20, y: Math.random()*innerHeight,
                speed: 500 + Math.random()*400,
                len: 40 + Math.random()*60,
                life: 1
            });
        }
        for(let i=windStreaks.length-1;i>=0;i--){
            const s = windStreaks[i];
            s.x += s.speed*dt;
            s.life -= dt*0.5;
            if(s.x > innerWidth+50 || s.life<=0) windStreaks.splice(i,1);
        }
    }
    function drawWind(){
        windStreaks.forEach(s=>{
            ctx.save();
            ctx.globalAlpha = Math.max(0, Math.min(0.35, s.life));
            ctx.strokeStyle = 'rgba(220,230,255,0.6)';
            ctx.lineWidth = 2;
            ctx.beginPath();
            ctx.moveTo(s.x, s.y);
            ctx.lineTo(s.x - s.len, s.y + s.len*0.15);
            ctx.stroke();
            ctx.restore();
        });
    }

    function renderFrame(dt){
        if(!ctx) return;
        ctx.clearRect(0,0,canvas.width,canvas.height);
        EcoSim.Environment.draw(ctx);
        updateParticles(dt);
        drawParticles();
        updateWind(dt);
        drawWind();
    }

    function cleanupParts(c){
        (c.eyeEls||[]).forEach(e=>e.remove());
        (c.legEls||[]).forEach(l=>l.remove());
        c.eyeEls = []; c.legEls = [];
    }
    function removeParts(c){ cleanupParts(c); }

    function decorate(c){
        injectStyles();
        c.el.classList.remove('eco-tier-tree','eco-tier-bush','eco-tier-sprout');
        if(c.tier) c.el.classList.add('eco-tier-' + c.tier);
        cleanupParts(c);

        // Оттенок семьи + сдвиг цвета от мутации (если есть) — комбинируются
        const familyHue = c.family ? c.family.hue : 0;
        const mutHue = (c.mutation && c.mutation.colorOverride) || 0;
        const totalHue = (familyHue + mutHue) % 360;
        c.el.style.filter = `hue-rotate(${totalHue}deg) saturate(1.15)`;
        c.el.style.boxShadow = (c.mutation && c.mutation.glow) ? `0 0 ${8*(c.mutation.scaleMult||1)}px gold` : '';

        if(c.kind === 'flora') return;

        const mut = c.mutation;
        const eyeCount = (mut && mut.eyeCount) || 2;
        const eyeSize = 6 * ((mut && mut.eyeSizeMult) || 1);
        for(let i=0;i<eyeCount;i++){
            const eye = document.createElement('div');
            eye.dataset.ecoUi = '1';
            eye.className = 'eco-eye';
            eye.style.cssText = `position:fixed;width:${eyeSize}px;height:${eyeSize}px;border-radius:50%;background:#fff;z-index:31;pointer-events:none;box-shadow:0 0 2px rgba(0,0,0,0.6);`;
            const pupil = document.createElement('div');
            pupil.style.cssText = `position:absolute;width:45%;height:45%;left:27%;top:27%;border-radius:50%;background:#111;`;
            eye.appendChild(pupil);
            document.body.appendChild(eye);
            c.eyeEls.push(eye);
        }
        const baseLegs = c.kind === 'carnivore' ? 4 : 2;
        const legCount = Math.max(0, baseLegs + ((mut && mut.legCountDelta) || 0));
        for(let i=0;i<legCount;i++){
            const leg = document.createElement('div');
            leg.dataset.ecoUi = '1';
            leg.className = 'eco-leg';
            leg.style.cssText = `position:fixed;width:3px;height:12px;background:#333;z-index:29;pointer-events:none;transform-origin:top center;border-radius:2px;`;
            document.body.appendChild(leg);
            c.legEls.push(leg);
        }
    }

    function apply(c){
        if(c.isRuin){
            (c.eyeEls||[]).forEach(e=>e.style.opacity='0');
            (c.legEls||[]).forEach(l=>l.style.opacity='0');
            return;
        }
        const scale = c.scale || 1;
        c.el.style.transform = `translate(${c.x}px, ${c.y}px) scale(${scale})`;
        if(c.kind === 'flora') return;

        const screenX = c.baseX + c.x, screenY = c.baseY + c.y;
        const w = c.width*scale, h = c.height*scale;
        const n = (c.eyeEls||[]).length;
        (c.eyeEls||[]).forEach((eye,i)=>{
            const spread = w*0.5;
            const ex = screenX + w/2 - spread/2 + (n>1 ? spread*(i/(n-1)) : spread/2) - (parseFloat(eye.style.width)/2);
            const ey = screenY + h*0.12;
            eye.style.left = ex+'px'; eye.style.top = ey+'px';
            eye.style.opacity = c.isCorpse ? '0.2' : (c.hidden ? '0' : '1');
        });
        const ln = (c.legEls||[]).length;
        (c.legEls||[]).forEach((leg,i)=>{
            const lx = screenX + (w*(i+0.5)/Math.max(1,ln)) - 1.5;
            const ly = screenY + h - 4;
            const swing = (c.isCorpse || c.hidden) ? 0 : Math.sin(c.legPhase + i*0.8)*25;
            leg.style.left = lx+'px'; leg.style.top = ly+'px';
            leg.style.transform = `rotate(${swing}deg)`;
            leg.style.opacity = c.isCorpse ? '0.3' : (c.hidden ? '0' : '1');
        });
    }

    return { injectStyles, build, resize, setNight, decorate, apply, spawnParticle, spawnMeatEmoji, renderFrame, removeParts, lightningFlash };
})();
// ===== END MODULE: Render =====


// ===== MODULE: UI =====
EcoSim.UI = (function(){
    let startBtn, nukeBtn, ctxCheckboxWrap, hud, tooltip, menuEl, weatherMenu;
    let stylesInjected = false;

    function injectStyles(){
        if(stylesInjected) return;
        stylesInjected = true;
        const style = document.createElement('style');
        style.dataset.ecoUi = '1';
        style.textContent = `
            .eco-ui-btn{ font:13px sans-serif; cursor:pointer; border:none; border-radius:8px; padding:8px 14px; box-shadow:0 2px 6px rgba(0,0,0,0.3); }
            .eco-menu-item:hover{ background:rgba(255,255,255,0.15); }
        `;
        document.head.appendChild(style);
    }

    function buildStartButton(){
        startBtn = document.createElement('button');
        startBtn.dataset.ecoUi = '1';
        startBtn.className = 'eco-ui-btn';
        startBtn.textContent = '🌍 Запустить экосистему';
        Object.assign(startBtn.style, {
            position:'fixed', right:'16px', bottom:'16px', zIndex:2147483647,
            background:'#2e7d32', color:'#fff'
        });
        startBtn.onclick = () => {
            startBtn.remove();
            EcoSim.Bootstrap.startEcosystem(() => {
                buildNukeButton();
            });
        };
        document.documentElement.appendChild(startBtn);
    }

    function buildNukeButton(){
        if(nukeBtn) return;
        nukeBtn = document.createElement('button');
        nukeBtn.dataset.ecoUi = '1';
        nukeBtn.className = 'eco-ui-btn';
        nukeBtn.textContent = '☢️ Уничтожить всё';
        Object.assign(nukeBtn.style, {
            position:'fixed', right:'16px', bottom:'60px', zIndex:2147483647,
            background:'#b71c1c', color:'#fff'
        });
        nukeBtn.onclick = () => EcoSim.Nuke.detonate();
        document.documentElement.appendChild(nukeBtn);
    }

    function buildContextCheckbox(){
        ctxCheckboxWrap = document.createElement('label');
        ctxCheckboxWrap.dataset.ecoUi = '1';
        Object.assign(ctxCheckboxWrap.style, {
            position:'fixed', right:'16px', bottom:'104px', zIndex:2147483647,
            background:'rgba(0,0,0,0.6)', color:'#fff', font:'12px sans-serif',
            padding:'5px 9px', borderRadius:'6px', display:'flex', alignItems:'center',
            gap:'6px', cursor:'pointer'
        });
        const cb = document.createElement('input');
        cb.type = 'checkbox';
        cb.onchange = () => { EcoSim.State.ctxMenuMode = cb.checked; };
        ctxCheckboxWrap.appendChild(cb);
        ctxCheckboxWrap.appendChild(document.createTextNode('ПКМ → меню экосистемы'));
        document.documentElement.appendChild(ctxCheckboxWrap);
    }

    function buildHUD(){
        hud = document.createElement('div');
        hud.dataset.ecoUi = '1';
        Object.assign(hud.style, {
            position:'fixed', top:'10px', right:'10px', zIndex:2147483647,
            background:'rgba(0,0,0,0.6)', color:'#fff', font:'12px monospace',
            padding:'8px 10px', borderRadius:'8px', minWidth:'190px',
            whiteSpace:'pre-line', lineHeight:'1.4'
        });
        document.documentElement.appendChild(hud);
        updateHUD();
    }

    function updateHUD(){
        if(!hud) return;
        const { State } = EcoSim;
        const cs = State.creatures;
        const alive = k => cs.filter(c=>c.kind===k && c.alive && !c.isCorpse).length;
        const corpses = cs.filter(c=>c.isCorpse && !c.isRuin).length;
        const w = State.weather;
        const weatherEmoji = { sunny:'☀️', rain:'🌧️', night:'🌙', storm:'⛈️' }[w.type] || '';
        hud.textContent =
`🌍 DOM Ecosystem
🌿 ${alive('flora')}  🐇 ${alive('herbivore')}  🦊 ${alive('carnivore')}
☠️ трупов: ${corpses}
${weatherEmoji} ${w.type}
ПКМ в режиме меню → 💥 Взорвать область`;
    }

    const STATE_LABELS = {
        idle:'покой', wander:'бродит', fleeing:'бежит в ужасе', hunting:'охотится',
        seeking_food:'ищет еду', hiding:'прячется', scavenging:'падальщик'
    };

    function buildTooltip(){
        tooltip = document.createElement('div');
        tooltip.dataset.ecoUi = '1';
        Object.assign(tooltip.style, {
            position:'fixed', zIndex:2147483647, background:'rgba(0,0,0,0.85)', color:'#fff',
            font:'11px monospace', padding:'6px 8px', borderRadius:'6px', pointerEvents:'none',
            display:'none', whiteSpace:'pre-line', maxWidth:'220px'
        });
        document.documentElement.appendChild(tooltip);
        window.addEventListener('mousemove', onHoverMove, { passive:true });
    }

    function onHoverMove(e){
        if(!EcoSim.State.started || !tooltip) return;
        const { State, Creatures } = EcoSim;
        let best = null, bd = Infinity;
        State.creatures.forEach(c => {
            if(!c.alive && !c.isCorpse) return;
            const { cx, cy } = Creatures.center(c);
            const halfW = (c.width*(c.scale||1))/2, halfH = (c.height*(c.scale||1))/2;
            const dx = Math.max(0, Math.abs(e.clientX-cx) - halfW);
            const dy = Math.max(0, Math.abs(e.clientY-cy) - halfH);
            const d = Math.hypot(dx, dy);
            const radius = Math.max(16, Math.min(halfW, halfH));
            if(d <= radius && d < bd){ bd = d; best = c; }
        });
        if(!best){ tooltip.style.display = 'none'; return; }
        updateTooltip(best, e.clientX, e.clientY);
    }

    function updateTooltip(c, x, y){
        const icon = c.kind==='carnivore' ? '🦊' : c.kind==='herbivore' ? '🐇' : '🌿';
        const stateLabel = STATE_LABELS[c.state] || c.state;
        const satRatio = c.maxEnergy ? c.energy/c.maxEnergy : 0;
        const satColor = satRatio > 0.6 ? '#8f8' : satRatio > 0.3 ? '#fd8' : '#f55';
        const mutLabel = c.mutation ? c.mutation.label : '—';
        tooltip.innerHTML =
            `${icon} #${c.id} ${c.isCorpse ? '(труп)' : ''}\n` +
            `Состояние: ${c.isCorpse ? 'мёртв' : stateLabel}\n` +
            `Сытость: <span style="color:${satColor}">${Math.round(satRatio*100)}%</span>\n` +
            `Возраст: ${Math.round(c.age)}с\n` +
            `Семья: #${c.family ? c.family.id : '-'}\n` +
            `Мутация: ${mutLabel}`;
        tooltip.style.display = 'block';
        tooltip.style.left = (x + 16) + 'px';
        tooltip.style.top = (y + 16) + 'px';
    }

    function closeMenu(){
        if(menuEl){ menuEl.remove(); menuEl = null; }
    }

    function openContextMenu(x, y, el){
        closeMenu();
        menuEl = document.createElement('div');
        menuEl.dataset.ecoUi = '1';
        Object.assign(menuEl.style, {
            position:'fixed', left:x+'px', top:y+'px', zIndex:2147483647,
            background:'rgba(20,20,20,0.95)', color:'#fff', font:'13px sans-serif',
            borderRadius:'8px', overflow:'hidden', minWidth:'200px',
            boxShadow:'0 4px 14px rgba(0,0,0,0.5)'
        });

        const target = el ? EcoSim.State.creatures.find(c => c.el === el ||
            (el.closest && el.closest('[data-eco-id]') === c.el)) : null;

        const items = [];
        items.push(['💥 Взорвать область', () => EcoSim.Explosion.trigger(x, y)]);

        if(target){
            items.push(['🔪 Убить', () => EcoSim.Corpses.kill(target)]);
            items.push(['🧬 Мутировать', () => EcoSim.Creatures.forceMutate(target)]);
            items.push(['🌀 Телепорт', () => {
                const nx = Math.random()*(innerWidth-target.width);
                const ny = Math.random()*(innerHeight-target.height);
                EcoSim.Creatures.moveTo(target, nx, ny);
            }]);
        } else {
            const nearestEl = document.elementFromPoint(x,y);
            const candidateKind = nearestEl ? EcoSim.DOMScan.classifySpecies(nearestEl) : 'herbivore';
            items.push(['🌱 Оживить тут', () => {
                const pool = EcoSim.State.reserve[candidateKind];
                const pick = pool && pool.shift();
                if(pick){
                    const c = EcoSim.Creatures.createFromElement(pick.el, candidateKind, pick.rect);
                    EcoSim.Creatures.moveTo(c, x - c.width/2, y - c.height/2);
                    EcoSim.State.creatures.push(c);
                } else {
                    EcoSim.Debug.log('warn', 'Резерв пуст для ' + candidateKind);
                }
            }]);
        }
        items.push(['🍎 Покормить тут', () => EcoSim.Food.spawn(x, y)]);

        items.forEach(([label, fn]) => {
            const item = document.createElement('div');
            item.className = 'eco-menu-item';
            item.textContent = label;
            Object.assign(item.style, { padding:'8px 12px', cursor:'pointer' });
            item.onclick = (ev) => { ev.stopPropagation(); fn(); closeMenu(); };
            menuEl.appendChild(item);
        });

        document.documentElement.appendChild(menuEl);
    }

    // ===== Меню погоды/событий (справа) =====
    function buildWeatherMenu(){
        weatherMenu = document.createElement('div');
        weatherMenu.dataset.ecoUi = '1';
        Object.assign(weatherMenu.style, {
            position:'fixed', right:'10px', top:'140px', zIndex:2147483647,
            background:'rgba(0,0,0,0.65)', color:'#fff', font:'12px sans-serif',
            padding:'8px', borderRadius:'8px', display:'flex', flexDirection:'column', gap:'4px',
            minWidth:'180px'
        });
        const title = document.createElement('div');
        title.textContent = '🌦️ Погода и события';
        Object.assign(title.style, { fontWeight:'bold', marginBottom:'4px' });
        weatherMenu.appendChild(title);

        const weatherRow = document.createElement('div');
        Object.assign(weatherRow.style, { display:'flex', gap:'4px', marginBottom:'6px' });
        [['☀️','sunny'],['🌧️','rain'],['🌙','night'],['⛈️','storm']].forEach(([icon,type])=>{
            const b = document.createElement('button');
            b.className = 'eco-ui-btn';
            b.textContent = icon;
            Object.assign(b.style, { flex:'1', background:'#2e5c3e', color:'#fff', padding:'4px 0' });
            b.onclick = () => EcoSim.Weather.setWeather(type);
            weatherRow.appendChild(b);
        });
        weatherMenu.appendChild(weatherRow);

        const events = [
            ['🌱 Буйный рост', triggerGrowthBoost],
            ['🧬 Мутационная вспышка', triggerMutationBurst],
            ['🍗 Пир падальщиков', triggerFeast]
        ];
        events.forEach(([label, fn])=>{
            const b = document.createElement('button');
            b.className = 'eco-ui-btn';
            b.textContent = label;
            Object.assign(b.style, { background:'#24405e', color:'#fff', textAlign:'left' });
            b.onclick = fn;
            weatherMenu.appendChild(b);
        });

        document.documentElement.appendChild(weatherMenu);
    }

    function triggerGrowthBoost(){
        EcoSim.State.creatures.forEach(c=>{
            if(c.kind==='flora' && c.alive) c.lastFruitAt = performance.now();
        });
        EcoSim.Debug.log('🌱 Событие: буйный рост растений');
    }
    function triggerMutationBurst(){
        const pool = EcoSim.State.creatures.filter(c=>c.alive && !c.isCorpse && c.kind!=='flora');
        const n = Math.min(5, pool.length);
        for(let i=0;i<n;i++){
            const c = pool[Math.floor(Math.random()*pool.length)];
            if(c) EcoSim.Creatures.forceMutate(c);
        }
        EcoSim.Debug.log('🧬 Событие: мутационная вспышка');
    }
    function triggerFeast(){
        for(let i=0;i<6;i++){
            EcoSim.Food.spawn(Math.random()*innerWidth, Math.random()*innerHeight);
        }
        EcoSim.Debug.log('🍗 Событие: пир — еда разбросана по карте');
    }

    return {
        injectStyles, buildStartButton, buildNukeButton, buildHUD, updateHUD,
        buildContextCheckbox, buildTooltip, updateTooltip,
        openContextMenu, closeMenu, buildWeatherMenu
    };
})();
// ===== END MODULE: UI =====


// ===== MODULE: Input =====
EcoSim.Input = (function () {
    function onMouseMove(e) {
        const { State } = EcoSim;
        const m = State.mouse;
        const now = performance.now(), dt = Math.max(now - m.t, 1);
        m.speed = Math.hypot(e.clientX - m.x, e.clientY - m.y) / dt * 1000;
        m.x = e.clientX; m.y = e.clientY; m.t = now; m.idle = false;
        clearTimeout(m.idleTimeout); m.idleTimeout = setTimeout(() => m.idle = true, 1200);

        const d = State.drag;
        if (d.active && d.creature) {
            const dd = Math.hypot(e.clientX - d.startX, e.clientY - d.startY);
            if (dd > 5 && !d.moved) { d.moved = true; d.creature.dragging = true; }
            if (d.moved) {
                const c = d.creature;
                c.x = e.clientX - d.offX - c.baseRect.left;
                c.y = e.clientY - d.offY - c.baseRect.top;
                c.vx = 0; c.vy = 0;
            }
        }
    }

    function onMouseDown(e) {
        const { State } = EcoSim;
        if (!State.started || e.button !== 0) return;
        const el = e.target.closest('[data-eco-id]');
        if (!el) return;
        const c = State.creatures.find(x => x.el === el);
        if (!c) return;
        const d = State.drag;
        d.active = true; d.creature = c; d.moved = false;
        d.startX = e.clientX; d.startY = e.clientY;
        d.offX = e.clientX - (c.baseRect.left + c.x);
        d.offY = e.clientY - (c.baseRect.top + c.y);
    }

    function onMouseUp() {
        const { State, Audio } = EcoSim;
        const d = State.drag;
        if (d.active && d.creature) {
            const c = d.creature;
            if (d.moved) {
                c.dragging = false; Audio.sfx.drop();
                c.el.addEventListener('click', ev => { ev.preventDefault(); ev.stopPropagation(); }, { capture:true, once:true });
            } else Audio.sfx.grab();
        }
        d.active = false; d.creature = null;
    }

    function onClick(e) {
        const { State, Render, Audio, Food } = EcoSim;
        if (!State.started) return;
        if (e.target.closest('[data-eco-id]')) return;
        Food.spawn(e.clientX, e.clientY);
        Render.spawnParticle(e.clientX, e.clientY, '#FFD75C', 8);
        Audio.sfx.feed();
    }

    function onContextMenu(e) {
        const { State, UI } = EcoSim;
        if (!State.ctxMenuMode || !State.started) return;
        e.preventDefault();
        const el = document.elementFromPoint(e.clientX, e.clientY);
        UI.openContextMenu(e.clientX, e.clientY, el);
    }

    function onDocClick() { EcoSim.UI.closeMenu(); }

    function setEnabled(v) {
        EcoSim.State.enabled = v;
        EcoSim.State.creatures.forEach(c => {
            c.el.style.transition = v ? '' : 'transform .4s ease';
            if (!v) c.el.style.transform = 'translate(0px,0px) scale(1,1) rotate(0deg)';
        });
        if (v) EcoSim.Loop.start();
    }

    function onKeyDown(e) {
        if (e.altKey && e.key.toLowerCase() === 'e' && EcoSim.State.started) setEnabled(!EcoSim.State.enabled);
    }

    function attach() {
        window.addEventListener('mousemove', onMouseMove, { passive:true });
        window.addEventListener('mousedown', onMouseDown, { passive:true });
        window.addEventListener('mouseup', onMouseUp, { passive:true });
        window.addEventListener('click', onClick, { passive:true });
        window.addEventListener('contextmenu', onContextMenu);
        window.addEventListener('click', onDocClick);
        window.addEventListener('keydown', onKeyDown);
        window.addEventListener('resize', EcoSim.Render.resize);
    }

    return { attach, setEnabled };
})();
// ===== END MODULE: Input =====

// ===== MODULE: Social =====
EcoSim.Social = (function(){
    const bubbles = [];

    function say(c, text, bg){
        if(!c || !c.el) return;
        const now = performance.now();
        if(c._lastSay && now - c._lastSay < 1200) return;
        c._lastSay = now;

        if(bubbles.length > 18){ const old = bubbles.shift(); old.el.remove(); }

        const el = document.createElement('div');
        el.dataset.ecoUi = '1';
        el.className = 'eco-bubble';
        el.textContent = text;
        el.style.cssText = `
            position:fixed; z-index:40; pointer-events:none;
            background:${bg || 'rgba(255,255,255,0.92)'}; color:#111; font:12px sans-serif;
            padding:2px 7px; border-radius:10px; white-space:nowrap;
            box-shadow:0 2px 4px rgba(0,0,0,0.3); transform:translate(-50%,-100%);
            opacity:0; transition: opacity .25s;
        `;
        document.body.appendChild(el);
        const rec = { el, life: 1.5, creature: c };
        bubbles.push(rec);
        position(rec);
        requestAnimationFrame(() => { el.style.opacity = '1'; });
    }

    function position(rec){
        const c = rec.creature;
        if(!c) return;
        const { cx, cy } = EcoSim.Creatures.center(c);
        const halfH = (c.height * (c.scale||1)) / 2;
        rec.el.style.left = cx + 'px';
        rec.el.style.top = (cy - halfH - 8) + 'px';
    }

    function update(dt){
        for(let i = bubbles.length-1; i>=0; i--){
            const rec = bubbles[i];
            rec.life -= dt;
            if(rec.creature && rec.creature.alive && !rec.creature.isCorpse){
                position(rec);
            }
            if(rec.life <= 0.3) rec.el.style.opacity = '0';
            if(rec.life <= 0){ rec.el.remove(); bubbles.splice(i,1); }
        }
    }

    return { say, update };
})();
// ===== END MODULE: Social =====

// ===== MODULE: Explosion =====
EcoSim.Explosion = (function(){
    function trigger(x, y){
        const Cfg = EcoSim.Config.EXPLOSION;
        EcoSim.Audio.ensure();
        EcoSim.Audio.play('explosion');

        EcoSim.Environment.crater(x, y, Cfg.RADIUS * 0.55);

        const ring = document.createElement('div');
        ring.dataset.ecoUi = '1';
        Object.assign(ring.style, {
            position:'fixed', left:x+'px', top:y+'px', width:'0px', height:'0px',
            border:'4px solid rgba(255,160,60,0.9)', borderRadius:'50%',
            transform:'translate(-50%,-50%)', zIndex:200, pointerEvents:'none',
            transition:'width .5s ease-out, height .5s ease-out, opacity .5s ease-out',
            opacity:'1'
        });
        document.body.appendChild(ring);
        requestAnimationFrame(() => {
            ring.style.width = Cfg.RADIUS*2+'px';
            ring.style.height = Cfg.RADIUS*2+'px';
            ring.style.opacity = '0';
        });
        setTimeout(() => ring.remove(), 600);

        EcoSim.Render.spawnParticle(x, y, '#ff8c3c', 26);

        EcoSim.State.creatures.forEach(c => {
            if(!c.alive || c.isCorpse) return;
            const { cx, cy } = EcoSim.Creatures.center(c);
            const d = Math.hypot(cx-x, cy-y);
            if(d > Cfg.RADIUS) return;
            if(d <= Cfg.KILL_RADIUS){
                EcoSim.Corpses.kill(c);
            } else if(c.kind !== 'flora'){
                const a = Math.atan2(cy-y, cx-x);
                const force = Cfg.KNOCKBACK * (1 - d/Cfg.RADIUS);
                c.vx += Math.cos(a) * force;
                c.vy += Math.sin(a) * force;
            }
        });

        EcoSim.Debug.log(`💥 Взрыв в (${Math.round(x)},${Math.round(y)})`);
    }
    return { trigger };
})();
// ===== END MODULE: Explosion =====

// ===== MODULE: Loop =====
window.EcoSim = window.EcoSim || {};
EcoSim.Loop = (function(){
    let last = performance.now();
    let running = false;
    let rafId = null;

    function frame(now){
        if(!running) return;
        const rawDt = Math.min(0.05, (now - last) / 1000);
        const dt = rawDt * EcoSim.Config.TIME_SCALE; // движение/поведение медленнее
        last = now;

        try {
            EcoSim.Behavior.update(dt, now);
            EcoSim.State.creatures.forEach(c => {
                EcoSim.Creatures.updateMovement(c, dt);
                EcoSim.Render.apply(c);
            });
            EcoSim.Food.update(dt, now);
            EcoSim.Corpses.update(rawDt);     // гниение — в реальном времени
            EcoSim.Erosion.update(rawDt);     // эрозия — в реальном времени
            EcoSim.Environment.update(rawDt);
            EcoSim.Weather.update(rawDt);
            EcoSim.Social.update(rawDt);
            if (EcoSim.UI.updateHUD) EcoSim.UI.updateHUD();
        } catch (err) {
            EcoSim.Debug.log('error', 'Loop frame: ' + err.message);
        }

        rafId = requestAnimationFrame(frame);
    }

    function start(){
        if(running) return;
        running = true;
        last = performance.now();
        rafId = requestAnimationFrame(frame);
    }

    function stop(){
        running = false;
        if(rafId !== null){ cancelAnimationFrame(rafId); rafId = null; }
    }

    function isRunning(){ return running; }

    return { start, stop, isRunning, tick: frame };
})();
// ===== END MODULE: Loop =====


// ===== MODULE: Bootstrap =====
EcoSim.Bootstrap = (function () {
    let bootDone = false;

    function startEcosystem(onDone) {
        const { State, UI, Render, Weather, DOMScan, Input, Creatures, Debug } = EcoSim;
        State.started = true;
        try {
            UI.injectStyles();
            Render.build();
            UI.buildHUD();
            UI.buildContextCheckbox();
            UI.buildTooltip();
            UI.buildWeatherMenu(); // НОВОЕ: меню погоды/событий справа
            Weather.init();
            const t0 = performance.now();

            DOMScan.scanAsync(null, (pools) => {
                try {
                    const ms = Math.round(performance.now() - t0);
                    Debug.log('info', `Сканирование заняло ${ms}мс: 🌿${pools.flora.length} 🐇${pools.herbivore.length} 🦊${pools.carnivore.length}`);

                    Creatures.spawnInitial(pools);
                    Input.attach();
                    setInterval(() => DOMScan.refillReserve(), 20000);
                    EcoSim.Loop.start();

                    if (onDone) onDone();
                } catch (err) {
                    Debug.log('error', 'Ошибка после сканирования: ' + err.message);
                }
            });
        } catch (err) {
            EcoSim.Debug.log('error', 'Ошибка запуска экосистемы: ' + err.message);
        }
    }

    function boot() {
        if (bootDone) return;
        bootDone = true;
        EcoSim.Debug.log('Скрипт загружен на ' + location.href);
        EcoSim.Debug.log('document.readyState = ' + document.readyState);
        try {
            EcoSim.UI.buildStartButton();
            EcoSim.Debug.log('Кнопка запуска создана успешно');
        } catch (err) {
            EcoSim.Debug.log('error', 'Не удалось создать кнопку: ' + err.message);
        }
    }

    function init() {
        try { EcoSim.Debug.build(); EcoSim.Debug.log('Debug-панель инициализирована'); }
        catch (err) { console.error('[EcoSim] Не удалось создать debug-панель:', err); }

        if (document.readyState === 'complete' || document.readyState === 'interactive') {
            boot();
        } else {
            window.addEventListener('DOMContentLoaded', boot);
            window.addEventListener('load', boot);
        }
        setTimeout(() => { if (!bootDone) { EcoSim.Debug.log('warn', 'Fallback-запуск через 3 сек'); boot(); } }, 3000);
    }

    return { init, startEcosystem };
})();
// ===== END MODULE: Bootstrap =====

  EcoSim.Bootstrap.init();
})();