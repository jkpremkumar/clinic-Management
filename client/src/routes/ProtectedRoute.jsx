import { Navigate, Outlet, useLocation } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';

// UX guard only. The backend independently enforces every permission.
export default function ProtectedRoute({ doctorOnly = false, superAdminOnly = false, roles = null }) {
  const { user, loading } = useAuth();
  const location = useLocation();
  if (loading) return <div className="grid min-h-screen place-items-center text-muted">Loading…</div>;
  if (!user) return <Navigate to="/login" state={{ from: location.pathname }} replace />;
  if (superAdminOnly && !user.isSuperAdmin) return <Navigate to="/dashboard" replace />;
  if (!superAdminOnly && user.isSuperAdmin) return <Navigate to="/admin" replace />;
  if (roles && !roles.includes(user.role)) return <Navigate to="/dashboard" replace />;
  if (doctorOnly && user.role !== 'doctor') return <Navigate to="/dashboard" replace />;
  return <Outlet />;
}
