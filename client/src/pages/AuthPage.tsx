import { FormEvent, useState } from 'react';
import { Lock, Moon, ShieldCheck, Sun, UserPlus } from 'lucide-react';
import { toast } from 'sonner';
import { useAuth } from '../context/AuthContext';
import { useTheme } from '../context/ThemeContext';
import { StatusBanner } from '../components/StatusBanner';
import { Button, Input } from '../components/ui';
import { getErrorMessage } from '../utils/format';

type AuthMode = 'login' | 'register';

interface AuthErrors {
  email?: string;
  displayName?: string;
  password?: string;
}

export function AuthPage() {
  const { login, register } = useAuth();
  const { theme, toggleTheme } = useTheme();
  const [mode, setMode] = useState<AuthMode>('login');
  const [email, setEmail] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [password, setPassword] = useState('');
  const [fieldErrors, setFieldErrors] = useState<AuthErrors>({});
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const switchMode = (nextMode: AuthMode) => {
    setMode(nextMode);
    setError(null);
    setFieldErrors({});
  };

  const validate = (): boolean => {
    const next: AuthErrors = {};
    const trimmedEmail = email.trim();
    if (!trimmedEmail || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(trimmedEmail)) {
      next.email = 'Enter a valid email address.';
    }
    if (mode === 'register' && !displayName.trim()) {
      next.displayName = 'Display name is required.';
    }
    if (!password) {
      next.password = 'Password is required.';
    } else if (mode === 'register' && password.length < 8) {
      next.password = 'Password must be at least 8 characters.';
    }
    setFieldErrors(next);
    return Object.keys(next).length === 0;
  };

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    if (!validate()) return;

    setSubmitting(true);
    try {
      if (mode === 'login') {
        await login(email.trim(), password);
        toast.success('Signed in to Cipher Vault');
      } else {
        await register(email.trim(), displayName.trim(), password);
        toast.success('Account created and authenticated');
      }
    } catch (err) {
      const msg = getErrorMessage(err, 'Authentication failed.');
      setError(msg);
      toast.error(msg);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="auth-page">
      <div className="auth-card">
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12 }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
            <div className="brand-glow-ring">
              <div className="brand-icon">
                <ShieldCheck size={20} />
              </div>
            </div>
            <div>
              <h1 style={{ margin: 0, fontFamily: 'var(--font-display)', fontSize: 22, fontWeight: 700, letterSpacing: '-0.03em' }}>
                Cipher Vault
              </h1>
              <p style={{ margin: '2px 0 0', fontSize: 12, color: 'var(--text-muted)' }}>
                Cryptographic Vault, Mail &amp; RDBMS Suite
              </p>
            </div>
          </div>

          <div className="btn-group">
            <span className="status-badge">
              <span className="status-pulse-dot" aria-hidden="true" />
              <span>Online</span>
            </span>
            <button
              type="button"
              className="theme-toggle-btn"
              onClick={toggleTheme}
              aria-label={`Switch to ${theme === 'dark' ? 'light' : 'dark'} mode`}
            >
              {theme === 'dark' ? <Sun size={16} /> : <Moon size={16} />}
            </button>
          </div>
        </div>

        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 6 }}>
          <span className="skill-badge">AES-256-GCM</span>
          <span className="skill-badge">scrypt KDF</span>
          <span className="skill-badge">CV1 / CVF1</span>
        </div>

        <div className="tabs" role="tablist" aria-label="Authentication mode" style={{ width: '100%' }}>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'login'}
            className={`tab-btn ${mode === 'login' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => switchMode('login')}
          >
            <Lock size={14} />
            <span>Sign In</span>
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={mode === 'register'}
            className={`tab-btn ${mode === 'register' ? 'active' : ''}`}
            style={{ flex: 1, justifyContent: 'center' }}
            onClick={() => switchMode('register')}
          >
            <UserPlus size={14} />
            <span>Create Account</span>
          </button>
        </div>

        {error && <StatusBanner variant="error" message={error} onDismiss={() => setError(null)} />}

        <form className="form-stack" noValidate onSubmit={handleSubmit}>
          <Input
            id="auth-email"
            type="email"
            label="Email Address"
            placeholder="alice@example.com"
            value={email}
            onChange={(e) => {
              setEmail(e.target.value);
              if (fieldErrors.email) setFieldErrors((prev) => ({ ...prev, email: undefined }));
            }}
            error={fieldErrors.email}
            autoComplete="email"
          />

          {mode === 'register' && (
            <Input
              id="auth-name"
              type="text"
              label="Display Name"
              placeholder="Alice"
              value={displayName}
              onChange={(e) => {
                setDisplayName(e.target.value);
                if (fieldErrors.displayName) setFieldErrors((prev) => ({ ...prev, displayName: undefined }));
              }}
              error={fieldErrors.displayName}
              autoComplete="name"
            />
          )}

          <Input
            id="auth-password"
            type="password"
            label="Password"
            placeholder={mode === 'register' ? 'Minimum 8 characters' : 'Enter your password'}
            value={password}
            onChange={(e) => {
              setPassword(e.target.value);
              if (fieldErrors.password) setFieldErrors((prev) => ({ ...prev, password: undefined }));
            }}
            error={fieldErrors.password}
            autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
          />

          <Button type="submit" variant="primary" loading={submitting} style={{ marginTop: 4 }}>
            {submitting
              ? mode === 'login'
                ? 'Signing in...'
                : 'Creating account...'
              : mode === 'login'
                ? 'Sign In to Vault'
                : 'Register & Enter Vault'}
          </Button>
        </form>
      </div>
    </div>
  );
}
