import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { AppProviders } from "./app/providers";
import "./index.css";

const rootContainer = document.getElementById("root");
if (!rootContainer) {
  throw new Error("Root container #root not found");
}

createRoot(rootContainer).render(
  <StrictMode>
    <AppProviders />
  </StrictMode>
);
