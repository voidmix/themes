import { useEffect, useRef, useState } from "react";
import { Dialog } from "@base-ui/react/dialog";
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
  useThemeScopeProps,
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
      <ThemeScope
        theme="system"
        render={(props) => <button {...props} type="button" />}
        onClick={() => setTheme("system")}
      >
        Set system
      </ThemeScope>
      <ThemeScope theme="dark">
        <ThemeScope
          id="scope-box"
          theme={scopeTheme}
          className="card"
          style={{ padding: 12 }}
          render={(props, state) => <section {...props} data-resolved={state.resolvedTheme} />}
        >
          <ScopeReader innerRef={scopeChildRef} observedCount={observedCount} />
          <ScopedDialog
            onToggle={() =>
              setScopeTheme((s) => (s === "light" ? "dark" : s === "dark" ? "system" : "light"))
            }
          />
        </ThemeScope>
      </ThemeScope>
    </div>
  );
}

function ScopedDialog({ onToggle }: { onToggle: () => void }) {
  const scopeProps = useThemeScopeProps();
  const scopeRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const [clicks, setClicks] = useState("");

  return (
    <Dialog.Root>
      <ThemeScope
        theme="nord"
        attribute="data-palette"
        value={{ nord: "night" }}
        ref={scopeRef}
        className="trigger-scope"
        style={{ padding: 4 }}
        onClick={() => setClicks((s) => s + "scope")}
        render={
          <div
            ref={triggerRef}
            className="trigger"
            style={{ margin: 2 }}
            onClick={(event) => {
              if (scopeRef.current === event.currentTarget && triggerRef.current === event.currentTarget) {
                setClicks("element,");
              }
            }}
          />
        }
      >
        <Dialog.Trigger>Open scoped dialog</Dialog.Trigger>
      </ThemeScope>
      <Dialog.Portal
        {...scopeProps}
        data-testid="portal"
        className={`${scopeProps.className} [--palette:light] dark:[--palette:dark]`}
      >
        <Dialog.Popup style={{ position: "fixed" }} className="[--palette:light] dark:[--palette:dark]">
          <Dialog.Title>Scoped dialog</Dialog.Title>
          <Dialog.Description>{clicks}</Dialog.Description>
          <button type="button" onClick={onToggle}>Toggle scope</button>
          <Dialog.Close>Close scoped dialog</Dialog.Close>
        </Dialog.Popup>
      </Dialog.Portal>
    </Dialog.Root>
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
