import "@designcodeio/threeui/style.css";
import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { BrowserRouter, HashRouter } from "react-router-dom";
import App from "./App";
import { AuthProvider } from "./context/AuthContext";
import { CityProvider } from "./context/CityContext";
import { ReducedMotionProvider } from "./context/ReducedMotionContext";
import "./styles/theme.css";
import "./styles/a11y.css";

const useHashRouter = import.meta.env.VITE_ROUTER_MODE === "hash";
const Router = useHashRouter ? HashRouter : BrowserRouter;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <Router>
      <ReducedMotionProvider>
        <CityProvider>
          <AuthProvider>
            <App />
          </AuthProvider>
        </CityProvider>
      </ReducedMotionProvider>
    </Router>
  </StrictMode>,
);
