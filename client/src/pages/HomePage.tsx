import { KageLandingPage } from "@designcodeio/threeui/components/KageLandingPage";
import { useEffect } from "react";
import { useNavigate } from "react-router-dom";

const ALLOWED_ROUTES = new Set([
  "/",
  "/movies",
  "/theatres",
  "/offers",
  "/login",
  "/register",
  "/owner/login",
  "/owner/register",
  "/admin/login",
  "/my-bookings",
  "/owner",
  "/owner/reports",
  "/admin",
  "/advanced",
]);

/**
 * SeatVision by 3click Home Page
 * Renders ThreeUI Community's KageLandingPage (MIT License, Copyright (c) 2026 Meng To)
 * using the exact requested typography & color props.
 * The adapted public/landing-pages/kage.html preserves layout, scroll scenes, motion,
 * MIT license header, and credits ThreeUI.
 */
export function HomePage() {
  const navigate = useNavigate();

  useEffect(() => {
    function onMessage(event: MessageEvent) {
      if (event.origin !== window.location.origin) return;
      const data = event.data as { type?: string; route?: string } | null;
      if (data?.type === "SEATVISION_NAV" && typeof data.route === "string") {
        if (ALLOWED_ROUTES.has(data.route)) {
          navigate(data.route);
        }
      }
    }
    window.addEventListener("message", onMessage);
    return () => window.removeEventListener("message", onMessage);
  }, [navigate]);

  return (
    <div className="sv-home-shell" aria-label="SeatVision by 3click home">
      <KageLandingPage
        className="sv-home-frame"
        headingFont="onest"
        bodyFont="onest"
        headingWeight="400"
        bodyWeight="300"
        primaryColor="#e0231c"
        headingSize={46}
        bodySize={17}
        headingLetterSpacing={-0.012}
      />
    </div>
  );
}
