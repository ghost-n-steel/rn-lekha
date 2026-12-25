"use strict";
/**
 * Web-only imperative DOM portal for the inline `/`, `@`, `#` / `[[` menu.
 * Mounted directly on `document.body` so the popup escapes compact/overflow-hidden
 * iframe containers without using a React Native Web `<Modal>` (which traps focus).
 *
 * Intentionally avoids importing `react-dom` so Metro Android/iOS and tsc stay clean.
 */
Object.defineProperty(exports, "__esModule", { value: true });
exports.createWebInlineMenuHost = createWebInlineMenuHost;
const HOST_ATTR = 'data-lekha-inline-menu-host';
function getSectionOrder(mode) {
    if (mode === 'mention')
        return ['Mention member'];
    if (mode === 'wikilink')
        return ['Link note / page'];
    return ['Basic blocks', 'Blocks', 'Media'];
}
function getEmptyMessage(mode) {
    if (mode === 'mention')
        return 'No matching members';
    if (mode === 'wikilink')
        return 'No matching pages';
    return 'No matching blocks';
}
function resolveAnchorElement(anchorRef) {
    if (!anchorRef)
        return null;
    if (typeof HTMLElement !== 'undefined' && anchorRef instanceof HTMLElement) {
        return anchorRef;
    }
    if (typeof anchorRef.getDOMNode === 'function') {
        return anchorRef.getDOMNode();
    }
    return null;
}
function createWebInlineMenuHost(callbacks) {
    if (typeof document === 'undefined' || typeof window === 'undefined') {
        return {
            update: () => { },
            destroy: () => { },
        };
    }
    let rootEl = null;
    let cardEl = null;
    let scrollEl = null;
    let tooltipEl = null;
    let activeState = null;
    let activeAnchorEl = null;
    let activeIsDark = false;
    let listenersAttached = false;
    let lastListKey = '';
    let lastRenderedIsDark = null;
    let lastSelectedIdx = -1;
    let pendingHoverIdx = null;
    let callbacksRef = callbacks;
    const positionElements = () => {
        if (!rootEl || !cardEl || !activeState?.open)
            return;
        const winW = window.innerWidth || 800;
        const winH = window.innerHeight || 600;
        const editorRect = activeAnchorEl?.getBoundingClientRect() ?? {
            left: 0,
            top: 0,
            right: winW,
            bottom: winH,
            width: winW,
            height: winH,
        };
        const caretX = editorRect.left + (activeState.caretRect?.caretLeft ?? activeState.caretRect?.left ?? 24);
        const caretTop = editorRect.top + (activeState.caretRect?.top ?? 24);
        const caretBottom = editorRect.top + (activeState.caretRect?.bottom ?? 48);
        const menuWidth = Math.min(296, Math.max(220, winW - 16));
        cardEl.style.width = `${menuWidth}px`;
        const spaceBelow = Math.max(0, winH - caretBottom - 10);
        const spaceAbove = Math.max(0, caretTop - 10);
        const openAbove = spaceBelow < 220 && spaceAbove > spaceBelow;
        const availableHeight = openAbove ? spaceAbove : spaceBelow;
        const maxListHeight = Math.min(292, Math.max(110, availableHeight - 52));
        const curScrollEl = scrollEl ?? cardEl.querySelector('[data-lekha-scroll]');
        if (curScrollEl) {
            curScrollEl.style.maxHeight = `${maxListHeight}px`;
        }
        const left = Math.max(8, Math.min(caretX, winW - menuWidth - 8));
        cardEl.style.left = `${left}px`;
        if (openAbove) {
            cardEl.style.top = '';
            cardEl.style.bottom = `${Math.max(8, winH - caretTop + 6)}px`;
        }
        else {
            cardEl.style.bottom = '';
            cardEl.style.top = `${Math.max(8, caretBottom + 6)}px`;
        }
        if (tooltipEl) {
            const tooltipWidth = 176;
            const canRight = left + menuWidth + 8 + tooltipWidth + 8 <= winW;
            const canLeft = left - 8 - tooltipWidth >= 8;
            const activeIdx = Math.min(Math.max(0, activeState.selectedIndex), Math.max(0, activeState.items.length - 1));
            const activeBtn = cardEl.querySelector(`[data-lekha-index="${activeIdx}"]`);
            if ((canRight || canLeft) && activeBtn && activeState.items[activeIdx]) {
                const scrollRect = (curScrollEl ?? cardEl).getBoundingClientRect();
                const btnRect = activeBtn.getBoundingClientRect();
                const isVisibleInScroll = btnRect.bottom > scrollRect.top + 4 && btnRect.top < scrollRect.bottom - 4;
                if (isVisibleInScroll) {
                    const minTop = Math.max(8, scrollRect.top);
                    const maxTop = Math.max(minTop, Math.min(scrollRect.bottom - 36, winH - 64));
                    tooltipEl.style.display = 'block';
                    tooltipEl.style.left = `${canRight ? left + menuWidth + 8 : left - tooltipWidth - 8}px`;
                    tooltipEl.style.top = `${Math.max(minTop, Math.min(btnRect.top, maxTop))}px`;
                    tooltipEl.textContent = activeState.items[activeIdx].description;
                }
                else {
                    tooltipEl.style.display = 'none';
                }
            }
            else {
                tooltipEl.style.display = 'none';
            }
        }
    };
    const handleViewportChange = () => {
        positionElements();
    };
    const handleWindowMouseDown = (event) => {
        if (!activeState?.open)
            return;
        const target = event.target;
        if (target && cardEl?.contains(target))
            return;
        if (target && activeAnchorEl?.contains(target))
            return;
        callbacksRef.onClose();
    };
    const detachListeners = () => {
        if (!listenersAttached)
            return;
        listenersAttached = false;
        window.removeEventListener('scroll', handleViewportChange, true);
        window.removeEventListener('resize', handleViewportChange);
        window.removeEventListener('mousedown', handleWindowMouseDown, true);
    };
    const attachListeners = () => {
        if (listenersAttached)
            return;
        listenersAttached = true;
        window.addEventListener('scroll', handleViewportChange, true);
        window.addEventListener('resize', handleViewportChange);
        window.addEventListener('mousedown', handleWindowMouseDown, true);
    };
    const removeRoot = () => {
        detachListeners();
        if (scrollEl) {
            scrollEl.removeEventListener('scroll', handleViewportChange);
        }
        if (rootEl && rootEl.parentNode) {
            rootEl.parentNode.removeChild(rootEl);
        }
        rootEl = null;
        cardEl = null;
        scrollEl = null;
        tooltipEl = null;
        lastListKey = '';
        lastRenderedIsDark = null;
        lastSelectedIdx = -1;
        pendingHoverIdx = null;
    };
    const applyButtonHighlight = (btn, isActive, menuHover) => {
        if (!btn)
            return;
        btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
        btn.style.border = `1.5px solid ${isActive ? '#3b82f6' : 'transparent'}`;
        btn.style.background = isActive ? menuHover : 'transparent';
    };
    const render = () => {
        if (!activeState || !activeState.open) {
            removeRoot();
            return;
        }
        const isDark = activeIsDark;
        const text = isDark ? '#f4f4f5' : '#09090b';
        const menuBg = isDark ? '#1f1f22' : '#ffffff';
        const menuBorder = isDark ? '#323236' : '#e2e8f0';
        const menuHover = isDark ? '#2b2b30' : '#f1f5f9';
        const menuMuted = isDark ? '#8e8e93' : '#64748b';
        const menuShadow = isDark
            ? '0 14px 36px rgba(0, 0, 0, 0.52)'
            : '0 12px 30px rgba(15, 23, 42, 0.14)';
        const fontFamily = '-apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif';
        const items = activeState.items || [];
        const safeSelected = Math.min(Math.max(0, activeState.selectedIndex || 0), Math.max(0, items.length - 1));
        const listKey = `${activeState.mode}|${activeState.query}|${items.map((it) => it.id).join(',')}`;
        // In-place selection/position update: avoids DOM teardown and preserves scrollTop on hover
        if (rootEl &&
            cardEl &&
            scrollEl &&
            listKey === lastListKey &&
            lastRenderedIsDark === isDark) {
            const prevSelected = lastSelectedIdx;
            if (prevSelected !== safeSelected) {
                const prevBtn = cardEl.querySelector(`[data-lekha-index="${prevSelected}"]`);
                const nextBtn = cardEl.querySelector(`[data-lekha-index="${safeSelected}"]`);
                applyButtonHighlight(prevBtn, false, menuHover);
                applyButtonHighlight(nextBtn, true, menuHover);
                lastSelectedIdx = safeSelected;
                if (pendingHoverIdx === safeSelected) {
                    pendingHoverIdx = null;
                }
                else if (nextBtn && typeof nextBtn.scrollIntoView === 'function') {
                    nextBtn.scrollIntoView({ block: 'nearest' });
                }
            }
            else if (pendingHoverIdx === safeSelected) {
                pendingHoverIdx = null;
            }
            positionElements();
            return;
        }
        const prevScrollTop = listKey === lastListKey && scrollEl ? scrollEl.scrollTop : 0;
        if (scrollEl) {
            scrollEl.removeEventListener('scroll', handleViewportChange);
        }
        if (!rootEl) {
            rootEl = document.createElement('div');
            rootEl.setAttribute(HOST_ATTR, 'true');
            rootEl.style.position = 'fixed';
            rootEl.style.top = '0';
            rootEl.style.right = '0';
            rootEl.style.bottom = '0';
            rootEl.style.left = '0';
            rootEl.style.pointerEvents = 'none';
            rootEl.style.zIndex = '2147483000';
            document.body.appendChild(rootEl);
        }
        rootEl.textContent = '';
        cardEl = document.createElement('div');
        cardEl.setAttribute('role', 'listbox');
        cardEl.setAttribute('data-lekha-inline-menu-card', 'true');
        cardEl.style.position = 'fixed';
        cardEl.style.pointerEvents = 'auto';
        cardEl.style.width = '296px';
        cardEl.style.maxWidth = 'calc(100vw - 16px)';
        cardEl.style.background = menuBg;
        cardEl.style.border = `1px solid ${menuBorder}`;
        cardEl.style.borderRadius = '10px';
        cardEl.style.boxShadow = menuShadow;
        cardEl.style.overflow = 'hidden';
        cardEl.style.display = 'flex';
        cardEl.style.flexDirection = 'column';
        cardEl.style.fontFamily = fontFamily;
        cardEl.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });
        scrollEl = document.createElement('div');
        scrollEl.setAttribute('data-lekha-scroll', 'true');
        scrollEl.style.maxHeight = '292px';
        scrollEl.style.overflowY = 'auto';
        scrollEl.style.padding = '6px';
        scrollEl.addEventListener('scroll', handleViewportChange, { passive: true });
        const sectionOrder = getSectionOrder(activeState.mode);
        let renderedAnySection = false;
        let runningIdx = 0;
        for (const cat of sectionOrder) {
            const groupItems = items.filter((it) => it.category === cat);
            if (groupItems.length === 0)
                continue;
            const sectionEl = document.createElement('div');
            if (renderedAnySection) {
                sectionEl.style.marginTop = '6px';
                sectionEl.style.paddingTop = '6px';
                sectionEl.style.borderTop = `1px solid ${menuBorder}`;
            }
            renderedAnySection = true;
            const titleEl = document.createElement('div');
            titleEl.textContent = cat;
            titleEl.style.fontSize = '11px';
            titleEl.style.fontWeight = '600';
            titleEl.style.color = menuMuted;
            titleEl.style.padding = '4px 8px 6px 8px';
            titleEl.style.userSelect = 'none';
            sectionEl.appendChild(titleEl);
            for (const item of groupItems) {
                const flatIndex = runningIdx++;
                const isActive = flatIndex === safeSelected;
                const btn = document.createElement('button');
                btn.type = 'button';
                btn.setAttribute('role', 'option');
                btn.setAttribute('aria-selected', isActive ? 'true' : 'false');
                btn.setAttribute('data-lekha-index', String(flatIndex));
                btn.setAttribute('data-lekha-item-id', item.id);
                btn.style.width = '100%';
                btn.style.display = 'flex';
                btn.style.alignItems = 'center';
                btn.style.justifyContent = 'space-between';
                btn.style.gap = '8px';
                btn.style.padding = '7px 9px';
                btn.style.borderRadius = '7px';
                btn.style.border = `1.5px solid ${isActive ? '#3b82f6' : 'transparent'}`;
                btn.style.background = isActive ? menuHover : 'transparent';
                btn.style.color = text;
                btn.style.cursor = 'pointer';
                btn.style.textAlign = 'left';
                btn.style.outline = 'none';
                btn.style.fontFamily = 'inherit';
                btn.style.boxSizing = 'border-box';
                btn.addEventListener('mouseenter', () => {
                    pendingHoverIdx = flatIndex;
                    if (cardEl && activeState && lastSelectedIdx !== flatIndex) {
                        const prevBtn = cardEl.querySelector(`[data-lekha-index="${lastSelectedIdx}"]`);
                        applyButtonHighlight(prevBtn, false, menuHover);
                        applyButtonHighlight(btn, true, menuHover);
                        lastSelectedIdx = flatIndex;
                        activeState = { ...activeState, selectedIndex: flatIndex };
                        positionElements();
                    }
                    callbacksRef.onHover(flatIndex);
                });
                btn.addEventListener('mousedown', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                });
                btn.addEventListener('click', (e) => {
                    e.preventDefault();
                    e.stopPropagation();
                    callbacksRef.onSelect(item.id);
                });
                const leftWrap = document.createElement('span');
                leftWrap.style.display = 'inline-flex';
                leftWrap.style.alignItems = 'center';
                leftWrap.style.gap = '9px';
                leftWrap.style.minWidth = '0';
                leftWrap.style.flex = '1';
                const iconEl = document.createElement('span');
                iconEl.textContent = item.iconText;
                iconEl.style.width = '24px';
                iconEl.style.height = '24px';
                iconEl.style.display = 'inline-flex';
                iconEl.style.alignItems = 'center';
                iconEl.style.justifyContent = 'center';
                iconEl.style.flexShrink = '0';
                if (activeState.mode === 'mention') {
                    iconEl.style.borderRadius = '999px';
                    iconEl.style.background = '#f43f5e';
                    iconEl.style.color = '#ffffff';
                    iconEl.style.fontSize = '10px';
                    iconEl.style.fontWeight = '700';
                    iconEl.style.letterSpacing = '0.2px';
                }
                else if (activeState.mode === 'wikilink') {
                    iconEl.style.borderRadius = '5px';
                    iconEl.style.background = isDark ? '#1e1b4b' : '#e0e7ff';
                    iconEl.style.color = isDark ? '#c7d2fe' : '#4f46e5';
                    iconEl.style.fontSize = '12px';
                    iconEl.style.fontWeight = '800';
                }
                else {
                    iconEl.style.borderRadius = '5px';
                    iconEl.style.background = isDark ? '#27272a' : '#f1f5f9';
                    iconEl.style.color = isDark ? '#d4d4d8' : '#334155';
                    iconEl.style.fontSize = '12px';
                    iconEl.style.fontWeight = '700';
                }
                leftWrap.appendChild(iconEl);
                const labelEl = document.createElement('span');
                labelEl.textContent = item.label;
                labelEl.style.fontSize = '13.5px';
                labelEl.style.fontWeight = '500';
                labelEl.style.color = text;
                labelEl.style.whiteSpace = 'nowrap';
                labelEl.style.overflow = 'hidden';
                labelEl.style.textOverflow = 'ellipsis';
                leftWrap.appendChild(labelEl);
                btn.appendChild(leftWrap);
                if (item.shortcut) {
                    const scEl = document.createElement('span');
                    scEl.textContent = item.shortcut;
                    scEl.style.fontSize = '11px';
                    scEl.style.color = menuMuted;
                    scEl.style.fontFamily =
                        'ui-monospace, SFMono-Regular, Menlo, Monaco, Consolas, monospace';
                    scEl.style.flexShrink = '0';
                    btn.appendChild(scEl);
                }
                else if (item.meta) {
                    const metaEl = document.createElement('span');
                    metaEl.textContent = item.meta;
                    metaEl.style.fontSize = '11px';
                    metaEl.style.color = menuMuted;
                    metaEl.style.flexShrink = '0';
                    metaEl.style.maxWidth = '110px';
                    metaEl.style.whiteSpace = 'nowrap';
                    metaEl.style.overflow = 'hidden';
                    metaEl.style.textOverflow = 'ellipsis';
                    btn.appendChild(metaEl);
                }
                sectionEl.appendChild(btn);
            }
            scrollEl.appendChild(sectionEl);
        }
        if (!renderedAnySection) {
            const emptyEl = document.createElement('div');
            emptyEl.textContent = getEmptyMessage(activeState.mode);
            emptyEl.style.padding = '16px 10px';
            emptyEl.style.textAlign = 'center';
            emptyEl.style.fontSize = '12.5px';
            emptyEl.style.color = menuMuted;
            scrollEl.appendChild(emptyEl);
        }
        cardEl.appendChild(scrollEl);
        const footerBtn = document.createElement('button');
        footerBtn.type = 'button';
        footerBtn.style.width = '100%';
        footerBtn.style.display = 'flex';
        footerBtn.style.alignItems = 'center';
        footerBtn.style.justifyContent = 'space-between';
        footerBtn.style.padding = '8px 12px';
        footerBtn.style.border = '0';
        footerBtn.style.borderTop = `1px solid ${menuBorder}`;
        footerBtn.style.background = menuBg;
        footerBtn.style.color = menuMuted;
        footerBtn.style.fontSize = '12px';
        footerBtn.style.fontWeight = '500';
        footerBtn.style.cursor = 'pointer';
        footerBtn.style.textAlign = 'left';
        footerBtn.style.fontFamily = 'inherit';
        footerBtn.addEventListener('mouseenter', () => {
            footerBtn.style.background = menuHover;
            footerBtn.style.color = text;
        });
        footerBtn.addEventListener('mouseleave', () => {
            footerBtn.style.background = menuBg;
            footerBtn.style.color = menuMuted;
        });
        footerBtn.addEventListener('mousedown', (e) => {
            e.preventDefault();
            e.stopPropagation();
        });
        footerBtn.addEventListener('click', (e) => {
            e.preventDefault();
            e.stopPropagation();
            callbacksRef.onClose();
        });
        const closeLabel = document.createElement('span');
        closeLabel.textContent = 'Close menu';
        const escLabel = document.createElement('span');
        escLabel.textContent = 'esc';
        escLabel.style.fontSize = '11px';
        escLabel.style.color = menuMuted;
        footerBtn.appendChild(closeLabel);
        footerBtn.appendChild(escLabel);
        cardEl.appendChild(footerBtn);
        rootEl.appendChild(cardEl);
        tooltipEl = document.createElement('div');
        tooltipEl.style.position = 'fixed';
        tooltipEl.style.pointerEvents = 'none';
        tooltipEl.style.width = '176px';
        tooltipEl.style.padding = '8px 10px';
        tooltipEl.style.borderRadius = '8px';
        tooltipEl.style.background = menuBg;
        tooltipEl.style.border = `1px solid ${menuBorder}`;
        tooltipEl.style.boxShadow = menuShadow;
        tooltipEl.style.color = text;
        tooltipEl.style.fontSize = '12px';
        tooltipEl.style.lineHeight = '1.4';
        tooltipEl.style.fontFamily = fontFamily;
        tooltipEl.style.display = 'none';
        rootEl.appendChild(tooltipEl);
        attachListeners();
        lastListKey = listKey;
        lastRenderedIsDark = isDark;
        lastSelectedIdx = safeSelected;
        if (prevScrollTop > 0 && scrollEl) {
            scrollEl.scrollTop = prevScrollTop;
        }
        const activeBtn = cardEl.querySelector(`[data-lekha-index="${safeSelected}"]`);
        if (prevScrollTop === 0 &&
            pendingHoverIdx !== safeSelected &&
            activeBtn &&
            typeof activeBtn.scrollIntoView === 'function') {
            activeBtn.scrollIntoView({ block: 'nearest' });
        }
        if (pendingHoverIdx === safeSelected) {
            pendingHoverIdx = null;
        }
        positionElements();
    };
    return {
        update: ({ state, anchorEl, isDark }) => {
            activeState = state;
            activeAnchorEl = resolveAnchorElement(anchorEl);
            activeIsDark = isDark;
            render();
        },
        destroy: () => {
            activeState = null;
            activeAnchorEl = null;
            removeRoot();
        },
    };
}
