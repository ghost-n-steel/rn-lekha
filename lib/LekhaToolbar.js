"use strict";
var __createBinding = (this && this.__createBinding) || (Object.create ? (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    var desc = Object.getOwnPropertyDescriptor(m, k);
    if (!desc || ("get" in desc ? !m.__esModule : desc.writable || desc.configurable)) {
      desc = { enumerable: true, get: function() { return m[k]; } };
    }
    Object.defineProperty(o, k2, desc);
}) : (function(o, m, k, k2) {
    if (k2 === undefined) k2 = k;
    o[k2] = m[k];
}));
var __setModuleDefault = (this && this.__setModuleDefault) || (Object.create ? (function(o, v) {
    Object.defineProperty(o, "default", { enumerable: true, value: v });
}) : function(o, v) {
    o["default"] = v;
});
var __importStar = (this && this.__importStar) || (function () {
    var ownKeys = function(o) {
        ownKeys = Object.getOwnPropertyNames || function (o) {
            var ar = [];
            for (var k in o) if (Object.prototype.hasOwnProperty.call(o, k)) ar[ar.length] = k;
            return ar;
        };
        return ownKeys(o);
    };
    return function (mod) {
        if (mod && mod.__esModule) return mod;
        var result = {};
        if (mod != null) for (var k = ownKeys(mod), i = 0; i < k.length; i++) if (k[i] !== "default") __createBinding(result, mod, k[i]);
        __setModuleDefault(result, mod);
        return result;
    };
})();
Object.defineProperty(exports, "__esModule", { value: true });
exports.LekhaToolbar = exports.TooltipTouchable = exports.ShowToolbarIcon = exports.HideToolbarIcon = exports.LekhaTooltipOverlay = void 0;
exports.sanitizeExternalUrl = sanitizeExternalUrl;
exports.measureElementRect = measureElementRect;
const react_1 = __importStar(require("react"));
const react_native_1 = require("react-native");
const tentap_editor_1 = require("@10play/tentap-editor");
const CONTROL_CHARS_AND_SPACE = /[\u0000-\u001F\u007F]/g;
const SCHEME_PREFIX = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;
const HOST_WITH_PORT = /^([^\s/?#:]+):\d+(?:[/?#]|$)/;
const BARE_EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;
/**
 * Validates and normalizes external URLs for links, bookmarks, YouTube embeds, and OPEN_URL.
 * Allows http:, https:, mailto:, tel: (unless allowMailtoTel is false), and normalizes bare
 * domains (e.g. "example.com" -> "https://example.com"). Blocks javascript:, vbscript:, data:, etc.
 */
function sanitizeExternalUrl(rawUrl, options = {}) {
    if (typeof rawUrl !== 'string')
        return null;
    const allowMailtoTel = options.allowMailtoTel ?? true;
    const defaultProtocol = options.defaultProtocol ?? 'https';
    const stripped = rawUrl.replace(CONTROL_CHARS_AND_SPACE, '').trim();
    if (!stripped)
        return null;
    // Check if leading portion has a URL scheme (ignoring host:port like localhost:3000)
    const compactForScheme = stripped.replace(/\s+/g, '');
    const schemeMatch = SCHEME_PREFIX.exec(compactForScheme);
    const hostPortMatch = HOST_WITH_PORT.exec(stripped);
    const isHostWithPort = Boolean(hostPortMatch?.[1] &&
        (hostPortMatch[1].includes('.') || hostPortMatch[1].toLowerCase() === 'localhost'));
    if (schemeMatch && !isHostWithPort) {
        const scheme = schemeMatch[1].toLowerCase();
        if (scheme === 'http' || scheme === 'https') {
            if (!/^https?:\/\/[^\s/?#]+/i.test(stripped))
                return null;
            return stripped;
        }
        if (scheme === 'mailto') {
            if (!allowMailtoTel)
                return null;
            if (!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+/i.test(stripped))
                return null;
            return stripped;
        }
        if (scheme === 'tel') {
            if (!allowMailtoTel)
                return null;
            if (!/^tel:[0-9+().\-\s]+$/i.test(stripped) || !/\d/.test(stripped))
                return null;
            return stripped;
        }
        // Block javascript:, vbscript:, data:, file:, etc.
        return null;
    }
    if (stripped.startsWith('//')) {
        const candidate = `${defaultProtocol}:${stripped}`;
        return /^https?:\/\/[^\s/?#]+/i.test(candidate) ? candidate : null;
    }
    if (BARE_EMAIL.test(stripped)) {
        return allowMailtoTel ? `mailto:${stripped}` : null;
    }
    if (/\s/.test(stripped))
        return null;
    // Bare domain or host:port (e.g. "example.com/path" or "localhost:3000")
    if (/^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(?::\d+)?(?:[/?#].*)?$/.test(stripped) ||
        /^localhost(?::\d+)?(?:[/?#].*)?$/i.test(stripped)) {
        return `${defaultProtocol}://${stripped}`;
    }
    return null;
}
function measureElementRect(node) {
    return new Promise((resolve) => {
        if (!node) {
            resolve(null);
            return;
        }
        if (react_native_1.Platform.OS === 'web') {
            try {
                const el = typeof node.getBoundingClientRect === 'function' ? node : null;
                if (el) {
                    const r = el.getBoundingClientRect();
                    resolve({ x: r.left, y: r.top, width: r.width, height: r.height });
                    return;
                }
            }
            catch (_) { }
        }
        if (typeof node.measureInWindow === 'function') {
            try {
                node.measureInWindow((x, y, width, height) => {
                    if (typeof x === 'number' && typeof y === 'number') {
                        resolve({ x, y, width, height });
                    }
                    else {
                        resolve(null);
                    }
                });
                return;
            }
            catch (_) { }
        }
        resolve(null);
    });
}
const LekhaTooltipOverlay = ({ tooltip, rootRect, isDark, testIDPrefix = 'lekha' }) => {
    const [cardSize, setCardSize] = (0, react_1.useState)(null);
    (0, react_1.useEffect)(() => {
        setCardSize(null);
    }, [tooltip?.id, tooltip?.title, tooltip?.description]);
    // Hover tooltips & desktop shortcut hints are Web-only; keep Mobile touch UI uncluttered
    if (react_native_1.Platform.OS !== 'web' || !tooltip)
        return null;
    const hasDesc = Boolean(tooltip.description);
    const maxWidth = hasDesc ? 268 : 200;
    const estWidth = Math.min(maxWidth, Math.max(hasDesc ? 190 : 72, tooltip.title.length * 7.2 + (tooltip.shortcut ? tooltip.shortcut.length * 6.5 + 18 : 0) + 22));
    const estHeight = hasDesc ? 58 : 30;
    const tooltipW = cardSize?.width ?? estWidth;
    const tooltipH = cardSize?.height ?? estHeight;
    const originX = rootRect?.x ?? 0;
    const originY = rootRect?.y ?? 0;
    const containerW = rootRect?.width ||
        (typeof window !== 'undefined' ? window.innerWidth : 380);
    const containerH = rootRect?.height ||
        (typeof window !== 'undefined' ? window.innerHeight : 640);
    const winH = typeof window !== 'undefined' ? window.innerHeight : containerH;
    let placement = tooltip.preferredPlacement;
    if (placement === 'below' && tooltip.rect.y + tooltip.rect.height + tooltipH + 14 > winH) {
        if (tooltip.rect.y - tooltipH - 14 >= 0) {
            placement = 'above';
        }
    }
    else if (placement === 'above' && tooltip.rect.y - tooltipH - 14 < 0) {
        if (tooltip.rect.y + tooltip.rect.height + tooltipH + 14 <= winH) {
            placement = 'below';
        }
    }
    const relBtnLeft = tooltip.rect.x - originX;
    const relBtnTop = tooltip.rect.y - originY;
    const btnCenterX = relBtnLeft + tooltip.rect.width / 2;
    const clampedLeft = Math.max(8, Math.min(btnCenterX - tooltipW / 2, containerW - tooltipW - 8));
    const arrowLeft = Math.max(10, Math.min(btnCenterX - clampedLeft - 5, tooltipW - 18));
    const cardBg = isDark ? '#18181b' : '#0f172a';
    const cardBorder = isDark ? '#3f3f46' : '#1e293b';
    const shortcutBg = isDark ? '#27272a' : '#1e293b';
    const positionStyle = placement === 'below'
        ? { top: relBtnTop + tooltip.rect.height + 8 }
        : { bottom: Math.max(8, containerH - relBtnTop + 8) };
    return (<react_native_1.View pointerEvents="none" testID={`${testIDPrefix}-tooltip`} accessibilityLabel={`${tooltip.title}${tooltip.description ? ` - ${tooltip.description}` : ''}`} style={[styles.tooltipPortalWrapper, positionStyle, { left: clampedLeft, maxWidth }]} onLayout={(e) => {
            const { width, height } = e.nativeEvent.layout;
            if (width > 0 && height > 0) {
                setCardSize((prev) => prev && Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
                    ? prev
                    : { width, height });
            }
        }} {...{ 'data-placement': placement, 'data-target-id': tooltip.id }}>
      {placement === 'below' && (<react_native_1.View style={[
                styles.arrowUp,
                {
                    left: arrowLeft,
                    borderBottomColor: cardBg,
                },
            ]}/>)}
      <react_native_1.View style={[
            styles.tooltipCard,
            {
                backgroundColor: cardBg,
                borderColor: cardBorder,
            },
        ]}>
        <react_native_1.View style={styles.tooltipHeaderRow}>
          <react_native_1.Text style={styles.tooltipTitle}>{tooltip.title}</react_native_1.Text>
          {tooltip.shortcut ? (<react_native_1.View style={[styles.tooltipShortcutBadge, { backgroundColor: shortcutBg }]}>
              <react_native_1.Text style={styles.tooltipShortcutText}>{tooltip.shortcut}</react_native_1.Text>
            </react_native_1.View>) : null}
        </react_native_1.View>
        {tooltip.description ? (<react_native_1.Text style={styles.tooltipDesc}>{tooltip.description}</react_native_1.Text>) : null}
      </react_native_1.View>
      {placement === 'above' && (<react_native_1.View style={[
                styles.arrowDown,
                {
                    left: arrowLeft,
                    borderTopColor: cardBg,
                },
            ]}/>)}
    </react_native_1.View>);
};
exports.LekhaTooltipOverlay = LekhaTooltipOverlay;
/**
 * Pure-View vector icons matching rn-bahi's 20x20 grid toolbar hide/show glyphs.
 * Zero extra dependencies or image assets across iOS, Android, and Web.
 */
const HideToolbarIcon = ({ color, size = 18, placement = 'top', }) => {
    const k = size / 20;
    return (<react_native_1.View style={{
            width: size,
            height: size,
            position: 'relative',
            transform: placement === 'bottom' ? [{ rotate: '180deg' }] : undefined,
        }}>
      <react_native_1.View style={{
            position: 'absolute',
            left: 3.5 * k,
            top: 5 * k,
            width: 13 * k,
            height: 10.5 * k,
            borderRadius: 2 * k,
            borderWidth: Math.max(1, 1.8 * k),
            borderColor: color,
        }}/>
      <react_native_1.View style={{
            position: 'absolute',
            left: 5 * k,
            top: 6.5 * k,
            width: 10 * k,
            height: 3 * k,
            borderRadius: 1 * k,
            backgroundColor: color,
        }}/>
      <react_native_1.View style={{
            position: 'absolute',
            left: (8.4 - 1.9) * k,
            top: (12.6 - 0.9) * k,
            width: 3.8 * k,
            height: Math.max(1, 1.8 * k),
            borderRadius: 0.9 * k,
            backgroundColor: color,
            transform: [{ rotate: '-45deg' }],
        }}/>
      <react_native_1.View style={{
            position: 'absolute',
            left: (11.6 - 1.9) * k,
            top: (12.6 - 0.9) * k,
            width: 3.8 * k,
            height: Math.max(1, 1.8 * k),
            borderRadius: 0.9 * k,
            backgroundColor: color,
            transform: [{ rotate: '45deg' }],
        }}/>
    </react_native_1.View>);
};
exports.HideToolbarIcon = HideToolbarIcon;
const ShowToolbarIcon = ({ color, size = 18, placement = 'top', }) => {
    const k = size / 20;
    return (<react_native_1.View style={{
            width: size,
            height: size,
            position: 'relative',
            transform: placement === 'bottom' ? [{ rotate: '180deg' }] : undefined,
        }}>
      <react_native_1.View style={{
            position: 'absolute',
            left: 3.5 * k,
            top: 5 * k,
            width: 13 * k,
            height: 10.5 * k,
            borderRadius: 2 * k,
            borderWidth: Math.max(1, 1.8 * k),
            borderColor: color,
        }}/>
      <react_native_1.View style={{
            position: 'absolute',
            left: (10 - 4.75) * k,
            top: (7.8 - 0.9) * k,
            width: 9.5 * k,
            height: Math.max(1, 1.8 * k),
            borderRadius: 0.9 * k,
            backgroundColor: color,
        }}/>
      <react_native_1.View style={{
            position: 'absolute',
            left: (8.4 - 1.9) * k,
            top: (11.4 - 0.9) * k,
            width: 3.8 * k,
            height: Math.max(1, 1.8 * k),
            borderRadius: 0.9 * k,
            backgroundColor: color,
            transform: [{ rotate: '45deg' }],
        }}/>
      <react_native_1.View style={{
            position: 'absolute',
            left: (11.6 - 1.9) * k,
            top: (11.4 - 0.9) * k,
            width: 3.8 * k,
            height: Math.max(1, 1.8 * k),
            borderRadius: 0.9 * k,
            backgroundColor: color,
            transform: [{ rotate: '-45deg' }],
        }}/>
    </react_native_1.View>);
};
exports.ShowToolbarIcon = ShowToolbarIcon;
const TooltipTouchable = ({ id, title, description, shortcut, preferredPlacement, onShowTooltip, onHideTooltip, onTooltipHoverStart, onPress, disabled = false, active = false, style, testID, accessibilityLabel, children, }) => {
    const btnRef = (0, react_1.useRef)(null);
    const isHoveredRef = (0, react_1.useRef)(false);
    (0, react_1.useEffect)(() => {
        return () => {
            isHoveredRef.current = false;
        };
    }, []);
    const show = (0, react_1.useCallback)(() => {
        if (react_native_1.Platform.OS !== 'web')
            return;
        isHoveredRef.current = true;
        onTooltipHoverStart?.(id);
        measureElementRect(btnRef.current).then((rect) => {
            if (!rect || !isHoveredRef.current)
                return;
            onShowTooltip({
                id,
                title,
                description,
                shortcut,
                preferredPlacement,
                rect,
            });
        });
    }, [description, id, onShowTooltip, onTooltipHoverStart, preferredPlacement, shortcut, title]);
    const hide = (0, react_1.useCallback)(() => {
        isHoveredRef.current = false;
        onHideTooltip(id);
    }, [id, onHideTooltip]);
    const webHandlers = react_native_1.Platform.OS === 'web'
        ? {
            ...keepEditorFocus,
            onMouseEnter: show,
            onMouseLeave: hide,
            onFocus: show,
            onBlur: hide,
        }
        : {};
    return (<react_native_1.TouchableOpacity ref={btnRef} testID={testID} onPress={() => {
            hide();
            onPress();
        }} disabled={disabled} style={style} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={accessibilityLabel || title} accessibilityState={{ selected: active, disabled }} {...webHandlers}>
      {children}
    </react_native_1.TouchableOpacity>);
};
exports.TooltipTouchable = TooltipTouchable;
const keepEditorFocus = {
    onMouseDown: (event) => event.preventDefault(),
};
const LekhaToolbarButton = ({ item, args, editor, preferredPlacement, onShowTooltip, onHideTooltip, onTooltipHoverStart, testIDPrefix, }) => {
    const btnRef = (0, react_1.useRef)(null);
    const isHoveredRef = (0, react_1.useRef)(false);
    const { toolbar } = editor.theme;
    const isActive = item.active(args);
    const isDisabled = item.disabled(args);
    const tooltipId = `tb-${item.id}`;
    (0, react_1.useEffect)(() => {
        return () => {
            isHoveredRef.current = false;
        };
    }, []);
    const showTooltip = (0, react_1.useCallback)(() => {
        if (react_native_1.Platform.OS !== 'web')
            return;
        isHoveredRef.current = true;
        onTooltipHoverStart?.(tooltipId);
        measureElementRect(btnRef.current).then((rect) => {
            if (!rect || !isHoveredRef.current)
                return;
            onShowTooltip({
                id: tooltipId,
                title: item.label,
                description: item.description,
                shortcut: item.shortcut,
                preferredPlacement,
                rect,
            });
        });
    }, [
        item.description,
        item.label,
        item.shortcut,
        onShowTooltip,
        onTooltipHoverStart,
        preferredPlacement,
        tooltipId,
    ]);
    const hideTooltip = (0, react_1.useCallback)(() => {
        isHoveredRef.current = false;
        onHideTooltip(tooltipId);
    }, [onHideTooltip, tooltipId]);
    const webHoverProps = react_native_1.Platform.OS === 'web'
        ? {
            onMouseEnter: showTooltip,
            onMouseLeave: hideTooltip,
        }
        : {};
    const webFocusProps = react_native_1.Platform.OS === 'web'
        ? {
            ...keepEditorFocus,
            onFocus: showTooltip,
            onBlur: hideTooltip,
        }
        : {};
    return (<react_native_1.View ref={btnRef} {...webHoverProps}>
      <react_native_1.TouchableOpacity testID={`${testIDPrefix}-toolbar-btn-${item.id}`} onPress={() => {
            hideTooltip();
            item.onPress(args)();
        }} disabled={isDisabled} style={toolbar.toolbarButton} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel={item.label} accessibilityState={{ selected: isActive, disabled: isDisabled }} {...webFocusProps}>
        <react_native_1.View style={[
            toolbar.iconWrapper,
            isActive ? toolbar.iconWrapperActive : undefined,
            isDisabled ? toolbar.iconWrapperDisabled : undefined,
        ]}>
          <react_native_1.Image source={item.image(args)} style={[
            toolbar.icon,
            isActive ? toolbar.iconActive : undefined,
            isDisabled ? toolbar.iconDisabled : undefined,
        ]} resizeMode="contain"/>
        </react_native_1.View>
      </react_native_1.TouchableOpacity>
    </react_native_1.View>);
};
const LekhaEditLinkBar = ({ editor, initialLink, onEditLink, onLinkIconClick, onBlur, preferredPlacement, onShowTooltip, onHideTooltip, onTooltipHoverStart, }) => {
    const [link, setLink] = (0, react_1.useState)(initialLink || '');
    const [linkError, setLinkError] = (0, react_1.useState)(false);
    const { linkBarTheme } = editor.theme.toolbar;
    (0, react_1.useEffect)(() => {
        setLink(initialLink || '');
        setLinkError(false);
    }, [initialLink]);
    const submit = () => {
        const trimmed = link.trim();
        if (!trimmed) {
            setLinkError(false);
            onEditLink('');
            return;
        }
        const safe = sanitizeExternalUrl(trimmed, { allowMailtoTel: true });
        if (!safe) {
            setLinkError(true);
            return;
        }
        setLinkError(false);
        onEditLink(safe);
    };
    return (<react_native_1.View style={styles.linkBarOuter}>
      <react_native_1.View style={linkBarTheme.addLinkContainer}>
        <exports.TooltipTouchable id="tb-link-close" title="Back to Toolbar" description="Close link editor without applying" preferredPlacement={preferredPlacement} onShowTooltip={onShowTooltip} onHideTooltip={onHideTooltip} onTooltipHoverStart={onTooltipHoverStart} onPress={onLinkIconClick} style={[editor.theme.toolbar.toolbarButton, linkBarTheme.linkToolbarButton]} accessibilityLabel="Close link">
          <react_native_1.View style={[editor.theme.toolbar.iconWrapper, editor.theme.toolbar.iconWrapperActive]}>
            <react_native_1.Image source={tentap_editor_1.Images.link} style={[editor.theme.toolbar.icon, editor.theme.toolbar.iconActive]} resizeMode="contain"/>
          </react_native_1.View>
        </exports.TooltipTouchable>
        <react_native_1.TextInput value={link} onBlur={onBlur} onChangeText={(txt) => {
            setLink(txt);
            if (linkError)
                setLinkError(false);
        }} onSubmitEditing={submit} onKeyPress={(e) => {
            if (e?.nativeEvent?.key === 'Escape') {
                onLinkIconClick();
            }
        }} placeholder={linkBarTheme.hintText ?? 'Type your URL here...'} placeholderTextColor={linkBarTheme.placeholderTextColor} autoFocus style={[
            linkBarTheme.linkInput,
            linkError ? { borderWidth: 1, borderColor: '#ef4444' } : undefined,
        ]} autoCapitalize="none" autoCorrect={false} keyboardType="url" returnKeyType="done"/>
        <exports.TooltipTouchable id="tb-link-insert" title="Apply Link" description="Attach this URL to selected text" preferredPlacement={preferredPlacement} onShowTooltip={onShowTooltip} onHideTooltip={onHideTooltip} onTooltipHoverStart={onTooltipHoverStart} onPress={submit} style={linkBarTheme.doneButton} accessibilityLabel="Insert link">
          <react_native_1.Text style={linkBarTheme.doneButtonText}>Insert</react_native_1.Text>
        </exports.TooltipTouchable>
      </react_native_1.View>
      {linkError ? (<react_native_1.View testID="lekha-link-error" accessibilityRole="alert" style={[
                styles.linkErrorBanner,
                {
                    backgroundColor: react_native_1.StyleSheet.flatten(linkBarTheme.addLinkContainer)?.backgroundColor ??
                        'transparent',
                },
            ]}>
          <react_native_1.Text style={styles.linkErrorText}>
            Invalid URL — use http://, https://, mailto:, or tel:
          </react_native_1.Text>
        </react_native_1.View>) : null}
    </react_native_1.View>);
};
const LekhaToolbar = ({ editor, items, headingItems, preferredTooltipPlacement, onShowTooltip, onHideTooltip, onTooltipHoverStart, toolbarPosition = 'top', isDark = false, testIDPrefix = 'lekha', hidden = false, showToolbarToggle = false, onHideToolbar, }) => {
    const editorState = (0, tentap_editor_1.useBridgeState)(editor);
    const { isKeyboardUp } = (0, tentap_editor_1.useKeyboard)();
    const [toolbarContext, setToolbarContext] = (0, react_1.useState)(tentap_editor_1.ToolbarContext.Main);
    const closeLinkTimer = (0, react_1.useRef)(undefined);
    const closeLinkOnBlur = (0, react_1.useRef)(false);
    const webScrollRef = (0, react_1.useRef)(null);
    (0, react_1.useEffect)(() => () => clearTimeout(closeLinkTimer.current), []);
    // Enable horizontal mouse-wheel scrolling on Web toolbar
    (0, react_1.useEffect)(() => {
        if (react_native_1.Platform.OS !== 'web' || hidden || toolbarContext === tentap_editor_1.ToolbarContext.Link) {
            return;
        }
        const scrollComp = webScrollRef.current;
        const node = scrollComp?.getScrollableNode?.() ??
            (scrollComp && typeof scrollComp.addEventListener === 'function' ? scrollComp : null);
        if (!node || typeof node.addEventListener !== 'function')
            return;
        const handleWheel = (e) => {
            if (Math.abs(e.deltaY) > Math.abs(e.deltaX) && node.scrollWidth > node.clientWidth) {
                e.preventDefault();
                node.scrollLeft += e.deltaY;
            }
        };
        node.addEventListener('wheel', handleWheel, { passive: false });
        return () => {
            node.removeEventListener('wheel', handleWheel);
        };
    }, [hidden, toolbarContext]);
    const linkSelection = (0, react_1.useRef)(editorState.selection);
    const { selection, isFocused } = editorState;
    (0, react_1.useEffect)(() => {
        const reselected = isFocused && selection.from !== selection.to;
        if (toolbarContext !== tentap_editor_1.ToolbarContext.Link || reselected) {
            linkSelection.current = selection;
        }
    }, [selection, isFocused, toolbarContext]);
    const wasKeyboardUp = (0, react_1.useRef)(isKeyboardUp);
    (0, react_1.useEffect)(() => {
        const dismissed = wasKeyboardUp.current && !isKeyboardUp;
        wasKeyboardUp.current = isKeyboardUp;
        if (!dismissed || toolbarContext !== tentap_editor_1.ToolbarContext.Link)
            return;
        const timer = setTimeout(() => setToolbarContext(tentap_editor_1.ToolbarContext.Main), 300);
        return () => clearTimeout(timer);
    }, [isKeyboardUp, toolbarContext]);
    (0, react_1.useEffect)(() => {
        if (toolbarContext !== tentap_editor_1.ToolbarContext.Main) {
            editor.injectJS?.('if (window.tiptapCloseInlineMenu) { window.tiptapCloseInlineMenu(); } true;');
        }
    }, [editor, toolbarContext]);
    // Gate useKeyboardAccessory strictly to bottom toolbars so top toolbars never distort overlap math
    const isBottomToolbar = toolbarPosition === 'bottom';
    const accessory = (0, tentap_editor_1.useKeyboardAccessory)(!hidden && isBottomToolbar && toolbarContext !== tentap_editor_1.ToolbarContext.Link);
    const args = (0, react_1.useMemo)(() => ({
        editor,
        editorState,
        setToolbarContext,
        toolbarContext,
    }), [editor, editorState, toolbarContext]);
    const activeItems = toolbarContext === tentap_editor_1.ToolbarContext.Heading ? headingItems : items;
    const closeLinkBar = () => {
        clearTimeout(closeLinkTimer.current);
        closeLinkOnBlur.current = false;
        setToolbarContext(tentap_editor_1.ToolbarContext.Main);
    };
    if (hidden)
        return null;
    if (toolbarContext === tentap_editor_1.ToolbarContext.Link) {
        return (<react_native_1.View style={styles.webToolbarBar}>
        <LekhaEditLinkBar editor={editor} initialLink={editorState.activeLink || ''} onLinkIconClick={() => {
                closeLinkBar();
                editor.focus();
            }} onEditLink={(link) => {
                if (react_native_1.Platform.OS !== 'android') {
                    editor.setLink(link);
                    editor.focus();
                    closeLinkBar();
                    return;
                }
                const { from, to } = linkSelection.current;
                editor.setSelection(from, to);
                editor.setLink(link);
                editor.focus();
                closeLinkOnBlur.current = true;
                clearTimeout(closeLinkTimer.current);
                closeLinkTimer.current = setTimeout(closeLinkBar, 1000);
            }} onBlur={() => {
                if (closeLinkOnBlur.current)
                    closeLinkBar();
            }} preferredPlacement={preferredTooltipPlacement} onShowTooltip={onShowTooltip} onHideTooltip={onHideTooltip} onTooltipHoverStart={onTooltipHoverStart}/>
      </react_native_1.View>);
    }
    const flattenedToolbarBody = react_native_1.StyleSheet.flatten(editor.theme.toolbar.toolbarBody);
    const toolbarBgColor = (flattenedToolbarBody && typeof flattenedToolbarBody === 'object'
        ? flattenedToolbarBody.backgroundColor
        : undefined) ?? (isDark ? '#18181b' : '#ffffff');
    const toggleIconColor = isDark ? '#e4e4e7' : '#334155';
    const toggleDividerColor = isDark ? '#27272a' : '#e2e8f0';
    const canShowHideBtn = Boolean(showToolbarToggle && onHideToolbar);
    const iconPlacement = toolbarPosition === 'bottom' ? 'bottom' : 'top';
    if (react_native_1.Platform.OS === 'web') {
        return (<react_native_1.View style={styles.webToolbarBar}>
        <react_native_1.ScrollView ref={webScrollRef} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" onScrollBeginDrag={() => onHideTooltip()} style={styles.webToolbarScroll} contentContainerStyle={styles.webToolbarItems}>
          {activeItems.map((item) => (<LekhaToolbarButton key={item.id} item={item} args={args} editor={editor} preferredPlacement={preferredTooltipPlacement} onShowTooltip={onShowTooltip} onHideTooltip={onHideTooltip} onTooltipHoverStart={onTooltipHoverStart} testIDPrefix={testIDPrefix}/>))}
        </react_native_1.ScrollView>
        {canShowHideBtn && (<react_native_1.View style={[styles.toolbarRightPin, { backgroundColor: toolbarBgColor }]}>
            <react_native_1.View style={[
                    styles.toolbarRightDivider,
                    { backgroundColor: toggleDividerColor },
                ]}/>
            <exports.TooltipTouchable id="tb-hide-toolbar" testID={`${testIDPrefix}-toolbar-hide-btn`} title="Hide toolbar" description="Collapse the formatting toolbar for more writing space" shortcut="Ctrl+Shift+H" preferredPlacement={preferredTooltipPlacement} onShowTooltip={onShowTooltip} onHideTooltip={onHideTooltip} onTooltipHoverStart={onTooltipHoverStart} onPress={onHideToolbar} style={styles.toolbarHideBtn} accessibilityLabel="Hide toolbar">
              <exports.HideToolbarIcon color={toggleIconColor} size={18} placement={iconPlacement}/>
            </exports.TooltipTouchable>
          </react_native_1.View>)}
      </react_native_1.View>);
    }
    const showKeyboardDismissBtn = isBottomToolbar && isKeyboardUp;
    return (<react_native_1.View style={styles.nativeToolbarContainer} onLayout={isBottomToolbar ? accessory.onLayout : undefined}>
      <react_native_1.FlatList key={toolbarContext} data={activeItems} style={[editor.theme.toolbar.toolbarBody, styles.nativeToolbarList]} renderItem={({ item }) => (<LekhaToolbarButton item={item} args={args} editor={editor} preferredPlacement={preferredTooltipPlacement} onShowTooltip={onShowTooltip} onHideTooltip={onHideTooltip} onTooltipHoverStart={onTooltipHoverStart} testIDPrefix={testIDPrefix}/>)} extraData={editor.theme} keyExtractor={(item) => item.id} horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always" onScrollBeginDrag={() => onHideTooltip()}/>
      {(canShowHideBtn || showKeyboardDismissBtn) && (<react_native_1.View style={[
                styles.dismissKeyboardWrap,
                { backgroundColor: toolbarBgColor },
            ]}>
          <react_native_1.View style={[
                styles.dismissKeyboardDivider,
                { backgroundColor: toggleDividerColor },
            ]}/>
          {canShowHideBtn && (<react_native_1.TouchableOpacity testID={`${testIDPrefix}-toolbar-hide-btn`} style={styles.toolbarHideBtn} onPress={onHideToolbar} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Hide toolbar">
              <exports.HideToolbarIcon color={toggleIconColor} size={18} placement={iconPlacement}/>
            </react_native_1.TouchableOpacity>)}
          {showKeyboardDismissBtn && (<react_native_1.TouchableOpacity testID={`${testIDPrefix}-dismiss-keyboard-btn`} style={styles.dismissKeyboardBtn} onPress={() => {
                    react_native_1.Keyboard.dismiss();
                    editor.blur();
                }} activeOpacity={0.7} accessibilityRole="button" accessibilityLabel="Hide keyboard">
              <react_native_1.Image source={tentap_editor_1.Images.keyboard} style={[editor.theme.toolbar.icon, styles.dismissKeyboardIcon]} resizeMode="contain"/>
            </react_native_1.TouchableOpacity>)}
        </react_native_1.View>)}
    </react_native_1.View>);
};
exports.LekhaToolbar = LekhaToolbar;
const styles = react_native_1.StyleSheet.create({
    webToolbarBar: {
        flexDirection: 'row',
        width: '100%',
        flexShrink: 1,
        minWidth: 0,
    },
    linkBarOuter: {
        flex: 1,
        flexDirection: 'column',
        minWidth: 0,
    },
    linkErrorBanner: {
        paddingHorizontal: 12,
        paddingBottom: 6,
        paddingTop: 2,
    },
    linkErrorText: {
        color: '#ef4444',
        fontSize: 11.5,
        fontWeight: '600',
    },
    webToolbarScroll: {
        flexGrow: 1,
        flexShrink: 1,
    },
    webToolbarItems: {
        flexDirection: 'row',
    },
    toolbarRightPin: {
        flexDirection: 'row',
        alignItems: 'center',
        paddingRight: 4,
        flexShrink: 0,
    },
    toolbarRightDivider: {
        width: 1,
        height: 20,
        marginHorizontal: 3,
    },
    toolbarHideBtn: {
        height: 36,
        width: 34,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 6,
    },
    nativeToolbarContainer: {
        flexDirection: 'row',
        alignItems: 'center',
        width: '100%',
        flexShrink: 1,
        minWidth: 0,
    },
    nativeToolbarList: {
        flex: 1,
        minWidth: 0,
    },
    dismissKeyboardWrap: {
        flexDirection: 'row',
        alignItems: 'center',
        height: '100%',
        paddingRight: 4,
    },
    dismissKeyboardDivider: {
        width: 1,
        height: 22,
        marginHorizontal: 4,
    },
    dismissKeyboardBtn: {
        height: 40,
        width: 40,
        alignItems: 'center',
        justifyContent: 'center',
        borderRadius: 6,
    },
    dismissKeyboardIcon: {
        width: 22,
        height: 22,
    },
    tooltipPortalWrapper: {
        position: 'absolute',
        zIndex: 9999,
        elevation: 20,
    },
    tooltipCard: {
        borderRadius: 8,
        borderWidth: 1,
        paddingHorizontal: 10,
        paddingVertical: 6,
        shadowColor: '#000',
        shadowOffset: { width: 0, height: 6 },
        shadowOpacity: 0.28,
        shadowRadius: 12,
    },
    tooltipHeaderRow: {
        flexDirection: 'row',
        alignItems: 'center',
        gap: 6,
    },
    tooltipTitle: {
        color: '#ffffff',
        fontSize: 12,
        fontWeight: '700',
        lineHeight: 16,
    },
    tooltipShortcutBadge: {
        paddingHorizontal: 5,
        paddingVertical: 1,
        borderRadius: 4,
    },
    tooltipShortcutText: {
        color: '#cbd5e1',
        fontSize: 10.5,
        fontWeight: '600',
        fontFamily: react_native_1.Platform.OS === 'ios' ? 'Menlo' : 'monospace',
    },
    tooltipDesc: {
        color: '#cbd5e1',
        fontSize: 11,
        fontWeight: '400',
        lineHeight: 15,
        marginTop: 2,
    },
    arrowUp: {
        width: 0,
        height: 0,
        borderLeftWidth: 5,
        borderRightWidth: 5,
        borderBottomWidth: 5,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
    },
    arrowDown: {
        width: 0,
        height: 0,
        borderLeftWidth: 5,
        borderRightWidth: 5,
        borderTopWidth: 5,
        borderLeftColor: 'transparent',
        borderRightColor: 'transparent',
    },
});
