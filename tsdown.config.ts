import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: {
      server: "src/server.ts",
    },
    format: ["esm"],
    dts: true,
    clean: true,
    fixedExtension: false,
    platform: "neutral",
    target: "es2022",
  },
  {
    entry: {
      index: "src/index.ts",
      tanstack: "src/tanstack.tsx",
    },
    format: ["esm"],
    dts: true,
    clean: false,
    fixedExtension: false,
    platform: "neutral",
    target: "es2022",
    banner: { js: '"use client";' },
    deps: {
      neverBundle: ["./server.js"],
    },
  },
]);
