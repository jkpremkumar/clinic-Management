import { Navigate, Route, Routes } from 'react-router-dom';
import AppLayout from './layouts/AppLayout.jsx';
import DashboardPage from './pages/DashboardPage.jsx';
import Placeholder from './pages/Placeholder.jsx';
import ProtectedRoute from './routes/ProtectedRoute.jsx';
import LoginPage from './features/auth/LoginPage.jsx';
import SignUpPage from './features/auth/SignUpPage.jsx';
import ForgotPasswordPage from './features/auth/ForgotPasswordPage.jsx';
import PatientsPage from './features/patients/PatientsPage.jsx';
import PatientDetailPage from './features/patients/PatientDetailPage.jsx';
import PatientDocumentPage from './features/patients/PatientDocumentPage.jsx';
import SettingsPage from './features/settings/SettingsPage.jsx';
import ReportsPage from './features/reports/ReportsPage.jsx';
import SetPasswordPage from './features/auth/SetPasswordPage.jsx';

export default function App() {
  return (
    <Routes>
      <Route path="login" element={<LoginPage />} />
      <Route path="sign-up" element={<SignUpPage />} />
      <Route path="forgot-password" element={<ForgotPasswordPage />} />
      <Route path="set-password" element={<SetPasswordPage />} />

      <Route element={<ProtectedRoute />}>
        <Route element={<AppLayout />}>
          <Route index element={<Navigate to="/dashboard" replace />} />
          <Route path="dashboard" element={<DashboardPage />} />
          <Route element={<ProtectedRoute roles={["doctor", "receptionist", "worker"]} />}>
            <Route path="patients" element={<PatientsPage />} />
            <Route path="patients/:id" element={<PatientDetailPage />} />
          </Route>
                    <Route path="settings" element={<SettingsPage />} />
          <Route element={<ProtectedRoute doctorOnly />}>
            <Route path="patients/:id/document" element={<PatientDocumentPage />} />
            <Route path="reports" element={<ReportsPage />} />
          </Route>
        </Route>
      </Route>

      <Route element={<ProtectedRoute superAdminOnly />}>
        <Route path="admin" element={<Placeholder title="Platform admin" description="Clinic creation UI arrives with the admin console." />} />
      </Route>
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}
