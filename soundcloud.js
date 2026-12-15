// ==UserScript==
// @name         SoundCloud Original Artwork Replacer & Span Copy Unlocker
// @namespace    http://tampermonkey.net/
// @version      1.3.0
// @description  Replaces SoundCloud artworks-*-*-t500x500.(jpg|png) with -original on span[style] elements and makes them right-clickable and copyable.
// @author       Gemini
// @match        *://soundcloud.com/*
// @match        *://*.soundcloud.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    const ARTWORK_URL_REGEX = /(https?:\/\/[^"'\s)]*?\/artworks-[A-Za-z0-9_-]+?)-t500x500(\.(?:jpg|png))(\?[^"'\s)]*|#[^"'\s)]*)?/i;
    const ANY_ARTWORK_URL_REGEX = /(https?:\/\/[^"'\s)]*?\/artworks-[A-Za-z0-9_-]+?-(?:t500x500|original))(\.(?:jpg|png))(\?[^"'\s)]*|#[^"'\s)]*)?/i;
    const ARTWORK_GLOBAL_REGEX = /(artworks-[A-Za-z0-9_-]+?)-t500x500(\.(?:jpg|png))(\?[^"'\s)]*|#[^"'\s)]*)?/gi;

    function toOriginalUrl(match, basePrefix, ext, suffix = '') {
        return `${basePrefix}-original${ext}${suffix}`;
    }

    function replaceInString(str) {
        if (!str || typeof str !== 'string') return str;
        ARTWORK_GLOBAL_REGEX.lastIndex = 0;
        return str.replace(ARTWORK_GLOBAL_REGEX, toOriginalUrl);
    }

    function getOriginalArtworkUrl(span) {
        if (!(span instanceof Element)) return null;
        const rawBg =
            (span.style && span.style.backgroundImage) ||
            span.getAttribute('style') ||
            getComputedStyle(span).backgroundImage ||
            '';
        const upgraded = replaceInString(rawBg);
        const match = upgraded.match(ANY_ARTWORK_URL_REGEX);
        return match ? match[0] : null;
    }

    function unlockSpanAndAncestors(span) {
        let current = span;
        let depth = 0;
        while (current && current !== document.body && depth < 5) {
            current.style.setProperty('pointer-events', 'auto', 'important');
            current.style.setProperty('user-select', 'auto', 'important');
            current.style.setProperty('-webkit-user-select', 'auto', 'important');
            current.removeAttribute('oncontextmenu');
            current.removeAttribute('onselectstart');
            current.removeAttribute('ondragstart');
            current.removeAttribute('oncopy');
            current = current.parentElement;
            depth++;
        }
    }

    function processSpanArtwork(span) {
        if (!(span instanceof HTMLSpanElement)) return;

        // Upgrade inline style attribute and style.backgroundImage
        const rawStyleAttr = span.getAttribute('style');
        if (rawStyleAttr && ARTWORK_GLOBAL_REGEX.test(rawStyleAttr)) {
            span.setAttribute('style', replaceInString(rawStyleAttr));
        }

        if (span.style && span.style.backgroundImage) {
            const upgradedBg = replaceInString(span.style.backgroundImage);
            if (upgradedBg !== span.style.backgroundImage) {
                span.style.backgroundImage = upgradedBg;
            }
        }

        const originalUrl = getOriginalArtworkUrl(span);
        if (!originalUrl) return;

        unlockSpanAndAncestors(span);

        const computedPos = getComputedStyle(span).position;
        if (computedPos === 'static') {
            span.style.position = 'relative';
        }

        let img = span.querySelector('img[data-sc-artwork-copy-layer="1"]');
        if (!img) {
            img = document.createElement('img');
            img.dataset.scArtworkCopyLayer = '1';
            img.alt = 'Artwork';
            img.decoding = 'async';
            img.style.cssText = `
                position: absolute !important;
                top: 0 !important;
                left: 0 !important;
                width: 100% !important;
                height: 100% !important;
                opacity: 0.002 !important;
                z-index: 9999 !important;
                pointer-events: auto !important;
                user-select: auto !important;
                -webkit-user-select: auto !important;
                cursor: context-menu !important;
            `;
            span.appendChild(img);
        }

        if (img.src !== originalUrl) {
            img.src = originalUrl;
        }
    }

    function scanSpans(root) {
        if (!root) return;
        if (root instanceof HTMLSpanElement) {
            processSpanArtwork(root);
        }
        if (typeof root.querySelectorAll === 'function') {
            const spans = root.querySelectorAll('span[style*="artworks-"], span[style*="background-image"], span.sc-artwork');
            for (const span of spans) {
                processSpanArtwork(span);
            }
        }
    }

    // Allow contextmenu on span artwork layers without blocking native browser menu
    document.addEventListener(
        'contextmenu',
        (event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;
            const span = target.closest('span[style*="artworks-"], span[style*="background-image"], span.sc-artwork');
            if (span instanceof HTMLSpanElement) {
                processSpanArtwork(span);
            }
        },
        true
    );

    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            if (mutation.type === 'childList') {
                for (const node of mutation.addedNodes) {
                    if (node instanceof Element) {
                        scanSpans(node);
                    }
                }
            } else if (mutation.type === 'attributes' && mutation.attributeName === 'style') {
                const target = mutation.target;
                if (target instanceof HTMLSpanElement && target.dataset.scArtworkCopyLayer !== '1') {
                    processSpanArtwork(target);
                }
            }
        }
    });

    scanSpans(document.body || document.documentElement);
    observer.observe(document.body || document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['style']
    });
})();
