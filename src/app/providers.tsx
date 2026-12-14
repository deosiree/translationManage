import { QueryClientProvider } from "@tanstack/react-query";
import { RouterProvider } from "@tanstack/react-router";
import { useEffect } from "react";
import { useAuthStore } from "@/modules/auth";
import { setGoTokenReader, setGoUnauthorizedHandler } from "@/shared/http/goClient";
import { queryClient } from "./queryClient";
import { router } from "./router";

export function AppProviders() {
  useEffect(() => {
    setGoTokenReader(() => useAuthStore.getState().token);
    setGoUnauthorizedHandler(() => {
      useAuthStore.getState().clearSession();
      void router.navigate({ to: "/login" });
    });

    return () => {
      setGoTokenReader(null);
      setGoUnauthorizedHandler(null);
    };
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  );
}
