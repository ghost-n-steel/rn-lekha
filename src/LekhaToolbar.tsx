import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  FlatList,
  Image,
  Keyboard,
  Platform,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  TouchableOpacity,
  View,
  type ImageSourcePropType,
} from 'react-native';
import {
  Images,
  ToolbarContext,
  useBridgeState,
  useKeyboard,
  useKeyboardAccessory,
  type ArgsToolbarCB,
  type EditorBridge,
} from '@10play/tentap-editor';
import type { ToolbarPosition } from './types';

const CONTROL_CHARS_AND_SPACE = /[\u0000-\u001F\u007F]/g;
const SCHEME_PREFIX = /^([a-zA-Z][a-zA-Z0-9+.-]*):/;
const HOST_WITH_PORT = /^([^\s/?#:]+):\d+(?:[/?#]|$)/;
const BARE_EMAIL = /^[^\s@/:]+@[^\s@/:]+\.[^\s@/:]+$/;

/**
 * Validates and normalizes external URLs for links, bookmarks, YouTube embeds, and OPEN_URL.
 * Allows http:, https:, mailto:, tel: (unless allowMailtoTel is false), and normalizes bare
 * domains (e.g. "example.com" -> "https://example.com"). Blocks javascript:, vbscript:, data:, etc.
 */
export function sanitizeExternalUrl(
  rawUrl: unknown,
  options: { allowMailtoTel?: boolean; defaultProtocol?: 'http' | 'https' } = {}
): string | null {
  if (typeof rawUrl !== 'string') return null;
  const allowMailtoTel = options.allowMailtoTel ?? true;
  const defaultProtocol = options.defaultProtocol ?? 'https';

  const stripped = rawUrl.replace(CONTROL_CHARS_AND_SPACE, '').trim();
  if (!stripped) return null;

  // Check if leading portion has a URL scheme (ignoring host:port like localhost:3000)
  const compactForScheme = stripped.replace(/\s+/g, '');
  const schemeMatch = SCHEME_PREFIX.exec(compactForScheme);
  const hostPortMatch = HOST_WITH_PORT.exec(stripped);
  const isHostWithPort = Boolean(
    hostPortMatch?.[1] &&
      (hostPortMatch[1].includes('.') || hostPortMatch[1].toLowerCase() === 'localhost')
  );

  if (schemeMatch && !isHostWithPort) {
    const scheme = schemeMatch[1].toLowerCase();
    if (scheme === 'http' || scheme === 'https') {
      if (!/^https?:\/\/[^\s/?#]+/i.test(stripped)) return null;
      return stripped;
    }
    if (scheme === 'mailto') {
      if (!allowMailtoTel) return null;
      if (!/^mailto:[^\s@]+@[^\s@]+\.[^\s@]+/i.test(stripped)) return null;
      return stripped;
    }
    if (scheme === 'tel') {
      if (!allowMailtoTel) return null;
      if (!/^tel:[0-9+().\-\s]+$/i.test(stripped) || !/\d/.test(stripped)) return null;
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

  if (/\s/.test(stripped)) return null;

  // Bare domain or host:port (e.g. "example.com/path" or "localhost:3000")
  if (
    /^[a-zA-Z0-9-]+(\.[a-zA-Z0-9-]+)+(?::\d+)?(?:[/?#].*)?$/.test(stripped) ||
    /^localhost(?::\d+)?(?:[/?#].*)?$/i.test(stripped)
  ) {
    return `${defaultProtocol}://${stripped}`;
  }

  return null;
}

export interface TooltipRect {
  x: number;
  y: number;
  width: number;
  height: number;
}

export interface LekhaTooltipPayload {
  id: string;
  title: string;
  description?: string;
  shortcut?: string;
  preferredPlacement: 'above' | 'below';
  rect: TooltipRect;
}

export interface LekhaToolbarItem {
  id: string;
  label: string;
  description: string;
  shortcut?: string;
  onPress: (args: ArgsToolbarCB) => () => void;
  active: (args: ArgsToolbarCB) => boolean;
  disabled: (args: ArgsToolbarCB) => boolean;
  image: (args: ArgsToolbarCB) => ImageSourcePropType;
}

export function measureElementRect(node: any): Promise<TooltipRect | null> {
  return new Promise((resolve) => {
    if (!node) {
      resolve(null);
      return;
    }
    if (Platform.OS === 'web') {
      try {
        const el = typeof node.getBoundingClientRect === 'function' ? node : null;
        if (el) {
          const r = el.getBoundingClientRect();
          resolve({ x: r.left, y: r.top, width: r.width, height: r.height });
          return;
        }
      } catch (_) {}
    }
    if (typeof node.measureInWindow === 'function') {
      try {
        node.measureInWindow((x: number, y: number, width: number, height: number) => {
          if (typeof x === 'number' && typeof y === 'number') {
            resolve({ x, y, width, height });
          } else {
            resolve(null);
          }
        });
        return;
      } catch (_) {}
    }
    resolve(null);
  });
}

export const LekhaTooltipOverlay: React.FC<{
  tooltip: LekhaTooltipPayload | null;
  rootRect: TooltipRect | null;
  isDark: boolean;
  testIDPrefix?: string;
}> = ({ tooltip, rootRect, isDark, testIDPrefix = 'lekha' }) => {
  const [cardSize, setCardSize] = useState<{ width: number; height: number } | null>(null);

  useEffect(() => {
    setCardSize(null);
  }, [tooltip?.id, tooltip?.title, tooltip?.description]);

  // Hover tooltips & desktop shortcut hints are Web-only; keep Mobile touch UI uncluttered
  if (Platform.OS !== 'web' || !tooltip) return null;

  const hasDesc = Boolean(tooltip.description);
  const maxWidth = hasDesc ? 268 : 200;
  const estWidth = Math.min(
    maxWidth,
    Math.max(
      hasDesc ? 190 : 72,
      tooltip.title.length * 7.2 + (tooltip.shortcut ? tooltip.shortcut.length * 6.5 + 18 : 0) + 22
    )
  );
  const estHeight = hasDesc ? 58 : 30;
  const tooltipW = cardSize?.width ?? estWidth;
  const tooltipH = cardSize?.height ?? estHeight;

  const originX = rootRect?.x ?? 0;
  const originY = rootRect?.y ?? 0;
  const containerW =
    rootRect?.width ||
    (typeof window !== 'undefined' ? window.innerWidth : 380);
  const containerH =
    rootRect?.height ||
    (typeof window !== 'undefined' ? window.innerHeight : 640);
  const winH = typeof window !== 'undefined' ? window.innerHeight : containerH;

  let placement: 'above' | 'below' = tooltip.preferredPlacement;
  if (placement === 'below' && tooltip.rect.y + tooltip.rect.height + tooltipH + 14 > winH) {
    if (tooltip.rect.y - tooltipH - 14 >= 0) {
      placement = 'above';
    }
  } else if (placement === 'above' && tooltip.rect.y - tooltipH - 14 < 0) {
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

  const positionStyle: any =
    placement === 'below'
      ? { top: relBtnTop + tooltip.rect.height + 8 }
      : { bottom: Math.max(8, containerH - relBtnTop + 8) };

  return (
    <View
      pointerEvents="none"
      testID={`${testIDPrefix}-tooltip`}
      accessibilityLabel={`${tooltip.title}${tooltip.description ? ` - ${tooltip.description}` : ''}`}
      style={[styles.tooltipPortalWrapper, positionStyle, { left: clampedLeft, maxWidth }]}
      onLayout={(e) => {
        const { width, height } = e.nativeEvent.layout;
        if (width > 0 && height > 0) {
          setCardSize((prev) =>
            prev && Math.abs(prev.width - width) < 1 && Math.abs(prev.height - height) < 1
              ? prev
              : { width, height }
          );
        }
      }}
      {...({ 'data-placement': placement, 'data-target-id': tooltip.id } as any)}
    >
      {placement === 'below' && (
        <View
          style={[
            styles.arrowUp,
            {
              left: arrowLeft,
              borderBottomColor: cardBg,
            },
          ]}
        />
      )}
      <View
        style={[
          styles.tooltipCard,
          {
            backgroundColor: cardBg,
            borderColor: cardBorder,
          },
        ]}
      >
        <View style={styles.tooltipHeaderRow}>
          <Text style={styles.tooltipTitle}>{tooltip.title}</Text>
          {tooltip.shortcut ? (
            <View style={[styles.tooltipShortcutBadge, { backgroundColor: shortcutBg }]}>
              <Text style={styles.tooltipShortcutText}>{tooltip.shortcut}</Text>
            </View>
          ) : null}
        </View>
        {tooltip.description ? (
          <Text style={styles.tooltipDesc}>{tooltip.description}</Text>
        ) : null}
      </View>
      {placement === 'above' && (
        <View
          style={[
            styles.arrowDown,
            {
              left: arrowLeft,
              borderTopColor: cardBg,
            },
          ]}
        />
      )}
    </View>
  );
};

export interface ToolbarToggleIconProps {
  color: string;
  size?: number;
  placement?: 'top' | 'bottom';
}

/**
 * Pure-View vector icons matching rn-bahi's 20x20 grid toolbar hide/show glyphs.
 * Zero extra dependencies or image assets across iOS, Android, and Web.
 */
export const HideToolbarIcon: React.FC<ToolbarToggleIconProps> = ({
  color,
  size = 18,
  placement = 'top',
}) => {
  const k = size / 20;
  return (
    <View
      style={{
        width: size,
        height: size,
        position: 'relative',
        transform: placement === 'bottom' ? [{ rotate: '180deg' }] : undefined,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 3.5 * k,
          top: 5 * k,
          width: 13 * k,
          height: 10.5 * k,
          borderRadius: 2 * k,
          borderWidth: Math.max(1, 1.8 * k),
          borderColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: 5 * k,
          top: 6.5 * k,
          width: 10 * k,
          height: 3 * k,
          borderRadius: 1 * k,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: (8.4 - 1.9) * k,
          top: (12.6 - 0.9) * k,
          width: 3.8 * k,
          height: Math.max(1, 1.8 * k),
          borderRadius: 0.9 * k,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: (11.6 - 1.9) * k,
          top: (12.6 - 0.9) * k,
          width: 3.8 * k,
          height: Math.max(1, 1.8 * k),
          borderRadius: 0.9 * k,
          backgroundColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
    </View>
  );
};

export const ShowToolbarIcon: React.FC<ToolbarToggleIconProps> = ({
  color,
  size = 18,
  placement = 'top',
}) => {
  const k = size / 20;
  return (
    <View
      style={{
        width: size,
        height: size,
        position: 'relative',
        transform: placement === 'bottom' ? [{ rotate: '180deg' }] : undefined,
      }}
    >
      <View
        style={{
          position: 'absolute',
          left: 3.5 * k,
          top: 5 * k,
          width: 13 * k,
          height: 10.5 * k,
          borderRadius: 2 * k,
          borderWidth: Math.max(1, 1.8 * k),
          borderColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: (10 - 4.75) * k,
          top: (7.8 - 0.9) * k,
          width: 9.5 * k,
          height: Math.max(1, 1.8 * k),
          borderRadius: 0.9 * k,
          backgroundColor: color,
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: (8.4 - 1.9) * k,
          top: (11.4 - 0.9) * k,
          width: 3.8 * k,
          height: Math.max(1, 1.8 * k),
          borderRadius: 0.9 * k,
          backgroundColor: color,
          transform: [{ rotate: '45deg' }],
        }}
      />
      <View
        style={{
          position: 'absolute',
          left: (11.6 - 1.9) * k,
          top: (11.4 - 0.9) * k,
          width: 3.8 * k,
          height: Math.max(1, 1.8 * k),
          borderRadius: 0.9 * k,
          backgroundColor: color,
          transform: [{ rotate: '-45deg' }],
        }}
      />
    </View>
  );
};

interface TooltipButtonProps {
  id: string;
  title: string;
  description?: string;
  shortcut?: string;
  preferredPlacement: 'above' | 'below';
  onShowTooltip: (payload: LekhaTooltipPayload) => void;
  onHideTooltip: (id?: string) => void;
  onTooltipHoverStart?: (id: string) => void;
  onPress: () => void;
  disabled?: boolean;
  active?: boolean;
  style?: any;
  testID?: string;
  accessibilityLabel?: string;
  children: React.ReactNode;
}

export const TooltipTouchable: React.FC<TooltipButtonProps> = ({
  id,
  title,
  description,
  shortcut,
  preferredPlacement,
  onShowTooltip,
  onHideTooltip,
  onTooltipHoverStart,
  onPress,
  disabled = false,
  active = false,
  style,
  testID,
  accessibilityLabel,
  children,
}) => {
  const btnRef = useRef<any>(null);
  const isHoveredRef = useRef(false);

  useEffect(() => {
    return () => {
      isHoveredRef.current = false;
    };
  }, []);

  const show = useCallback(() => {
    if (Platform.OS !== 'web') return;
    isHoveredRef.current = true;
    onTooltipHoverStart?.(id);
    measureElementRect(btnRef.current).then((rect) => {
      if (!rect || !isHoveredRef.current) return;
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

  const hide = useCallback(() => {
    isHoveredRef.current = false;
    onHideTooltip(id);
  }, [id, onHideTooltip]);

  const webHandlers =
    Platform.OS === 'web'
      ? {
          ...keepEditorFocus,
          onMouseEnter: show,
          onMouseLeave: hide,
          onFocus: show,
          onBlur: hide,
        }
      : {};

  return (
    <TouchableOpacity
      ref={btnRef}
      testID={testID}
      onPress={() => {
        hide();
        onPress();
      }}
      disabled={disabled}
      style={style}
      activeOpacity={0.7}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel || title}
      accessibilityState={{ selected: active, disabled }}
      {...(webHandlers as any)}
    >
      {children}
    </TouchableOpacity>
  );
};

const keepEditorFocus = {
  onMouseDown: (event: any) => event.preventDefault(),
};

interface LekhaToolbarBtnProps {
  item: LekhaToolbarItem;
  args: ArgsToolbarCB;
  editor: EditorBridge;
  preferredPlacement: 'above' | 'below';
  onShowTooltip: (payload: LekhaTooltipPayload) => void;
  onHideTooltip: (id?: string) => void;
  onTooltipHoverStart?: (id: string) => void;
  testIDPrefix: string;
}

const LekhaToolbarButton: React.FC<LekhaToolbarBtnProps> = ({
  item,
  args,
  editor,
  preferredPlacement,
  onShowTooltip,
  onHideTooltip,
  onTooltipHoverStart,
  testIDPrefix,
}) => {
  const btnRef = useRef<any>(null);
  const isHoveredRef = useRef(false);
  const { toolbar } = editor.theme;
  const isActive = item.active(args);
  const isDisabled = item.disabled(args);
  const tooltipId = `tb-${item.id}`;

  useEffect(() => {
    return () => {
      isHoveredRef.current = false;
    };
  }, []);

  const showTooltip = useCallback(() => {
    if (Platform.OS !== 'web') return;
    isHoveredRef.current = true;
    onTooltipHoverStart?.(tooltipId);
    measureElementRect(btnRef.current).then((rect) => {
      if (!rect || !isHoveredRef.current) return;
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

  const hideTooltip = useCallback(() => {
    isHoveredRef.current = false;
    onHideTooltip(tooltipId);
  }, [onHideTooltip, tooltipId]);

  const webHoverProps =
    Platform.OS === 'web'
      ? {
          onMouseEnter: showTooltip,
          onMouseLeave: hideTooltip,
        }
      : {};

  const webFocusProps =
    Platform.OS === 'web'
      ? {
          ...keepEditorFocus,
          onFocus: showTooltip,
          onBlur: hideTooltip,
        }
      : {};

  return (
    <View ref={btnRef} {...(webHoverProps as any)}>
      <TouchableOpacity
        testID={`${testIDPrefix}-toolbar-btn-${item.id}`}
        onPress={() => {
          hideTooltip();
          item.onPress(args)();
        }}
        disabled={isDisabled}
        style={toolbar.toolbarButton}
        activeOpacity={0.7}
        accessibilityRole="button"
        accessibilityLabel={item.label}
        accessibilityState={{ selected: isActive, disabled: isDisabled }}
        {...(webFocusProps as any)}
      >
        <View
          style={[
            toolbar.iconWrapper,
            isActive ? toolbar.iconWrapperActive : undefined,
            isDisabled ? toolbar.iconWrapperDisabled : undefined,
          ]}
        >
          <Image
            source={item.image(args)}
            style={[
              toolbar.icon,
              isActive ? toolbar.iconActive : undefined,
              isDisabled ? toolbar.iconDisabled : undefined,
            ]}
            resizeMode="contain"
          />
        </View>
      </TouchableOpacity>
    </View>
  );
};

interface LekhaEditLinkBarProps {
  editor: EditorBridge;
  initialLink: string;
  onEditLink: (link: string) => void;
  onLinkIconClick: () => void;
  onBlur?: () => void;
  preferredPlacement: 'above' | 'below';
  onShowTooltip: (payload: LekhaTooltipPayload) => void;
  onHideTooltip: (id?: string) => void;
  onTooltipHoverStart?: (id: string) => void;
}

const LekhaEditLinkBar: React.FC<LekhaEditLinkBarProps> = ({
  editor,
  initialLink,
  onEditLink,
  onLinkIconClick,
  onBlur,
  preferredPlacement,
  onShowTooltip,
  onHideTooltip,
  onTooltipHoverStart,
}) => {
  const [link, setLink] = useState(initialLink || '');
  const [linkError, setLinkError] = useState(false);
  const { linkBarTheme } = editor.theme.toolbar;

  useEffect(() => {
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

  return (
    <View style={styles.linkBarOuter}>
      <View style={linkBarTheme.addLinkContainer}>
        <TooltipTouchable
          id="tb-link-close"
          title="Back to Toolbar"
          description="Close link editor without applying"
          preferredPlacement={preferredPlacement}
          onShowTooltip={onShowTooltip}
          onHideTooltip={onHideTooltip}
          onTooltipHoverStart={onTooltipHoverStart}
          onPress={onLinkIconClick}
          style={[editor.theme.toolbar.toolbarButton, linkBarTheme.linkToolbarButton]}
          accessibilityLabel="Close link"
        >
          <View style={[editor.theme.toolbar.iconWrapper, editor.theme.toolbar.iconWrapperActive]}>
            <Image
              source={Images.link}
              style={[editor.theme.toolbar.icon, editor.theme.toolbar.iconActive]}
              resizeMode="contain"
            />
          </View>
        </TooltipTouchable>
        <TextInput
          value={link}
          onBlur={onBlur}
          onChangeText={(txt) => {
            setLink(txt);
            if (linkError) setLinkError(false);
          }}
          onSubmitEditing={submit}
          onKeyPress={(e: any) => {
            if (e?.nativeEvent?.key === 'Escape') {
              onLinkIconClick();
            }
          }}
          placeholder={(linkBarTheme as any).hintText ?? 'Type your URL here...'}
          placeholderTextColor={linkBarTheme.placeholderTextColor}
          autoFocus
          style={[
            linkBarTheme.linkInput,
            linkError ? { borderWidth: 1, borderColor: '#ef4444' } : undefined,
          ]}
          autoCapitalize="none"
          autoCorrect={false}
          keyboardType="url"
          returnKeyType="done"
        />
        <TooltipTouchable
          id="tb-link-insert"
          title="Apply Link"
          description="Attach this URL to selected text"
          preferredPlacement={preferredPlacement}
          onShowTooltip={onShowTooltip}
          onHideTooltip={onHideTooltip}
          onTooltipHoverStart={onTooltipHoverStart}
          onPress={submit}
          style={linkBarTheme.doneButton}
          accessibilityLabel="Insert link"
        >
          <Text style={linkBarTheme.doneButtonText}>Insert</Text>
        </TooltipTouchable>
      </View>
      {linkError ? (
        <View
          testID="lekha-link-error"
          accessibilityRole="alert"
          style={[
            styles.linkErrorBanner,
            {
              backgroundColor:
                (StyleSheet.flatten(linkBarTheme.addLinkContainer) as any)?.backgroundColor ??
                'transparent',
            },
          ]}
        >
          <Text style={styles.linkErrorText}>
            Invalid URL — use http://, https://, mailto:, or tel:
          </Text>
        </View>
      ) : null}
    </View>
  );
};

export interface LekhaToolbarProps {
  editor: EditorBridge;
  items: LekhaToolbarItem[];
  headingItems: LekhaToolbarItem[];
  preferredTooltipPlacement: 'above' | 'below';
  onShowTooltip: (payload: LekhaTooltipPayload) => void;
  onHideTooltip: (id?: string) => void;
  onTooltipHoverStart?: (id: string) => void;
  toolbarPosition?: ToolbarPosition;
  isDark?: boolean;
  testIDPrefix?: string;
  hidden?: boolean;
  showToolbarToggle?: boolean;
  onHideToolbar?: () => void;
}

export const LekhaToolbar: React.FC<LekhaToolbarProps> = ({
  editor,
  items,
  headingItems,
  preferredTooltipPlacement,
  onShowTooltip,
  onHideTooltip,
  onTooltipHoverStart,
  toolbarPosition = 'top',
  isDark = false,
  testIDPrefix = 'lekha',
  hidden = false,
  showToolbarToggle = false,
  onHideToolbar,
}) => {
  const editorState = useBridgeState(editor);
  const { isKeyboardUp } = useKeyboard();
  const [toolbarContext, setToolbarContext] = useState<ToolbarContext>(ToolbarContext.Main);
  const closeLinkTimer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const closeLinkOnBlur = useRef(false);
  const webScrollRef = useRef<any>(null);

  useEffect(() => () => clearTimeout(closeLinkTimer.current), []);

  // Enable horizontal mouse-wheel scrolling on Web toolbar
  useEffect(() => {
    if (Platform.OS !== 'web' || hidden || toolbarContext === ToolbarContext.Link) {
      return;
    }
    const scrollComp = webScrollRef.current;
    const node: HTMLElement | null =
      scrollComp?.getScrollableNode?.() ??
      (scrollComp && typeof scrollComp.addEventListener === 'function' ? scrollComp : null);
    if (!node || typeof node.addEventListener !== 'function') return;

    const handleWheel = (e: WheelEvent) => {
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

  const linkSelection = useRef(editorState.selection);
  const { selection, isFocused } = editorState;
  useEffect(() => {
    const reselected = isFocused && selection.from !== selection.to;
    if (toolbarContext !== ToolbarContext.Link || reselected) {
      linkSelection.current = selection;
    }
  }, [selection, isFocused, toolbarContext]);

  const wasKeyboardUp = useRef(isKeyboardUp);
  useEffect(() => {
    const dismissed = wasKeyboardUp.current && !isKeyboardUp;
    wasKeyboardUp.current = isKeyboardUp;
    if (!dismissed || toolbarContext !== ToolbarContext.Link) return;
    const timer = setTimeout(() => setToolbarContext(ToolbarContext.Main), 300);
    return () => clearTimeout(timer);
  }, [isKeyboardUp, toolbarContext]);

  useEffect(() => {
    if (toolbarContext !== ToolbarContext.Main) {
      editor.injectJS?.(
        'if (window.tiptapCloseInlineMenu) { window.tiptapCloseInlineMenu(); } true;'
      );
    }
  }, [editor, toolbarContext]);

  // Gate useKeyboardAccessory strictly to bottom toolbars so top toolbars never distort overlap math
  const isBottomToolbar = toolbarPosition === 'bottom';
  const accessory = useKeyboardAccessory(
    !hidden && isBottomToolbar && toolbarContext !== ToolbarContext.Link
  );

  const args: ArgsToolbarCB = useMemo(
    () => ({
      editor,
      editorState,
      setToolbarContext,
      toolbarContext,
    }),
    [editor, editorState, toolbarContext]
  );

  const activeItems =
    toolbarContext === ToolbarContext.Heading ? headingItems : items;

  const closeLinkBar = () => {
    clearTimeout(closeLinkTimer.current);
    closeLinkOnBlur.current = false;
    setToolbarContext(ToolbarContext.Main);
  };

  if (hidden) return null;

  if (toolbarContext === ToolbarContext.Link) {
    return (
      <View style={styles.webToolbarBar}>
        <LekhaEditLinkBar
          editor={editor}
          initialLink={editorState.activeLink || ''}
          onLinkIconClick={() => {
            closeLinkBar();
            editor.focus();
          }}
          onEditLink={(link) => {
            if (Platform.OS !== 'android') {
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
          }}
          onBlur={() => {
            if (closeLinkOnBlur.current) closeLinkBar();
          }}
          preferredPlacement={preferredTooltipPlacement}
          onShowTooltip={onShowTooltip}
          onHideTooltip={onHideTooltip}
          onTooltipHoverStart={onTooltipHoverStart}
        />
      </View>
    );
  }

  const flattenedToolbarBody = StyleSheet.flatten(editor.theme.toolbar.toolbarBody);
  const toolbarBgColor =
    (flattenedToolbarBody && typeof flattenedToolbarBody === 'object'
      ? (flattenedToolbarBody as { backgroundColor?: string }).backgroundColor
      : undefined) ?? (isDark ? '#18181b' : '#ffffff');
  const toggleIconColor = isDark ? '#e4e4e7' : '#334155';
  const toggleDividerColor = isDark ? '#27272a' : '#e2e8f0';
  const canShowHideBtn = Boolean(showToolbarToggle && onHideToolbar);
  const iconPlacement: 'top' | 'bottom' = toolbarPosition === 'bottom' ? 'bottom' : 'top';

  if (Platform.OS === 'web') {
    return (
      <View style={styles.webToolbarBar}>
        <ScrollView
          ref={webScrollRef}
          horizontal
          showsHorizontalScrollIndicator={false}
          keyboardShouldPersistTaps="always"
          onScrollBeginDrag={() => onHideTooltip()}
          style={styles.webToolbarScroll}
          contentContainerStyle={styles.webToolbarItems}
        >
          {activeItems.map((item) => (
            <LekhaToolbarButton
              key={item.id}
              item={item}
              args={args}
              editor={editor}
              preferredPlacement={preferredTooltipPlacement}
              onShowTooltip={onShowTooltip}
              onHideTooltip={onHideTooltip}
              onTooltipHoverStart={onTooltipHoverStart}
              testIDPrefix={testIDPrefix}
            />
          ))}
        </ScrollView>
        {canShowHideBtn && (
          <View style={[styles.toolbarRightPin, { backgroundColor: toolbarBgColor }]}>
            <View
              style={[
                styles.toolbarRightDivider,
                { backgroundColor: toggleDividerColor },
              ]}
            />
            <TooltipTouchable
              id="tb-hide-toolbar"
              testID={`${testIDPrefix}-toolbar-hide-btn`}
              title="Hide toolbar"
              description="Collapse the formatting toolbar for more writing space"
              shortcut="Ctrl+Shift+H"
              preferredPlacement={preferredTooltipPlacement}
              onShowTooltip={onShowTooltip}
              onHideTooltip={onHideTooltip}
              onTooltipHoverStart={onTooltipHoverStart}
              onPress={onHideToolbar!}
              style={styles.toolbarHideBtn}
              accessibilityLabel="Hide toolbar"
            >
              <HideToolbarIcon
                color={toggleIconColor}
                size={18}
                placement={iconPlacement}
              />
            </TooltipTouchable>
          </View>
        )}
      </View>
    );
  }

  const showKeyboardDismissBtn = isBottomToolbar && isKeyboardUp;

  return (
    <View
      style={styles.nativeToolbarContainer}
      onLayout={isBottomToolbar ? accessory.onLayout : undefined}
    >
      <FlatList
        key={toolbarContext}
        data={activeItems}
        style={[editor.theme.toolbar.toolbarBody, styles.nativeToolbarList]}
        renderItem={({ item }) => (
          <LekhaToolbarButton
            item={item}
            args={args}
            editor={editor}
            preferredPlacement={preferredTooltipPlacement}
            onShowTooltip={onShowTooltip}
            onHideTooltip={onHideTooltip}
            onTooltipHoverStart={onTooltipHoverStart}
            testIDPrefix={testIDPrefix}
          />
        )}
        extraData={editor.theme}
        keyExtractor={(item) => item.id}
        horizontal
        showsHorizontalScrollIndicator={false}
        keyboardShouldPersistTaps="always"
        onScrollBeginDrag={() => onHideTooltip()}
      />
      {(canShowHideBtn || showKeyboardDismissBtn) && (
        <View
          style={[
            styles.dismissKeyboardWrap,
            { backgroundColor: toolbarBgColor },
          ]}
        >
          <View
            style={[
              styles.dismissKeyboardDivider,
              { backgroundColor: toggleDividerColor },
            ]}
          />
          {canShowHideBtn && (
            <TouchableOpacity
              testID={`${testIDPrefix}-toolbar-hide-btn`}
              style={styles.toolbarHideBtn}
              onPress={onHideToolbar}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Hide toolbar"
            >
              <HideToolbarIcon
                color={toggleIconColor}
                size={18}
                placement={iconPlacement}
              />
            </TouchableOpacity>
          )}
          {showKeyboardDismissBtn && (
            <TouchableOpacity
              testID={`${testIDPrefix}-dismiss-keyboard-btn`}
              style={styles.dismissKeyboardBtn}
              onPress={() => {
                Keyboard.dismiss();
                editor.blur();
              }}
              activeOpacity={0.7}
              accessibilityRole="button"
              accessibilityLabel="Hide keyboard"
            >
              <Image
                source={Images.keyboard}
                style={[editor.theme.toolbar.icon, styles.dismissKeyboardIcon]}
                resizeMode="contain"
              />
            </TouchableOpacity>
          )}
        </View>
      )}
    </View>
  );
};

const styles = StyleSheet.create({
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
    fontFamily: Platform.OS === 'ios' ? 'Menlo' : 'monospace',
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
