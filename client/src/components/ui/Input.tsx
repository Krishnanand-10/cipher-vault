import type React from 'react';

interface BaseFieldProps {
  id?: string;
  label?: string;
  rightLabel?: React.ReactNode;
  hint?: string;
  error?: string;
}

type InputProps = BaseFieldProps & React.InputHTMLAttributes<HTMLInputElement>;

export function Input({
  id,
  label,
  rightLabel,
  hint,
  error,
  className = '',
  ...rest
}: InputProps) {
  return (
    <div className="field">
      {(label || rightLabel) && (
        <label className="field-label" htmlFor={id}>
          <span>{label}</span>
          {rightLabel}
        </label>
      )}
      <input
        id={id}
        className={`input ${error ? 'has-error' : ''} ${className}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        {...rest}
      />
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

type TextareaProps = BaseFieldProps & React.TextareaHTMLAttributes<HTMLTextAreaElement>;

export function Textarea({
  id,
  label,
  rightLabel,
  hint,
  error,
  className = '',
  ...rest
}: TextareaProps) {
  return (
    <div className="field">
      {(label || rightLabel) && (
        <label className="field-label" htmlFor={id}>
          <span>{label}</span>
          {rightLabel}
        </label>
      )}
      <textarea
        id={id}
        className={`textarea ${error ? 'has-error' : ''} ${className}`.trim()}
        aria-invalid={error ? 'true' : undefined}
        {...rest}
      />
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
