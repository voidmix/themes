import { useEffect, useRef, useState } from "react";
import {
  createMemoryHistory,
  createRootRoute,
  createRouter,
  RouterProvider,
} from "@tanstack/react-router";
import {
  observeTheme,
  ThemeProvider,
  ThemeScope,
  useTheme,
  useThemeScope,
  type ThemeProviderProps,
} from "@voidmix/themes";
import { ThemeProvider as TanStackThemeProvider } from "@voidmix/themes/tanstack";

function Controls() {
  const { theme, resolvedTheme, systemTheme, forcedTheme, setTheme, themes } = useTheme();
  const [scopeTheme, setScopeTheme] = useState<"light" | "dark" | "system">("light");
  const [observedCount, setObservedCount] = useState(0);
  const scopeChildRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const el = scopeChildRef.current;
    if (!el) return;
    return observeTheme(el, () => setObservedCount((n) => n + 1));
  }, []);

  return (
    <div>
      <output id="state">
        {`${theme ?? "undef"}|${resolvedTheme ?? "undef"}|${systemTheme ?? "undef"}|${forcedTheme ?? ""}|${themes.join(",")}`}
      </output>
      <button type="button" onClick={() => setTheme("dark")}>
        Set dark
      </button>
      <button type="button" onClick={() => setTheme("light")}>
        Set light
      </button>
      <button type="button" onClick={() => setTheme("system")}>
        Set system
      </button>
      <button
        type="button"
        onClick={() =>
          setScopeTheme((s) => (s === "light" ? "dark" : s === "dark" ? "system" : "light"))
        }
      >
        Toggle scope
      </button>
      <ThemeScope id="scope-box" theme={scopeTheme}>
        <ScopeReader innerRef={scopeChildRef} observedCount={observedCount} />
      </ThemeScope>
    </div>
  );
}

function ScopeReader({
  innerRef,
  observedCount,
}: {
  innerRef: React.RefObject<HTMLDivElement | null>;
  observedCount: number;
}) {
  const scope = useThemeScope();
  return (
    <div ref={innerRef}>
      <output id="scope">{`${scope ?? ""}|${observedCount}`}</output>
    </div>
  );
}

export function createFixtureRouter(props: Omit<ThemeProviderProps, "children"> = {}) {
  const rootRoute = createRootRoute({
    component: () => (
      <TanStackThemeProvider {...props}>
        <Controls />
      </TanStackThemeProvider>
    ),
  });
  return createRouter({
    routeTree: rootRoute,
    history: createMemoryHistory({ initialEntries: ["/"] }),
  });
}

export function StandaloneFixture(props: Omit<ThemeProviderProps, "children"> = {}) {
  return (
    <ThemeProvider {...props}>
      <Controls />
    </ThemeProvider>
  );
}

export function RouterFixture({
  router,
}: {
  router: ReturnType<typeof createFixtureRouter>;
}) {
  return <RouterProvider router={router} />;
}
