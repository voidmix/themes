import * as React from "react";
import { useTheme } from "./theme-provider.js";
import type { Attribute, ThemeScopeProps } from "./types.js";

const ThemeScopeContext = React.createContext<string | undefined>(undefined);

/**
 * Returns the nearest enclosing `<ThemeScope theme="...">` value, if any.
 */
export function useThemeScope(): string | undefined {
  return React.useContext(ThemeScopeContext);
}

const DEFAULT_SCOPE_ATTRIBUTES: Attribute[] = ["class", "data-theme"];

/**
 * Creates an isolated theme scope for a subtree (e.g. a light preview card inside a dark app).
 * Pairs with `@voidmix/themes/tailwind.css` so Tailwind `dark:` utilities stop at the scope boundary.
 */
export const ThemeScope = React.forwardRef<HTMLDivElement, ThemeScopeProps>(function ThemeScope(
  {
    theme,
    attribute = DEFAULT_SCOPE_ATTRIBUTES,
    enableColorScheme = true,
    value,
    className,
    style,
    children,
    ...rest
  },
  forwardedRef,
) {
  const { systemTheme } = useTheme();
  const attrs = Array.isArray(attribute) ? attribute : [attribute];
  const effectiveTheme = theme === "system" ? systemTheme : theme;
  const resolved = effectiveTheme ? (value?.[effectiveTheme] ?? effectiveTheme) : undefined;

  const classes: string[] = [];
  const dataProps: Record<string, string | undefined> = {};

  for (const attr of attrs) {
    if (attr === "class") {
      if (resolved) classes.push(resolved);
    } else {
      dataProps[attr] = resolved;
    }
  }

  if (className) classes.push(className);

  const mergedStyle: React.CSSProperties | undefined =
    enableColorScheme && (effectiveTheme === "light" || effectiveTheme === "dark")
      ? { colorScheme: effectiveTheme, ...style }
      : style;

  return (
    <ThemeScopeContext.Provider value={theme}>
      <div
        ref={forwardedRef}
        {...rest}
        {...dataProps}
        className={classes.length ? classes.join(" ") : undefined}
        style={mergedStyle}
      >
        {children}
      </div>
    </ThemeScopeContext.Provider>
  );
});
