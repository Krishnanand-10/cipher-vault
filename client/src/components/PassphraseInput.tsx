import { useMemo, useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PassphraseInputProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  error?: string;
  showStrength?: boolean;
  visible?: boolean;
  onToggleVisible?: () => void;
  autoComplete?: string;
  disabled?: boolean;
}

function scorePassphrase(val: string): { score: 0 | 1 | 2 | 3 | 4; label: string } {
  if (!val) return { score: 0, label: 'Empty' };
  let points = 0;
  if (val.length >= 8) points += 1;
  if (val.length >= 14) points += 1;
  if (/[a-z]/.test(val) && /[A-Z]/.test(val)) points += 1;
  if (/\d/.test(val) && /[^A-Za-z0-9]/.test(val)) points += 1;
  const clamped = Math.max(1, Math.min(4, points)) as 1 | 2 | 3 | 4;
  const labels: Record<1 | 2 | 3 | 4, string> = {
    1: 'Weak',
    2: 'Fair',
    3: 'Good',
    4: 'Strong',
  };
  return { score: clamped, label: labels[clamped] };
}

export function PassphraseInput({
  id,
  label,
  value,
  onChange,
  placeholder = 'Enter encryption passphrase',
  hint,
  error,
  showStrength = false,
  visible: controlledVisible,
  onToggleVisible,
  autoComplete = 'off',
  disabled = false,
}: PassphraseInputProps) {
  const [internalVisible, setInternalVisible] = useState(false);
  const isVisible = controlledVisible ?? internalVisible;
  const handleToggle = onToggleVisible ?? (() => setInternalVisible((prev) => !prev));

  const strength = useMemo(() => scorePassphrase(value), [value]);

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        <span>{label}</span>
      </label>
      <div className="passphrase-wrap">
        <input
          id={id}
          type={isVisible ? 'text' : 'password'}
          className={`input ${error ? 'has-error' : ''}`}
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          autoComplete={autoComplete}
          disabled={disabled}
          aria-invalid={error ? 'true' : undefined}
        />
        <button
          type="button"
          className="passphrase-toggle"
          onClick={handleToggle}
          aria-label={isVisible ? 'Hide passphrase' : 'Show passphrase'}
          title={isVisible ? 'Hide passphrase' : 'Show passphrase'}
          disabled={disabled}
        >
          {isVisible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>

      {showStrength && value.length > 0 && (
        <div className="strength-row" aria-label={`Passphrase strength: ${strength.label}`}>
          <div className="strength-bars">
            {[1, 2, 3, 4].map((seg) => (
              <div
                key={seg}
                className={`strength-seg ${strength.score >= seg ? `active-${strength.score}` : ''}`}
              />
            ))}
          </div>
          <span className="strength-label">{strength.label}</span>
        </div>
      )}

      {error ? (
        <span className="field-error-text" role="alert">
          {error}
        </span>
      ) : (
        hint && <span className="field-hint">{hint}</span>
      )}
    </div>
  );
}
