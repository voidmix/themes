import * as React from "react";
import {
  COLOR_SCHEME_MEDIA,
  COLOR_SCHEMES,
  DEFAULT_STORAGE_KEY,
  DEFAULT_THEMES,
  getThemeScript,
  isValidTheme,
  parseThemeCookie,
  serializeThemeCookie,
} from "./server.js";
import type {
  Attribute,
  CookieOptions,
  ResolvedSystemTheme,
  StorageMode,
  ThemeProviderProps,
  ThemeStorageAdapter,
  UseThemeProps,
} from "./types.js";

const ThemeContext = React.createContext<UseThemeProps | undefined>(undefined);
const DEFAULT_THEME_LIST: readonly string[] = [...DEFAULT_THEMES];
const isServer = typeof window === "undefined";

function getSystemTheme(media?: MediaQueryList | MediaQueryListEvent): ResolvedSystemTheme {
  const query = media ?? (isServer ? undefined : window.matchMedia(COLOR_SCHEME_MEDIA));
  return query?.matches ? "dark" : "light";
}

function readStoredTheme(
  storage: StorageMode,
  storageKey: string,
  themes: readonly string[],
  enableSystem: boolean,
  storageAdapter?: ThemeStorageAdapter,
): string | undefined {
  if (storageAdapter) {
    try {
      const fromAdapter = storageAdapter.read(storageKey);
      if (isValidTheme(fromAdapter, themes, enableSystem)) return fromAdapter;
    } catch {
      // Ignore adapter read errors.
    }
    return undefined;
  }
  if (isServer) return undefined;
  if (storage === "cookie" || storage === "both") {
    const fromCookie = parseThemeCookie(document.cookie, {
      storageKey,
      themes,
      enableSystem,
    });
    if (fromCookie) return fromCookie;
  }
  if (storage === "localStorage" || storage === "both") {
    try {
      const fromStorage = window.localStorage.getItem(storageKey);
      if (isValidTheme(fromStorage, themes, enableSystem)) return fromStorage;
    } catch {
      // Storage may be unavailable in restricted contexts.
    }
  }
  return undefined;
}

function writeStoredTheme(
  theme: string,
  storage: StorageMode,
  storageKey: string,
  cookieOptions?: CookieOptions,
  storageAdapter?: ThemeStorageAdapter,
): void {
  if (storageAdapter) {
    try {
      storageAdapter.write(storageKey, theme);
    } catch {
      // Ignore adapter write errors.
    }
    return;
  }
  if (isServer) return;
  if (storage === "localStorage" || storage === "both") {
    try {
      window.localStorage.setItem(storageKey, theme);
    } catch {
      // Ignore quota or privacy mode errors.
    }
  }
  if (storage === "cookie" || storage === "both") {
    try {
      const secure =
        cookieOptions?.secure ??
        (typeof location !== "undefined" && location.protocol === "https:");
      document.cookie = serializeThemeCookie(theme, {
        ...cookieOptions,
        secure,
        storageKey,
      });
    } catch {
      // Ignore cookie write errors.
    }
  }
}

function disableTransitions(nonce?: string): () => void {
  const style = document.createElement("style");
  if (nonce) style.setAttribute("nonce", nonce);
  style.appendChild(
    document.createTextNode(
      "*,*::before,*::after{-webkit-transition:none!important;-moz-transition:none!important;-o-transition:none!important;-ms-transition:none!important;transition:none!important}",
    ),
  );
  document.head.appendChild(style);
  return () => {
    void window.getComputedStyle(document.body).opacity;
    requestAnimationFrame(() => {
      style.remove();
    });
  };
}

interface ThemeScriptComponentProps {
  script: string;
  nonce?: string;
  renderScript?: (script: string, nonce?: string) => React.ReactNode;
}

const ThemeScript = React.memo(function ThemeScript({
  script,
  nonce,
  renderScript,
}: ThemeScriptComponentProps) {
  if (renderScript) {
    return <>{renderScript(script, nonce)}</>;
  }
  if (!isServer) return null;
  return (
    <script
      nonce={nonce}
      dangerouslySetInnerHTML={{
        __html: `${script};document.currentScript?.remove()`,
      }}
    />
  );
});

const defaultContext: UseThemeProps = {
  setTheme: () => {},
  themes: [],
};

/**
 * Read and update the active theme inside a `<ThemeProvider>`.
 */
export function useTheme<T extends string = string>(): UseThemeProps<T> {
  return (React.useContext(ThemeContext) ?? defaultContext) as unknown as UseThemeProps<T>;
}

/**
 * Root theme provider for React 18/19 (zero router coupling).
 * Emits a zero-FOUC self-removing blocking script during SSR, synchronizes DOM attributes,
 * OS preferences, storage/cookies/custom adapters, and cross-tab updates.
 */
