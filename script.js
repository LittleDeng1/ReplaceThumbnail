// ==UserScript==
// @name         Ben Dodson Apple Music Artwork Finder - Custom Resolution & Quality
// @namespace    http://tampermonkey.net/
// @version      1.0.3
// @description  Adds an on-page control panel to adjust preview image/link resolution & quality in realtime and customize the 600px, 1000px, and High Resolution download links.
// @author       Gemini
// @match        *://bendodson.com/projects/apple-music-artwork-finder/*
// @match        *://*.bendodson.com/projects/apple-music-artwork-finder/*
// @grant        GM_getValue
// @grant        GM_setValue
// @run-at       document-idle
// ==/UserScript==

(function () {
    'use strict';

    // Default configuration
    const DEFAULTS = {
        previewSize: 600,
        previewQuality: 80,
        presetSize: 3000,
        presetQuality: 100,
        preset1000Size: 4000,
        preset1000Quality: 100,
        panelCollapsed: false
    };

    // Load saved settings safely
    const config = {
        previewSize: Number(GM_getValue('previewSize', DEFAULTS.previewSize)) || DEFAULTS.previewSize,
        previewQuality: Number(GM_getValue('previewQuality', DEFAULTS.previewQuality)) || DEFAULTS.previewQuality,
        presetSize: Number(GM_getValue('presetSize', DEFAULTS.presetSize)) || DEFAULTS.presetSize,
        presetQuality: Number(GM_getValue('presetQuality', DEFAULTS.presetQuality)) || DEFAULTS.presetQuality,
        preset1000Size: Number(GM_getValue('preset1000Size', DEFAULTS.preset1000Size)) || DEFAULTS.preset1000Size,
        preset1000Quality: Number(GM_getValue('preset1000Quality', DEFAULTS.preset1000Quality)) || DEFAULTS.preset1000Quality,
        panelCollapsed: Boolean(GM_getValue('panelCollapsed', DEFAULTS.panelCollapsed))
    };

    // Regex matching Apple Music MZStatic URL dimensions & quality (e.g., 600x600bb.jpg or 1000x1000bb-85.jpg)
    const MZSTATIC_REGEX = /(\/)(\d+x\d+bb(?:-\d+)?)(\.(?:jpg|jpeg|png|webp))$/i;

    /**
     * Rewrites an Apple Music image URL with custom square dimensions and JPEG quality.
     */
    function buildCustomUrl(originalUrl, size, quality) {
        if (!originalUrl || !MZSTATIC_REGEX.test(originalUrl)) return originalUrl;
        const safeSize = Math.max(50, Math.min(10000, parseInt(size, 10) || 600));
        const safeQuality = Math.max(1, Math.min(100, parseInt(quality, 10) || 80));
        return originalUrl.replace(MZSTATIC_REGEX, `$1${safeSize}x${safeSize}bb-${safeQuality}$3`);
    }

    /**
     * Updates all rendered artwork cards on the page.
     */
    function updateAllArtwork() {
        // 1. Setting 1 (Realtime): Update preview <img> src AND <a class="music-album-card-preview" href="...">
        const images = document.querySelectorAll('img');
        images.forEach((img) => {
            if (!img.dataset.origSrc && MZSTATIC_REGEX.test(img.src)) {
                img.dataset.origSrc = img.src;
            }
            if (img.dataset.origSrc) {
                const newSrc = buildCustomUrl(img.dataset.origSrc, config.previewSize, config.previewQuality);
                if (img.src !== newSrc) {
                    img.src = newSrc;
                }
            }
        });

        const previewLinks = document.querySelectorAll('a.music-album-card-preview');
        previewLinks.forEach((link) => {
            if (!link.dataset.origHref && MZSTATIC_REGEX.test(link.href)) {
                link.dataset.origHref = link.href;
            }
            if (link.dataset.origHref) {
                const newHref = buildCustomUrl(link.dataset.origHref, config.previewSize, config.previewQuality);
                if (link.href !== newHref) {
                    link.href = newHref;
                }
            }
        });

        // 2 & 3. Update "600px" and "1000px" preset download links (excluding a.music-album-card-preview)
        const links = document.querySelectorAll('a:not(.music-album-card-preview)');
        links.forEach((link) => {
            const text = link.textContent.trim();
            const is600Link = /^600px$/i.test(text) || link.dataset.presetType === '600';
            const is1000Link = /^1000px$/i.test(text) || link.dataset.presetType === '1000';

            if ((is600Link || is1000Link) && (MZSTATIC_REGEX.test(link.href) || link.dataset.origHref)) {
                if (!link.dataset.origHref) {
                    link.dataset.origHref = link.href;
                }

                if (is600Link) {
                    link.dataset.presetType = '600';
                    const newHref = buildCustomUrl(link.dataset.origHref, config.presetSize, config.presetQuality);
                    if (link.href !== newHref) {
                        link.href = newHref;
                    }
                    const newLabel = `${config.presetSize}px (Q${config.presetQuality})`;
                    if (link.textContent !== newLabel) {
                        link.textContent = newLabel;
                    }
                } else if (is1000Link) {
                    link.dataset.presetType = '1000';
                    const newHref = buildCustomUrl(link.dataset.origHref, config.preset1000Size, config.preset1000Quality);
                    if (link.href !== newHref) {
                        link.href = newHref;
                    }
                    const newLabel = `${config.preset1000Size}px (Q${config.preset1000Quality})`;
                    if (link.textContent !== newLabel) {
                        link.textContent = newLabel;
                    }
                }
            }
        });

        // 4. Rename "High Resolution" links/buttons to "Max Res-Q100"
        const allElements = document.querySelectorAll('a, button, span');
        allElements.forEach((el) => {
            const text = el.textContent.trim();
            if (/^High Resolution$/i.test(text) || el.dataset.isHighResLabel === 'true') {
                el.dataset.isHighResLabel = 'true';
                if (el.textContent !== 'Max Res-Q100') {
                    el.textContent = 'Max Res-Q100';
                }
            }
        });
    }

    /**
     * Injects the floating UI panel for controlling settings in realtime.
     */
    function createControlPanel() {
        if (document.getElementById('am-artwork-customizer')) return;

        const panel = document.createElement('div');
        panel.id = 'am-artwork-customizer';
        panel.style.cssText = `
            position: fixed;
            bottom: 20px;
            right: 20px;
            width: 310px;
            max-height: 88vh;
            overflow-y: auto;
            background: #1c1c1e;
            color: #f5f5f7;
            border: 1px solid #38383a;
            border-radius: 12px;
            box-shadow: 0 10px 30px rgba(0, 0, 0, 0.45);
            font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
            font-size: 13px;
            z-index: 999999;
            transition: opacity 0.2s ease;
        `;

        panel.innerHTML = `
            <div id="am-panel-header" style="
                display: flex;
                justify-content: space-between;
                align-items: center;
                padding: 10px 14px;
                background: #2c2c2e;
                cursor: pointer;
                user-select: none;
                border-bottom: 1px solid #38383a;
                position: sticky;
                top: 0;
                z-index: 1;
            ">
                <strong style="font-size: 13px; color: #fa243c;">Artwork Resolution & Quality</strong>
                <span id="am-panel-toggle" style="font-size: 12px; color: #aeaeb2;">${config.panelCollapsed ? '▲' : '▼'}</span>
            </div>

            <div id="am-panel-body" style="padding: 14px; display: ${config.panelCollapsed ? 'none' : 'block'};">
                <!-- Section 1: Realtime Preview -->
                <div style="margin-bottom: 12px;">
                    <div style="font-weight: 600; margin-bottom: 8px; color: #ffffff;">1. Preview Image & Link (Realtime)</div>

                    <label style="display: block; margin-bottom: 4px; color: #aeaeb2;">Resolution (px)</label>
                    <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                        <input type="range" id="am-prev-size-slider" min="50" max="10000" step="50" value="${config.previewSize}" style="flex: 1; accent-color: #fa243c;">
                        <input type="number" id="am-prev-size-input" min="50" max="10000" step="10" value="${config.previewSize}" style="width: 68px; background: #2c2c2e; color: #fff; border: 1px solid #48484a; border-radius: 6px; padding: 4px 6px;">
                    </div>

                    <label style="display: block; margin-bottom: 4px; color: #aeaeb2;">Quality (1–100)</label>
                    <div style="display: flex; gap: 8px; align-items: center;">
                        <input type="range" id="am-prev-qual-slider" min="1" max="100" step="1" value="${config.previewQuality}" style="flex: 1; accent-color: #fa243c;">
                        <input type="number" id="am-prev-qual-input" min="1" max="100" step="1" value="${config.previewQuality}" style="width: 68px; background: #2c2c2e; color: #fff; border: 1px solid #48484a; border-radius: 6px; padding: 4px 6px;">
                    </div>
                </div>

                <hr style="border: 0; border-top: 1px solid #38383a; margin: 12px 0;">

                <!-- Section 2: 600px Button Replacement -->
                <div style="margin-bottom: 12px;">
                    <div style="font-weight: 600; margin-bottom: 8px; color: #ffffff;">2. Replace "600px" Button Preset</div>

                    <label style="display: block; margin-bottom: 4px; color: #aeaeb2;">Preset Resolution (px)</label>
                    <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                        <input type="range" id="am-pres-size-slider" min="50" max="10000" step="50" value="${config.presetSize}" style="flex: 1; accent-color: #fa243c;">
                        <input type="number" id="am-pres-size-input" min="50" max="10000" step="10" value="${config.presetSize}" style="width: 68px; background: #2c2c2e; color: #fff; border: 1px solid #48484a; border-radius: 6px; padding: 4px 6px;">
                    </div>

                    <label style="display: block; margin-bottom: 4px; color: #aeaeb2;">Preset Quality (1–100)</label>
                    <div style="display: flex; gap: 8px; align-items: center;">
                        <input type="range" id="am-pres-qual-slider" min="1" max="100" step="1" value="${config.presetQuality}" style="flex: 1; accent-color: #fa243c;">
                        <input type="number" id="am-pres-qual-input" min="1" max="100" step="1" value="${config.presetQuality}" style="width: 68px; background: #2c2c2e; color: #fff; border: 1px solid #48484a; border-radius: 6px; padding: 4px 6px;">
                    </div>
                </div>

                <hr style="border: 0; border-top: 1px solid #38383a; margin: 12px 0;">

                <!-- Section 3: 1000px Button Replacement -->
                <div style="margin-bottom: 12px;">
                    <div style="font-weight: 600; margin-bottom: 8px; color: #ffffff;">3. Replace "1000px" Button Preset</div>

                    <label style="display: block; margin-bottom: 4px; color: #aeaeb2;">Preset Resolution (px)</label>
                    <div style="display: flex; gap: 8px; align-items: center; margin-bottom: 8px;">
                        <input type="range" id="am-pres1000-size-slider" min="50" max="10000" step="50" value="${config.preset1000Size}" style="flex: 1; accent-color: #fa243c;">
                        <input type="number" id="am-pres1000-size-input" min="50" max="10000" step="10" value="${config.preset1000Size}" style="width: 68px; background: #2c2c2e; color: #fff; border: 1px solid #48484a; border-radius: 6px; padding: 4px 6px;">
                    </div>

                    <label style="display: block; margin-bottom: 4px; color: #aeaeb2;">Preset Quality (1–100)</label>
                    <div style="display: flex; gap: 8px; align-items: center;">
                        <input type="range" id="am-pres1000-qual-slider" min="1" max="100" step="1" value="${config.preset1000Quality}" style="flex: 1; accent-color: #fa243c;">
                        <input type="number" id="am-pres1000-qual-input" min="1" max="100" step="1" value="${config.preset1000Quality}" style="width: 68px; background: #2c2c2e; color: #fff; border: 1px solid #48484a; border-radius: 6px; padding: 4px 6px;">
                    </div>
                </div>

                <div style="display: flex; justify-content: flex-end;">
                    <button id="am-reset-btn" type="button" style="
                        background: #3a3a3c;
                        color: #f5f5f7;
                        border: none;
                        border-radius: 6px;
                        padding: 5px 10px;
                        font-size: 12px;
                        cursor: pointer;
                    ">Reset Defaults</button>
                </div>
            </div>
        `;

        document.body.appendChild(panel);

        // Collapse / Expand handler
        const header = document.getElementById('am-panel-header');
        const body = document.getElementById('am-panel-body');
        const toggleIcon = document.getElementById('am-panel-toggle');

        header.addEventListener('click', () => {
            config.panelCollapsed = !config.panelCollapsed;
            body.style.display = config.panelCollapsed ? 'none' : 'block';
            toggleIcon.textContent = config.panelCollapsed ? '▲' : '▼';
            GM_setValue('panelCollapsed', config.panelCollapsed);
        });

        // Helper to bind a slider + number input pair cleanly
        function bindControlPair(sliderId, inputId, configKey, min, max) {
            const slider = document.getElementById(sliderId);
            const input = document.getElementById(inputId);

            slider.addEventListener('input', () => {
                const val = Number(slider.value);
                input.value = val;
                config[configKey] = val;
                GM_setValue(configKey, val);
                updateAllArtwork();
            });

            input.addEventListener('input', () => {
                let val = parseInt(input.value, 10);
                if (isNaN(val)) return;
                val = Math.max(min, Math.min(max, val));
                slider.value = Math.min(Number(slider.max), Math.max(Number(slider.min), val));
                config[configKey] = val;
                GM_setValue(configKey, val);
                updateAllArtwork();
            });

            input.addEventListener('blur', () => {
                let val = parseInt(input.value, 10);
                if (isNaN(val)) val = config[configKey];
                val = Math.max(min, Math.min(max, val));
                input.value = val;
                config[configKey] = val;
                GM_setValue(configKey, val);
                updateAllArtwork();
            });
        }

        bindControlPair('am-prev-size-slider', 'am-prev-size-input', 'previewSize', 50, 10000);
        bindControlPair('am-prev-qual-slider', 'am-prev-qual-input', 'previewQuality', 1, 100);
        bindControlPair('am-pres-size-slider', 'am-pres-size-input', 'presetSize', 50, 10000);
        bindControlPair('am-pres-qual-slider', 'am-pres-qual-input', 'presetQuality', 1, 100);
        bindControlPair('am-pres1000-size-slider', 'am-pres1000-size-input', 'preset1000Size', 50, 10000);
        bindControlPair('am-pres1000-qual-slider', 'am-pres1000-qual-input', 'preset1000Quality', 1, 100);

        // Reset button
        document.getElementById('am-reset-btn').addEventListener('click', () => {
            Object.assign(config, {
                previewSize: DEFAULTS.previewSize,
                previewQuality: DEFAULTS.previewQuality,
                presetSize: DEFAULTS.presetSize,
                presetQuality: DEFAULTS.presetQuality,
                preset1000Size: DEFAULTS.preset1000Size,
                preset1000Quality: DEFAULTS.preset1000Quality
            });

            document.getElementById('am-prev-size-slider').value = config.previewSize;
            document.getElementById('am-prev-size-input').value = config.previewSize;
            document.getElementById('am-prev-qual-slider').value = config.previewQuality;
            document.getElementById('am-prev-qual-input').value = config.previewQuality;

            document.getElementById('am-pres-size-slider').value = config.presetSize;
            document.getElementById('am-pres-size-input').value = config.presetSize;
            document.getElementById('am-pres-qual-slider').value = config.presetQuality;
            document.getElementById('am-pres-qual-input').value = config.presetQuality;

            document.getElementById('am-pres1000-size-slider').value = config.preset1000Size;
            document.getElementById('am-pres1000-size-input').value = config.preset1000Size;
            document.getElementById('am-pres1000-qual-slider').value = config.preset1000Quality;
            document.getElementById('am-pres1000-qual-input').value = config.preset1000Quality;

            GM_setValue('previewSize', config.previewSize);
            GM_setValue('previewQuality', config.previewQuality);
            GM_setValue('presetSize', config.presetSize);
            GM_setValue('presetQuality', config.presetQuality);
            GM_setValue('preset1000Size', config.preset1000Size);
            GM_setValue('preset1000Quality', config.preset1000Quality);

            updateAllArtwork();
        });
    }

    // Watch for dynamically loaded search results via AJAX
    const observer = new MutationObserver((mutations) => {
        let shouldUpdate = false;
        for (const mutation of mutations) {
            if (mutation.addedNodes.length > 0) {
                shouldUpdate = true;
                break;
            }
        }
        if (shouldUpdate) {
            updateAllArtwork();
        }
    });

    // Initialize
    createControlPanel();
    updateAllArtwork();
    observer.observe(document.body, { childList: true, subtree: true });
})();
