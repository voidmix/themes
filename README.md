# @voidmix/themes

Zero-FOUC theming for **React**, **TanStack Start**, and **TanStack Router** — zero runtime dependencies, native `<ScriptOnce>` adapter, Cookie SSR helpers, multi-attribute sync, custom storage adapters, `BroadcastChannel` cross-tab sync, and CSS `@scope` themed subtrees.

[![npm version](https://img.shields.io/npm/v/@voidmix/themes)](https://www.npmjs.com/package/@voidmix/themes)
[![CI](https://github.com/voidmix/themes/actions/workflows/ci.yml/badge.svg)](https://github.com/voidmix/themes/actions/workflows/ci.yml)
[![license](https://img.shields.io/npm/l/@voidmix/themes)](./LICENSE)

---

## Features

- **Zero runtime dependencies** — pure ESM + strict `.d.ts` built with `tsdown` (Rolldown). Works in any React 18/19 app without requiring `@tanstack/react-router`.
- **Dedicated TanStack adapter (`@voidmix/themes/tanstack`)** — injects an XSS-safe blocking script via TanStack Router's `<ScriptOnce>` during SSR with automatic CSP nonce pickup and self-cleanup before React 19 hydration.
- **Drop-in `next-themes` ergonomics** — `ThemeProvider`, typed `useTheme<T>()`, `systemTheme`, `resolvedTheme`, `forcedTheme`, `disableTransitionOnChange`, `enableColorScheme`, `onThemeChange`, and optional View Transitions API.
- **Multi-attribute & custom storage support** — target `"class"`, `"data-theme"`, any `data-*`, or an array like `["class", "data-theme"]`; persist via `localStorage`, `cookie`, `"both"`, or a custom `storageAdapter` (Tauri, Electron, tests).
- **Cross-tab synchronization** — keeps tabs in sync via both `StorageEvent` and `BroadcastChannel` (including `storage="cookie"` mode).
- **Cookie SSR helpers (`@voidmix/themes/server`)** — runtime-agnostic `parseThemeCookie`, `resolveRequestTheme`, `serializeThemeCookie`, `getHtmlThemeProps`, and `getThemeScript` (zero React, zero DOM).
- **Scoped themes (`<ThemeScope>`, `observeTheme`, `@voidmix/themes/tailwind.css`)** — nest light cards inside dark pages (or vice versa, including `theme="system"`) with CSS `@scope`-aware Tailwind v4 `dark:` variants and Canvas/chart theme observation.

---

## Install

```bash
npm install @voidmix/themes
# or
pnpm add @voidmix/themes
# or
bun add @voidmix/themes
```

Peer dependencies: `react >= 18` (and optional `@tanstack/react-router >= 1` when importing `@voidmix/themes/tanstack`).

---

## Entrypoints

| Entrypoint | Purpose |
| --- | --- |
| `@voidmix/themes` | React 18/19 core (`ThemeProvider`, `useTheme`, `ThemeScope`, `useThemeScope`, `observeTheme`, plus SSR helpers). Zero router dependency. |
| `@voidmix/themes/tanstack` | TanStack Start / TanStack Router `ThemeProvider` using `<ScriptOnce>` (re-exports everything from `@voidmix/themes`). |
| `@voidmix/themes/server` | Pure server/runtime-agnostic helpers (`parseThemeCookie`, `resolveRequestTheme`, `serializeThemeCookie`, `getHtmlThemeProps`, `getThemeScript`). |
| `@voidmix/themes/tailwind.css` | Tailwind CSS v4 `@custom-variant dark` with `@scope` boundary support for `<ThemeScope>`. |

---

## Quick Start (React / Vite / Tauri)

```tsx
import { ThemeProvider, useTheme } from "@voidmix/themes";

export function App() {
  return (
    <ThemeProvider attribute={["class", "data-theme"]} defaultTheme="system">
      <ThemeToggle />
    </ThemeProvider>
  );
}

function ThemeToggle() {
  const { theme, resolvedTheme, setTheme } = useTheme();
  return (
    <button
      type="button"
      onClick={() => setTheme(resolvedTheme === "dark" ? "light" : "dark")}
    >
      Current: {theme ?? "…"}
    </button>
  );
}
```

---

## Quick Start (TanStack Start & Cookie SSR)

```tsx
import { createRootRoute, HeadContent, Outlet, Scripts } from "@tanstack/react-router";
import { createServerFn } from "@tanstack/react-start";
import { getRequest } from "@tanstack/react-start/server";
import { ThemeProvider } from "@voidmix/themes/tanstack";
import { getHtmlThemeProps, resolveRequestTheme } from "@voidmix/themes/server";

const getInitialTheme = createServerFn({ method: "GET" }).handler(() => {
  return resolveRequestTheme(getRequest(), { storageKey: "theme" }).theme;
});

export const Route = createRootRoute({
  loader: () => getInitialTheme(),
  component: RootDocument,
});

function RootDocument() {
  const initialTheme = Route.useLoaderData();
  const htmlProps = getHtmlThemeProps(initialTheme, {
    attribute: ["class", "data-theme"],
  });

  return (
    <html lang="en" {...htmlProps} suppressHydrationWarning>
      <head>
        <HeadContent />
      </head>
      <body>
        <ThemeProvider
          initialTheme={initialTheme}
          storage="both"
          storageKey="theme"
          attribute={["class", "data-theme"]}
        >
          <Outlet />
        </ThemeProvider>
        <Scripts />
      </body>
    </html>
  );
}
```

---

## Scoped Themes & Tailwind CSS v4

Import the `@scope`-aware dark variant in your CSS entry:

```css
@import "tailwindcss";
@import "@voidmix/themes/tailwind.css";
```

Then render isolated subtrees anywhere:

```tsx
import { ThemeScope } from "@voidmix/themes";

export function PreviewCard() {
  return (
    <ThemeScope theme="light" className="rounded-xl border p-4">
      Always renders with light tokens, even inside a dark page.
    </ThemeScope>
  );
}
```

---

## License

MIT © [Zack](https://github.com/loyep)
