import "@testing-library/jest-dom/vitest";
import { cleanup } from "@testing-library/react";
import { afterEach } from "vitest";
import { useRuntimeConfigStore } from "@/shared/config/runtimeConfig";
import { useBreadcrumbStore } from "@/shared/layout/breadcrumbStore";

afterEach(() => {
  cleanup();
  window.localStorage.clear();
  window.sessionStorage.clear();
  useRuntimeConfigStore.getState().resetRuntimeConfig();
  useBreadcrumbStore.getState().setSubLabel(null);
});
