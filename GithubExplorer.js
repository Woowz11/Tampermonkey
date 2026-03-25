// ==UserScript==
// @name         GitExplorer
// @namespace    http://tampermonkey.net/
// @version      2026-03-24
// @description  Help me please
// @match        https://github.com/*
// @match        https://raw.githubusercontent.com/*
// @run-at       document-end
// @grant        none
// ==/UserScript==

(function () {
    'use strict';

    let observer = null;

    function Work() {
        const element = document.querySelector(".CodeView-module__contentWrapper__cG2JH");

        if (element) {
            console.log("GitExplorer: элемент найден", element);
        } else {
            console.log("GitExplorer: элемент не найден");
        }
    }

    function StartObserver() {
        // остановка старого observer
        if (observer) {
            observer.disconnect();
            observer = null;
        }

        observer = new MutationObserver(() => {
            Work();
        });

        observer.observe(document.body, {
            childList: true,
            subtree: true
        });

        // первый запуск
        Work();
    }

    function OnUrlChange() {
        console.log("URL changed:", location.href);
        StartObserver();
    }

    const originalPushState = history.pushState;
    history.pushState = function () {
        originalPushState.apply(this, arguments);
        OnUrlChange();
    };

    const originalReplaceState = history.replaceState;
    history.replaceState = function () {
        originalReplaceState.apply(this, arguments);
        OnUrlChange();
    };

    window.addEventListener("popstate", OnUrlChange);

    // первый запуск
    StartObserver();

})();