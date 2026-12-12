import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { tmpdir } from "node:os";
import { join, resolve } from "node:path";
import { chromium } from "playwright";
import { compile } from "tailwindcss";

const root = resolve(import.meta.dir, "..");
const temp = mkdtempSync(join(tmpdir(), "voidmix-themes-consumer-"));
const plainTemp = mkdtempSync(join(tmpdir(), "voidmix-themes-plain-react-"));
const run = (command, args, cwd = temp) =>
  execFileSync(command, args, { cwd, encoding: "utf8", stdio: ["ignore", "pipe", "inherit"] });

try {
  const [packed] = JSON.parse(
    run("npm", ["pack", "--ignore-scripts", "--json", "--pack-destination", temp], root),
  );
  const files = packed.files.map((file) => file.path);
  for (const file of [
    "dist/index.js",
    "dist/index.d.ts",
    "dist/tanstack.js",
    "dist/tanstack.d.ts",
    "dist/server.js",
    "dist/server.d.ts",
    "dist/styles.css",
    "LICENSE",
    "README.md",
  ]) {
    assert.ok(files.includes(file), `Missing expected file in tarball: ${file}`);
  }
  assert.ok(
    files.every((file) => /^(dist\/.*\.(js|d\.ts|css)|LICENSE|README\.md|package\.json)$/.test(file)),
  );

  const devDeps = JSON.parse(readFileSync(join(root, "package.json"), "utf8")).devDependencies;

  // 0. Verify plain React consumer WITHOUT @tanstack/react-router installs, typechecks, and bundles cleanly
  copyFileSync(join(temp, packed.filename), join(plainTemp, packed.filename));
  writeFileSync(
    join(plainTemp, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: {
        react: devDeps.react,
        "react-dom": devDeps["react-dom"],
        "@types/react": devDeps["@types/react"],
        "@types/react-dom": devDeps["@types/react-dom"],
        [packed.name]: "file:./" + packed.filename,
      },
    }),
  );
  run("bun", ["install", "--prefer-offline", "--ignore-scripts"], plainTemp);
  writeFileSync(
    join(plainTemp, "plain.tsx"),
    `import { ThemeProvider, useTheme } from "@voidmix/themes";
export function PlainApp() {
  const { theme, setTheme } = useTheme<"light" | "dark" | "system">();
  return (
    <ThemeProvider attribute="data-theme">
      <button onClick={() => setTheme("dark")}>{theme}</button>
    </ThemeProvider>
  );
}
`,
  );
  writeFileSync(
    join(plainTemp, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        module: "NodeNext",
        target: "ES2022",
        jsx: "react-jsx",
        strict: true,
        skipLibCheck: true,
        types: ["react", "react-dom"],
      },
      include: ["plain.tsx"],
    }),
  );
  run("node", [join(root, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"], plainTemp);
  const plainBundle = await Bun.build({
    entrypoints: [join(plainTemp, "plain.tsx")],
    target: "browser",
  });
  assert.equal(plainBundle.success, true, "Plain React bundle without @tanstack/react-router failed");

  // Full consumer with @tanstack/react-router
  const deps = Object.fromEntries(
    ["react", "react-dom", "@types/react", "@types/react-dom", "@tanstack/react-router", "@base-ui/react"].map(
      (name) => [name, devDeps[name]],
    ),
  );
  writeFileSync(
    join(temp, "package.json"),
    JSON.stringify({
      private: true,
      type: "module",
      dependencies: { ...deps, [packed.name]: "file:./" + packed.filename },
    }),
  );
  run("bun", ["install", "--prefer-offline", "--ignore-scripts"]);
  copyFileSync(join(import.meta.dir, "consumer.tsx"), join(temp, "consumer.tsx"));
  writeFileSync(
    join(temp, "tsconfig.json"),
    JSON.stringify({
      compilerOptions: {
        module: "NodeNext",
        target: "ES2022",
        jsx: "react-jsx",
        strict: true,
        skipLibCheck: true,
        types: ["react", "react-dom"],
      },
      include: ["consumer.tsx"],
    }),
  );
  run("node", [join(root, "node_modules/typescript/bin/tsc"), "-p", "tsconfig.json"]);

  // 1. Unit tests for @voidmix/themes/server in pure Node ESM
  run("node", [
    "--input-type=module",
    "-e",
    `
    import assert from "node:assert/strict";
    import {
      parseThemeCookie,
      resolveRequestTheme,
      serializeThemeCookie,
      getHtmlThemeProps,
      getThemeScript,
    } from "@voidmix/themes/server";

    assert.equal(parseThemeCookie("foo=1; theme=dark; bar=2"), "dark");
    assert.equal(parseThemeCookie("theme=invalid"), undefined);
    assert.equal(parseThemeCookie("theme=system"), "system");
    assert.equal(parseThemeCookie("theme=system", { enableSystem: false }), undefined);
    assert.equal(parseThemeCookie("app.theme=nord", { storageKey: "app.theme", themes: ["light", "dark", "nord"] }), "nord");

    const req = new Request("https://example.test", { headers: { cookie: "app_theme=dark" } });
    assert.deepEqual(resolveRequestTheme(req, { storageKey: "app_theme" }), {
      theme: "dark",
      hasCookie: true,
      vary: "Cookie",
    });
    assert.deepEqual(resolveRequestTheme(new Headers(), { storageKey: "app_theme" }), {
      theme: undefined,
      hasCookie: false,
      vary: "Cookie",
    });

    const cookie = serializeThemeCookie("dark", { storageKey: "app.theme", secure: true });
    assert.equal(cookie, "app.theme=dark; Max-Age=31536000; Path=/; SameSite=Lax; Secure");

    const htmlProps = getHtmlThemeProps("dark", { attribute: ["class", "data-theme"] });
    assert.equal(htmlProps.className, "dark");
    assert.equal(htmlProps["data-theme"], "dark");
    assert.deepEqual(htmlProps.style, { colorScheme: "dark" });
    assert.deepEqual(getHtmlThemeProps("system"), {});

    const xssScript = getThemeScript({ storageKey: "</script><img onerror=alert(1)>" });
    assert.doesNotMatch(xssScript, /<\\/script>/i);
    assert.match(xssScript, /\\\\u003c/);
    `,
  ]);

  // 2. SSR render both standalone & RouterProvider (@voidmix/themes/tanstack) modes
  const modes = ["default", "multiAttr", "forced", "cookieInit", "router", "adapter"];
  const html = JSON.parse(
    run("node", [
      "--input-type=module",
      "-e",
      `
      import { createElement } from "react";
      import { renderToString } from "react-dom/server";
      import { Button } from "@base-ui/react/button";
      import { ThemeScope } from "@voidmix/themes";
      import { StandaloneFixture, RouterFixture, createFixtureRouter } from "./consumer.js";

      async function renderMode(mode) {
        if (mode === "router") {
          const router = createFixtureRouter({ attribute: ["class", "data-theme"] });
          await router.load();
          return renderToString(createElement(RouterFixture, { router }));
        }
        const propsByMode = {
          default: {},
          multiAttr: { attribute: ["class", "data-theme"], storage: "both", disableTransitionOnChange: true },
          forced: { forcedTheme: "dark", attribute: "data-theme" },
          cookieInit: { initialTheme: "dark", storage: "cookie", attribute: ["class", "data-theme"] },
          adapter: { attribute: "data-theme", enableScript: false },
        };
        return renderToString(createElement(StandaloneFixture, propsByMode[mode]));
      }

      const modes = JSON.parse(process.argv[1]);
      const out = {};
      for (const mode of modes) out[mode] = await renderMode(mode);
      out.button = renderToString(createElement(ThemeScope, {
        theme: "dark",
        render: createElement(Button, {
          disabled: true,
          className: state => state.disabled ? "muted" : "active",
          style: state => ({ opacity: state.disabled ? 0.5 : 1 }),
        }),
      }));
      console.log(JSON.stringify(out));
      `,
      JSON.stringify(modes),
    ]),
  );

  // Verify SSR emits self-removing blocking script and cookieInit immediately renders dark state
  for (const mode of modes.filter((m) => m !== "adapter")) {
    assert.match(html[mode], /<script>.*document\.currentScript/i, `Missing SSR script in ${mode}`);
  }
  assert.doesNotMatch(html.adapter, /<script>/i);
  assert.match(html.cookieInit, /dark\|dark\|/);
  assert.match(html.default, /<section[^>]*data-resolved="light"/);
  assert.match(html.default, /data-palette="night"/);
  assert.match(html.button, /class="muted dark"/);
  assert.match(html.button, /color-scheme:dark/);
  assert.match(html.button, /opacity:0\.5/);

  // 3. Real Chromium hydration + FOUC + interactions + cross-tab (StorageEvent + BroadcastChannel) + adapter + ThemeScope + observeTheme
  writeFileSync(
    join(temp, "hydrate.js"),
    `
    import { StrictMode, createElement } from "react";
    import { hydrateRoot } from "react-dom/client";
    import { StandaloneFixture, RouterFixture, createFixtureRouter } from "./consumer.js";

    const mode = location.pathname.slice(1);
    const memoryStore = new Map([["theme", "dark"]]);
    window.__themeCallbacks = [];
    const propsByMode = {
      default: {},
      multiAttr: {
        attribute: ["class", "data-theme"],
        storage: "both",
        disableTransitionOnChange: true,
        onThemeChange: (t) => window.__themeCallbacks.push(t),
      },
      forced: { forcedTheme: "dark", attribute: "data-theme" },
      cookieInit: { initialTheme: "dark", storage: "cookie", attribute: ["class", "data-theme"] },
      adapter: {
        attribute: "data-theme",
        enableScript: false,
        storageAdapter: {
          read: (k) => memoryStore.get(k),
          write: (k, v) => { memoryStore.set(k, v); window.__adapterValue = v; },
        },
        onThemeChange: (t) => window.__themeCallbacks.push(t),
      },
    };

    const opts = {
      onRecoverableError(error) {
        window.dispatchEvent(new ErrorEvent("error", { message: error.message, error }));
      },
    };

    async function boot() {
      if (mode === "router") {
        const router = createFixtureRouter({ attribute: ["class", "data-theme"] });
        await router.load();
        hydrateRoot(
          document.getElementById("app"),
          createElement(StrictMode, null, createElement(RouterFixture, { router })),
          opts,
        );
        return;
      }
      hydrateRoot(
        document.getElementById("app"),
        createElement(StrictMode, null, createElement(StandaloneFixture, propsByMode[mode] ?? {})),
        opts,
      );
    }

    boot();
    `,
  );

  const bundle = await Bun.build({
    entrypoints: [join(temp, "hydrate.js")],
    target: "browser",
    define: { "process.env.NODE_ENV": '"development"' },
  });
  if (!bundle.success) throw new AggregateError(bundle.logs, "Could not bundle consumer fixture");
  const script = await bundle.outputs[0].text();

  const server = Bun.serve({
    hostname: "127.0.0.1",
    port: 0,
    fetch(req) {
      const path = new URL(req.url).pathname.slice(1);
      if (path === "hydrate.js") {
        return new Response(script, { headers: { "Content-Type": "text/javascript" } });
      }
      return new Response(
        `<!doctype html><html><head><title>@voidmix/themes test</title></head><body><div id="app">${html[path] ?? ""}</div><script type="module" src="/hydrate.js"></script></body></html>`,
        { headers: { "Content-Type": "text/html" } },
      );
    },
  });

  try {
    const browser = await chromium.launch();
    try {
      const context = await browser.newContext({ colorScheme: "dark" });
      const page = await context.newPage();
      page.setDefaultTimeout(5000);
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));
      page.on("console", (msg) => {
        if (msg.type() === "error") errors.push(msg.text());
      });

      const go = (mode) => page.goto(new URL(mode, server.url).href);
      const state = () => page.locator("#state").textContent();

      // Mode 1: TanStack RouterProvider + ScriptOnce zero-FOUC with system dark
      await go("router");
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true);
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark");
      assert.equal(await page.evaluate(() => document.documentElement.style.colorScheme), "dark");
      await page.waitForFunction(
        () => document.querySelector("#state")?.textContent === "system|dark|dark||light,dark,system",
      );

      // OS media query live reaction (dark -> light)
      await page.emulateMedia({ colorScheme: "light" });
      await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "light");
      assert.equal(await state(), "system|light|light||light,dark,system");

      // User switches to dark -> persisted & applied
      await page.getByRole("button", { name: "Set dark" }).click();
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark");
      assert.equal(await page.evaluate(() => localStorage.getItem("theme")), "dark");

      // Reload with localStorage="dark" while OS is light -> zero FOUC + StrictMode single callback
      await go("multiAttr");
      assert.equal(await page.evaluate(() => document.documentElement.classList.contains("dark")), true);
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark");
      await page.getByRole("button", { name: "Set light" }).click();
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "light");
      assert.match(await page.evaluate(() => document.cookie), /theme=light/);
      assert.deepEqual(await page.evaluate(() => window.__themeCallbacks), ["light"]);

      // Cross-tab storage event synchronization
      await page.evaluate(() => {
        localStorage.setItem("theme", "dark");
        window.dispatchEvent(
          new StorageEvent("storage", {
            key: "theme",
            newValue: "dark",
            oldValue: "light",
          }),
        );
      });
      await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "dark");

      // A portaled popup keeps its nearest scope even when the document is dark.
      const consumer = createRequire(join(temp, "package.json"));
      const styles = consumer.resolve("@voidmix/themes/styles.css");
      assert.equal(consumer.resolve("@voidmix/themes/tailwind.css"), styles);
      const variant = readFileSync(styles, "utf8");
      const compiler = await compile(variant + "\n@tailwind utilities;");
      await page.addStyleTag({ content: compiler.build(["[--palette:light]", "dark:[--palette:dark]"]) });
      const scopeBox = page.locator("#scope-box");
      const trigger = page.locator(".trigger.trigger-scope");
      assert.equal(await trigger.evaluate((el) => el.style.padding), "4px");
      assert.equal(await trigger.evaluate((el) => el.style.margin), "2px");
      await page.getByRole("button", { name: "Open scoped dialog" }).click();
      const portal = page.getByTestId("portal");
      await portal.getByText("element,scope").waitFor();
      assert.equal(await portal.evaluate((el) => el.closest("#app") === null), true);
      assert.equal(await portal.evaluate((el) => el.style.padding), "");
      assert.equal(await portal.evaluate((el) => el.classList.contains("card")), false);
      assert.equal(await portal.getAttribute("data-theme"), "light");
      const palette = (locator) =>
        locator.evaluate((el) => getComputedStyle(el).getPropertyValue("--palette").trim());
      assert.equal(await palette(portal), "light");
      assert.equal(await palette(portal.getByRole("dialog")), "light");

      // ThemeScope (light -> dark -> system) + observeTheme
      assert.equal(await page.locator("#scope-box").getAttribute("data-theme"), "light");
      const beforeScope = await page.locator("#scope").textContent();
      await page.getByRole("button", { name: "Toggle scope" }).click();
      assert.equal(await page.locator("#scope-box").getAttribute("data-theme"), "dark");
      assert.equal(await scopeBox.getAttribute("data-resolved"), "dark");
      assert.equal(await portal.getAttribute("data-theme"), "dark");
      assert.equal(await palette(portal), "dark");
      assert.equal(await palette(portal.getByRole("dialog")), "dark");
      await page.waitForFunction(
        (prev) => document.querySelector("#scope")?.textContent !== prev,
        beforeScope,
      );
      const afterScope = await page.locator("#scope").textContent();
      assert.match(afterScope ?? "", /^dark\|[1-9]\d*$/);
      // Toggle scope again -> "system" resolves to current OS theme ("light")
      await page.getByRole("button", { name: "Toggle scope" }).click();
      assert.equal(await page.locator("#scope-box").getAttribute("data-theme"), "light");
      assert.match(await page.locator("#scope").textContent(), /^system\|/);
      assert.equal(await portal.getAttribute("data-theme"), "light");
      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForFunction(() => document.querySelector("#scope-box")?.dataset.resolved === "dark");
      assert.equal(await portal.evaluate((el) => el.style.colorScheme), "dark");
      await page.getByRole("button", { name: "Close scoped dialog" }).click();
      await portal.waitFor({ state: "detached" });
      await page.emulateMedia({ colorScheme: "light" });
      await page.getByRole("button", { name: "Set light" }).click();
      await page.getByRole("button", { name: "Open scoped dialog" }).click();
      await page.emulateMedia({ colorScheme: "dark" });
      await page.waitForFunction(() => document.querySelector("#scope-box")?.dataset.resolved === "dark");
      assert.equal(await palette(portal), "dark");
      assert.equal(await palette(portal.getByRole("dialog")), "dark");

      // forcedTheme locks DOM to dark without overwriting localStorage
      await page.evaluate(() => localStorage.setItem("theme", "light"));
      await go("forced");
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark");
      assert.equal(await page.evaluate(() => localStorage.getItem("theme")), "light");

      // cookieInit mode + BroadcastChannel cross-tab sync between two real tabs!
      await page.evaluate(() => {
        document.cookie = "theme=dark; Path=/";
      });
      await go("cookieInit");
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "dark");
      const tab2 = await context.newPage();
      await tab2.goto(new URL("cookieInit", server.url).href);
      await tab2.getByRole("button", { name: "Set light" }).click();
      await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "light");
      await tab2.close();

      // Custom storageAdapter mode (no SSR script, reads initial dark from adapter, writes on change)
      await go("adapter");
      await page.waitForFunction(() => document.documentElement.getAttribute("data-theme") === "dark");
      await page.getByRole("button", { name: "Set light" }).click();
      assert.equal(await page.evaluate(() => document.documentElement.getAttribute("data-theme")), "light");
      assert.equal(await page.evaluate(() => window.__adapterValue), "light");
      assert.deepEqual(await page.evaluate(() => window.__themeCallbacks), ["light"]);

      assert.deepEqual(errors, []);
    } finally {
      await browser.close();
    }
  } finally {
    server.stop(true);
  }

  console.log(
    `${packed.name}@${packed.version} passed plain-React & TanStack tarball install, Node ESM, TypeScript, SSR, StrictMode hydration, FOUC, cross-tab StorageEvent & BroadcastChannel, storageAdapter, forcedTheme, and ThemeScope checks (${packed.size} bytes).`,
  );
} finally {
  rmSync(temp, { recursive: true, force: true });
  rmSync(plainTemp, { recursive: true, force: true });
}
