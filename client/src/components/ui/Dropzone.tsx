import { useId, useRef, useState } from 'react';
import { FileCheck2, UploadCloud, X } from 'lucide-react';
import { formatBytes } from '../../utils/format';

const MAX_BYTES = 25 * 1024 * 1024;

interface DropzoneProps {
  id?: string;
  label: string;
  file: File | null;
  onFileSelect: (file: File | null) => void;
  accept?: string;
  hint?: string;
  error?: string;
  progress?: number | null;
  disabled?: boolean;
}

export function Dropzone({
  id,
  label,
  file,
  onFileSelect,
  accept,
  hint = 'Maximum file size: 25 MB',
  error,
  progress = null,
  disabled = false,
}: DropzoneProps) {
  const [dragging, setDragging] = useState(false);
  const inputRef = useRef<HTMLInputElement | null>(null);
  const generatedId = useId();
  const inputId = id ?? generatedId;

  const handleFiles = (files: FileList | null) => {
    const next = files?.[0] ?? null;
    if (!next) return;
    if (next.size > MAX_BYTES) {
      onFileSelect(null);
      return;
    }
    onFileSelect(next);
  };

  return (
    <div className="field">
      <label className="field-label" htmlFor={inputId}>
        <span>{label}</span>
        <span className="field-hint">{hint}</span>
      </label>

      <input
        ref={inputRef}
        id={inputId}
        type="file"
        accept={accept}
        style={{ display: 'none' }}
        disabled={disabled}
        onChange={(e) => handleFiles(e.target.files)}
      />

      {!file ? (
        <div
          role="button"
          tabIndex={disabled ? -1 : 0}
          className={`dropzone ${dragging ? 'dragging' : ''} ${error ? 'has-error' : ''}`}
          aria-disabled={disabled}
          onClick={() => {
            if (!disabled) inputRef.current?.click();
          }}
          onKeyDown={(e) => {
            if (!disabled && (e.key === 'Enter' || e.key === ' ')) {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          onDragOver={(e) => {
            e.preventDefault();
            if (!disabled) setDragging(true);
          }}
          onDragLeave={() => setDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setDragging(false);
            if (!disabled) handleFiles(e.dataTransfer.files);
          }}
        >
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8 }}>
            <UploadCloud size={26} style={{ color: 'var(--accent-cyan)' }} />
            <div style={{ fontWeight: 600, fontSize: 13 }}>
              Drag &amp; drop a file here, or <span style={{ color: 'var(--accent-cyan-hover)', textDecoration: 'underline' }}>browse</span>
            </div>
            <div className="field-hint">{hint}</div>
          </div>
        </div>
      ) : (
        <div className="dropzone-file-card">
          <div style={{ display: 'flex', alignItems: 'center', gap: 10, minWidth: 0 }}>
            <FileCheck2 size={20} style={{ color: 'var(--accent-emerald)', flexShrink: 0 }} />
            <div style={{ minWidth: 0 }}>
              <div
                className="mono"
                style={{
                  fontWeight: 600,
                  fontSize: 13,
                  overflow: 'hidden',
                  textOverflow: 'ellipsis',
                  whiteSpace: 'nowrap',
                }}
              >
                {file.name}
              </div>
              <div className="field-hint mono">{formatBytes(file.size)}</div>
            </div>
          </div>
          <button
            type="button"
            className="ui-btn ui-btn-ghost ui-btn-sm"
            onClick={() => {
              onFileSelect(null);
              if (inputRef.current) inputRef.current.value = '';
            }}
            disabled={disabled}
            aria-label={`Remove ${file.name}`}
          >
            <X size={15} />
            <span>Remove</span>
          </button>
        </div>
      )}

      {progress !== null && (
        <div className="progress-track" role="progressbar" aria-valuenow={progress} aria-valuemin={0} aria-valuemax={100}>
          <div className="progress-fill" style={{ width: `${Math.min(100, Math.max(8, progress))}%` }} />
        </div>
      )}

      {error && (
        <span className="field-error-text" role="alert">
          {error}
        </span>
      )}
    </div>
  );
}
