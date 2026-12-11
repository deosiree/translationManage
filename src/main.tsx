import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { queryClient } from "@/app/queryClient";
import { useAuthStore } from "@/modules/auth/store";
import { setUnauthorizedHandler } from "@/shared/api/client";
import { router } from "./app/router";
import "./index.css";

setUnauthorizedHandler(() => {
  useAuthStore.getState().clearSession();
  void router.navigate({ to: "/login" });
});

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  </StrictMode>
);
