import path from "node:path";
import tailwindcss from "@tailwindcss/vite";
import react from "@vitejs/plugin-react";
import { loadEnv } from "vite";
import { defineConfig } from "vitest/config";

export default defineConfig(({ mode }) => {
  const loadedEnv = loadEnv(mode, process.cwd(), "");
  const goTarget = loadedEnv.VITE_GO_API_TARGET || "http://127.0.0.1:8080";
  const shouldProxyGo = /^https?:\/\//.test(goTarget);

  return {
    plugins: [react(), tailwindcss()],
    resolve: {
      alias: {
        "@": path.resolve(import.meta.dirname, "./src"),
      },
    },
    server: {
      port: 5173,
      ...(shouldProxyGo
        ? {
            proxy: {
              "/api": {
                target: goTarget,
                changeOrigin: true,
              },
            },
          }
        : {}),
    },
    test: {
      environment: "happy-dom",
      globals: true,
      setupFiles: ["./tests/setup.ts"],
      include: ["tests/**/*.test.{ts,tsx}"],
    },
  };
});
