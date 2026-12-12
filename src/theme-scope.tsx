import * as React from "react";
import { COLOR_SCHEME_MEDIA, getHtmlThemeProps } from "./server.js";
import type { Attribute, HtmlThemeProps, ThemeScopeProps } from "./types.js";

const DEFAULT_SCOPE_ATTRIBUTES: Attribute[] = ["class", "data-theme"];
const ThemeScopeContext = React.createContext<{ theme?: string; props: HtmlThemeProps }>({
  props: {},
});

/** The nearest scope's declared theme, including the literal "system". */
export function useThemeScope(): string | undefined {
  return React.useContext(ThemeScopeContext).theme;
}

/** Spread these theme attributes onto a portal root inside the same React tree. */
export function useThemeScopeProps(): HtmlThemeProps {
  return React.useContext(ThemeScopeContext).props;
}

function subscribeSystemTheme(notify: () => void) {
  if (!window.matchMedia) return () => {};
  const media = window.matchMedia(COLOR_SCHEME_MEDIA);
  media.addEventListener("change", notify);
  return () => media.removeEventListener("change", notify);
}

function readSystemTheme() {
  if (!window.matchMedia) return undefined;
  return window.matchMedia(COLOR_SCHEME_MEDIA).matches ? "dark" : "light";
}

const skipSubscription = () => () => {};
const unresolved = () => undefined;

type RootProps = React.ComponentPropsWithRef<"div"> & HtmlThemeProps;
type RootRef = React.Ref<HTMLDivElement>;
type RenderedProps = Omit<RootProps, "className" | "style"> & {
  className?: string | ((state: unknown) => string | undefined);
  style?: React.CSSProperties | ((state: unknown) => React.CSSProperties | undefined);
};

function getElementRef(element: React.ReactElement<RenderedProps>): RootRef | undefined {
  // Reading the other location triggers a development warning in React 18 or 19.
  if (React.version.startsWith("18.")) {
    return (element as { ref?: RootRef }).ref;
  }
  return element.props.ref;
}

function attachRef(ref: NonNullable<RootRef>, node: HTMLDivElement) {
  if (typeof ref === "function") {
    const cleanup = ref(node);
    return typeof cleanup === "function" ? cleanup : () => ref(null);
  }
  ref.current = node;
  return () => {
    ref.current = null;
  };
}

function mergeRefs(outer: RootRef, inner?: RootRef): React.RefCallback<HTMLElement> | null {
  if (!outer && !inner) return null;
  const refs = new Set([outer, inner]);
  const cleanups: Array<() => void> = [];
  return (node: HTMLDivElement | null) => {
    for (const cleanup of cleanups) cleanup();
    cleanups.length = 0;
    if (node) {
      for (const ref of refs) {
        if (ref) cleanups.push(attachRef(ref, node));
      }
    }
  };
}

type ScopeEvent = React.SyntheticEvent & {
  preventBaseUIHandler?: () => void;
  baseUIHandlerPrevented?: boolean;
};

function mergeRootProps(scope: RootProps, element: RenderedProps): RenderedProps {
  // Base UI resolves these callbacks with the rendered component's own state.
  const { className, style } = element;
  const classes = (name?: string) => [name, scope.className].filter(Boolean).join(" ") || undefined;
  const merged: RenderedProps & Record<string, unknown> = {
    ...scope,
    ...element,
    className:
      typeof className === "function" ? (state) => classes(className(state)) : classes(className),
    style:
      typeof style === "function"
        ? (state) => ({ ...scope.style, ...style(state) })
        : { ...scope.style, ...style },
  };
  for (const [key, inner] of Object.entries(element)) {
    if (!/^on[A-Z]/.test(key)) continue;
    const outer: unknown = scope[key as keyof RootProps];
    if (typeof inner === "function" && typeof outer === "function") {
      merged[key] = (event: ScopeEvent) => {
        event.preventBaseUIHandler ??= () => {
          event.baseUIHandlerPrevented = true;
        };
        inner(event);
        if (!event.baseUIHandlerPrevented) outer(event);
      };
    }
  }
  return merged;
}

/** Creates an isolated theme scope, optionally composing with an existing element. */
export const ThemeScope = React.forwardRef<HTMLDivElement, ThemeScopeProps>(function ThemeScope(
  {
    theme,
    attribute = DEFAULT_SCOPE_ATTRIBUTES,
    enableColorScheme = true,
    value,
    render,
    className,
    style,
    ...rest
  },
  forwardedRef,
) {
  const followSystem = theme === "system";
  const systemTheme = React.useSyncExternalStore(
    followSystem ? subscribeSystemTheme : skipSubscription,
    followSystem ? readSystemTheme : unresolved,
    unresolved,
  );
  const resolvedTheme = followSystem ? systemTheme : theme;
  const context = React.useMemo(
    () => ({
      theme,
      props: getHtmlThemeProps(resolvedTheme, { attribute, enableColorScheme, value }),
    }),
    [theme, resolvedTheme, attribute, enableColorScheme, value],
  );

  const element = React.isValidElement<RenderedProps>(render) ? render : undefined;
  const elementRef = element && getElementRef(element);
  const ref = React.useMemo(() => mergeRefs(forwardedRef, elementRef), [forwardedRef, elementRef]);
  const props = {
    ...rest,
    ...context.props,
    className: [context.props.className, className].filter(Boolean).join(" ") || undefined,
    style: context.props.style ? { ...context.props.style, ...style } : style,
  };

  let root: React.ReactElement;
  if (typeof render === "function") {
    root = render({ ...props, ref }, { theme, resolvedTheme });
  } else if (element) {
    root = React.cloneElement(element, { ...mergeRootProps(props, element.props), ref });
  } else {
    root = <div {...props} ref={ref} />;
  }

  return <ThemeScopeContext.Provider value={context}>{root}</ThemeScopeContext.Provider>;
});
