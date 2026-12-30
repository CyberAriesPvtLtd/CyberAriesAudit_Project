import React from 'react';
import { HashRouter as Router, Routes, Route, Navigate, useLocation } from 'react-router-dom';
import { AppProvider, useApp } from './context/AppContext';
import Sidebar from './components/Sidebar';
import TopNav from './components/TopNav';
import GlobalActionBlocker from './components/GlobalActionBlocker';

// Import Pages
import Login from './pages/Login';
import Dashboard from './pages/Dashboard';
import Companies from './pages/Companies';
import Clients from './pages/Clients';
import Auditors from './pages/Auditors';
import AuditManagement from './pages/AuditManagement';
import AuditDetailsPage from './components/AuditDetailsPage';
import Rulebook from './pages/Rulebook';
import Reports from './pages/Reports';
import SystemActivity from './pages/SystemActivity';
import Settings from './pages/Settings';

// Protected Layout Component
function AppLayout({ children }) {
  const { currentUser } = useApp();
  const location = useLocation();
  const [isMobileSidebarOpen, setIsMobileSidebarOpen] = React.useState(false);

  if (!currentUser || String(currentUser.role || '').toLowerCase() !== 'admin') {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  return (
    <div className="app-layout">
      <Sidebar isOpen={isMobileSidebarOpen} onClose={() => setIsMobileSidebarOpen(false)} />

      {isMobileSidebarOpen && (
        <div
          className="sidebar-mobile-backdrop"
          onClick={() => setIsMobileSidebarOpen(false)}
        ></div>
      )}

      <div className="app-main">
        <TopNav onToggleSidebar={() => setIsMobileSidebarOpen((prev) => !prev)} />
        <main style={{ flexGrow: 1 }}>{children}</main>
      </div>
    </div>
  );
}

// Public Route Component (Redirects to dashboard if logged in)
function PublicRoute({ children }) {
  const { currentUser } = useApp();
  if (currentUser && String(currentUser.role || '').toLowerCase() === 'admin') {
    return <Navigate to="/dashboard" replace />;
  }
  return children;
}

function AppRoutes() {
  return (
    <Routes>
      {/* Public Page */}
      <Route
        path="/login"
        element={
          <PublicRoute>
            <Login />
          </PublicRoute>
        }
      />

      {/* Protected Admin Console Pages */}
      <Route path="/dashboard" element={<AppLayout><Dashboard /></AppLayout>} />
      <Route path="/companies" element={<AppLayout><Companies /></AppLayout>} />
      <Route path="/clients" element={<AppLayout><Clients /></AppLayout>} />
      <Route path="/auditors" element={<AppLayout><Auditors /></AppLayout>} />
      <Route path="/audit-management" element={<AppLayout><AuditManagement /></AppLayout>} />
      <Route path="/audits/:auditId" element={<AppLayout><AuditDetailsPage /></AppLayout>} />
      <Route path="/audit-management/:auditId" element={<AppLayout><AuditDetailsPage /></AppLayout>} />
      <Route path="/rulebook" element={<AppLayout><Rulebook /></AppLayout>} />
      <Route path="/reports" element={<AppLayout><Reports /></AppLayout>} />
      <Route path="/system-activity" element={<AppLayout><SystemActivity /></AppLayout>} />
      <Route path="/settings" element={<AppLayout><Settings /></AppLayout>} />

      {/* Default Fallback Redirect */}
      <Route path="*" element={<Navigate to="/dashboard" replace />} />
    </Routes>
  );
}

export default function App() {
  return (
    <AppProvider>
      <GlobalActionBlocker />
      <Router>
        <AppRoutes />
      </Router>
    </AppProvider>
  );
}
