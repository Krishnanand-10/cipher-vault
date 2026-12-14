import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { Layout } from './components/Layout';
import { AuthPage } from './pages/AuthPage';
import { DashboardPage } from './pages/DashboardPage';
import { TextCryptoPage } from './pages/TextCryptoPage';
import { FileVaultPage } from './pages/FileVaultPage';
import { EncryptedMailPage } from './pages/EncryptedMailPage';
import { RdbmsExcelPage } from './pages/RdbmsExcelPage';
import { ReportsPage } from './pages/ReportsPage';

function AppRoutes() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div className="auth-page">
        <div className="card" style={{ textAlign: 'center', minWidth: 280 }}>
          <div className="mono" style={{ color: 'var(--accent-cyan-hover)', fontWeight: 600 }}>
            Verifying Vault Session...
          </div>
        </div>
      </div>
    );
  }

  if (!user) {
    return (
      <Routes>
        <Route path="*" element={<AuthPage />} />
      </Routes>
    );
  }

  return (
    <Routes>
      <Route element={<Layout />}>
        <Route path="/" element={<DashboardPage />} />
        <Route path="/text" element={<TextCryptoPage />} />
        <Route path="/files" element={<FileVaultPage />} />
        <Route path="/mail" element={<EncryptedMailPage />} />
        <Route path="/rdbms" element={<RdbmsExcelPage />} />
        <Route path="/reports" element={<ReportsPage />} />
        <Route path="*" element={<Navigate to="/" replace />} />
      </Route>
    </Routes>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <AppRoutes />
      </AuthProvider>
    </BrowserRouter>
  );
}

export default App;
