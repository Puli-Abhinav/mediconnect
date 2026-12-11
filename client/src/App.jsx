import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import DemoBanner from './components/DemoBanner';
import Navbar from './components/Navbar';
import ProtectedRoute from './components/ProtectedRoute';
import { AuthProvider } from './context/AuthContext';
import { useAuth } from './hooks/useAuth';
import AddDoctorPage from './pages/AddDoctorPage';
import AddRecordPage from './pages/AddRecordPage';
import AdminAuditLogsPage from './pages/AdminAuditLogsPage';
import AdminDashboard from './pages/AdminDashboard';
import AdminDepartmentsPage from './pages/AdminDepartmentsPage';
import BookAppointmentPage from './pages/BookAppointmentPage';
import DoctorAppointmentsPage from './pages/DoctorAppointmentsPage';
import DoctorDashboard from './pages/DoctorDashboard';
import DoctorDirectoryPage from './pages/DoctorDirectoryPage';
import LoginPage from './pages/LoginPage';
import MyAppointmentsPage from './pages/MyAppointmentsPage';
import MyRecordsPage from './pages/MyRecordsPage';
import NotFoundPage from './pages/NotFoundPage';
import NotificationsPage from './pages/NotificationsPage';
import PatientDashboard from './pages/PatientDashboard';
import RecordDetailPage from './pages/RecordDetailPage';
import RegisterPage from './pages/RegisterPage';
import UnauthorizedPage from './pages/UnauthorizedPage';
import { getDashboardPath } from './utils/roleRedirect';

function PublicOnlyRoute({ children }) {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="text-sm text-slate-600">Loading session...</p>
      </div>
    );
  }

  if (user) {
    const dashboardPath = getDashboardPath(user.role);
    if (dashboardPath) {
      return <Navigate to={dashboardPath} replace />;
    }
  }

  return children;
}

function RootRedirect() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="flex flex-1 items-center justify-center p-6">
        <p className="text-sm text-slate-600">Loading session...</p>
      </div>
    );
  }

  if (user) {
    const dashboardPath = getDashboardPath(user.role);
    return <Navigate to={dashboardPath || '/login'} replace />;
  }

  return <Navigate to="/login" replace />;
}

function NavbarLayout() {
  return (
    <>
      <Navbar />
      <Outlet />
    </>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <div className="flex min-h-screen flex-col bg-slate-50 print:bg-white">
          <DemoBanner />
          <Routes>
            <Route path="/" element={<RootRedirect />} />
            <Route
              path="/login"
              element={
                <PublicOnlyRoute>
                  <LoginPage />
                </PublicOnlyRoute>
              }
            />
            <Route
              path="/register"
              element={
                <PublicOnlyRoute>
                  <RegisterPage />
                </PublicOnlyRoute>
              }
            />
            <Route element={<NavbarLayout />}>
              {/* Patient routes */}
              <Route
                path="/patient"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT']}>
                    <PatientDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/doctors"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT']}>
                    <DoctorDirectoryPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/book/:doctorId"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT']}>
                    <BookAppointmentPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/appointments"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT']}>
                    <MyAppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/patient/records"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT']}>
                    <MyRecordsPage />
                  </ProtectedRoute>
                }
              />
              {/* Doctor routes */}
              <Route
                path="/doctor"
                element={
                  <ProtectedRoute allowedRoles={['DOCTOR']}>
                    <DoctorDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/appointments"
                element={
                  <ProtectedRoute allowedRoles={['DOCTOR']}>
                    <DoctorAppointmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/doctor/appointments/:appointmentId/record"
                element={
                  <ProtectedRoute allowedRoles={['DOCTOR']}>
                    <AddRecordPage />
                  </ProtectedRoute>
                }
              />
              {/* Shared routes */}
              <Route
                path="/records/:id"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT', 'DOCTOR']}>
                    <RecordDetailPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/notifications"
                element={
                  <ProtectedRoute allowedRoles={['PATIENT', 'DOCTOR', 'ADMIN']}>
                    <NotificationsPage />
                  </ProtectedRoute>
                }
              />
              {/* Admin routes */}
              <Route
                path="/admin"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDashboard />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/departments"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminDepartmentsPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/doctors/new"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AddDoctorPage />
                  </ProtectedRoute>
                }
              />
              <Route
                path="/admin/audit-logs"
                element={
                  <ProtectedRoute allowedRoles={['ADMIN']}>
                    <AdminAuditLogsPage />
                  </ProtectedRoute>
                }
              />
            </Route>
            <Route path="/unauthorized" element={<UnauthorizedPage />} />
            <Route path="*" element={<NotFoundPage />} />
          </Routes>
        </div>
      </AuthProvider>
    </BrowserRouter>
  );
}
