import type React from 'react';

interface CardProps {
  children: React.ReactNode;
  compact?: boolean;
  className?: string;
  style?: React.CSSProperties;
}

export function Card({ children, compact = false, className = '', style }: CardProps) {
  return (
    <section
      className={`ui-card ${compact ? 'ui-card-compact' : ''} ${className}`.trim()}
      style={style}
    >
      {children}
    </section>
  );
}

interface CardHeaderProps {
  title: React.ReactNode;
  subtitle?: React.ReactNode;
  actions?: React.ReactNode;
}

export function CardHeader({ title, subtitle, actions }: CardHeaderProps) {
  return (
    <div className="ui-card-header">
      <div>
        <h2 className="ui-card-title">{title}</h2>
        {subtitle && <p className="ui-card-subtitle">{subtitle}</p>}
      </div>
      {actions && <div className="btn-group">{actions}</div>}
    </div>
  );
}
