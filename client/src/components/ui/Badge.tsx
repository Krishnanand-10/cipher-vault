import type React from 'react';

export type BadgeVariant = 'cyan' | 'emerald' | 'amber' | 'rose' | 'slate';

interface BadgeProps {
  variant?: BadgeVariant;
  children: React.ReactNode;
  title?: string;
}

export function Badge({ variant = 'slate', children, title }: BadgeProps) {
  return (
    <span className={`badge badge-${variant}`} title={title}>
      {children}
    </span>
  );
}
