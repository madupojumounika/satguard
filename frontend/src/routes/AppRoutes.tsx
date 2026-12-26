import { useEffect } from 'react';
import { BrowserRouter, Route, Routes, useLocation } from 'react-router-dom';
import { ProtectedRoute } from '../components/ProtectedRoute';
import { useAuth } from '../context/AuthContext';
import { AuthPage } from '../pages/AuthPage';
import { DashboardModulePlaceholderPage } from '../pages/DashboardModulePlaceholderPage';
import { LandingPage } from '../pages/LandingPage';
import { MissionControlPage } from '../pages/MissionControlPage';
import { OnboardingPage } from '../pages/OnboardingPage';
import { PlaceholderRoutePage } from '../pages/PlaceholderRoutePage';

function ScrollToTop() {
  const { pathname } = useLocation();
  useEffect(() => {
    window.scrollTo(0, 0);
  }, [pathname]);
  return null;
}

function DualContextPlaceholder({
  title,
  routePath,
  description,
}: {
  title: string;
  routePath: string;
  description: string;
}) {
  const { isAuthenticated } = useAuth();
  if (isAuthenticated) {
    return (
      <DashboardModulePlaceholderPage
        title={title}
        routePath={routePath}
        description={description}
      />
    );
  }
  return (
    <PlaceholderRoutePage
      title={title}
      routePath={routePath}
      description={description}
    />
  );
}

export function AppRoutes() {
  return (
    <BrowserRouter>
      <ScrollToTop />
      <Routes>
        <Route path="/" element={<LandingPage />} />

        <Route path="/auth" element={<AuthPage initialMode="signin" />} />
        <Route path="/login" element={<AuthPage initialMode="signin" />} />
        <Route path="/signup" element={<AuthPage initialMode="signup" />} />

        <Route element={<ProtectedRoute />}>
          <Route path="/onboarding" element={<OnboardingPage />} />
          <Route path="/mission-control" element={<MissionControlPage />} />
          <Route
            path="/fault-diagnosis"
            element={
              <DashboardModulePlaceholderPage
                title="Fault Diagnosis (Coming Soon)"
                routePath="/fault-diagnosis"
                description="Diagnostic root-cause investigation and subsystem fault attribution will be implemented in a subsequent phase."
              />
            }
          />
          <Route
            path="/predictive-health"
            element={
              <DashboardModulePlaceholderPage
                title="Predictive Health (Coming Soon)"
                routePath="/predictive-health"
                description="Component health forecasting and uncertainty quantification panels will be implemented in a subsequent phase."
              />
            }
          />
          <Route
            path="/alert-center"
            element={
              <DashboardModulePlaceholderPage
                title="Alert Center (Coming Soon)"
                routePath="/alert-center"
                description="Full threshold rule management, alert acknowledgment, and triage history will be implemented in a subsequent phase."
              />
            }
          />
          <Route
            path="/research-analytics"
            element={
              <DashboardModulePlaceholderPage
                title="Research & Analytics (Coming Soon)"
                routePath="/research-analytics"
                description="Interactive dataset benchmarks and AI pipeline evaluation notebooks will be implemented in a subsequent phase."
              />
            }
          />
          <Route
            path="/engineering-reports"
            element={
              <DashboardModulePlaceholderPage
                title="Engineering Reports (Coming Soon)"
                routePath="/engineering-reports"
                description="Exportable mission diagnostics and spacecraft health summaries will be implemented in a subsequent phase."
              />
            }
          />
          <Route
            path="/settings"
            element={
              <DashboardModulePlaceholderPage
                title="Workspace Settings (Coming Soon)"
                routePath="/settings"
                description="Operator preferences, notification thresholds, and data-source configuration will be implemented in a subsequent phase."
              />
            }
          />
        </Route>

        <Route
          path="/digital-twin"
          element={
            <DualContextPlaceholder
              title="Spacecraft Digital Twin Studio"
              routePath="/digital-twin"
              description="Temporary route placeholder. The dedicated full-screen Digital Twin subsystem explorer will be implemented in a subsequent phase."
            />
          }
        />
        <Route
          path="/explore"
          element={
            <DualContextPlaceholder
              title="Satellite Explorer (Coming Soon)"
              routePath="/explore"
              description="Coming soon. The Satellite Explorer catalog and orbital parameters view will be built in a subsequent phase."
            />
          }
        />
        <Route
          path="/orbital-intelligence"
          element={
            <DualContextPlaceholder
              title="Orbital Intelligence (Coming Soon)"
              routePath="/orbital-intelligence"
              description="Coming soon. Full SGP4 orbital propagation, pass predictions, and CelesTrak ephemeris inspection will be implemented in a subsequent phase."
            />
          }
        />
        <Route
          path="/telemetry-intelligence"
          element={
            <DualContextPlaceholder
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
            <DualContextPlaceholder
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
          path="/legal/privacy"
          element={
            <PlaceholderRoutePage
              title="Privacy Policy (Placeholder)"
              routePath="/legal/privacy"
              description="Placeholder legal page for the SatGuard AI research prototype. Account credentials are stored hashed for authentication only."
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
              description="This route is not yet configured in the current SatGuard AI release. Return to the SatGuard AI landing page."
            />
          }
        />
      </Routes>
    </BrowserRouter>
  );
}
