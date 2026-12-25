import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { LandingPage } from '../pages/LandingPage';
import { PlaceholderRoutePage } from '../pages/PlaceholderRoutePage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LandingPage />} />
        <Route
          path="/mission-control"
          element={
            <PlaceholderRoutePage
              title="Mission Control Workspace"
              routePath="/mission-control"
              description="Temporary route placeholder. The full Mission Control workspace will be implemented in a subsequent SatGuard AI build phase."
            />
          }
        />
        <Route
          path="/digital-twin"
          element={
            <PlaceholderRoutePage
              title="Spacecraft Digital Twin Studio"
              routePath="/digital-twin"
              description="Temporary route placeholder. The dedicated full-screen Digital Twin subsystem explorer will be implemented in a subsequent phase."
            />
          }
        />
        <Route
          path="/explore"
          element={
            <PlaceholderRoutePage
              title="Satellite Explorer (Coming Soon)"
              routePath="/explore"
              description="Coming soon. The Satellite Explorer catalog and orbital parameters view will be built in a subsequent phase."
            />
          }
        />
        <Route
          path="/orbital-intelligence"
          element={
            <PlaceholderRoutePage
              title="Orbital Intelligence (Coming Soon)"
              routePath="/orbital-intelligence"
              description="Coming soon. Full SGP4 orbital propagation, pass predictions, and CelesTrak ephemeris inspection will be implemented in a subsequent phase."
            />
          }
        />
        <Route
          path="/telemetry-intelligence"
          element={
            <PlaceholderRoutePage
              title="Telemetry Intelligence (Coming Soon)"
              routePath="/telemetry-intelligence"
              description="Coming soon. Multi-channel spacecraft telemetry inspection and historical dataset exploration will be implemented in a subsequent phase."
            />
          }
        />
        <Route
          path="/contact"
          element={
            <PlaceholderRoutePage
              title="Contact SatGuard AI (Coming Soon)"
              routePath="/contact"
              description="Coming soon. Project contact channels and collaboration inquiry details will be published in a subsequent phase."
            />
          }
        />
        <Route
          path="/docs"
          element={
            <PlaceholderRoutePage
              title="Documentation Portal (Coming Soon)"
              routePath="/docs"
              description="Coming soon. Interactive user and API documentation for SatGuard AI will be published alongside backend and AI service implementation."
            />
          }
        />
        <Route
          path="/anomaly-detection"
          element={
            <PlaceholderRoutePage
              title="AI Anomaly Detection"
              routePath="/anomaly-detection"
              description="Temporary route placeholder. Telemetry anomaly inspection and alert triage views will be implemented in a subsequent phase."
            />
          }
        />
        <Route
          path="/research"
          element={
            <PlaceholderRoutePage
              title="Research & Technology Architecture"
              routePath="/research"
              description="Temporary route placeholder. Detailed architecture notes and dataset benchmarks will be added in a subsequent phase."
            />
          }
        />
        <Route
          path="/auth"
          element={
            <PlaceholderRoutePage
              title="Authentication & Onboarding"
              routePath="/auth"
              description="Temporary route placeholder. Account creation and mission workspace sign-in will be implemented in a subsequent phase."
            />
          }
        />
        <Route
          path="/legal/privacy"
          element={
            <PlaceholderRoutePage
              title="Privacy Policy (Placeholder)"
              routePath="/legal/privacy"
              description="Placeholder legal page for the SatGuard AI research prototype. No personal telemetry or user account data is collected on Page 01."
            />
          }
        />
        <Route
          path="/legal/terms"
          element={
            <PlaceholderRoutePage
              title="Terms of Use (Placeholder)"
              routePath="/legal/terms"
              description="Placeholder terms page for the SatGuard AI research prototype. All orbital and spacecraft health visualizations on Page 01 are illustrative."
            />
          }
        />
        <Route
          path="*"
          element={
            <PlaceholderRoutePage
              title="Route Not Yet Implemented"
              routePath="*"
              description="This route is not yet configured in the Page 01 landing release. Return to the SatGuard AI landing page."
            />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
