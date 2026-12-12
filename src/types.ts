import type {
  ComponentPropsWithoutRef,
  CSSProperties,
  HTMLAttributes,
  ReactElement,
  ReactNode,
  RefCallback,
} from "react";

export type DataAttribute = `data-${string}`;
export type Attribute = DataAttribute | "class";
export type StorageMode = "localStorage" | "cookie" | "both";
export type ResolvedSystemTheme = "light" | "dark";

export interface CookieOptions {
  /** Cookie max-age in seconds. Defaults to 1 year (31536000). */
  maxAge?: number;
  /** Cookie path. Defaults to "/". */
  path?: string;
  /** Optional cookie domain. */
  domain?: string;
  /** SameSite policy. Defaults to "Lax". */
  sameSite?: "Lax" | "Strict" | "None";
  /** Whether to include the Secure flag. Defaults to auto (true on HTTPS). */
  secure?: boolean;
}

export interface ThemeStorageAdapter {
  read: (key: string) => string | null | undefined;
  write: (key: string, value: string) => void;
}

export interface ThemeScriptOptions {
  /** HTML attribute(s) updated on `document.documentElement`. Defaults to `"class"`. */
  attribute?: Attribute | Attribute[];
  /** Storage key / cookie name. Defaults to `"theme"`. */
  storageKey?: string;
  /** Storage backend(s) to read from. Defaults to `"localStorage"`. */
  storage?: StorageMode;
  /** Default theme when no persisted preference exists. Defaults to `"system"` if `enableSystem` is true, else `"light"`. */
  defaultTheme?: string;
  /** Forced theme that overrides stored preference for this view. */
  forcedTheme?: string;
  /** List of valid theme names (excluding `"system"`). Defaults to `["light", "dark"]`. */
  themes?: readonly string[];
  /** Enable `"system"` theme resolution via `prefers-color-scheme`. Defaults to `true`. */
  enableSystem?: boolean;
  /** Sync `document.documentElement.style.colorScheme`. Defaults to `true`. */
  enableColorScheme?: boolean;
  /** Optional mapping from theme name to DOM attribute/class value. */
  value?: Record<string, string>;
}

export interface ThemeProviderProps extends ThemeScriptOptions {
  children?: ReactNode;
  /**
   * Optional theme resolved on the server (e.g. via `parseThemeCookie` or `resolveRequestTheme`).
   * Eliminates hydration delay and makes `theme` immediately defined on the first render.
   */
  initialTheme?: string;
  /** Cookie serialization options when `storage` is `"cookie"` or `"both"`. */
  cookieOptions?: CookieOptions;
  /** Optional custom storage adapter (e.g. Tauri store, Electron store, or in-memory test store). */
  storageAdapter?: ThemeStorageAdapter;
  /** Synchronize theme changes across browser tabs via `StorageEvent` and `BroadcastChannel`. Defaults to `true`. */
  syncTabs?: boolean;
  /** Callback invoked when the user updates the theme via `setTheme`. */
  onThemeChange?: (theme: string) => void;
  /** Temporarily disable CSS transitions during theme swaps to avoid mixed-speed flashes. Defaults to `false`. */
  disableTransitionOnChange?: boolean;
  /** Wrap DOM theme swaps in `document.startViewTransition()` when supported and motion is not reduced. Defaults to `false`. */
  viewTransition?: boolean;
  /** Inject the anti-FOUC inline script during SSR. Defaults to `true`. */
  enableScript?: boolean;
  /** Optional CSP nonce applied to injected `<script>` / `<style>` elements. */
  nonce?: string;
  /**
   * Optional custom renderer for the anti-FOUC script (used by `@voidmix/themes/tanstack`
   * to emit TanStack Router's `<ScriptOnce>`).
   */
  renderScript?: (script: string, nonce?: string) => ReactNode;
}

export interface UseThemeProps<T extends string = string> {
  /** Available theme names (includes `"system"` when `enableSystem` is true). */
  themes: T[];
  /** Active forced theme for the current route/provider, if any. */
  forcedTheme?: T;
  /** Update the active theme preference. */
  setTheme: (theme: T | ((prev: T) => T)) => void;
  /** Active user theme preference (`"light"`, `"dark"`, `"system"`, or a custom theme). */
  theme?: T;
  /** Resolved concrete theme applied to the DOM (`"light"`, `"dark"`, or custom theme). */
  resolvedTheme?: T;
  /** Current OS preference when `enableSystem` is enabled. */
  systemTheme?: ResolvedSystemTheme;
}

export interface HtmlThemeProps {
  className?: string;
  style?: CSSProperties;
  [key: DataAttribute]: string | undefined;
}

export interface ResolveRequestThemeOptions {
  /** Cookie name to read. Defaults to `"theme"`. */
  storageKey?: string;
  /** List of valid theme names (excluding `"system"`). Defaults to `["light", "dark"]`. */
  themes?: readonly string[];
  /** Whether `"system"` is accepted as a valid theme. Defaults to `true`. */
  enableSystem?: boolean;
}

export interface ResolvedRequestTheme {
  /** Validated theme read from the request Cookie header, or `undefined` if absent/invalid. */
  theme: string | undefined;
  /** Whether a valid theme cookie was present on the request. */
  hasCookie: boolean;
  /** Recommended `Vary` header value for cookie-dependent SSR responses. */
  vary: "Cookie";
}

export interface ThemeScopeState {
  /** Theme requested by this scope, before system resolution or DOM mapping. */
  theme: string;
  /** Concrete theme name. A system theme is unresolved during SSR. */
  resolvedTheme: string | undefined;
}

export interface ThemeScopeProps extends ComponentPropsWithoutRef<"div"> {
  /** Replace the default div with an element, or spread the supplied props in a render function. */
  render?:
    | ReactElement
    | ((
        props: HTMLAttributes<HTMLElement> & HtmlThemeProps & { ref: RefCallback<HTMLElement> | null },
        state: ThemeScopeState,
      ) => ReactElement);
  /** Scoped theme for this subtree (`"light"`, `"dark"`, `"system"`, or a custom theme). */
  theme: string;
  /** HTML attribute(s) applied to the scope element. Defaults to `["class", "data-theme"]`. */
  attribute?: Attribute | Attribute[];
  /** Sync `style.colorScheme` on the scope element. Defaults to `true`. */
  enableColorScheme?: boolean;
  /** Optional mapping from theme name to DOM attribute/class value. */
  value?: Record<string, string>;
}

export interface ObserveThemeOptions {
  /** DOM attributes to watch on ancestor elements. Defaults to `["class", "data-theme", "style"]`. */
  attributes?: string[];
}