export function ThemeProvider(props: ThemeProviderProps) {
  const parentContext = React.useContext(ThemeContext);
  if (parentContext) return <>{props.children}</>;
  return <ThemeProviderInner {...props} />;
}

function ThemeProviderInner({
  children,
  themes: themesProp = DEFAULT_THEME_LIST,
  defaultTheme: defaultThemeProp,
  forcedTheme,
  initialTheme,
  enableSystem = true,
  enableColorScheme = true,
  disableTransitionOnChange = false,
  viewTransition = false,
  enableScript = true,
  storageKey = DEFAULT_STORAGE_KEY,
  storage = "localStorage",
  cookieOptions,
  storageAdapter,
  syncTabs = true,
  onThemeChange,
  attribute = "class",
  value,
  nonce,
  renderScript,
}: ThemeProviderProps) {
  // Stabilize inline array/object literals passed by consumers.
  const themesKey = themesProp.join("\0");
  const themes = React.useMemo(() => [...themesProp], [themesKey]);
  const attrsKey = Array.isArray(attribute) ? attribute.join("\0") : attribute;
  const attrs = React.useMemo<Attribute[]>(
    () => (Array.isArray(attribute) ? attribute : [attribute]),
    [attrsKey],
  );
  const valueKey = value ? JSON.stringify(value) : "";
  const valueMap = React.useMemo(() => value, [valueKey]);
  const attrValues = React.useMemo(
    () => (valueMap ? Object.values(valueMap) : themes),
    [valueMap, themes],
  );
  const cookieKey = cookieOptions ? JSON.stringify(cookieOptions) : "";
  const stableCookieOptions = React.useMemo(() => cookieOptions, [cookieKey]);

  const defaultTheme = defaultThemeProp ?? (enableSystem ? "system" : themes[0] ?? "light");
  const normalizedInitial = isValidTheme(initialTheme, themes, enableSystem)
    ? initialTheme
    : undefined;

  // Match SSR initial render identically to prevent React 19 hydration mismatches.
  // The inline script handles DOM attributes synchronously before first paint.
  const [theme, setThemeState] = React.useState<string | undefined>(normalizedInitial);
  const [systemTheme, setSystemTheme] = React.useState<ResolvedSystemTheme | undefined>(undefined);

  const themeRef = React.useRef<string | undefined>(theme);
  themeRef.current = theme;
  const onThemeChangeRef = React.useRef(onThemeChange);
  onThemeChangeRef.current = onThemeChange;
  const storageAdapterRef = React.useRef(storageAdapter);
  storageAdapterRef.current = storageAdapter;
  const channelRef = React.useRef<BroadcastChannel | null>(null);

  const applyThemeToDom = React.useCallback(
    (nextTheme: string | undefined, useViewTransition = false) => {
      if (isServer || !nextTheme) return;

      let resolved = nextTheme;
      if (nextTheme === "system" && enableSystem) {
        resolved = getSystemTheme();
      }

      const mapped = valueMap?.[resolved] ?? resolved;

      const mutate = () => {
        const cleanup = disableTransitionOnChange ? disableTransitions(nonce) : undefined;
        const root = document.documentElement;

        for (const attr of attrs) {
          if (attr === "class") {
            root.classList.remove(...attrValues);
            if (mapped) root.classList.add(mapped);
          } else if (mapped) {
            root.setAttribute(attr, mapped);
          } else {
            root.removeAttribute(attr);
          }
        }

        if (enableColorScheme) {
          const scheme = COLOR_SCHEMES.includes(resolved as ResolvedSystemTheme)
            ? resolved
            : COLOR_SCHEMES.includes(defaultTheme as ResolvedSystemTheme)
              ? defaultTheme
              : null;
          if (scheme) root.style.colorScheme = scheme;
          else root.style.removeProperty("color-scheme");
        }

        cleanup?.();
      };

      const prefersReducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      const docWithVT = document as Document & {
        startViewTransition?: (cb: () => void) => unknown;
      };

      if (
        useViewTransition &&
        !prefersReducedMotion &&
        typeof docWithVT.startViewTransition === "function"
      ) {
        docWithVT.startViewTransition(mutate);
      } else {
        mutate();
      }
    },
    [
      attrs,
      attrValues,
      defaultTheme,
      disableTransitionOnChange,
      enableColorScheme,
      enableSystem,
      nonce,
      valueMap,
    ],
  );

  // Hydrate persisted client theme & OS preference after mount.
  React.useEffect(() => {
    const stored = readStoredTheme(
      storage,
      storageKey,
      themes,
      enableSystem,
      storageAdapterRef.current,
    );
    const hydrated = stored ?? normalizedInitial ?? defaultTheme;
    themeRef.current = hydrated;
    setThemeState(hydrated);
    if (enableSystem) {
      setSystemTheme(getSystemTheme());
    }
  }, [defaultTheme, enableSystem, normalizedInitial, storage, storageKey, themes, storageAdapter]);

  // Apply theme to DOM whenever active or forced theme changes.
  const activeTheme = forcedTheme ?? theme;
  React.useEffect(() => {
    applyThemeToDom(activeTheme, false);
  }, [activeTheme, applyThemeToDom]);

  // Subscribe to OS color scheme changes.
  React.useEffect(() => {
    if (!enableSystem) return;
    const media = window.matchMedia(COLOR_SCHEME_MEDIA);
    const handleMediaChange = (event: MediaQueryListEvent) => {
      const nextSystem = getSystemTheme(event);
      setSystemTheme(nextSystem);
      if ((forcedTheme ?? themeRef.current) === "system") {
        applyThemeToDom("system", false);
      }
    };
    media.addEventListener("change", handleMediaChange);
    return () => media.removeEventListener("change", handleMediaChange);
  }, [applyThemeToDom, enableSystem, forcedTheme]);

  // Cross-tab synchronization via StorageEvent (localStorage/both) and BroadcastChannel (all modes).
  React.useEffect(() => {
    if (isServer || !syncTabs) return;

    const cleanups: Array<() => void> = [];

    if (!storageAdapterRef.current && (storage === "localStorage" || storage === "both")) {
      const handleStorage = (event: StorageEvent) => {
        if (event.key !== storageKey) return;
        const next = isValidTheme(event.newValue, themes, enableSystem)
          ? event.newValue
          : defaultTheme;
        themeRef.current = next;
        setThemeState(next);
      };
      window.addEventListener("storage", handleStorage);
      cleanups.push(() => window.removeEventListener("storage", handleStorage));
    }

    if (typeof BroadcastChannel !== "undefined") {
      try {
        const channel = new BroadcastChannel(`voidmix-themes:${storageKey}`);
        channelRef.current = channel;
        const handleMessage = (event: MessageEvent<unknown>) => {
          const candidate = typeof event.data === "string" ? event.data : undefined;
          if (!isValidTheme(candidate, themes, enableSystem)) return;
          themeRef.current = candidate;
          setThemeState(candidate);
        };
        channel.addEventListener("message", handleMessage);
        cleanups.push(() => {
          channel.removeEventListener("message", handleMessage);
          channel.close();
          if (channelRef.current === channel) channelRef.current = null;
        });
      } catch {
        // BroadcastChannel may be unavailable in opaque origins.
      }
    }

    return () => {
      for (const cleanup of cleanups) cleanup();
    };
  }, [defaultTheme, enableSystem, storage, storageKey, syncTabs, themes]);

  const setTheme = React.useCallback(
    (next: string | ((prev: string) => string)) => {
      const base = themeRef.current ?? defaultTheme;
      const resolvedNext = typeof next === "function" ? next(base) : next;
      if (!isValidTheme(resolvedNext, themes, enableSystem)) return;

      themeRef.current = resolvedNext;
      setThemeState(resolvedNext);
      writeStoredTheme(
        resolvedNext,
        storage,
        storageKey,
        stableCookieOptions,
        storageAdapterRef.current,
      );
      if (syncTabs) {
        try {
          channelRef.current?.postMessage(resolvedNext);
        } catch {
          // Ignore closed channel errors.
        }
      }
      if (!forcedTheme) {
        applyThemeToDom(resolvedNext, viewTransition);
      }
      onThemeChangeRef.current?.(resolvedNext);
    },
    [
      applyThemeToDom,
      defaultTheme,
      enableSystem,
      forcedTheme,
      stableCookieOptions,
      storage,
      storageKey,
      syncTabs,
      themes,
      viewTransition,
    ],
  );

  const script = React.useMemo(
    () =>
      enableScript
        ? getThemeScript({
            attribute: attrs,
            storageKey,
            storage,
            defaultTheme,
            forcedTheme,
            themes,
            enableSystem,
            enableColorScheme,
            value: valueMap,
          })
        : "",
    [
      attrs,
      defaultTheme,
      enableColorScheme,
      enableScript,
      enableSystem,
      forcedTheme,
      storage,
      storageKey,
      themes,
      valueMap,
    ],
  );

  const providerValue = React.useMemo<UseThemeProps>(() => {
    const resolvedTheme =
      activeTheme === "system" ? (enableSystem ? systemTheme : undefined) : activeTheme;
    return {
      theme,
      setTheme,
      forcedTheme,
      resolvedTheme,
      themes: enableSystem ? [...themes, "system"] : themes,
      systemTheme: enableSystem ? systemTheme : undefined,
    };
  }, [activeTheme, enableSystem, forcedTheme, setTheme, systemTheme, theme, themes]);

  return (
    <ThemeContext.Provider value={providerValue}>
      {enableScript ? <ThemeScript script={script} nonce={nonce} renderScript={renderScript} /> : null}
      {children}
    </ThemeContext.Provider>
  );
}
