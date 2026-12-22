import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { useRuntimeConfigStore } from "@/shared/config/runtimeConfig";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  useRuntimeConfigStore.getState().resetRuntimeConfig();
});
