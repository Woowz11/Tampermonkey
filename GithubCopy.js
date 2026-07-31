// ==UserScript==
// @name         GithubCopy
// @namespace    http://tampermonkey.net/
// @version      0.13
// @description  Открывает все папки, собирает файлы в реальном времени, с возможностью отмены
// @author       Woowz11 & DeepSeek
// @match        https://github.com/*/*/tree/*
// @grant        GM_download
// @grant        GM_setClipboard
// ==/UserScript==

(function() {
    'use strict';

    let isProcessing = false;
    let isCancelled = false;
    let currentMode = 'medium';
    let openedFoldersCount = 0;
    let startTime = 0;
    let collectedItems = []; // Собранные элементы (папки и файлы)
    let collectedFolders = 0;
    let collectedFiles = 0;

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

    function scrollToElement(element) {
        if (!element) return;
        
        const treeContainer = element.closest('.react-tree-show-tree-items') || 
                            element.closest('.ReposFileTreePane-module__Box_5__Zy_o6') ||
                            element.closest('[role="tree"]')?.parentElement;
        
        if (treeContainer) {
            element.scrollIntoView({
                behavior: 'smooth',
                block: 'center',
                inline: 'nearest'
            });
        }
    }

    // Функция для сбора элементов из текущего состояния дерева
    function collectCurrentItems() {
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
        
        return items;
    }

    // Обновление собранных данных в реальном времени
    function updateCollectedData() {
        const currentItems = collectCurrentItems();
        collectedItems = currentItems;
        collectedFolders = currentItems.filter(item => item.endsWith('/')).length;
        collectedFiles = currentItems.filter(item => !item.endsWith('/')).length;
        
        // Обновляем UI
        const foldersEl = document.getElementById('githubcopy-folders');
        const filesEl = document.getElementById('githubcopy-files');
        if (foldersEl) foldersEl.textContent = collectedFolders;
        if (filesEl) filesEl.textContent = collectedFiles;
        
        // Добавляем новые файлы в лог
        const logContainer = document.getElementById('githubcopy-log');
        if (logContainer) {
            // Проверяем последние добавленные файлы
            const fileItems = currentItems.filter(item => !item.endsWith('/'));
            // Показываем только новые файлы (для этого храним предыдущее состояние)
            if (window._lastFileCount !== undefined) {
                const newFiles = fileItems.slice(window._lastFileCount || 0);
                newFiles.forEach(file => {
                    addLog(`📄 Найден файл: ${file}`, 'file-found');
                });
            }
            window._lastFileCount = fileItems.length;
        }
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
            min-width: 350px;
            max-width: 500px;
            max-height: 550px;
            animation: slideIn 0.3s ease-out;
            display: flex;
            flex-direction: column;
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
                    flex-shrink: 0;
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
                    flex-shrink: 0;
                }
                .file-count { color: #58a6ff; }
                .folder-count { color: #f0883e; }
                .mode-indicator {
                    font-size: 11px;
                    color: #8b949e;
                    margin-top: 4px;
                    padding-top: 4px;
                    border-top: 1px solid #3d444d;
                    flex-shrink: 0;
                }
                .log-container {
                    margin-top: 8px;
                    max-height: 150px;
                    overflow-y: auto;
                    overflow-x: hidden;
                    font-family: 'Consolas', 'Monaco', monospace;
                    font-size: 11px;
                    background: #1c2128;
                    border-radius: 4px;
                    padding: 4px 8px;
                    flex-shrink: 0;
                }
                .log-container::-webkit-scrollbar {
                    width: 6px;
                }
                .log-container::-webkit-scrollbar-track {
                    background: #1c2128;
                    border-radius: 3px;
                }
                .log-container::-webkit-scrollbar-thumb {
                    background: #3d444d;
                    border-radius: 3px;
                }
                .log-line {
                    padding: 2px 0;
                    border-bottom: 1px solid #2d333b;
                    white-space: nowrap;
                    overflow: hidden;
                    text-overflow: ellipsis;
                    animation: fadeIn 0.2s ease;
                }
                @keyframes fadeIn {
                    from { opacity: 0; transform: translateX(-5px); }
                    to { opacity: 1; transform: translateX(0); }
                }
                .log-line.folder-open { color: #f0883e; }
                .log-line.file-found { color: #58a6ff; }
                .log-line.info { color: #8b949e; }
                .log-line.success { color: #2ea043; }
                .log-line.error { color: #f85149; }
                .log-line.cancel { color: #f0883e; font-weight: bold; }
                .cancel-btn {
                    margin-top: 8px;
                    padding: 4px 12px;
                    background: #d73a49;
                    color: white;
                    border: none;
                    border-radius: 4px;
                    cursor: pointer;
                    font-size: 12px;
                    font-weight: 500;
                    flex-shrink: 0;
                    transition: all 0.2s;
                }
                .cancel-btn:hover {
                    background: #cb2431;
                    transform: scale(1.02);
                }
                .cancel-btn:disabled {
                    opacity: 0.5;
                    cursor: not-allowed;
                    transform: none;
                }
                .cancel-btn.cancelled {
                    background: #2ea043;
                }
                .cancel-btn.cancelled:hover {
                    background: #22863a;
                }
            `;
            document.head.appendChild(style);
        }

        const modeLabel = modes[currentMode].label;
        container.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; flex-shrink: 0;">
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
            <div class="log-container" id="githubcopy-log"></div>
            <button class="cancel-btn" id="githubcopy-cancel-btn">⏹ Отменить</button>
        `;

        document.body.appendChild(container);

        const cancelBtn = document.getElementById('githubcopy-cancel-btn');
        if (cancelBtn) {
            cancelBtn.addEventListener('click', () => {
                if (!isCancelled && isProcessing) {
                    isCancelled = true;
                    cancelBtn.textContent = '⏳ Отмена...';
                    cancelBtn.disabled = true;
                    addLog('🛑 ПРОЦЕСС ОТМЕНЕН! Сохраняю собранные данные...', 'cancel');
                    updateProgress('⏹ ОТМЕНА...', 50, collectedFolders, collectedFiles, (Date.now() - startTime) / 1000);
                }
            });
        }

        // Инициализируем счетчики
        window._lastFileCount = 0;
        
        return container;
    }

    function addLog(message, type = 'info') {
        const logContainer = document.getElementById('githubcopy-log');
        if (!logContainer) return;

        const line = document.createElement('div');
        line.className = `log-line ${type}`;
        const time = new Date().toLocaleTimeString();
        line.textContent = `[${time}] ${message}`;
        
        logContainer.appendChild(line);
        logContainer.scrollTop = logContainer.scrollHeight;

        while (logContainer.children.length > 100) {
            logContainer.removeChild(logContainer.firstChild);
        }
    }

    function updateProgress(status, percent, folders, files, time) {
        const statusEl = document.getElementById('githubcopy-status');
        const percentEl = document.getElementById('githubcopy-percent');
        const fillEl = document.getElementById('githubcopy-progress-fill');
        const timeEl = document.getElementById('githubcopy-time');

        if (statusEl) statusEl.textContent = status;
        if (percentEl) percentEl.textContent = Math.round(percent) + '%';
        if (fillEl) fillEl.style.width = Math.round(percent) + '%';
        if (timeEl) timeEl.textContent = '⏱ ' + Math.round(time) + 'с';
        
        // Обновляем счетчики папок и файлов
        const foldersEl = document.getElementById('githubcopy-folders');
        const filesEl = document.getElementById('githubcopy-files');
        if (foldersEl) foldersEl.textContent = folders;
        if (filesEl) filesEl.textContent = files;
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

    function openFolderWithDelay(folderData, retryCount = 0) {
        return new Promise((resolve, reject) => {
            if (!folderData || !folderData.toggle) {
                resolve();
                return;
            }

            if (isCancelled) {
                reject(new Error('Cancelled'));
                return;
            }

            const delay = getRandomDelay(currentMode);
            
            scrollToElement(folderData.item);
            
            if (!isCancelled) {
                addLog(`📁 Открываем: ${folderData.name}`, 'folder-open');
            }
            
            folderData.toggle.click();
            
            setTimeout(() => {
                if (isCancelled) {
                    reject(new Error('Cancelled'));
                    return;
                }

                // После открытия папки собираем данные
                updateCollectedData();

                const chevronIcon = folderData.toggle.querySelector('.octicon-chevron-right');
                if (chevronIcon && retryCount < 5) {
                    if (!isCancelled) {
                        addLog(`🔄 Повторная попытка ${retryCount + 1}: ${folderData.name}`, 'error');
                    }
                    setTimeout(() => {
                        openFolderWithDelay(folderData, retryCount + 1).then(resolve).catch(reject);
                    }, getRandomDelay(currentMode));
                } else {
                    if (retryCount > 0 && !isCancelled) {
                        addLog(`✅ Папка открыта после ${retryCount + 1} попыток: ${folderData.name}`, 'success');
                    }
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
        isCancelled = false;
        startTime = Date.now();
        openedFoldersCount = 0;
        collectedItems = [];
        window._lastFileCount = 0;
        
        createProgressUI();
        
        // Первичный сбор данных
        updateCollectedData();
        
        addLog('🚀 Начинаем обход репозитория...', 'info');
        updateProgress('Начинаем обход...', 0, collectedFolders, collectedFiles, 0);

        let passes = 0;
        const maxPasses = 10;

        try {
            while (passes < maxPasses && !isCancelled) {
                passes++;
                
                const closedFolders = findClosedFolders();
                
                if (closedFolders.length === 0) {
                    addLog(`✅ Все папки открыты! (${openedFoldersCount} шт)`, 'success');
                    updateProgress(`✅ Все папки открыты! (${openedFoldersCount} шт)`, 95, collectedFolders, collectedFiles, (Date.now() - startTime) / 1000);
                    break;
                }

                if (!isCancelled) {
                    addLog(`📂 Проход ${passes}: найдено ${closedFolders.length} закрытых папок`, 'info');
                }
                
                for (let i = 0; i < closedFolders.length && !isCancelled; i++) {
                    const folder = closedFolders[i];
                    await openFolderWithDelay(folder);
                    openedFoldersCount++;
                    
                    const elapsed = (Date.now() - startTime) / 1000;
                    const progress = Math.min(((openedFoldersCount) / (openedFoldersCount + 10)) * 100, 95);
                    updateProgress(
                        isCancelled ? '⏹ ОТМЕНА...' : `Открытие папок (проход ${passes})`, 
                        progress, 
                        collectedFolders, 
                        collectedFiles, 
                        elapsed
                    );
                    
                    const pauseDelay = getRandomPause(currentMode);
                    await new Promise(resolve => setTimeout(resolve, pauseDelay));
                }

                const checkDelay = getRandomDelay(currentMode);
                await new Promise(resolve => setTimeout(resolve, checkDelay));
            }

            // Финальная проверка, если не отменено
            if (!isCancelled) {
                let finalCheck = 0;
                while (finalCheck < 20 && !isCancelled) {
                    const remaining = findClosedFolders();
                    if (remaining.length === 0) break;
                    
                    if (!isCancelled) {
                        addLog(`🔍 Финальная проверка ${finalCheck + 1}: найдено ${remaining.length} папок`, 'info');
                    }
                    
                    for (const folder of remaining) {
                        if (isCancelled) break;
                        scrollToElement(folder.item);
                        folder.toggle.click();
                        await new Promise(resolve => setTimeout(resolve, 50));
                        openedFoldersCount++;
                        updateCollectedData();
                    }
                    
                    finalCheck++;
                    await new Promise(resolve => setTimeout(resolve, 200));
                }
            }

        } catch (error) {
            if (error.message === 'Cancelled') {
                addLog('🛑 Процесс прерван пользователем', 'cancel');
            } else {
                throw error;
            }
        }

        // Финальный сбор данных
        updateCollectedData();
        
        const elapsed = (Date.now() - startTime) / 1000;
        if (!isCancelled) {
            addLog(`📊 Открыто папок: ${openedFoldersCount}`, 'success');
        } else {
            addLog(`📊 Открыто папок до отмены: ${openedFoldersCount}`, 'cancel');
        }
        
        addLog(`📊 Собрано папок: ${collectedFolders}, файлов: ${collectedFiles}`, 'info');
        
        updateProgress(isCancelled ? '⏹ ОТМЕНЕНО' : 'Сбор данных...', 97, collectedFolders, collectedFiles, elapsed);

        await new Promise(resolve => setTimeout(resolve, 1500));
        await collectAndDownloadData(openedFoldersCount, startTime);
    }

    async function collectAndDownloadData(openedFolders, startTime) {
        const isPartial = isCancelled;
        
        if (!isPartial) {
            addLog('📊 Формирование файла...', 'info');
        } else {
            addLog('📊 Формирование частичного файла...', 'cancel');
        }
        
        // Используем уже собранные данные
        const items = collectedItems;
        const folders = items.filter(item => item.endsWith('/'));
        const files = items.filter(item => !item.endsWith('/'));
        
        updateProgress(isPartial ? '⏹ Сбор частичных данных...' : 'Сбор статистики...', 98, folders.length, files.length, (Date.now() - startTime) / 1000);
        
        let content = `папок: ${folders.length}\n`;
        content += `файлов: ${files.length}\n`;
        
        if (isPartial) {
            content += `\n⚠️ ВНИМАНИЕ: Файл НЕПОЛНЫЙ! Процесс был отменен пользователем.\n`;
            content += `Открыто папок до отмены: ${openedFolders}\n`;
            content += `Всего найдено папок в дереве: ${folders.length}\n\n`;
        }
        
        content += items.join('\n');
        
        const repoName = getRepoName();
        const fileName = isPartial ? `${repoName}_files_partial.txt` : `${repoName}_files.txt`;
        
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
            
            const cancelBtn = document.getElementById('githubcopy-cancel-btn');
            if (cancelBtn) {
                if (isPartial) {
                    cancelBtn.textContent = '✅ Отменено (файл сохранен)';
                    cancelBtn.className = 'cancel-btn cancelled';
                } else {
                    cancelBtn.textContent = '✅ Готово';
                    cancelBtn.className = 'cancel-btn cancelled';
                }
                cancelBtn.disabled = true;
            }
            
            if (isPartial) {
                addLog(`⚠️ Файл "${fileName}" сохранен (НЕПОЛНЫЙ!)`, 'cancel');
                updateProgress(`⚠️ НЕПОЛНЫЙ файл! ${files.length} файлов, ${folders.length} папок`, 100, folders.length, files.length, elapsed);
            } else {
                addLog(`✅ Файл "${fileName}" скачан!`, 'success');
                updateProgress(`✅ Готово! ${files.length} файлов, ${folders.length} папок`, 100, folders.length, files.length, elapsed);
            }
            
            console.log(`✅ Файл "${fileName}" скачан!`);
            console.log(`📊 Папок: ${folders.length}, Файлов: ${files.length}`);
            console.log(`📂 Открыто папок: ${openedFolders}`);
            console.log(`⏱ Время: ${Math.round(elapsed)}с`);
            console.log(`⚡ Режим: ${modes[currentMode].label}`);
            if (isPartial) {
                console.log(`⚠️ Файл НЕПОЛНЫЙ! Процесс отменен.`);
            }
            
            setTimeout(() => {
                closeProgressUI();
            }, 8000);
            
        } catch (error) {
            console.error('❌ Ошибка при скачивании:', error);
            addLog(`❌ Ошибка: ${error.message}`, 'error');
            updateProgress('❌ Ошибка!', 0, 0, 0, 0);
            setTimeout(closeProgressUI, 3000);
        }
        
        isProcessing = false;
        isCancelled = false;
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
            addLog(`🔄 Режим изменен на: ${modes[currentMode].label}`, 'info');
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

    console.log('🔄 GithubCopy v0.13 загружен');
    console.log('📋 Доступные режимы:');
    console.log('  🐢 Медленный - для имитации человека');
    console.log('  ⚡ Средний - баланс скорости и естественности');
    console.log('  🚀 Быстрый - максимальная скорость');
    console.log('📊 Файлы собираются в реальном времени по мере открытия папок');
    console.log('⏹ Кнопка "Отменить" позволяет остановить процесс и сохранить собранные данные');

})();