// ==UserScript==
// @name         GitHub Tree Crawler V61 (Atomic Optimizer)
// @namespace    http://tampermonkey.net/
// @version      61.0
// @description  Оптимизированный сканер. Scoped DOM + Set Lookups. Работает только с текущей папкой.
// @author       Woowz11 & Gemini-3-flash
// @match        https://github.com/*/*/tree/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    const DB_NAME = 'GHCrawlerDB_V61';
    const STORE_NAME = 'stateStore';
    const SPEED_PRESETS = {
        'slow': { min: 4000, max: 7000, label: 'Медленно' },
        'normal': { min: 2000, max: 4000, label: 'Нормально' },
        'fast': { min: 800, max: 1500, label: 'Быстро' }
    };

    let state = {
        allPaths: [],        
        doneFolders: [], // Папки, которые полностью завершены
        activeFolder: "",    
        isRunning: false,
        isPaused: false,
        isFinished: false,
        maxFolders: 300, 
        speed: 'normal',
        autoScroll: true
    };

    // Вспомогательные Set для мгновенного поиска
    let pathSet = new Set();
    let doneSet = new Set();
    let sessionNewFolders = 0;
    let verifiedInThisSession = new Set();

    // --- DB ---
    async function initDB() {
        return new Promise((resolve, reject) => {
            const req = indexedDB.open(DB_NAME, 1);
            req.onupgradeneeded = (e) => {
                const db = e.target.result;
                if (!db.objectStoreNames.contains(STORE_NAME)) db.createObjectStore(STORE_NAME);
            };
            req.onsuccess = (e) => resolve(e.target.result);
            req.onerror = (e) => reject(e.target.error);
        });
    }

    async function saveState() {
        state.allPaths = Array.from(pathSet);
        state.doneFolders = Array.from(doneSet);
        const db = await initDB();
        const tx = db.transaction(STORE_NAME, 'readwrite');
        tx.objectStore(STORE_NAME).put(state, 'current_state');
    }

    async function loadState() {
        const db = await initDB();
        return new Promise((resolve) => {
            const req = db.transaction(STORE_NAME).objectStore(STORE_NAME).get('current_state');
            req.onsuccess = () => {
                if (req.result) {
                    state = req.result;
                    pathSet = new Set(state.allPaths);
                    doneSet = new Set(state.doneFolders);
                }
                resolve();
            };
        });
    }

    // --- Логика путей ---
    function getRepoInfo() { 
        const p = window.location.pathname.split('/'); 
        return { dev: p[1] || "dev", repo: p[2] || "repo" };
    }

    function getElementData(item) {
        if (!item) return null;
        const labelEl = item.querySelector('.PRIVATE_TreeView-item-content-text');
        if (!labelEl) return null;
        const labelText = labelEl.textContent.trim();

        if (labelText.includes('entries not shown')) return { isError: true, label: "..." };

        let segments = [];
        let runner = item;
        while (runner) {
            const nameEl = runner.querySelector('.PRIVATE_TreeView-item-content-text');
            let name = nameEl ? nameEl.textContent.trim() : "";
            if (name && name !== "Loading..." && !name.startsWith('_r_') && !name.includes('entries not shown')) {
                const parts = name.split('/');
                for (let j = parts.length - 1; j >= 0; j--) segments.unshift(parts[j]);
            }
            const parentUl = runner.parentElement.closest('ul[role="group"]');
            if (!parentUl) break;
            runner = parentUl.previousElementSibling.closest('li.PRIVATE_TreeView-item');
        }

        const isDir = item.hasAttribute('aria-expanded');
        const fullPath = segments.join('/') + (isDir ? "/" : "");
        const parentPath = segments.length > 1 ? segments.slice(0, -1).join('/') + "/" : "";

        return { fullPath, label: labelText, parentPath, isDir, element: item };
    }

    // --- UI ---
    const toggleBtn = document.createElement('button');
    toggleBtn.textContent = '🔍 Сканер V61';
    toggleBtn.style = `position: fixed; bottom: 20px; right: 20px; z-index: 100000; background: #238636; color: white; border: none; padding: 10px 15px; border-radius: 20px; cursor: pointer; font-weight: bold; box-shadow: 0 4px 12px rgba(0,0,0,0.4);`;
    document.body.appendChild(toggleBtn);

    const panel = document.createElement('div');
    panel.style = `position: fixed; top: 60px; right: 20px; z-index: 99999; background: #0d1117; color: #c9d1d9; border: 1px solid #30363d; padding: 15px; border-radius: 8px; width: 350px; font-family: monospace; display: none; box-shadow: 0 8px 24px rgba(0,0,0,0.6);`;
    document.body.appendChild(panel);

    panel.innerHTML = `
        <div style="font-weight:bold; color:#58a6ff; display:flex; justify-content:space-between; font-size:12px;">
            <span>GH SCANNER V61</span><span id="status-dot">●</span>
        </div>
        <div style="background:#161b22; padding:8px; border-radius:6px; font-size:11px; margin-bottom:10px; border:1px solid #30363d;">
            Лимит: <b id="stat-session">0</b> / <input type="number" id="limitInput" value="${state.maxFolders}" style="width:40px; background:none; border:none; color:white; border-bottom:1px solid #555">
            <br>Объектов: <b id="stat-files">0</b>
            <br><span style="color:#8b949e">Зона:</span> <span id="stat-resume" style="color:#ffa657; display:block; overflow:hidden; text-overflow:ellipsis; white-space:nowrap;">--</span>
            <label style="display:block; margin-top:5px; cursor:pointer; color:#7ee787;">
                <input type="checkbox" id="scrollCheck" ${state.autoScroll ? 'checked' : ''}> Авто-скролл
            </label>
        </div>
        <select id="speedSelect" style="width:100%; background:#161b22; color:#c9d1d9; border:1px solid #30363d; padding:5px; border-radius:4px; margin-bottom:10px; font-size:11px;">
            ${Object.entries(SPEED_PRESETS).map(([k, v]) => `<option value="${k}" ${state.speed === k ? 'selected' : ''}>${v.label}</option>`).join('')}
        </select>
        <div id="crawler-console" style="height:120px; background:#000; padding:8px; overflow:auto; margin-bottom:10px; border-radius:4px; font-size:10px; line-height:1.3;"></div>
        <div style="display:grid; grid-template-columns: 1fr 1fr; gap:5px;">
            <button id="startBtn" style="background:#238636; color:white; border:none; padding:10px; cursor:pointer; border-radius:6px; font-weight:bold;"></button>
            <button id="pauseBtn" style="background:#d29922; color:white; border:none; padding:10px; cursor:pointer; border-radius:6px; font-weight:bold; display:none;">ПАУЗА</button>
            <button id="importBtn" style="background:#21262d; border:1px solid #30363d; color:white; padding:5px; border-radius:6px; font-size:11px;">Импорт</button>
            <button id="emergencyBtn" style="background:#8b1111; color:white; border:none; padding:5px; border-radius:6px; font-size:11px; font-weight:bold;">СКАЧАТЬ</button>
        </div>
    `;

    const consoleEl = document.getElementById('crawler-console');
    const startBtn = document.getElementById('startBtn');
    const pauseBtn = document.getElementById('pauseBtn');
    const dot = document.getElementById('status-dot');

    function log(msg, color = '#c9d1d9') {
        const div = document.createElement('div');
        div.style.color = color; div.textContent = `> ${msg}`;
        consoleEl.appendChild(div); consoleEl.scrollTop = consoleEl.scrollHeight;
    }

    async function updateStats() {
        document.getElementById('stat-session').textContent = sessionNewFolders;
        document.getElementById('stat-files').textContent = pathSet.size;
        document.getElementById('stat-resume').textContent = state.activeFolder || "Root (/)";
        startBtn.textContent = state.isRunning ? 'СТОП' : 'ЗАПУСК';
        startBtn.style.background = state.isRunning ? '#da3633' : '#238636';
        pauseBtn.textContent = state.isPaused ? 'ДАЛЬШЕ' : 'ПАУЗА';
        pauseBtn.style.display = state.isRunning ? 'block' : 'none';
        dot.style.color = state.isPaused ? '#d29922' : (state.isRunning ? '#238636' : '#da3633');

        // Подсветка активной ветки
        document.querySelectorAll('.gh-crawler-hl').forEach(el => { el.style.backgroundColor = ''; el.classList.remove('gh-crawler-hl'); });
        if (state.isRunning && state.activeFolder) {
            const all = Array.from(document.querySelectorAll('li.PRIVATE_TreeView-item'));
            const activeNode = all.find(i => { const d = getElementData(i); return d && d.fullPath === state.activeFolder; });
            if (activeNode) {
                activeNode.querySelector('.PRIVATE_TreeView-item-container').style.backgroundColor = 'rgba(56, 139, 253, 0.2)';
                activeNode.classList.add('gh-crawler-hl');
                if (activeNode.nextElementSibling?.tagName === 'UL') activeNode.nextElementSibling.style.backgroundColor = 'rgba(56, 139, 253, 0.05)';
            }
        }
    }

    async function waitLoading() {
        const start = Date.now();
        while (Date.now() - start < 15000) {
            if (!document.querySelector('[data-loading="true"]') && !document.body.innerText.includes("Loading...")) return true;
            await new Promise(r => setTimeout(r, 600));
        }
        return false;
    }

    async function hardDrill() {
        if (!state.activeFolder) return true;
        log("Восстановление...", "#d29922");
        let reached = false;
        while (!reached) {
            if (state.isPaused) { await new Promise(r => setTimeout(r, 500)); continue; }
            const items = Array.from(document.querySelectorAll('li.PRIVATE_TreeView-item'));
            let act = false;
            for (let item of items) {
                const data = getElementData(item);
                if (data && data.isDir && state.activeFolder.startsWith(data.fullPath)) {
                    if (item.getAttribute('aria-expanded') === 'false') {
                        item.querySelector('.PRIVATE_TreeView-item-toggle')?.click();
                        await waitLoading();
                        act = true;
                    }
                    if (data.fullPath === state.activeFolder) reached = true;
                    if (act) break;
                }
            }
            if (!act && !reached) break;
            await new Promise(r => setTimeout(r, 500));
        }
        return reached;
    }

    async function runCrawler() {
        await hardDrill();
        while (state.isRunning) {
            if (state.isPaused) { await new Promise(r => setTimeout(r, 1000)); updateStats(); continue; }
            if (sessionNewFolders >= state.maxFolders) { log("Лимит!", "#f85149"); stopScanner(false); break; }

            // ОПТИМИЗАЦИЯ: Находим только элементы внутри текущей папки
            const allItems = Array.from(document.querySelectorAll('li.PRIVATE_TreeView-item'));
            const scopedItems = allItems.filter(i => {
                const d = getElementData(i);
                return d && d.parentPath === state.activeFolder;
            });

            let action = false;

            // 1. ЗАХВАТ ФАЙЛОВ в текущей зоне
            for (let item of scopedItems) {
                const data = getElementData(item);
                if (!data || data.isDir) continue;

                if (!pathSet.has(data.fullPath)) {
                    pathSet.add(data.fullPath);
                    state.allPaths.push(data.fullPath); // Для сохранения порядка
                    log(`ADD: ${data.label}`, "#7ee787");
                    if (state.autoScroll) item.scrollIntoView({ behavior: 'smooth', block: 'center' });
                }
                verifiedInThisSession.add(state.activeFolder);
            }

            // 2. ВХОД В ПАПКИ в текущей зоне
            for (let item of scopedItems) {
                const data = getElementData(item);
                if (!data || !data.isDir) continue;

                if (!doneSet.has(data.fullPath)) {
                    if (!pathSet.has(data.fullPath)) {
                        pathSet.add(data.fullPath);
                        state.allPaths.push(data.fullPath);
                        log(`DIR: ${data.label}/`, "#8b949e");
                    }
                    if (item.getAttribute('aria-expanded') === 'false') {
                        item.querySelector('.PRIVATE_TreeView-item-toggle')?.click();
                        sessionNewFolders++;
                        log(`OPEN: ${data.label}`, "#58a6ff");
                        await waitLoading();
                    }
                    state.activeFolder = data.fullPath;
                    action = true; break;
                }
            }

            // 3. ПОДЪЕМ
            if (!action) {
                if (!verifiedInThisSession.has(state.activeFolder)) {
                    log(`Проверка: ${state.activeFolder || 'Root'}`, "#ffa657");
                    const node = allItems.find(i => { const d = getElementData(i); return d && d.fullPath === state.activeFolder; });
                    if (node && node.nextElementSibling) node.nextElementSibling.scrollIntoView({ behavior: 'smooth', block: 'end' });
                    await new Promise(r => setTimeout(r, 2000));
                    verifiedInThisSession.add(state.activeFolder);
                    continue;
                }

                if (state.activeFolder === "") { log("Готово!", "#7ee787"); stopScanner(true); break; }
                else {
                    doneSet.add(state.activeFolder);
                    const segs = state.activeFolder.split('/').filter(x=>x); segs.pop();
                    state.activeFolder = segs.length > 0 ? segs.join('/') + "/" : "";
                    log(`UP TO: ${state.activeFolder || 'Root'}`, "#d29922");
                    action = true;
                }
            }

            const p = SPEED_PRESETS[state.speed];
            await saveState(); updateStats();
            await new Promise(r => setTimeout(r, Math.floor(Math.random() * (p.max - p.min + 1) + p.min)));
        }
    }

    function stopScanner(finished) {
        state.isRunning = false; state.isPaused = false; state.isFinished = finished;
        saveState().then(() => { updateStats(); downloadTxt(); });
    }

    function downloadTxt() {
        if (pathSet.size === 0) return;
        const info = getRepoInfo();
        const folders = state.allPaths.filter(p => p.endsWith('/')).length;
        let c = `Репозиторий: ${info.repo}\nДата: ${new Date().toLocaleString()}\nСтатус: ${state.isFinished ? "ПОЛНЫЙ" : "НЕ ПОЛНЫЙ"}\n`;
        c += `файлов: ${state.allPaths.length - folders}\nпапок: ${folders}\n-------------------------------------------\n`;
        c += state.allPaths.join('\n');
        const blob = new Blob([c], { type: 'text/plain' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `${info.dev} - ${info.repo}.txt`;
        a.click();
    }

    window.onbeforeunload = () => { if (state.isRunning) downloadTxt(); };
    toggleBtn.onclick = () => { panel.style.display = panel.style.display === 'none' ? 'block' : 'none'; };
    startBtn.onclick = () => {
        if (state.isRunning) stopScanner(false);
        else { state.isRunning = true; state.isFinished = false; sessionNewFolders = 0; verifiedInThisSession.clear(); runCrawler(); }
    };
    pauseBtn.onclick = () => { state.isPaused = !state.isPaused; updateStats(); };
    document.getElementById('emergencyBtn').onclick = downloadTxt;
    document.getElementById('importBtn').onclick = () => {
        const input = document.createElement('input');
        input.type = 'file'; input.accept = '.txt';
        input.onchange = (e) => {
            const f = e.target.files[0]; if (!f) return;
            const r = new FileReader();
            r.onload = (ev) => {
                const lines = ev.target.result.split(/\r?\n/).filter(l => l && !l.includes(':') && !l.includes('--'));
                state.allPaths = lines; pathSet = new Set(lines);
                doneSet.clear(); // Скептический импорт
                const last = lines[lines.length - 1];
                if (last && last.endsWith('/')) state.activeFolder = last;
                else if (last) {
                    const segs = last.split('/');
                    state.activeFolder = segs.length > 1 ? segs.slice(0, -1).join('/') + "/" : "";
                }
                saveState().then(() => { updateStats(); log(`Импорт: ${lines.length} строк.`, "#d29922"); });
            };
            r.readAsText(f);
        };
        input.click();
    };

    loadState().then(() => updateStats());
})();