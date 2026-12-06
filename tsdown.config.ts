import { defineConfig } from "tsdown";

export default defineConfig([
  {
    entry: {
      index: "src/index.ts",
      tanstack: "src/tanstack.tsx",
    },
    format: ["esm"],
    dts: true,
    clean: true,
    fixedExtension: false,
    platform: "neutral",
    target: "es2022",
    banner: { js: '"use client";' },
  },
  {
    entry: {
      server: "src/server.ts",
    },
    format: ["esm"],
    dts: true,
    clean: false,
    fixedExtension: false,
    platform: "neutral",
    target: "es2022",
  },
]);
