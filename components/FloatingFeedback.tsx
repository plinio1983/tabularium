'use client';

import {useEffect, useState, type ReactNode} from 'react';
import {createPortal} from 'react-dom';

export default function FloatingFeedback({children, tone = 'success', onClose, closeLabel = 'Chiudi notifica'}: {
  children: ReactNode;
  tone?: 'success' | 'error' | 'info';
  onClose: () => void;
  closeLabel?: string;
}) {
  const [host, setHost] = useState<HTMLElement | null>(null);
  useEffect(() => setHost(document.getElementById('feedback-stack')), []);
  if (!host) return null;

  return createPortal(<div className={`action-feedback action-feedback-${tone}`}>
    <div className="action-feedback-content" role={tone === 'error' ? 'alert' : 'status'}>{children}</div>
    <button type="button" className="action-feedback-close" aria-label={closeLabel} onClick={onClose}>×</button>
  </div>, host);
}
