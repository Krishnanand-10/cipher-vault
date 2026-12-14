import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { Toaster } from 'sonner';
import { AuthProvider, useAuth } from './context/AuthContext';
import { ThemeProvider, useTheme } from './context/ThemeContext';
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
  const { theme } = useTheme();

  return (
    <>
      <Toaster theme={theme} richColors position="bottom-right" closeButton />
      {loading ? (
        <div className="auth-page">
          <div className="ui-card" style={{ textAlign: 'center', minWidth: 280 }}>
            <div className="mono" style={{ color: 'var(--accent-cyan)', fontWeight: 600 }}>
              Verifying Vault Session...
            </div>
          </div>
        </div>
      ) : !user ? (
        <Routes>
          <Route path="*" element={<AuthPage />} />
        </Routes>
      ) : (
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
      )}
    </>
  );
}

export function App() {
  return (
    <BrowserRouter>
      <ThemeProvider>
        <AuthProvider>
          <AppRoutes />
        </AuthProvider>
      </ThemeProvider>
    </BrowserRouter>
  );
}

export default App;
