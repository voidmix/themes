import { defineConfig, type UserConfig } from "tsdown";

const shared = {
  format: ["esm"],
  dts: true,
  fixedExtension: false,
  platform: "neutral",
  target: "es2022",
} satisfies UserConfig;

export default defineConfig([
  {
    ...shared,
    entry: {
      server: "src/server.ts",
    },
    clean: true,
  },
  {
    ...shared,
    entry: {
      index: "src/index.ts",
      tanstack: "src/tanstack.tsx",
    },
    clean: false,
    copy: [{ from: "src/tailwind-dark-variant.css", rename: "tailwind.css" }],
    banner: { js: '"use client";' },
    deps: {
      neverBundle: ["./server.js"],
    },
  },
]);
