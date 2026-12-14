import { useState } from 'react';
import { Eye, EyeOff } from 'lucide-react';

interface PassphraseInputProps {
  id?: string;
  label: string;
  value: string;
  onChange: (value: string) => void;
  placeholder?: string;
  hint?: string;
  required?: boolean;
  autoComplete?: string;
  disabled?: boolean;
}

export function PassphraseInput({
  id,
  label,
  value,
  onChange,
  placeholder = 'Enter encryption passphrase',
  hint,
  required = true,
  autoComplete = 'off',
  disabled = false,
}: PassphraseInputProps) {
  const [visible, setVisible] = useState(false);

  return (
    <div className="field">
      <label className="field-label" htmlFor={id}>
        <span>{label}</span>
      </label>
      <div className="passphrase-wrap">
        <input
          id={id}
          type={visible ? 'text' : 'password'}
          className="input"
          value={value}
          onChange={(e) => onChange(e.target.value)}
          placeholder={placeholder}
          required={required}
          autoComplete={autoComplete}
          disabled={disabled}
        />
        <button
          type="button"
          className="passphrase-toggle"
          onClick={() => setVisible((prev) => !prev)}
          aria-label={visible ? 'Hide passphrase' : 'Show passphrase'}
          title={visible ? 'Hide passphrase' : 'Show passphrase'}
          disabled={disabled}
        >
          {visible ? <EyeOff size={16} /> : <Eye size={16} />}
        </button>
      </div>
      {hint && <span className="field-hint">{hint}</span>}
    </div>
  );
}
