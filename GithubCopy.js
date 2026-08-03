// ==UserScript==
// @name         GithubCopy
// @namespace    http://tampermonkey.net/
// @version      0.30
// @description  Открывает папки строго по порядку в DOM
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
    let collectedItems = [];
    let collectedFolders = 0;
    let collectedFiles = 0;
    let foundFilesSet = new Set();
    let foundFoldersSet = new Set();
    let isResumeMode = false;
    let savedData = null;
    let lastOpenedFolder = '';
    let allFoldersPaths = [];
    let isAutoPaused = false;
    let errorOccurred = false;
    let errorMessage = '';
    let folderQueue = [];
    let currentQueueIndex = 0;
    const MAX_FOLDERS_PER_SESSION = 100;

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

    // ===================== ГЛОБАЛЬНЫЙ ПЕРЕХВАТ ОШИБОК =====================
    window.addEventListener('error', function(e) {
        if (isProcessing) {
            console.error('❌ КРИТИЧЕСКАЯ ОШИБКА:', e.message);
            handleCriticalError(e.message, e);
        }
    });

    window.addEventListener('unhandledrejection', function(e) {
        if (isProcessing) {
            console.error('❌ НЕОБРАБОТАННАЯ ОШИБКА PROMISE:', e.reason);
            handleCriticalError(e.reason?.message || 'Unhandled Promise rejection', e.reason);
        }
    });

    // ===================== ОБРАБОТКА ОШИБОК =====================
    function handleCriticalError(message, error) {
        if (errorOccurred) return;
        errorOccurred = true;
        errorMessage = message;
        
        addLog(`❌ КРИТИЧЕСКАЯ ОШИБКА: ${message}`, 'error');
        console.error('❌ Детали ошибки:', error);
        
        const cancelBtn = document.getElementById('githubcopy-cancel-btn');
        if (cancelBtn) {
            cancelBtn.disabled = true;
            cancelBtn.textContent = '❌ ОШИБКА';
        }
        
        showErrorOverlay(message, error);
        isCancelled = true;
        collectAndDownloadData(openedFoldersCount, startTime, false, true);
    }

    function showErrorOverlay(message, error) {
        const container = document.createElement('div');
        container.id = 'githubcopy-error-overlay';
        container.style.cssText = `
            position: fixed;
            top: 0;
            left: 0;
            width: 100%;
            height: 100%;
            background: rgba(0, 0, 0, 0.85);
            display: flex;
            align-items: center;
            justify-content: center;
            z-index: 99999;
            animation: fadeIn 0.3s ease;
            backdrop-filter: blur(4px);
        `;

        container.innerHTML = `
            <div style="
                background: #24292e;
                color: #ffffff;
                padding: 40px;
                border-radius: 16px;
                max-width: 550px;
                width: 90%;
                box-shadow: 0 24px 96px rgba(0,0,0,0.8);
                border: 2px solid #f85149;
                animation: slideIn 0.3s ease;
            ">
                <div style="text-align: center; margin-bottom: 20px;">
                    <span style="font-size: 56px; display: block;">🚨</span>
                    <h2 style="color: #f85149; margin: 12px 0 8px 0; font-size: 22px;">КРИТИЧЕСКАЯ ОШИБКА</h2>
                </div>
                
                <div style="
                    background: #1c2128;
                    border-radius: 8px;
                    padding: 16px;
                    margin-bottom: 16px;
                    border-left: 4px solid #f85149;
                ">
                    <p style="margin: 0; color: #8b949e; font-size: 13px; font-weight: bold;">Ошибка:</p>
                    <p style="margin: 4px 0 0 0; color: #f85149; font-family: monospace; font-size: 14px; word-break: break-word;">
                        ${message || 'Неизвестная ошибка'}
                    </p>
                    ${error?.stack ? `
                        <details style="margin-top: 12px;">
                            <summary style="color: #8b949e; font-size: 12px; cursor: pointer;">Подробности</summary>
                            <pre style="
                                background: #0d1117;
                                color: #8b949e;
                                padding: 12px;
                                border-radius: 4px;
                                font-size: 11px;
                                overflow-x: auto;
                                margin-top: 8px;
                                white-space: pre-wrap;
                                word-break: break-all;
                            ">${error.stack}</pre>
                        </details>
                    ` : ''}
                </div>

                <div style="
                    background: #1c2128;
                    border-radius: 8px;
                    padding: 12px 16px;
                    margin-bottom: 16px;
                    display: flex;
                    justify-content: space-between;
                ">
                    <span style="color: #8b949e; font-size: 13px;">📁 Папок найдено</span>
                    <span style="color: #f0883e; font-weight: bold;">${collectedFolders}</span>
                </div>
                <div style="
                    background: #1c2128;
                    border-radius: 8px;
                    padding: 12px 16px;
                    margin-bottom: 20px;
                    display: flex;
                    justify-content: space-between;
                ">
                    <span style="color: #8b949e; font-size: 13px;">📄 Файлов найдено</span>
                    <span style="color: #58a6ff; font-weight: bold;">${collectedFiles}</span>
                </div>

                <div style="display: flex; gap: 8px; justify-content: center;">
                    <button id="githubcopy-error-save" style="
                        padding: 10px 24px;
                        background: #2ea043;
                        color: white;
                        border: none;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        font-weight: 500;
                    ">💾 Сохранить файл</button>
                    <button id="githubcopy-error-close" style="
                        padding: 10px 24px;
                        background: transparent;
                        color: #8b949e;
                        border: 1px solid #3d444d;
                        border-radius: 6px;
                        cursor: pointer;
                        font-size: 14px;
                        font-weight: 500;
                    ">Закрыть</button>
                </div>
                <p style="color: #8b949e; font-size: 11px; text-align: center; margin-top: 12px;">
                    Файл сохранен автоматически. Вы можете обновить страницу и продолжить позже.
                </p>
            </div>
        `;

        if (!document.getElementById('githubcopy-error-styles')) {
            const style = document.createElement('style');
            style.id = 'githubcopy-error-styles';
            style.textContent = `
                @keyframes fadeIn {
                    from { opacity: 0; }
                    to { opacity: 1; }
                }
                @keyframes slideIn {
                    from { transform: translateY(-30px) scale(0.95); opacity: 0; }
                    to { transform: translateY(0) scale(1); opacity: 1; }
                }
            `;
            document.head.appendChild(style);
        }

        document.body.appendChild(container);

        document.getElementById('githubcopy-error-save').addEventListener('click', () => {
            container.remove();
        });

        document.getElementById('githubcopy-error-close').addEventListener('click', () => {
            container.remove();
        });

        return container;
    }

    // ===================== ОСНОВНЫЕ ФУНКЦИИ =====================
    function getAllFolderPaths() {
        const paths = [];
        const allItems = document.querySelectorAll('li[role="treeitem"]');
        
        allItems.forEach(item => {
            const folderIcon = item.querySelector('.octicon-file-directory-fill, .octicon-file-directory-open-fill');
            if (folderIcon) {
                const itemId = item.id;
                if (itemId && itemId.endsWith('-item')) {
                    let path = itemId.slice(0, -5);
                    path = path.replace(/\/\//g, '/');
                    paths.push(path);
                } else {
                    const nameElement = item.querySelector('.PRIVATE_TreeView-item-content-text span');
                    if (nameElement) {
                        paths.push(nameElement.textContent.trim());
                    }
                }
            }
        });
        
        return paths;
    }

    // ===================== ПОЛУЧЕНИЕ ПАПОК В ПОРЯДКЕ DOM =====================
    function getFoldersInDOMOrder() {
        const folders = [];
        const allItems = document.querySelectorAll('li[role="treeitem"]');
        
        allItems.forEach(item => {
            const folderIcon = item.querySelector('.octicon-file-directory-fill, .octicon-file-directory-open-fill');
            if (folderIcon) {
                const toggleButton = item.querySelector('.PRIVATE_TreeView-item-toggle');
                if (!toggleButton) return;
                
                // Проверяем, есть ли иконка chevron-right (закрытая папка)
                const chevronIcon = toggleButton.querySelector('.octicon-chevron-right');
                
                const nameElement = item.querySelector('.PRIVATE_TreeView-item-content-text span');
                const folderName = nameElement ? nameElement.textContent.trim() : 'unknown';
                
                const itemId = item.id;
                let folderPath = folderName;
                if (itemId && itemId.endsWith('-item')) {
                    folderPath = itemId.slice(0, -5);
                }
                
                // Папка считается закрытой, если есть chevron-right
                const isClosed = chevronIcon !== null;
                
                folders.push({
                    item: item,
                    toggle: toggleButton,
                    path: folderPath,
                    name: folderName,
                    isClosed: isClosed
                });
            }
        });
        
        return folders;
    }

    function parseSaveFile(content) {
        try {
            const lines = content.split('\n');
            let isPartial = false;
            let openedFolders = 0;
            let parsedItems = [];
            let lastFolder = '';
            let startIndex = 0;
            
            if (lines[0] && lines[0].startsWith('папок:')) {
                for (let i = 0; i < Math.min(20, lines.length); i++) {
                    if (lines[i].includes('📂 ПОСЛЕДНЯЯ ОТКРЫТАЯ ПАПКА:')) {
                        const match = lines[i].match(/📂 ПОСЛЕДНЯЯ ОТКРЫТАЯ ПАПКА: (.+)/);
                        if (match) {
                            lastFolder = match[1].trim();
                        }
                    }
                    if (lines[i].includes('⚠️ ВНИМАНИЕ: Файл НЕПОЛНЫЙ')) {
                        isPartial = true;
                        const openedMatch = lines[i + 1]?.match(/\d+/);
                        if (openedMatch) {
                            openedFolders = parseInt(openedMatch[0]);
                        }
                        startIndex = i + 4;
                        break;
                    }
                }
                
                if (!isPartial) {
                    startIndex = 2;
                }
                
                for (let i = startIndex; i < lines.length; i++) {
                    const line = lines[i].trim();
                    if (line && !line.includes('⚠️') && !line.includes('Открыто папок до отмены') && 
                        !line.includes('📂 ПОСЛЕДНЯЯ ОТКРЫТАЯ ПАПКА:')) {
                        parsedItems.push(line);
                    }
                }
            }
            
            return {
                items: parsedItems,
                isPartial: isPartial,
                openedFolders: openedFolders,
                lastFolder: lastFolder,
                totalItems: parsedItems.length
            };
        } catch (error) {
            console.error('Ошибка парсинга файла:', error);
            return null;
        }
    }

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

    function updateCollectedData() {
        const currentItems = collectCurrentItems();
        collectedItems = currentItems;
        collectedFolders = currentItems.filter(item => item.endsWith('/')).length;
        
        const currentFiles = currentItems.filter(item => !item.endsWith('/'));
        const newFiles = currentFiles.filter(file => !foundFilesSet.has(file));
        
        newFiles.forEach(file => {
            foundFilesSet.add(file);
            addLog(`📄 Найден файл: ${file}`, 'file-found');
        });
        
        collectedFiles = foundFilesSet.size;
        
        const foldersEl = document.getElementById('githubcopy-folders');
        const filesEl = document.getElementById('githubcopy-files');
        if (foldersEl) foldersEl.textContent = collectedFolders;
        if (filesEl) filesEl.textContent = collectedFiles;
    }

    // ===================== ЛОГИКА ПРОПУСКА =====================
    function shouldSkipFolder(folderPath, isResume) {
        if (!isResume) return false;
        if (!lastOpenedFolder) return false;
        if (folderPath === lastOpenedFolder) return false;
        if (foundFoldersSet.has(folderPath)) return true;
        if (collectedItems.includes(folderPath + '/')) return true;
        return false;
    }

    // ===================== ОТКРЫТИЕ ПАПКИ =====================
    function openFolderWithDelay(folderData, retryCount = 0) {
        return new Promise((resolve, reject) => {
            console.log(`🔍 openFolderWithDelay вызван для: ${folderData.name}`);
            
            if (!folderData || !folderData.toggle) {
                console.warn(`⚠️ Нет toggle для: ${folderData?.name}`);
                resolve();
                return;
            }

            if (isCancelled || errorOccurred) {
                reject(new Error(errorOccurred ? 'Critical error occurred' : 'Cancelled'));
                return;
            }

            try {
                const maxWaitTime = 5000;
                const checkInterval = 200;
                
                scrollToElement(folderData.item);
                
                if (!isCancelled && !errorOccurred) {
                    addLog(`📁 Открываем: ${folderData.name}`, 'folder-open');
                }
                
                console.log(`🖱️ Кликаем по: ${folderData.name}`);
                folderData.toggle.click();
                
                let waitStart = Date.now();
                
                const checkFolderOpened = setInterval(() => {
                    if (isCancelled || errorOccurred) {
                        clearInterval(checkFolderOpened);
                        reject(new Error(errorOccurred ? 'Critical error occurred' : 'Cancelled'));
                        return;
                    }
                    
                    // Проверяем, изменилась ли иконка
                    const chevronIcon = folderData.toggle.querySelector('.octicon-chevron-right');
                    const chevronDown = folderData.toggle.querySelector('.octicon-chevron-down');
                    
                    if (!chevronIcon && chevronDown) {
                        clearInterval(checkFolderOpened);
                        console.log(`✅ Папка открыта: ${folderData.name}`);
                        
                        setTimeout(() => {
                            lastOpenedFolder = folderData.path;
                            foundFoldersSet.add(folderData.path);
                            updateCollectedData();
                            
                            if (retryCount > 0 && !isCancelled && !errorOccurred) {
                                addLog(`✅ Папка открыта после ${retryCount + 1} попыток: ${folderData.name}`, 'success');
                            }
                            resolve();
                        }, 300);
                        return;
                    }
                    
                    if (Date.now() - waitStart > maxWaitTime) {
                        clearInterval(checkFolderOpened);
                        console.warn(`⏰ Таймаут для: ${folderData.name}`);
                        
                        if (retryCount < 5) {
                            if (!isCancelled && !errorOccurred) {
                                addLog(`🔄 Папка не открылась, повторная попытка ${retryCount + 1}: ${folderData.name}`, 'error');
                            }
                            setTimeout(() => {
                                openFolderWithDelay(folderData, retryCount + 1).then(resolve).catch(reject);
                            }, getRandomDelay(currentMode));
                        } else {
                            addLog(`⚠️ Принудительное открытие после ${retryCount + 1} попыток: ${folderData.name}`, 'error');
                            lastOpenedFolder = folderData.path;
                            foundFoldersSet.add(folderData.path);
                            updateCollectedData();
                            resolve();
                        }
                    }
                }, checkInterval);
                
            } catch (err) {
                handleCriticalError(`Ошибка в openFolderWithDelay: ${err.message}`, err);
                reject(err);
            }
        });
    }

    // ===================== ОСНОВНАЯ ЛОГИКА =====================
    async function expandAllFoldersSequentially(isResume = false) {
        console.log('🚀 expandAllFoldersSequentially вызван, isResume:', isResume);
        
        if (isProcessing && !isResume) {
            console.log('⏳ Уже выполняется');
            return;
        }

        isProcessing = true;
        isCancelled = false;
        errorOccurred = false;
        errorMessage = '';
        
        if (!isResume) {
            startTime = Date.now();
            openedFoldersCount = 0;
            collectedItems = [];
            foundFilesSet = new Set();
            foundFoldersSet = new Set();
            isResumeMode = false;
            lastOpenedFolder = '';
            allFoldersPaths = getAllFolderPaths();
            isAutoPaused = false;
        }
        
        if (!document.getElementById('githubcopy-progress')) {
            createProgressUI();
            updateCollectedData();
            addLog('🚀 Начинаем обход репозитория...', 'info');
            updateProgress('Начинаем обход...', 0, collectedFolders, collectedFiles, 0);
        }

        try {
            // ПОЛУЧАЕМ ВСЕ ПАПКИ В ПОРЯДКЕ DOM
            let allFolders = getFoldersInDOMOrder();
            console.log(`📊 Всего папок в DOM: ${allFolders.length}`);
            
            // Фильтруем только закрытые папки
            let closedFolders = allFolders.filter(f => f.isClosed === true);
            console.log(`📊 Закрытых папок: ${closedFolders.length}`);
            
            if (closedFolders.length === 0) {
                addLog('✅ Нет закрытых папок для открытия', 'success');
                updateProgress('✅ Нет папок для открытия', 100, collectedFolders, collectedFiles, (Date.now() - startTime) / 1000);
                await collectAndDownloadData(0, startTime);
                return;
            }
            
            // Если в режиме продолжения, пропускаем папки до последней
            if (isResume && lastOpenedFolder) {
                const filteredFolders = [];
                let foundLast = false;
                
                for (const folder of closedFolders) {
                    if (!foundLast) {
                        if (folder.path === lastOpenedFolder) {
                            foundLast = true;
                            filteredFolders.push(folder);
                        }
                        continue;
                    }
                    
                    if (!foundFoldersSet.has(folder.path) && !collectedItems.includes(folder.path + '/')) {
                        filteredFolders.push(folder);
                    }
                }
                
                if (!foundLast) {
                    filteredFolders.push(...closedFolders);
                }
                
                closedFolders = filteredFolders;
                addLog(`📂 Продолжение: найдено ${closedFolders.length} папок для открытия`, 'resume');
            }
            
            addLog(`📂 Найдено ${closedFolders.length} закрытых папок для открытия`, 'info');
            console.log(`📂 Будет открыто папок: ${closedFolders.length}`);
            
            // ОТКРЫВАЕМ ПАПКИ
            for (let i = 0; i < closedFolders.length && !isCancelled && !isAutoPaused && !errorOccurred; i++) {
                const folder = closedFolders[i];
                console.log(`📁 Обработка папки ${i+1}/${closedFolders.length}: ${folder.name}`);
                
                if (foundFoldersSet.has(folder.path) || collectedItems.includes(folder.path + '/')) {
                    addLog(`⏭️ Папка уже открыта: ${folder.name}`, 'skip');
                    continue;
                }
                
                await openFolderWithDelay(folder);
                openedFoldersCount++;
                
                // Проверка лимита
                const totalOpenedNow = isResume ? openedFoldersCount + collectedFolders : openedFoldersCount;
                if (totalOpenedNow >= MAX_FOLDERS_PER_SESSION && !isResume && !errorOccurred) {
                    isAutoPaused = true;
                    isCancelled = true;
                    addLog(`⏸️ Достигнут лимит ${MAX_FOLDERS_PER_SESSION} папок! Авто-пауза.`, 'autopause');
                    updateProgress(`⏸️ ПАУЗА (${totalOpenedNow} папок)`, 90, collectedFolders, collectedFiles, (Date.now() - startTime) / 1000);
                    break;
                }
                
                const elapsed = (Date.now() - startTime) / 1000;
                const progress = Math.min(((openedFoldersCount + collectedFolders) / (closedFolders.length + collectedFolders)) * 100, 95);
                updateProgress(
                    isCancelled ? '⏹ ОТМЕНА...' : `Открытие папок (${i + 1}/${closedFolders.length})`, 
                    progress, 
                    collectedFolders, 
                    collectedFiles, 
                    elapsed
                );
                
                const pauseDelay = getRandomPause(currentMode);
                await new Promise(resolve => setTimeout(resolve, pauseDelay));
            }

            if (errorOccurred) {
                return;
            }

            if (isAutoPaused) {
                const cancelBtn = document.getElementById('githubcopy-cancel-btn');
                if (cancelBtn) {
                    cancelBtn.disabled = true;
                    cancelBtn.textContent = '⏸️ ПАУЗА';
                }
                createAutoPauseUI();
                await new Promise(resolve => {
                    const checkInterval = setInterval(() => {
                        if (!document.getElementById('githubcopy-autopause')) {
                            clearInterval(checkInterval);
                            resolve();
                        }
                    }, 500);
                });
                if (!isAutoPaused && !errorOccurred) {
                    isCancelled = false;
                    const totalOpenedNow = isResume ? openedFoldersCount + collectedFolders : openedFoldersCount;
                    if (totalOpenedNow < MAX_FOLDERS_PER_SESSION) {
                        await expandAllFoldersSequentially(isResume);
                    }
                }
            }

            // ФИНАЛЬНАЯ ПРОВЕРКА
            if (!isCancelled && !isAutoPaused && !errorOccurred) {
                let maxAttempts = 30;
                let attempts = 0;
                
                while (attempts < maxAttempts && !isCancelled && !errorOccurred) {
                    const allFoldersNow = getFoldersInDOMOrder();
                    const remaining = allFoldersNow.filter(f => 
                        f.isClosed === true && 
                        !foundFoldersSet.has(f.path) && 
                        !collectedItems.includes(f.path + '/')
                    );
                    
                    if (remaining.length === 0) break;
                    
                    if (!isCancelled && !errorOccurred) {
                        addLog(`🔍 Финальная проверка ${attempts + 1}: найдено ${remaining.length} папок`, 'info');
                    }
                    
                    for (const folder of remaining) {
                        if (isCancelled || errorOccurred) break;
                        try {
                            scrollToElement(folder.item);
                            folder.toggle.click();
                            await new Promise(resolve => setTimeout(resolve, 300));
                            foundFoldersSet.add(folder.path);
                            updateCollectedData();
                        } catch (err) {
                            handleCriticalError(`Ошибка в финальной проверке: ${err.message}`, err);
                            break;
                        }
                    }
                    
                    attempts++;
                    await new Promise(resolve => setTimeout(resolve, 200));
                }
            }

        } catch (error) {
            console.error('❌ Ошибка в expandAllFoldersSequentially:', error);
            if (error.message === 'Cancelled') {
                addLog('🛑 Процесс прерван пользователем', 'cancel');
            } else if (error.message === 'Critical error occurred') {
                // Уже обработано
            } else {
                handleCriticalError(`Необработанная ошибка: ${error.message}`, error);
            }
        }

        if (errorOccurred) {
            return;
        }

        updateCollectedData();
        
        // Финальная проверка на наличие закрытых папок
        const allFoldersFinal = getFoldersInDOMOrder();
        const finalRemaining = allFoldersFinal.filter(f => 
            f.isClosed === true && 
            !foundFoldersSet.has(f.path) && 
            !collectedItems.includes(f.path + '/')
        );
        
        if (finalRemaining.length > 0 && !isCancelled && !isAutoPaused && !errorOccurred) {
            addLog(`⚠️ Осталось ${finalRemaining.length} неоткрытых папок, открываю принудительно...`, 'error');
            for (const folder of finalRemaining) {
                if (isCancelled || errorOccurred) break;
                try {
                    folder.toggle.click();
                    await new Promise(resolve => setTimeout(resolve, 300));
                    foundFoldersSet.add(folder.path);
                    updateCollectedData();
                } catch (err) {
                    handleCriticalError(`Ошибка при принудительном открытии: ${err.message}`, err);
                    break;
                }
            }
        }

        if (errorOccurred) {
            return;
        }

        const elapsed = (Date.now() - startTime) / 1000;
        const totalOpened = isResume ? openedFoldersCount + collectedFolders : openedFoldersCount;
        
        if (!isCancelled && !errorOccurred) {
            addLog(`📊 Открыто папок: ${totalOpened}`, 'success');
        } else if (isAutoPaused) {
            addLog(`⏸️ Авто-пауза после ${totalOpened} папок`, 'autopause');
        } else {
            addLog(`📊 Открыто папок до отмены: ${totalOpened}`, 'cancel');
        }
        
        addLog(`📊 Собрано папок: ${collectedFolders}, уникальных файлов: ${collectedFiles}`, 'info');
        if (lastOpenedFolder) {
            addLog(`📂 Последняя открытая папка: ${lastOpenedFolder}`, 'info');
        }
        
        updateProgress(isCancelled ? '⏹ ОТМЕНЕНО' : 'Сбор данных...', 97, collectedFolders, collectedFiles, elapsed);

        await new Promise(resolve => setTimeout(resolve, 1500));
        await collectAndDownloadData(totalOpened, startTime);
    }

    // ===================== ОСТАЛЬНЫЕ UI ФУНКЦИИ =====================
    // ... (все остальные функции остаются без изменений)

    function createLoadFileUI() {
        const oldUI = document.getElementById('githubcopy-load-ui');
        if (oldUI) oldUI.remove();

        const container = document.createElement('div');
        container.id = 'githubcopy-load-ui';
        container.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: #24292e;
            color: #ffffff;
            padding: 24px 32px;
            border-radius: 12px;
            z-index: 10001;
            box-shadow: 0 16px 64px rgba(0,0,0,0.5);
            min-width: 400px;
            max-width: 500px;
            animation: slideIn 0.3s ease-out;
        `;

        container.innerHTML = `
            <h3 style="margin: 0 0 16px 0; color: #ffffff; font-size: 18px;">📂 Продолжить с сохраненного файла</h3>
            <p style="color: #8b949e; font-size: 13px; margin-bottom: 16px;">
                Загрузите файл с предыдущего сеанса, чтобы продолжить сбор файлов.
            </p>
            <div style="border: 2px dashed #3d444d; border-radius: 8px; padding: 20px; text-align: center; margin-bottom: 16px; cursor: pointer;" 
                 id="githubcopy-drop-zone">
                <div style="color: #8b949e; font-size: 14px;">
                    <span style="font-size: 32px; display: block; margin-bottom: 8px;">📄</span>
                    Перетащите файл сюда или нажмите для выбора
                </div>
                <input type="file" id="githubcopy-file-input" accept=".txt" style="display: none;">
            </div>
            <div style="display: flex; gap: 8px; justify-content: flex-end;">
                <button id="githubcopy-load-cancel" style="
                    padding: 6px 16px;
                    background: transparent;
                    color: #8b949e;
                    border: 1px solid #3d444d;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 13px;
                ">Начать заново</button>
                <button id="githubcopy-load-confirm" style="
                    padding: 6px 16px;
                    background: #2ea043;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 13px;
                    opacity: 0.5;
                    pointer-events: none;
                " disabled>Продолжить</button>
            </div>
            <div id="githubcopy-file-info" style="margin-top: 8px; font-size: 12px; color: #8b949e;"></div>
        `;

        document.body.appendChild(container);

        const dropZone = document.getElementById('githubcopy-drop-zone');
        const fileInput = document.getElementById('githubcopy-file-input');
        const confirmBtn = document.getElementById('githubcopy-load-confirm');
        const cancelBtn = document.getElementById('githubcopy-load-cancel');
        const fileInfo = document.getElementById('githubcopy-file-info');

        function handleFile(file) {
            const reader = new FileReader();
            reader.onload = (e) => {
                const content = e.target.result;
                const parsed = parseSaveFile(content);
                if (parsed && parsed.items.length > 0) {
                    savedData = parsed;
                    let infoText = `✅ Загружено: ${parsed.items.length} элементов`;
                    if (parsed.lastFolder) {
                        infoText += `, последняя папка: ${parsed.lastFolder}`;
                    }
                    if (parsed.openedFolders) {
                        infoText += `, открыто папок: ${parsed.openedFolders}`;
                    }
                    fileInfo.textContent = infoText;
                    fileInfo.style.color = '#2ea043';
                    confirmBtn.style.opacity = '1';
                    confirmBtn.style.pointerEvents = 'auto';
                    confirmBtn.disabled = false;
                } else {
                    fileInfo.textContent = '❌ Неверный формат файла или файл пустой';
                    fileInfo.style.color = '#f85149';
                    savedData = null;
                    confirmBtn.style.opacity = '0.5';
                    confirmBtn.style.pointerEvents = 'none';
                    confirmBtn.disabled = true;
                }
            };
            reader.readAsText(file);
        }

        dropZone.addEventListener('click', () => fileInput.click());
        
        dropZone.addEventListener('dragover', (e) => {
            e.preventDefault();
            dropZone.style.borderColor = '#58a6ff';
            dropZone.style.background = '#1c2128';
        });
        
        dropZone.addEventListener('dragleave', () => {
            dropZone.style.borderColor = '#3d444d';
            dropZone.style.background = 'transparent';
        });
        
        dropZone.addEventListener('drop', (e) => {
            e.preventDefault();
            dropZone.style.borderColor = '#3d444d';
            dropZone.style.background = 'transparent';
            const files = e.dataTransfer.files;
            if (files.length > 0) {
                handleFile(files[0]);
            }
        });

        fileInput.addEventListener('change', (e) => {
            if (e.target.files.length > 0) {
                handleFile(e.target.files[0]);
            }
        });

        confirmBtn.addEventListener('click', () => {
            if (savedData) {
                container.remove();
                isResumeMode = true;
                startResumeProcess();
            }
        });

        cancelBtn.addEventListener('click', () => {
            container.remove();
            savedData = null;
            isResumeMode = false;
            startNewProcess();
        });

        return container;
    }

    function startNewProcess() {
        console.log('🔄 startNewProcess вызван');
        isResumeMode = false;
        savedData = null;
        lastOpenedFolder = '';
        collectedItems = [];
        foundFilesSet = new Set();
        foundFoldersSet = new Set();
        openedFoldersCount = 0;
        isAutoPaused = false;
        errorOccurred = false;
        errorMessage = '';
        allFoldersPaths = getAllFolderPaths();
        
        console.log('🚀 Запускаем expandAllFoldersSequentially');
        expandAllFoldersSequentially(false);
    }

    function startResumeProcess() {
        if (!savedData) {
            addLog('❌ Нет данных для продолжения', 'error');
            return;
        }
        
        isProcessing = true;
        isCancelled = false;
        startTime = Date.now();
        openedFoldersCount = savedData.openedFolders || 0;
        isAutoPaused = false;
        errorOccurred = false;
        errorMessage = '';
        
        const loadedItems = savedData.items;
        
        foundFilesSet = new Set();
        foundFoldersSet = new Set();
        
        loadedItems.forEach(item => {
            if (item.endsWith('/')) {
                foundFoldersSet.add(item.slice(0, -1));
            } else {
                foundFilesSet.add(item);
            }
        });
        
        collectedItems = loadedItems;
        collectedFolders = loadedItems.filter(item => item.endsWith('/')).length;
        collectedFiles = loadedItems.filter(item => !item.endsWith('/')).length;
        
        lastOpenedFolder = savedData.lastFolder || '';
        allFoldersPaths = getAllFolderPaths();
        
        if (lastOpenedFolder) {
            addLog(`📂 Продолжение с папки: ${lastOpenedFolder}`, 'resume');
        }
        
        createProgressUI();
        updateCollectedData();
        
        addLog(`📂 Продолжение сеанса: загружено ${loadedItems.length} элементов`, 'resume');
        addLog(`📁 Открыто папок: ${openedFoldersCount}`, 'info');
        addLog(`📄 Найдено файлов: ${collectedFiles}`, 'info');
        addLog('🚀 Продолжаем обход репозитория...', 'info');
        updateProgress('Продолжение...', 0, collectedFolders, collectedFiles, 0);
        
        expandAllFoldersSequentially(true);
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
                .log-line.resume { color: #58a6ff; font-weight: bold; }
                .log-line.autopause { color: #f0883e; font-weight: bold; }
                .log-line.skip { color: #8b949e; font-style: italic; }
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
                .progress-warning {
                    color: #f0883e;
                    font-size: 11px;
                    margin-top: 4px;
                    text-align: center;
                    flex-shrink: 0;
                }
                .error-badge {
                    color: #f85149;
                    font-size: 11px;
                    margin-top: 4px;
                    text-align: center;
                    flex-shrink: 0;
                    font-weight: bold;
                    display: none;
                }
            `;
            document.head.appendChild(style);
        }

        const modeLabel = modes[currentMode].label;
        const resumeText = isResumeMode ? ' (продолжение)' : '';
        container.innerHTML = `
            <div style="display: flex; align-items: center; justify-content: space-between; margin-bottom: 8px; flex-shrink: 0;">
                <div>
                    <span class="status-icon">${isResumeMode ? '🔄' : '📂'}</span>
                    <span class="status-text" id="githubcopy-status">Подготовка${resumeText}...</span>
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
                Режим: ${modeLabel}${isResumeMode ? ' | Продолжение сеанса' : ''}
                ${lastOpenedFolder ? ` | Последняя: ${lastOpenedFolder}` : ''}
            </div>
            <div class="progress-warning" id="githubcopy-warning">
                ⚠️ Авто-пауза после ${MAX_FOLDERS_PER_SESSION} папок
            </div>
            <div class="error-badge" id="githubcopy-error-badge">
                🚨 ОШИБКА! Файл сохранен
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

    function createAutoPauseUI() {
        const container = document.createElement('div');
        container.id = 'githubcopy-autopause';
        container.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: #24292e;
            color: #ffffff;
            padding: 32px 40px;
            border-radius: 12px;
            z-index: 10002;
            box-shadow: 0 16px 64px rgba(0,0,0,0.5);
            min-width: 400px;
            max-width: 500px;
            animation: slideIn 0.3s ease-out;
            text-align: center;
        `;

        container.innerHTML = `
            <div style="font-size: 48px; margin-bottom: 16px;">⏸️</div>
            <h3 style="margin: 0 0 12px 0; color: #ffffff; font-size: 20px;">Автоматическая пауза</h3>
            <p style="color: #8b949e; font-size: 14px; margin-bottom: 8px;">
                Открыто <strong style="color: #f0883e;">${openedFoldersCount}</strong> папок и найдено <strong style="color: #58a6ff;">${collectedFiles}</strong> файлов.
            </p>
            <p style="color: #8b949e; font-size: 13px; margin-bottom: 16px;">
                Это сделано для защиты от флуда GitHub. Обновите страницу и загрузите сохраненный файл, чтобы продолжить.
            </p>
            <div style="display: flex; gap: 8px; justify-content: center;">
                <button id="githubcopy-autopause-save" style="
                    padding: 8px 20px;
                    background: #2ea043;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 500;
                ">💾 Сохранить и выйти</button>
                <button id="githubcopy-autopause-continue" style="
                    padding: 8px 20px;
                    background: #d73a49;
                    color: white;
                    border: none;
                    border-radius: 6px;
                    cursor: pointer;
                    font-size: 13px;
                    font-weight: 500;
                ">⚠️ Продолжить (риск)</button>
            </div>
            <p style="color: #8b949e; font-size: 11px; margin-top: 12px;">
                Рекомендуется сохранить и обновить страницу
            </p>
        `;

        document.body.appendChild(container);

        document.getElementById('githubcopy-autopause-save').addEventListener('click', () => {
            container.remove();
            isAutoPaused = true;
            isCancelled = true;
            addLog('⏸️ Автопауза: сохранение прогресса...', 'autopause');
            collectAndDownloadData(openedFoldersCount, startTime, true);
        });

        document.getElementById('githubcopy-autopause-continue').addEventListener('click', () => {
            container.remove();
            isAutoPaused = false;
            addLog('⚠️ Продолжение после автопаузы (риск блокировки)', 'error');
            isCancelled = false;
            const cancelBtn = document.getElementById('githubcopy-cancel-btn');
            if (cancelBtn) {
                cancelBtn.disabled = false;
                cancelBtn.textContent = '⏹ Отменить';
            }
            expandAllFoldersSequentially(isResumeMode);
        });

        return container;
    }

    async function collectAndDownloadData(openedFolders, startTime, isAutoSave = false, isError = false) {
        const isPartial = isCancelled || isAutoSave || isError;
        
        if (isError) {
            addLog('🚨 СОХРАНЕНИЕ ПОСЛЕ ОШИБКИ...', 'error');
        } else if (!isPartial) {
            addLog('📊 Формирование файла...', 'info');
        } else if (isAutoSave) {
            addLog('⏸️ Авто-сохранение после паузы...', 'autopause');
        } else {
            addLog('📊 Формирование частичного файла...', 'cancel');
        }
        
        const items = collectedItems;
        const folders = items.filter(item => item.endsWith('/'));
        const files = items.filter(item => !item.endsWith('/'));
        
        updateProgress(isPartial ? '⏹ Сбор частичных данных...' : 'Сбор статистики...', 98, folders.length, files.length, (Date.now() - startTime) / 1000);
        
        let content = `папок: ${folders.length}\n`;
        content += `файлов: ${files.length}\n`;
        
        if (isPartial) {
            content += `\n⚠️ ВНИМАНИЕ: Файл НЕПОЛНЫЙ! Процесс был `;
            if (isError) {
                content += `прерван из-за критической ошибки.\n`;
                content += `❌ Ошибка: ${errorMessage}\n`;
            } else if (isAutoSave) {
                content += `автоматически приостановлен.\n`;
            } else {
                content += `отменен пользователем.\n`;
            }
            content += `Открыто папок до остановки: ${openedFolders}\n`;
            content += `Всего найдено папок в дереве: ${folders.length}\n`;
            if (lastOpenedFolder) {
                content += `📂 ПОСЛЕДНЯЯ ОТКРЫТАЯ ПАПКА: ${lastOpenedFolder}\n`;
            }
            if (isAutoSave || isError) {
                content += `🔄 Продолжайте с этого файла после обновления страницы\n`;
            }
            content += `\n`;
        }
        
        content += items.join('\n');
        
        const repoName = getRepoName();
        let fileName;
        if (isError) {
            fileName = `${repoName}_files_error_${new Date().toISOString().slice(0,19).replace(/[:-]/g, '')}.txt`;
        } else if (isAutoSave) {
            fileName = `${repoName}_files_partial_${openedFolders}.txt`;
        } else {
            fileName = isPartial ? `${repoName}_files_partial.txt` : `${repoName}_files.txt`;
        }
        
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
                if (isError) {
                    cancelBtn.textContent = '🚨 ОШИБКА (файл сохранен)';
                    cancelBtn.className = 'cancel-btn cancelled';
                } else if (isPartial) {
                    cancelBtn.textContent = isAutoSave ? '⏸️ Сохранено' : '✅ Отменено (файл сохранен)';
                    cancelBtn.className = 'cancel-btn cancelled';
                } else {
                    cancelBtn.textContent = '✅ Готово';
                    cancelBtn.className = 'cancel-btn cancelled';
                }
                cancelBtn.disabled = true;
            }
            
            if (isError) {
                const errorBadge = document.getElementById('githubcopy-error-badge');
                if (errorBadge) {
                    errorBadge.style.display = 'block';
                }
            }
            
            if (isError) {
                addLog(`🚨 Файл "${fileName}" сохранен после ошибки`, 'error');
                updateProgress(`🚨 ОШИБКА! Файл сохранен. ${files.length} файлов, ${folders.length} папок`, 100, folders.length, files.length, elapsed);
                console.log(`🚨 КРИТИЧЕСКАЯ ОШИБКА: сохранено ${files.length} файлов, ${folders.length} папок`);
                console.log(`📂 Последняя открытая папка: ${lastOpenedFolder}`);
                console.log(`❌ Ошибка: ${errorMessage}`);
            } else if (isAutoSave) {
                addLog(`⏸️ Файл "${fileName}" сохранен (авто-пауза)`, 'autopause');
                updateProgress(`⏸️ ПАУЗА! Файл сохранен. Обновите страницу.`, 100, folders.length, files.length, elapsed);
                console.log(`⏸️ АВТО-ПАУЗА: сохранено ${files.length} файлов, ${folders.length} папок`);
                console.log(`📂 Последняя открытая папка: ${lastOpenedFolder}`);
                console.log(`🔄 Обновите страницу и загрузите файл "${fileName}" для продолжения`);
                showPostPauseInstructions();
            } else if (isPartial) {
                addLog(`⚠️ Файл "${fileName}" сохранен (НЕПОЛНЫЙ!)`, 'cancel');
                updateProgress(`⚠️ НЕПОЛНЫЙ файл! ${files.length} файлов, ${folders.length} папок`, 100, folders.length, files.length, elapsed);
                console.log(`📂 Последняя открытая папка: ${lastOpenedFolder}`);
            } else {
                addLog(`✅ Файл "${fileName}" скачан!`, 'success');
                updateProgress(`✅ Готово! ${files.length} файлов, ${folders.length} папок`, 100, folders.length, files.length, elapsed);
            }
            
            console.log(`✅ Файл "${fileName}" скачан!`);
            console.log(`📊 Папок: ${folders.length}, Файлов: ${files.length}`);
            console.log(`📂 Открыто папок: ${openedFolders}`);
            console.log(`⏱ Время: ${Math.round(elapsed)}с`);
            console.log(`⚡ Режим: ${modes[currentMode].label}`);
            
            const closeDelay = isError ? 15000 : 10000;
            setTimeout(() => {
                closeProgressUI();
            }, closeDelay);
            
        } catch (error) {
            console.error('❌ Ошибка при скачивании:', error);
            addLog(`❌ Ошибка при сохранении: ${error.message}`, 'error');
            updateProgress('❌ Ошибка!', 0, 0, 0, 0);
            setTimeout(closeProgressUI, 3000);
        }
        
        isProcessing = false;
        isCancelled = false;
        isResumeMode = false;
        savedData = null;
    }

    function showPostPauseInstructions() {
        const container = document.createElement('div');
        container.id = 'githubcopy-postpause';
        container.style.cssText = `
            position: fixed;
            top: 50%;
            left: 50%;
            transform: translate(-50%, -50%);
            background: #24292e;
            color: #ffffff;
            padding: 32px 40px;
            border-radius: 12px;
            z-index: 10003;
            box-shadow: 0 16px 64px rgba(0,0,0,0.5);
            min-width: 400px;
            max-width: 500px;
            animation: slideIn 0.3s ease-out;
            text-align: center;
        `;

        container.innerHTML = `
            <div style="font-size: 48px; margin-bottom: 16px;">🔄</div>
            <h3 style="margin: 0 0 12px 0; color: #ffffff; font-size: 20px;">Готово к продолжению!</h3>
            <p style="color: #8b949e; font-size: 14px; margin-bottom: 8px;">
                Файл сохранен с <strong style="color: #58a6ff;">${collectedFiles}</strong> файлами и <strong style="color: #f0883e;">${collectedFolders}</strong> папками.
            </p>
            <p style="color: #8b949e; font-size: 13px; margin-bottom: 16px;">
                <strong>Следующие шаги:</strong><br>
                1. Обновите страницу (F5)<br>
                2. Нажмите "📂 Собрать файлы"<br>
                3. Загрузите только что сохраненный файл<br>
                4. Нажмите "Продолжить"
            </p>
            <button id="githubcopy-postpause-close" style="
                padding: 8px 20px;
                background: #2ea043;
                color: white;
                border: none;
                border-radius: 6px;
                cursor: pointer;
                font-size: 13px;
                font-weight: 500;
            ">✅ Понятно, обновлю страницу</button>
        `;

        document.body.appendChild(container);

        document.getElementById('githubcopy-postpause-close').addEventListener('click', () => {
            container.remove();
        });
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
            console.log('🖱️ Кнопка нажата!');
            if (!isProcessing) {
                createLoadFileUI();
            } else {
                console.log('⏳ Уже выполняется');
            }
        });

        const modeSelector = createModeSelector();
        wrapper.appendChild(button);
        wrapper.appendChild(modeSelector);
        targetContainer.appendChild(wrapper);
        console.log('✅ Кнопка GithubCopy добавлена');
    }

    function initialize() {
        console.log('🔄 initialize вызван');
        if (document.querySelector('[role="tree"]')) {
            console.log('✅ Дерево найдено, добавляем кнопку');
            addControlButton();
        } else {
            console.log('⚠️ Дерево не найдено');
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

    console.log('🔄 GithubCopy v0.30 загружен');
    console.log('📋 Доступные режимы:');
    console.log('  🐢 Медленный - для имитации человека');
    console.log('  ⚡ Средний - баланс скорости и естественности');
    console.log('  🚀 Быстрый - максимальная скорость');
    console.log(`⏸️ Авто-пауза после ${MAX_FOLDERS_PER_SESSION} папок для защиты от флуда`);
    console.log('📂 Открывает папки строго в порядке их появления в DOM');

})();