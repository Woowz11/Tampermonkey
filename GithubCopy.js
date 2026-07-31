// ==UserScript==
// @name         GithubCopy
// @namespace    http://tampermonkey.net/
// @version      0.8
// @description  Открывает все папки со случайной задержкой и скачивает список файлов
// @author       Woowz11 & DeepSeek
// @match        https://github.com/*/*/tree/*
// @grant        GM_download
// @grant        GM_setClipboard
// ==/UserScript==

(function() {
    'use strict';

    let isProcessing = false;
    let currentMode = 'medium';

    const modes = {
        slow: {
            label: '🐢 Медленный',
            openDelay: { min: 1500, max: 4000 },
            pauseDelay: { min: 800, max: 2000 }
        },
        medium: {
            label: '⚡ Средний',
            openDelay: { min: 300, max: 1500 },
            pauseDelay: { min: 200, max: 600 }
        },
        fast: {
            label: '🚀 Быстрый',
            openDelay: { min: 20, max: 80 },
            pauseDelay: { min: 10, max: 30 }
        }
    };

    function getRepoName() {
        const path = window.location.pathname;
        const parts = path.split('/');
        if (parts.length >= 3) {
            return parts[2];
        }
        return 'repository';
    }

    function getRandomDelay(mode) {
        const config = modes[mode] || modes.medium;
        return Math.floor(Math.random() * (config.openDelay.max - config.openDelay.min + 1)) + config.openDelay.min;
    }

    function getRandomPause(mode) {
        const config = modes[mode] || modes.medium;
        return Math.floor(Math.random() * (config.pauseDelay.max - config.pauseDelay.min + 1)) + config.pauseDelay.min;
    }

    function createProgressUI() {
        const oldUI = document.getElementById('githubcopy-progress');
        if (oldUI) oldUI.remove();

        const container = document.createElement('div');
        container.id = 'githubcopy-progress';
        container.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            background: #24292e;
            color: #ffffff;
            padding: 16px 20px;
            border-radius: 8px;
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Helvetica, Arial, sans-serif;
            font-size: 13px;
            z-index: 9999;
            box-shadow: 0 8px 32px rgba(0,0,0,0.4);
            min-width: 300px;
            max-width: 420px;
            animation: slideIn 0.3s ease-out;
        `;

        if (!document.getElementById('githubcopy-styles')) {
            const style = document.createElement('style');
            style.id = 'githubcopy-styles';
            style.textContent = `
                @keyframes slideIn {
                    from { transform: translateY(20px); opacity: 0; }
                    to { transform: translateY(0); opacity: 1; }
                }
                .progress-bar {
                    width: 100%;
                    height: 4px;
                    background: #3d444d;
                    border-radius: 2px;
                    margin-top: 8px;
                    overflow: hidden;
                }
                .progress-bar-fill {
                    height: 100%;
                    background: #2ea043;
                    border-radius: 2px;
                    transition: width 0.3s ease;
                    width: 0%;
                }
                .status-icon { display: inline-block; margin-right: 8px; }
                .status-text { display: inline-block; }
                .stats {
                    display: flex;
                    justify-content: space-between;
                    margin-top: 6px;
                    font-size: 12px;
                    color: #8b949e;
                }
                .file-count { color: #58a6ff; }
                .folder-count { color: #f0883e; }
                .mode-indicator {
                    font-size: 11px;
                    color: #8b949e;
                    margin-top: 4px;
                    padding-top: 4px;
                    border-top: 1px solid #3d444d;
                }
                .scan-status {
                    font-size: 11px;
                    color: #8b949e;
                    margin-top: 2px;
                }
            `;
            document.head.appendChild(style);
        }

        const modeLabel = modes[currentMode].label;
        container.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px;">
                <div>
                    <span class="status-icon">📂</span>
                    <span class="status-text" id="githubcopy-status">Подготовка...</span>
                </div>
                <span id="githubcopy-percent" style="font-weight: 600; color: #58a6ff;">0%</span>
            </div>
            <div class="progress-bar">
                <div class="progress-bar-fill" id="githubcopy-progress-fill"></div>
            </div>
            <div class="stats">
                <span class="folder-count">📁 Папок: <span id="githubcopy-folders">0</span></span>
                <span class="file-count">📄 Файлов: <span id="githubcopy-files">0</span></span>
                <span id="githubcopy-time" style="color: #8b949e;">⏱ 0с</span>
            </div>
            <div class="mode-indicator">
                Режим: ${modeLabel}
            </div>
            <div class="scan-status" id="githubcopy-scan-status"></div>
        `;

        document.body.appendChild(container);
        return container;
    }

    function updateProgress(status, percent, folders, files, time, scanStatus = '') {
        const statusEl = document.getElementById('githubcopy-status');
        const percentEl = document.getElementById('githubcopy-percent');
        const fillEl = document.getElementById('githubcopy-progress-fill');
        const foldersEl = document.getElementById('githubcopy-folders');
        const filesEl = document.getElementById('githubcopy-files');
        const timeEl = document.getElementById('githubcopy-time');
        const scanEl = document.getElementById('githubcopy-scan-status');

        if (statusEl) statusEl.textContent = status;
        if (percentEl) percentEl.textContent = Math.round(percent) + '%';
        if (fillEl) fillEl.style.width = Math.round(percent) + '%';
        if (foldersEl) foldersEl.textContent = folders;
        if (filesEl) filesEl.textContent = files;
        if (timeEl) timeEl.textContent = '⏱ ' + Math.round(time) + 'с';
        if (scanEl) scanEl.textContent = scanStatus;
    }

    function closeProgressUI() {
        const ui = document.getElementById('githubcopy-progress');
        if (ui) {
            ui.style.opacity = '0';
            ui.style.transition = 'opacity 0.5s';
            setTimeout(() => ui.remove(), 500);
        }
    }

    function findClosedFolders() {
        const closedToggles = document.querySelectorAll('.PRIVATE_TreeView-item-toggle .octicon-chevron-right');
        const result = [];
        
        closedToggles.forEach(icon => {
            const toggleButton = icon.closest('.PRIVATE_TreeView-item-toggle');
            if (toggleButton) {
                const listItem = toggleButton.closest('li[role="treeitem"]');
                if (listItem) {
                    const folderIcon = listItem.querySelector('.octicon-file-directory-fill, .octicon-file-directory-open-fill');
                    if (folderIcon) {
                        const nameElement = listItem.querySelector('.PRIVATE_TreeView-item-content-text span');
                        const folderName = nameElement ? nameElement.textContent.trim() : 'unknown';
                        
                        result.push({
                            toggle: toggleButton,
                            item: listItem,
                            id: listItem.id || 'unknown',
                            name: folderName
                        });
                    }
                }
            }
        });
        
        return result;
    }

    function collectAllItems() {
        const items = [];
        const allItems = document.querySelectorAll('li[role="treeitem"]');
        
        allItems.forEach(item => {
            const folderIcon = item.querySelector('.octicon-file-directory-fill, .octicon-file-directory-open-fill');
            const fileIcon = item.querySelector('.octicon-file');
            
            if (folderIcon) {
                const itemId = item.id;
                if (itemId && itemId.endsWith('-item')) {
                    let path = itemId.slice(0, -5);
                    path = path.replace(/\/\//g, '/');
                    items.push(path + '/');
                } else {
                    const nameElement = item.querySelector('.PRIVATE_TreeView-item-content-text span');
                    if (nameElement) {
                        items.push(nameElement.textContent.trim() + '/');
                    }
                }
            } else if (fileIcon) {
                const itemId = item.id;
                if (itemId && itemId.endsWith('-item')) {
                    let path = itemId.slice(0, -5);
                    path = path.replace(/\/\//g, '/');
                    items.push(path);
                } else {
                    const nameElement = item.querySelector('.PRIVATE_TreeView-item-content-text span');
                    if (nameElement) {
                        items.push(nameElement.textContent.trim());
                    }
                }
            }
        });
        
        const folders = items.filter(item => item.endsWith('/'));
        const files = items.filter(item => !item.endsWith('/'));
        
        return { items, folders, files };
    }

    function openFolderWithDelay(folderData, retryCount = 0) {
        return new Promise((resolve) => {
            if (!folderData || !folderData.toggle) {
                resolve();
                return;
            }

            const delay = getRandomDelay(currentMode);
            
            folderData.toggle.click();
            
            setTimeout(() => {
                const chevronIcon = folderData.toggle.querySelector('.octicon-chevron-right');
                if (chevronIcon && retryCount < 5) {
                    console.log(`🔄 Повторная попытка ${retryCount + 1}: ${folderData.name}`);
                    setTimeout(() => {
                        openFolderWithDelay(folderData, retryCount + 1).then(resolve);
                    }, getRandomDelay(currentMode));
                } else {
                    resolve();
                }
            }, delay);
        });
    }

    async function expandAllFoldersSequentially() {
        if (isProcessing) {
            return;
        }

        isProcessing = true;
        const startTime = Date.now();
        
        createProgressUI();
        updateProgress('Начинаем обход...', 0, 0, 0, 0);

        let totalOpened = 0;
        let passes = 0;
        const maxPasses = 10;
        let totalFoldersFound = 0;

        // Многопроходный алгоритм
        while (passes < maxPasses) {
            passes++;
            
            const closedFolders = findClosedFolders();
            
            if (closedFolders.length === 0) {
                updateProgress(`✅ Все папки открыты! (${totalOpened} шт)`, 95, totalOpened, 0, (Date.now() - startTime) / 1000);
                break;
            }

            totalFoldersFound += closedFolders.length;
            
            // Открываем все найденные закрытые папки
            for (let i = 0; i < closedFolders.length; i++) {
                const folder = closedFolders[i];
                await openFolderWithDelay(folder);
                totalOpened++;
                
                const elapsed = (Date.now() - startTime) / 1000;
                const progress = Math.min(((totalOpened) / (totalOpened + 10)) * 100, 95);
                updateProgress(
                    `Открытие папок (проход ${passes})`, 
                    progress, 
                    totalOpened, 
                    0, 
                    elapsed,
                    `Найдено: ${closedFolders.length - i - 1} осталось`
                );
                
                const pauseDelay = getRandomPause(currentMode);
                await new Promise(resolve => setTimeout(resolve, pauseDelay));
            }

            // После открытия всех найденных, проверяем, не появились ли новые
            const checkDelay = getRandomDelay(currentMode);
            await new Promise(resolve => setTimeout(resolve, checkDelay));
        }

        // Финальная проверка - если остались закрытые папки, открываем их с минимальной задержкой
        let finalCheck = 0;
        while (finalCheck < 20) {
            const remaining = findClosedFolders();
            if (remaining.length === 0) break;
            
            console.log(`🔍 Финальная проверка ${finalCheck + 1}: найдено ${remaining.length} папок`);
            
            for (const folder of remaining) {
                folder.toggle.click();
                await new Promise(resolve => setTimeout(resolve, 50));
                totalOpened++;
            }
            
            finalCheck++;
            await new Promise(resolve => setTimeout(resolve, 200));
        }

        const elapsed = (Date.now() - startTime) / 1000;
        updateProgress('Сбор данных...', 97, totalOpened, 0, elapsed);

        await new Promise(resolve => setTimeout(resolve, 1500));
        await collectAndDownloadData(totalOpened, startTime);
    }

    async function collectAndDownloadData(openedFolders, startTime) {
        updateProgress('Сбор статистики...', 98, 0, 0, (Date.now() - startTime) / 1000);
        
        const { items, folders, files } = collectAllItems();
        
        updateProgress('Формирование файла...', 99, folders.length, files.length, (Date.now() - startTime) / 1000);
        
        let content = `папок: ${folders.length}\n`;
        content += `файлов: ${files.length}\n`;
        content += items.join('\n');
        
        const repoName = getRepoName();
        const fileName = `${repoName}_files.txt`;
        
        try {
            const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
            const link = document.createElement('a');
            link.href = URL.createObjectURL(blob);
            link.download = fileName;
            
            document.body.appendChild(link);
            link.click();
            document.body.removeChild(link);
            
            setTimeout(() => {
                URL.revokeObjectURL(link.href);
            }, 1000);
            
            const elapsed = (Date.now() - startTime) / 1000;
            updateProgress(`✅ Готово! ${files.length} файлов, ${folders.length} папок`, 100, folders.length, files.length, elapsed);
            
            console.log(`✅ Файл "${fileName}" скачан!`);
            console.log(`📊 Папок: ${folders.length}, Файлов: ${files.length}`);
            console.log(`📂 Открыто папок: ${openedFolders}`);
            console.log(`⏱ Время: ${Math.round(elapsed)}с`);
            console.log(`⚡ Режим: ${modes[currentMode].label}`);
            
            setTimeout(() => {
                closeProgressUI();
            }, 6000);
            
        } catch (error) {
            console.error('❌ Ошибка при скачивании:', error);
            updateProgress('❌ Ошибка!', 0, 0, 0, 0);
            setTimeout(closeProgressUI, 3000);
        }
        
        isProcessing = false;
    }

    function createModeSelector() {
        const container = document.createElement('div');
        container.id = 'githubcopy-mode-selector';
        container.style.cssText = `
            display: inline-flex;
            align-items: center;
            gap: 4px;
            margin-left: 8px;
        `;

        const label = document.createElement('span');
        label.textContent = 'Режим:';
        label.style.cssText = `
            font-size: 11px;
            color: #8b949e;
            margin-right: 2px;
        `;

        const select = document.createElement('select');
        select.id = 'githubcopy-mode-select';
        select.style.cssText = `
            padding: 2px 6px;
            font-size: 11px;
            border-radius: 4px;
            border: 1px solid #d0d7de;
            background: #f6f8fa;
            color: #24292e;
            cursor: pointer;
            height: 26px;
        `;

        const options = [
            { value: 'slow', label: '🐢 Медленный' },
            { value: 'medium', label: '⚡ Средний' },
            { value: 'fast', label: '🚀 Быстрый' }
        ];

        options.forEach(opt => {
            const option = document.createElement('option');
            option.value = opt.value;
            option.textContent = opt.label;
            if (opt.value === currentMode) {
                option.selected = true;
            }
            select.appendChild(option);
        });

        select.addEventListener('change', (e) => {
            currentMode = e.target.value;
            console.log(`🔄 Режим изменен на: ${modes[currentMode].label}`);
        });

        container.appendChild(label);
        container.appendChild(select);
        return container;
    }

    function addControlButton() {
        if (document.getElementById('githubcopy-expand-btn')) {
            return;
        }

        const targetContainer = document.querySelector('.react-code-view-header-element--wide .d-flex.gap-2') ||
                              document.querySelector('.react-code-view-header-element--narrow .d-flex.gap-2') ||
                              document.querySelector('.CodeViewHeader-module__Box_7___0R6c .d-flex.gap-2');

        if (!targetContainer) {
            return;
        }

        const wrapper = document.createElement('div');
        wrapper.id = 'githubcopy-wrapper';
        wrapper.style.cssText = `
            display: inline-flex;
            align-items: center;
            gap: 4px;
        `;

        const button = document.createElement('button');
        button.id = 'githubcopy-expand-btn';
        button.className = 'prc-Button-ButtonBase-9n-Xk';
        button.style.cssText = `
            padding: 5px 16px;
            border-radius: 6px;
            border: 1px solid #d0d7de;
            background-color: #f6f8fa;
            color: #24292e;
            cursor: pointer;
            font-size: 12px;
            font-weight: 500;
            white-space: nowrap;
            transition: all 0.2s;
            height: 32px;
        `;

        button.innerHTML = '📂 Собрать файлы';
        
        button.addEventListener('mouseenter', () => {
            button.style.backgroundColor = '#eaeef2';
        });
        button.addEventListener('mouseleave', () => {
            button.style.backgroundColor = '#f6f8fa';
        });

        button.addEventListener('click', () => {
            if (!isProcessing) {
                button.textContent = '⏳ Работаю...';
                button.style.opacity = '0.6';
                button.style.cursor = 'not-allowed';
                
                const select = document.getElementById('githubcopy-mode-select');
                if (select) select.disabled = true;
                
                expandAllFoldersSequentially().finally(() => {
                    button.textContent = '📂 Собрать файлы';
                    button.style.opacity = '1';
                    button.style.cursor = 'pointer';
                    const select = document.getElementById('githubcopy-mode-select');
                    if (select) select.disabled = false;
                });
            }
        });

        const modeSelector = createModeSelector();
        wrapper.appendChild(button);
        wrapper.appendChild(modeSelector);
        targetContainer.appendChild(wrapper);
        console.log('✅ Кнопка GithubCopy добавлена');
    }

    function initialize() {
        if (document.querySelector('[role="tree"]')) {
            addControlButton();
        }
    }

    const observer = new MutationObserver(() => {
        initialize();
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    setTimeout(initialize, 1000);
    window.addEventListener('load', () => {
        setTimeout(initialize, 500);
    });

    console.log('🔄 GithubCopy v0.8 загружен');
    console.log('📋 Доступные режимы:');
    console.log('  🐢 Медленный - для имитации человека');
    console.log('  ⚡ Средний - баланс скорости и естественности');
    console.log('  🚀 Быстрый - максимальная скорость (с многопроходной проверкой)');

})();