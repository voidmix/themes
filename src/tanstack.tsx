import * as React from "react";
import { ScriptOnce, useRouter } from "@tanstack/react-router";
import { ThemeProvider as CoreThemeProvider } from "./theme-provider.js";
import type { ThemeProviderProps } from "./types.js";

const isServer = typeof window === "undefined";

function TanStackThemeScript({ script, nonce }: { script: string; nonce?: string }) {
  const router = useRouter({ warn: false });
  if (router) {
    return <ScriptOnce>{script}</ScriptOnce>;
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
}

function renderTanStackScript(script: string, nonce?: string): React.ReactNode {
  return <TanStackThemeScript script={script} nonce={nonce} />;
}

/**
 * TanStack Start & TanStack Router `<ThemeProvider>`.
 * Uses TanStack Router's `<ScriptOnce>` during SSR for automatic CSP nonce pickup and self-cleanup,
 * falling back cleanly to a self-removing inline `<script>` if rendered outside a `RouterProvider`.
 */
export function ThemeProvider(props: ThemeProviderProps) {
  return <CoreThemeProvider {...props} renderScript={props.renderScript ?? renderTanStackScript} />;
}

export {
  getHtmlThemeProps,
  getThemeScript,
  isValidTheme,
  observeTheme,
  parseThemeCookie,
  resolveRequestTheme,
  serializeThemeCookie,
  ThemeScope,
  useTheme,
  useThemeScope,
  useThemeScopeProps,
} from "./index.js";

export type {
  Attribute,
  CookieOptions,
  DataAttribute,
  HtmlThemeProps,
  ObserveThemeOptions,
  ResolvedRequestTheme,
  ResolvedSystemTheme,
  ResolveRequestThemeOptions,
  StorageMode,
  ThemeProviderProps,
  ThemeScopeProps,
  ThemeScopeState,
  ThemeScriptOptions,
  ThemeStorageAdapter,
  UseThemeProps,
} from "./index.js";
