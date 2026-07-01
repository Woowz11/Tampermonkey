// ==UserScript==
// @name         Разрешить выделение и копирование (MTI)
// @namespace    http://tampermonkey.net/
// @version      1.4
// @description  Разрешает выделять любой текст и копировать на указанных сайтах
// @author       Anonim
// @match        https://lms.mti.moscow/*
// @grant        none
// ==/UserScript==

(function() {
    'use strict';

    // ========== НАСТРОЙКИ ==========
    // Добавьте сюда селекторы элементов, которые нужно разблокировать
    // Если оставить пустым - будет применено ко всей странице
    const TARGET_SELECTORS = [
        // 'body',           // вся страница
        // '.content',       // класс .content
        // '#main-text',     // id main-text
        // 'article',        // тег article
        // 'div[class*="text"]' // все div с классом содержащим "text"
    ];
    // ================================

    // Функция для разблокировки элементов
    function unlockElements(selector) {
        const elements = selector ? document.querySelectorAll(selector) : [document.body];

        elements.forEach(el => {
            if (!el) return;

            // Удаляем атрибуты, запрещающие выделение
            el.removeAttribute('unselectable');
            el.removeAttribute('onselectstart');
            el.removeAttribute('oncopy');
            el.removeAttribute('oncut');
            el.removeAttribute('ondrag');
            el.removeAttribute('ondrop');

            // Удаляем стили, запрещающие выделение
            el.style.userSelect = 'auto';
            el.style.webkitUserSelect = 'auto';
            el.style.mozUserSelect = 'auto';
            el.style.msUserSelect = 'auto';
            el.style.userSelect = 'auto';
            el.style.webkitTouchCallout = 'default';

            // Удаляем классы, которые могут блокировать выделение
            el.classList.remove('no-select', 'nocopy', 'unselectable');
        });
    }

    // Основная функция разблокировки
    function unlockPage() {
        // 1. Применяем к глобальным стилям
        const style = document.createElement('style');
        style.textContent = `
            * {
                user-select: auto !important;
                -webkit-user-select: auto !important;
                -moz-user-select: auto !important;
                -ms-user-select: auto !important;
                -webkit-touch-callout: default !important;
                -webkit-user-drag: auto !important;
            }
            body {
                user-select: auto !important;
                -webkit-user-select: auto !important;
            }
            img, iframe, video, audio {
                -webkit-user-drag: auto !important;
                pointer-events: auto !important;
            }
        `;
        document.head.appendChild(style);

        // 2. Разблокируем конкретные элементы
        if (TARGET_SELECTORS.length === 0) {
            // Если селекторы не указаны - разблокируем всё
            unlockElements('*');
        } else {
            // Иначе разблокируем только указанные элементы
            TARGET_SELECTORS.forEach(selector => {
                unlockElements(selector);
            });
        }

        // 3. Перехватываем и отменяем события, которые блокируют копирование
        document.addEventListener('copy', function(e) {
            // Разрешаем копирование
            e.stopPropagation();
        }, true);

        document.addEventListener('cut', function(e) {
            e.stopPropagation();
        }, true);

        document.addEventListener('selectstart', function(e) {
            e.stopPropagation();
        }, true);

        document.addEventListener('contextmenu', function(e) {
            // Если нужно разрешить контекстное меню (правую кнопку)
             e.stopPropagation();
        }, true);

        // 4. Удаляем обработчики событий с элементов
        function removeEventListeners(el) {
            if (!el) return;

            // Клонируем и заменяем элемент, чтобы удалить все обработчики
            // (осторожно, может сломать некоторые сайты)
            // const clone = el.cloneNode(true);
            // el.parentNode?.replaceChild(clone, el);
        }
    }

    // Запускаем после загрузки DOM
    if (document.readyState === 'loading') {
        document.addEventListener('DOMContentLoaded', unlockPage);
    } else {
        unlockPage();
    }

    // Запускаем повторно для динамически загружаемого контента
    const observer = new MutationObserver(function(mutations) {
        // Проверяем, не появились ли новые элементы
        let shouldUpdate = false;
        if (TARGET_SELECTORS.length === 0) {
            shouldUpdate = true;
        } else {
            for (const mutation of mutations) {
                if (mutation.addedNodes.length > 0) {
                    shouldUpdate = true;
                    break;
                }
            }
        }

        if (shouldUpdate) {
            setTimeout(unlockPage, 200);
        }
    });

    observer.observe(document.body, {
        childList: true,
        subtree: true
    });

    console.log('[Copy Unlocker] Плагин активирован');
})();