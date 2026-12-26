import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { Loader2 } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

export function ProtectedRoute() {
  const { isAuthenticated, isLoading } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#020713] text-[#EEF6FF]">
        <div className="flex items-center gap-3 rounded-2xl border border-[#153E63] bg-[#07182B]/80 px-5 py-3.5 text-sm">
          <Loader2 className="h-4 w-4 animate-spin text-[#13AAFF]" aria-hidden="true" />
          <span>Verifying Mission Control session...</span>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" replace state={{ from: location }} />;
  }

  return <Outlet />;
}
