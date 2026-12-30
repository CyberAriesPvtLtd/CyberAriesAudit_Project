import React, { useEffect, useRef, useState } from 'react';
import { WRITE_BUSY_EVENT } from '../services/writeGuard';

export default function GlobalActionBlocker() {
  const [visible, setVisible] = useState(false);
  const [label, setLabel] = useState('Saving changes…');
  const visibleRef = useRef(false);
  const showTimerRef = useRef(null);

  useEffect(() => {
    const handleBusy = (event) => {
      const detail = event?.detail || {};
      if (detail.busy) {
        if (detail.label) setLabel(detail.label);
        if (!showTimerRef.current && !visibleRef.current) {
          showTimerRef.current = setTimeout(() => {
            showTimerRef.current = null;
            visibleRef.current = true;
            setVisible(true);
          }, 150);
        }
      } else {
        if (showTimerRef.current) {
          clearTimeout(showTimerRef.current);
          showTimerRef.current = null;
        }
        visibleRef.current = false;
        setVisible(false);
      }
    };

    window.addEventListener(WRITE_BUSY_EVENT, handleBusy);
    return () => {
      window.removeEventListener(WRITE_BUSY_EVENT, handleBusy);
      if (showTimerRef.current) {
        clearTimeout(showTimerRef.current);
        showTimerRef.current = null;
      }
    };
  }, []);

  if (!visible) return null;

  return (
    <>
      <style>{`
        @keyframes ca-write-spin {
          from { transform: rotate(0deg); }
          to { transform: rotate(360deg); }
        }
      `}</style>
      <div
        role="status"
        aria-live="assertive"
        aria-busy="true"
        style={{
          position: 'fixed',
          inset: 0,
          backgroundColor: 'rgba(15, 23, 42, 0.22)',
          backdropFilter: 'blur(1.5px)',
          zIndex: 99999,
          display: 'flex',
          alignItems: 'center',
          justifyContent: 'center',
          cursor: 'wait',
          pointerEvents: 'all',
        }}
      >
        <div
          style={{
            backgroundColor: '#FFFFFF',
            border: '1px solid #E2E8F0',
            borderRadius: '12px',
            boxShadow: '0 20px 35px -10px rgba(15, 23, 42, 0.22)',
            padding: '16px 24px',
            display: 'flex',
            alignItems: 'center',
            gap: '14px',
            minWidth: '250px',
          }}
        >
          <div
            style={{
              width: '22px',
              height: '22px',
              borderRadius: '50%',
              border: '3px solid #E2E8F0',
              borderTopColor: '#E53935',
              animation: 'ca-write-spin 0.75s linear infinite',
              flexShrink: 0,
            }}
          />
          <div>
            <div style={{ fontSize: '13.5px', fontWeight: '700', color: '#0F172A', lineHeight: 1.3 }}>
              {label}
            </div>
            <div style={{ fontSize: '11.5px', color: '#64748B', marginTop: '2px' }}>
              Please wait, syncing with database…
            </div>
          </div>
        </div>
      </div>
    </>
  );
}
