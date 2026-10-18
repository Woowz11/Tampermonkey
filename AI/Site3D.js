// ==UserScript==
// @name         3D Website Transformer Pro
// @namespace    http://tampermonkey.net/
// @version      9.0
// @description  3D-трансформация сайта: исправлены фон, текстуры, управление и взаимодействие
// @match        *://*/*
// @run-at       document-idle
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    if (window.__tdx3d_injected) return;
    window.__tdx3d_injected = true;

    try { run(); } catch (e) { console.error('[3D] fatal error', e); }

    function run() {
        const state = {
            enabled: false,
            rotateX: -6,
            rotateY: 12,
            panX: 0,
            panY: 0,
            zoom: -150,
            depthFactor: 1,
            autoRotate: false,
            perspective: 1200,
            boxImages: true
        };

        const ROTATE_STEP = 10, ZOOM_STEP = 60, PAN_STEP = 40;
        // скорости для непрерывного "полёта" камеры клавишами (за кадр)
        const FLY_ROT = 1.2, FLY_PAN = 10, FLY_ZOOM = 10;

        let cubes = [], layers = [];
        let origHtmlStyle = null;
        const keysPressed = new Set();

        // ================= ПАНЕЛЬ =================
        const panel = document.createElement('div');
        panel.id = 'tdx-panel';
        panel.innerHTML = `
            <div id="tdx-header">
                <span class="tdx-title">🎲 3D MODE</span>
                <button id="tdx-collapse" class="tdx-icon-btn" title="Свернуть/развернуть">▁</button>
            </div>
            <div id="tdx-body">
                <button id="tdx-toggle" class="tdx-btn tdx-main">ВКЛ / ВЫКЛ</button>

                <div class="tdx-label">Вращение</div>
                <div class="tdx-row">
                    <button id="tdx-rotY-l" class="tdx-btn">⟲ Y</button>
                    <button id="tdx-rotY-r" class="tdx-btn">⟳ Y</button>
                </div>
                <div class="tdx-row">
                    <button id="tdx-rotX-u" class="tdx-btn">⟲ X</button>
                    <button id="tdx-rotX-d" class="tdx-btn">⟳ X</button>
                </div>

                <div class="tdx-label">Зум</div>
                <div class="tdx-row">
                    <button id="tdx-zoom-in" class="tdx-btn">Zoom +</button>
                    <button id="tdx-zoom-out" class="tdx-btn">Zoom −</button>
                </div>

                <div class="tdx-label">Позиция</div>
                <div class="tdx-row3">
                    <span></span><button id="tdx-pan-up" class="tdx-btn">▲</button><span></span>
                    <button id="tdx-pan-left" class="tdx-btn">◀</button>
                    <button id="tdx-pan-center" class="tdx-btn">●</button>
                    <button id="tdx-pan-right" class="tdx-btn">▶</button>
                    <span></span><button id="tdx-pan-down" class="tdx-btn">▼</button><span></span>
                </div>

                <div class="tdx-label">3D-шность: <span id="tdx-depth-val">1.0</span></div>
                <input type="range" id="tdx-depth" min="0.2" max="3" step="0.1" value="1">

                <button id="tdx-boximages" class="tdx-btn" style="margin-top:6px;">Кубы картинок: вкл</button>
                <button id="tdx-autorotate" class="tdx-btn">Авто-вращение: выкл</button>
                <button id="tdx-reset" class="tdx-btn">Сброс камеры</button>

                <div class="tdx-hint">
                    WASD / стрелки — полёт камеры<br>
                    ЛКМ+перетаскивание по фону = вращение<br>
                    Alt + колесо = зум<br>
                    Клики по ссылкам/кнопкам/инпутам работают как обычно
                </div>
            </div>
        `;

        const panelCSS = document.createElement('style');
        panelCSS.textContent = `
            #tdx-panel {
                all: initial;
                position: fixed !important;
                top: 10px !important; right: 10px !important;
                z-index: 2147483647 !important;
                background: rgba(15,15,25,0.95);
                color: #0ff;
                border-radius: 10px;
                font-family: monospace, monospace;
                font-size: 12px;
                box-shadow: 0 0 20px rgba(0,255,255,0.4);
                border: 1px solid #0ff;
                width: 210px;
                max-width: 90vw;
                display: block !important;
                transform: none !important;
                overflow-x: hidden;
                overflow-y: auto;
                max-height: 95vh;
                box-sizing: border-box;
            }
            #tdx-panel, #tdx-panel * {
                box-sizing: border-box;
                font-family: monospace, monospace;
                line-height: 1.3;
                min-width: 0;
            }
            #tdx-header {
                display: flex; align-items: center; justify-content: space-between;
                padding: 8px 10px; border-bottom: 1px solid rgba(0,255,255,0.3);
            }
            #tdx-header .tdx-title { font-weight: bold; color: #0ff; font-size: 12px; }
            .tdx-icon-btn {
                cursor: pointer; background: #222; color: #0ff;
                border: 1px solid #0ff; border-radius: 4px;
                width: 22px; height: 20px; font-size: 11px; line-height: 1;
            }
            .tdx-icon-btn:hover { background: #0ff; color: #000; }
            #tdx-body { padding: 10px; }
            #tdx-panel.collapsed #tdx-body { display: none; }
            #tdx-panel .tdx-btn {
                cursor: pointer; background: #222; color: #0ff;
                border: 1px solid #0ff; border-radius: 4px;
                padding: 5px 3px; font-size: 11px;
                margin: 2px 0; width: 100%;
                display: block; text-align: center;
                white-space: normal; word-break: break-word;
            }
            #tdx-panel .tdx-row { display: flex; gap: 4px; }
            #tdx-panel .tdx-row .tdx-btn { flex: 1 1 0; margin: 2px 0; }
            #tdx-panel .tdx-btn:hover { background: #0ff; color: #000; }
            #tdx-panel .tdx-main { background: #0ff; color: #000; font-weight: bold; margin-bottom: 6px; }
            #tdx-panel .tdx-row3 { display: grid; grid-template-columns: repeat(3,1fr); gap: 2px; margin-bottom: 6px; }
            #tdx-panel .tdx-row3 .tdx-btn { margin: 0; }
            #tdx-panel .tdx-label { margin-top: 6px; margin-bottom: 2px; opacity: 0.85; font-size: 11px; color:#0ff; }
            #tdx-panel .tdx-hint { margin-top: 8px; font-size: 9px; opacity: 0.6; line-height: 1.5; color:#0ff; }
            #tdx-panel input[type=range] { width: 100%; }

            /* --- Кубы из картинок: статичные повороты граней вынесены в CSS (надёжнее инлайна) --- */
            .tdx-cube-wrapper { transform-style: preserve-3d; }
            .tdx-face {
                position: absolute;
                backface-visibility: hidden;
                pointer-events: none;
                background-size: cover;
                background-position: center;
                filter: brightness(0.55) saturate(1.15);
            }
            .tdx-back   { transform: rotateY(180deg); filter: brightness(0.35) saturate(1.1); }
            .tdx-left   { transform-origin: left center;   transform: rotateY(90deg); }
            .tdx-right  { transform-origin: right center;  transform: rotateY(-90deg); }
            .tdx-top    { transform-origin: top center;    transform: rotateX(-90deg); filter: brightness(0.7) saturate(1.1); }
            .tdx-bottom { transform-origin: bottom center; transform: rotateX(90deg); filter: brightness(0.3) saturate(1.1); }
        `;
        document.head.appendChild(panelCSS);
        document.documentElement.appendChild(panel); // сосед body, не ребёнок

        document.getElementById('tdx-collapse').addEventListener('click', () => {
            panel.classList.toggle('collapsed');
            document.getElementById('tdx-collapse').textContent =
                panel.classList.contains('collapsed') ? '▢' : '▁';
        });

        // ================= СЦЕНА (transform прямо на body, без wrapper'ов) =================
        const sceneCSS = document.createElement('style');
        document.head.appendChild(sceneCSS);

        function renderSceneCSS() {
            if (!state.enabled) { sceneCSS.textContent = ''; return; }
            sceneCSS.textContent = `
                body.tdx-mode-3d {
                    transform-style: preserve-3d !important;
                    transition: transform 0.05s ease-out;
                    transform:
                        perspective(${state.perspective}px)
                        translate3d(${state.panX}px, ${state.panY}px, 0)
                        rotateX(${state.rotateX}deg)
                        rotateY(${state.rotateY}deg)
                        translateZ(${state.zoom}px) !important;
                }
                body.tdx-mode-3d * { transform-style: preserve-3d; }
            `;
        }

        // ---------- ФОН: ищем реальный непрозрачный цвет, если не нашли — НЕ трогаем html ----------
        function getBg(el) {
            if (!el) return null;
            const cs = getComputedStyle(el);
            const color = cs.backgroundColor;
            const img = cs.backgroundImage;
            const hasColor = color && color !== 'rgba(0, 0, 0, 0)' && color !== 'transparent';
            const hasImage = img && img !== 'none';
            if (hasColor || hasImage) return { color: hasColor ? color : null, image: hasImage ? img : null };
            return null;
        }

        function syncBackground() {
            origHtmlStyle = null;
            let bg = getBg(document.body);
            if (!bg && document.body.firstElementChild) bg = getBg(document.body.firstElementChild);
            if (!bg) bg = getBg(document.documentElement);
            if (!bg) return; // ничего не нашли — html остаётся как был, это и есть правильный цвет
            origHtmlStyle = document.documentElement.getAttribute('style') || '';
            if (bg.color) document.documentElement.style.backgroundColor = bg.color;
            if (bg.image) document.documentElement.style.backgroundImage = bg.image;
        }

        function restoreBackground() {
            if (origHtmlStyle !== null) {
                if (origHtmlStyle) document.documentElement.setAttribute('style', origHtmlStyle);
                else document.documentElement.removeAttribute('style');
            }
            origHtmlStyle = null;
        }

        // ================= СЛОИ =================
        const LAYER_DEFS = [
            { sel: 'header, nav', baseZ: 140 },
            { sel: 'h1, h2, h3', baseZ: 90 },
            { sel: 'button, a, input, select, textarea', baseZ: 55 },
            { sel: 'aside', baseZ: 35 },
            { sel: 'footer', baseZ: -40 },
            { sel: 'p, li, td', baseZ: 10 }
        ];

        function applyLayers() {
            LAYER_DEFS.forEach(({ sel, baseZ }) => {
                let nodes;
                try { nodes = document.body.querySelectorAll(sel); } catch (e) { return; }
                nodes.forEach(el => {
                    if (el.closest('#tdx-panel')) return;
                    if (el.closest('.tdx-cube-wrapper')) return;
                    if (el.dataset.tdxDepthSet) return;
                    el.dataset.tdxDepthSet = '1';
                    el.dataset.tdxBaseZ = baseZ;
                    el.style.willChange = 'transform';
                    el.style.transition = 'transform 0.25s ease';
                    el.addEventListener('mouseenter', () => {
                        if (state.enabled) el.style.transform = `translateZ(${(baseZ + 30) * state.depthFactor}px) scale(1.04)`;
                    });
                    el.addEventListener('mouseleave', () => {
                        if (state.enabled) el.style.transform = `translateZ(${baseZ * state.depthFactor}px)`;
                    });
                    layers.push(el);
                });
            });
            updateLayerDepths();
        }

        function updateLayerDepths() {
            layers.forEach(el => {
                const z = parseFloat(el.dataset.tdxBaseZ) * state.depthFactor;
                el.style.transform = `translateZ(${z}px)`;
            });
        }

        function clearLayers() {
            layers.forEach(el => {
                el.style.transform = '';
                el.style.willChange = '';
                delete el.dataset.tdxDepthSet;
                delete el.dataset.tdxBaseZ;
            });
            layers = [];
        }

        // ================= КУБЫ ИЗ КАРТИНОК (текстура через background-image, без canvas/CORS) =================
        function boxifyImage(img) {
            try {
                if (!state.boxImages) return;
                if (img.dataset.tdxBoxed) return;
                if (img.closest('#tdx-panel')) return;
                if (!document.body.contains(img)) return;
                const rect = img.getBoundingClientRect();
                if (rect.width < 24 || rect.height < 24) return;
                if (!img.parentNode) return;

                img.dataset.tdxBoxed = '1';
                const w = rect.width, h = rect.height;
                const cs = getComputedStyle(img);
                const src = img.currentSrc || img.src || '';

                const wrapper = document.createElement('span');
                wrapper.className = 'tdx-cube-wrapper';
                wrapper.style.position = 'relative';
                wrapper.style.display = (cs.display === 'inline') ? 'inline-block' : cs.display;
                wrapper.style.width = w + 'px';
                wrapper.style.height = h + 'px';
                wrapper.style.margin = cs.margin;
                wrapper.dataset.w = w;
                wrapper.dataset.h = h;
                wrapper.dataset.baseZ = 100;
                wrapper.dataset.baseThickness = Math.max(15, Math.min(60, w * 0.05));

                img.parentNode.insertBefore(wrapper, img);
                wrapper.appendChild(img);

                img.style.position = 'absolute';
                img.style.top = '0'; img.style.left = '0';
                img.style.width = '100%'; img.style.height = '100%';
                img.style.margin = '0';
                img.style.backfaceVisibility = 'hidden';
                img.classList.add('tdx3d-front-face');

                ['back', 'left', 'right', 'top', 'bottom'].forEach(name => {
                    const face = document.createElement('div');
                    face.className = 'tdx-face tdx-' + name;
                    if (src) face.style.backgroundImage = `url("${src}")`;
                    else face.style.background = '#333';
                    wrapper.appendChild(face);
                });

                cubes.push(wrapper);
                updateCubeGeometry(wrapper);
            } catch (e) { console.warn('[3D] boxify fail', e); }
        }

        function updateCubeGeometry(wrapper) {
            const w = parseFloat(wrapper.dataset.w);
            const h = parseFloat(wrapper.dataset.h);
            const baseZ = parseFloat(wrapper.dataset.baseZ);
            const d = parseFloat(wrapper.dataset.baseThickness) * state.depthFactor;

            wrapper.style.transform = `translateZ(${baseZ * state.depthFactor}px)`;

            const img = wrapper.querySelector('.tdx3d-front-face');
            if (img) img.style.transform = `translateZ(${d}px)`;

            const back = wrapper.querySelector('.tdx-back');
            if (back) { back.style.top='0'; back.style.left='0'; back.style.width=w+'px'; back.style.height=h+'px'; }

            const left = wrapper.querySelector('.tdx-left');
            if (left) { left.style.top='0'; left.style.left='0'; left.style.width=d+'px'; left.style.height=h+'px'; }

            const right = wrapper.querySelector('.tdx-right');
            if (right) { right.style.top='0'; right.style.right='0'; right.style.width=d+'px'; right.style.height=h+'px'; }

            const top = wrapper.querySelector('.tdx-top');
            if (top) { top.style.top='0'; top.style.left='0'; top.style.width=w+'px'; top.style.height=d+'px'; }

            const bottom = wrapper.querySelector('.tdx-bottom');
            if (bottom) { bottom.style.bottom='0'; bottom.style.left='0'; bottom.style.width=w+'px'; bottom.style.height=d+'px'; }
        }

        function updateAllCubeGeometry() { cubes.forEach(updateCubeGeometry); }
        function boxifyAllImages() {
            if (!state.boxImages) return;
            document.body.querySelectorAll('img, video, canvas').forEach(boxifyImage);
        }

        function unboxAll() {
            cubes.forEach(wrapper => {
                try {
                    const img = wrapper.querySelector('.tdx3d-front-face');
                    if (img) {
                        img.style.position=''; img.style.top=''; img.style.left='';
                        img.style.width=''; img.style.height=''; img.style.margin='';
                        img.style.transform=''; img.style.backfaceVisibility='';
                        img.classList.remove('tdx3d-front-face');
                        delete img.dataset.tdxBoxed;
                        if (wrapper.parentNode) wrapper.parentNode.insertBefore(img, wrapper);
                    }
                    if (wrapper.parentNode) wrapper.remove();
                } catch (e) {}
            });
            cubes = [];
        }

        // ================= ВКЛ/ВЫКЛ =================
        function enable3D() {
            state.enabled = true;
            syncBackground();
            document.body.classList.add('tdx-mode-3d');
            renderSceneCSS();
            applyLayers();
            boxifyAllImages();
            setTimeout(boxifyAllImages, 600);
            setTimeout(boxifyAllImages, 1800);
            const btn = document.getElementById('tdx-toggle');
            btn.style.background = '#f0f'; btn.style.color = '#fff';
        }

        function disable3D() {
            state.enabled = false;
            document.body.classList.remove('tdx-mode-3d');
            renderSceneCSS();
            clearLayers();
            unboxAll();
            restoreBackground();
            const btn = document.getElementById('tdx-toggle');
            btn.style.background = '#0ff'; btn.style.color = '#000';
        }

        function toggle3D() { state.enabled ? disable3D() : enable3D(); }
        function render() { renderSceneCSS(); }

        // ================= КНОПКИ ПАНЕЛИ =================
        document.getElementById('tdx-toggle').addEventListener('click', toggle3D);
        document.getElementById('tdx-rotY-l').addEventListener('click', () => { state.rotateY -= ROTATE_STEP; render(); });
        document.getElementById('tdx-rotY-r').addEventListener('click', () => { state.rotateY += ROTATE_STEP; render(); });
        document.getElementById('tdx-rotX-u').addEventListener('click', () => { state.rotateX = Math.max(-90, state.rotateX - ROTATE_STEP); render(); });
        document.getElementById('tdx-rotX-d').addEventListener('click', () => { state.rotateX = Math.min(90, state.rotateX + ROTATE_STEP); render(); });
        