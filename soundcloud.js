// ==UserScript==
// @name         SoundCloud Original Artwork Replacer & Right-Click Unlocker
// @namespace    http://tampermonkey.net/
// @version      1.1.2
// @description  Replaces SoundCloud artworks-*-*-t500x500.(jpg|png) URLs (including sets/playlists) with -original and makes set/playlist artworks right-clickable & copyable just like single tracks.
// @author       Gemini
// @match        *://soundcloud.com/*
// @match        *://*.soundcloud.com/*
// @grant        none
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // Matches SoundCloud artwork URLs like:
    // https://i1.sndcdn.com/artworks-000123456789-abcdef-t500x500.jpg
    const ARTWORK_REGEX = /(artworks-[A-Za-z0-9_-]+?)-t500x500(\.(?:jpg|png))(\?[^"'\s)]*|#[^"'\s)]*)?/gi;
    const ARTWORK_CHECK_REGEX = /artworks-[A-Za-z0-9_-]+?-(?:t500x500|original)\.(?:jpg|png)/i;
    const ARTWORK_FULL_URL_REGEX = /https?:\/\/[^"'\s)]*?\/artworks-[A-Za-z0-9_-]+?-(?:t500x500|original)\.(?:jpg|png)(?:\?[^"'\s)]*|#[^"'\s)]*)?/i;

    function toOriginalUrl(match, basePrefix, ext, suffix = '') {
        return `${basePrefix}-original${ext}${suffix}`;
    }

    function replaceInString(str) {
        if (!str || typeof str !== 'string') return str;
        ARTWORK_REGEX.lastIndex = 0;
        return str.replace(ARTWORK_REGEX, toOriginalUrl);
    }

    function extractArtworkUrl(el) {
        if (!(el instanceof Element)) return null;

        const sources = [
            el.getAttribute('src'),
            el.getAttribute('href'),
            el.getAttribute('data-src'),
            el.getAttribute('style'),
            el.style && el.style.backgroundImage
        ];

        for (const src of sources) {
            if (!src) continue;
            const replaced = replaceInString(src);
            const match = replaced.match(ARTWORK_FULL_URL_REGEX);
            if (match) return match[0];
        }

        const computedBg = getComputedStyle(el).backgroundImage;
        if (computedBg && computedBg !== 'none') {
            const replaced = replaceInString(computedBg);
            const match = replaced.match(ARTWORK_FULL_URL_REGEX);
            if (match) return match[0];
        }

        return null;
    }

    /**
     * Checks if an element or any ancestor/descendant references SoundCloud artwork,
     * including set/playlist cards and track items inside sets.
     */
    function isArtworkRelated(el) {
        if (!(el instanceof Element)) return false;

        const attrs = ['src', 'srcset', 'data-src', 'data-srcset', 'href', 'style'];
        for (const attr of attrs) {
            const val = el.getAttribute(attr);
            if (val && ARTWORK_CHECK_REGEX.test(val)) return true;
        }

        const inlineBg = el.style && el.style.backgroundImage;
        if (inlineBg && ARTWORK_CHECK_REGEX.test(inlineBg)) return true;

        if (
            el.closest(
                '[class*="artwork"], [class*="image"], [class*="sc-artwork"], [class*="playlist"], [class*="set"], .trackList__item, .listenArtworkWrapper'
            )
        ) {
            return true;
        }

        return Boolean(
            el.querySelector &&
                el.querySelector('img[src*="artworks-"], [style*="artworks-"], span.sc-artwork')
        );
    }

    /**
     * Attaches a transparent, copyable <img> overlay inside artwork spans/containers
     * (including set/playlist cover wrappers where SoundCloud places hover overlays above the span)
     * so right-clicking behaves identically to a single-track artwork image.
     */
    function syncCopyableImageLayer(el) {
        if (!(el instanceof Element)) return;
        if (el.tagName === 'IMG') return;

        const artworkUrl = extractArtworkUrl(el);
        if (!artworkUrl) return;

        const computedPos = getComputedStyle(el).position;
        if (computedPos === 'static') {
            el.style.position = 'relative';
        }

        let copyImg = el.querySelector(':scope > img[data-sc-original-copy="1"]');
        if (!copyImg) {
            copyImg = document.createElement('img');
            copyImg.dataset.scOriginalCopy = '1';
            copyImg.alt = 'SoundCloud Artwork';
            copyImg.decoding = 'async';
            copyImg.style.cssText = `
                position: absolute !important;
                inset: 0 !important;
                width: 100% !important;
                height: 100% !important;
                object-fit: cover !important;
                opacity: 0.002 !important;
                z-index: 20 !important;
                pointer-events: auto !important;
                user-select: auto !important;
                -webkit-user-select: auto !important;
                -webkit-touch-callout: default !important;
            `;
            el.appendChild(copyImg);
        }

        if (copyImg.src !== artworkUrl) {
            copyImg.src = artworkUrl;
        }
    }

    /**
     * Allows native right-click, selection, dragging, and copying on artwork elements
     * and clears pointer-blocking overlays on set/playlist artwork wrappers.
     */
    function enableInteractions(el) {
        if (!(el instanceof Element)) return;

        el.style.setProperty('pointer-events', 'auto', 'important');
        el.style.setProperty('user-select', 'auto', 'important');
        el.style.setProperty('-webkit-user-select', 'auto', 'important');
        el.style.setProperty('-webkit-touch-callout', 'default', 'important');

        for (const handlerAttr of ['oncontextmenu', 'onselectstart', 'ondragstart', 'oncopy']) {
            if (el.hasAttribute(handlerAttr)) {
                el.removeAttribute(handlerAttr);
            }
        }

        // Unlock immediate parent wrapper (e.g., .image__full, .sc-artwork, .listenArtworkWrapper)
        const wrapper = el.closest('.sc-artwork, .image__full, .listenArtworkWrapper, [class*="artwork"]');
        if (wrapper && wrapper !== el) {
            wrapper.style.setProperty('pointer-events', 'auto', 'important');
            wrapper.style.setProperty('user-select', 'auto', 'important');
            wrapper.style.setProperty('-webkit-user-select', 'auto', 'important');
        }
    }

    /**
     * Updates artwork URLs and unlocks right-click / copying on artwork elements.
     */
    function updateElement(el) {
        if (!(el instanceof Element)) return;
        if (el.dataset && el.dataset.scOriginalCopy === '1') return;

        const attrs = ['src', 'srcset', 'data-src', 'data-srcset', 'href'];
        for (const attr of attrs) {
            if (!el.hasAttribute(attr)) continue;
            const currentVal = el.getAttribute(attr);
            const nextVal = replaceInString(currentVal);
            if (nextVal !== currentVal) {
                el.setAttribute(attr, nextVal);
            }
        }

        // Handle inline style attribute and style.backgroundImage (common on set/playlist spans)
        const rawStyleAttr = el.getAttribute('style');
        if (rawStyleAttr) {
            const nextStyleAttr = replaceInString(rawStyleAttr);
            if (nextStyleAttr !== rawStyleAttr) {
                el.setAttribute('style', nextStyleAttr);
            }
        }

        const inlineBg = el.style && el.style.backgroundImage;
        if (inlineBg) {
            const nextBg = replaceInString(inlineBg);
            if (nextBg !== inlineBg) {
                el.style.backgroundImage = nextBg;
            }
        }

        if (isArtworkRelated(el)) {
            enableInteractions(el);
            syncCopyableImageLayer(el);
        }
    }

    function scanTree(root) {
        if (!root) return;
        if (root instanceof Element) {
            updateElement(root);
        }
        if (typeof root.querySelectorAll === 'function') {
            const targets = root.querySelectorAll(
                [
                    'img',
                    'source',
                    'a',
                    'span',
                    'div',
                    '[style*="background-image"]',
                    '[style*="artworks-"]',
                    '[class*="artwork"]',
                    '[class*="sc-artwork"]',
                    '[class*="playlist"]',
                    '[class*="set"]',
                    '.trackList__item',
                    '.listenArtworkWrapper'
                ].join(', ')
            );
            for (const target of targets) {
                updateElement(target);
            }
        }
    }

    function injectUnlockStyles() {
        if (document.getElementById('sc-artwork-unlock-style')) return;
        const style = document.createElement('style');
        style.id = 'sc-artwork-unlock-style';
        style.textContent = `
            .sc-artwork,
            .sc-artwork span,
            .listenArtworkWrapper,
            .listenArtworkWrapper span,
            .image__full,
            [class*="artwork"] img,
            [class*="artwork"] span,
            [class*="playlist"] span[style*="artworks-"],
            [class*="set"] span[style*="artworks-"],
            .trackList__item span[style*="artworks-"],
            img[src*="sndcdn.com/artworks-"],
            span[style*="sndcdn.com/artworks-"] {
                pointer-events: auto !important;
                user-select: auto !important;
                -webkit-user-select: auto !important;
                -webkit-touch-callout: default !important;
            }

            /* Let right-clicks pass through decorative/hover masks on set & playlist covers */
            .listenArtworkWrapper .image__button,
            .sc-artwork .sc-artwork-placeholder,
            [class*="playlist"] .sound__coverArtOverlay,
            [class*="set"] .sound__coverArtOverlay {
                pointer-events: none !important;
            }
        `;
        (document.head || document.documentElement).appendChild(style);
    }

    // Ensure artwork right-click lands on the copyable layer and reaches the native browser context menu
    document.addEventListener(
        'contextmenu',
        (event) => {
            const target = event.target;
            if (!(target instanceof Element)) return;

            const artworkContainer = target.closest(
                'span[style*="artworks-"], div[style*="artworks-"], .sc-artwork, .listenArtworkWrapper, [class*="artwork"]'
            );

            if (artworkContainer) {
                enableInteractions(artworkContainer);
                const spanWithArt =
                    artworkContainer.matches('span[style*="artworks-"], div[style*="artworks-"]')
                        ? artworkContainer
                        : artworkContainer.querySelector('span[style*="artworks-"], div[style*="artworks-"]');

                if (spanWithArt) {
                    enableInteractions(spanWithArt);
                    syncCopyableImageLayer(spanWithArt);
                }
            }
        },
        true
    );

    const observer = new MutationObserver((mutations) => {
        for (const mutation of mutations) {
            if (mutation.type === 'childList') {
                for (const node of mutation.addedNodes) {
                    if (node instanceof Element) {
                        scanTree(node);
                    }
                }
            } else if (mutation.type === 'attributes') {
                updateElement(mutation.target);
            }
        }
    });

    function runPeriodicSetSweep() {
        scanTree(document.body || document.documentElement);
    }

    injectUnlockStyles();
    scanTree(document.body || document.documentElement);
    observer.observe(document.documentElement, {
        childList: true,
        subtree: true,
        attributes: true,
        attributeFilter: ['src', 'srcset', 'data-src', 'data-srcset', 'href', 'style']
    });

    // Re-scan periodically for virtualized/lazily hydrated set and playlist tracks
    setInterval(runPeriodicSetSweep, 1500);
})();
