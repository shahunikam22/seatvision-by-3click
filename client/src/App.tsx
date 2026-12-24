import { Navigate, Route, Routes } from "react-router-dom";
import { AdminDashboardPage } from "./pages/admin/AdminDashboardPage";
import { AdvancedHubPage } from "./pages/advanced/AdvancedHubPage";
import { AdminLoginPage } from "./pages/auth/AdminLoginPage";
import { CustomerLoginPage } from "./pages/auth/CustomerLoginPage";
import { CustomerRegisterPage } from "./pages/auth/CustomerRegisterPage";
import { OwnerLoginPage } from "./pages/auth/OwnerLoginPage";
import { OwnerRegisterPage } from "./pages/auth/OwnerRegisterPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { HomePage } from "./pages/HomePage";
import { MovieDetailPage } from "./pages/MovieDetailPage";
import { MoviesPage } from "./pages/MoviesPage";
import { MyBookingsPage } from "./pages/MyBookingsPage";
import { OffersPage } from "./pages/OffersPage";
import { OwnerDashboardPage } from "./pages/owner/OwnerDashboardPage";
import { OwnerReportsPage } from "./pages/owner/OwnerReportsPage";
import { SeatBookingPage } from "./pages/SeatBookingPage";
import { SplitPayPage } from "./pages/SplitPayPage";
import { TheatresPage } from "./pages/TheatresPage";
import { TicketPage } from "./pages/TicketPage";

export default function App() {
  return (
    <Routes>
      {/* ThreeUI KageLandingPage Home */}
      <Route path="/" element={<HomePage />} />

      {/* Separate role login & registration portals */}
      <Route path="/login" element={<CustomerLoginPage />} />
      <Route path="/register" element={<CustomerRegisterPage />} />
      <Route path="/owner/login" element={<OwnerLoginPage />} />
      <Route path="/owner/register" element={<OwnerRegisterPage />} />
      <Route path="/admin/login" element={<AdminLoginPage />} />

      {/* Public Discovery */}
      <Route path="/movies" element={<MoviesPage />} />
      <Route path="/movies/:idOrSlug" element={<MovieDetailPage />} />
      <Route path="/theatres" element={<TheatresPage />} />
      <Route path="/offers" element={<OffersPage />} />

      {/* End-to-End Booking Flow */}
      <Route path="/book/:showId" element={<SeatBookingPage />} />
      <Route path="/checkout/:showId" element={<CheckoutPage />} />
      <Route path="/split-pay/:inviteToken" element={<SplitPayPage />} />
      <Route path="/ticket/:bookingCode" element={<TicketPage />} />
      <Route path="/my-bookings" element={<MyBookingsPage />} />

      {/* Owner & Admin Consoles + MIS */}
      <Route path="/owner" element={<OwnerDashboardPage />} />
      <Route path="/owner/reports" element={<OwnerReportsPage />} />
      <Route path="/admin" element={<AdminDashboardPage />} />

      {/* Advanced Suite: AI, Voice (EN/HI/MR), Live Room, Sound, Comfort, Exits, AR, VR */}
      <Route path="/advanced" element={<AdvancedHubPage initialTab="assistant" />} />
      <Route path="/advanced/exits/:showId" element={<AdvancedHubPage initialTab="exits" />} />
      <Route path="/advanced/ar-finder/:bookingCode" element={<AdvancedHubPage initialTab="ar" />} />

      <Route path="*" element={<Navigate to="/" replace />} />
    </Routes>
  );
}
