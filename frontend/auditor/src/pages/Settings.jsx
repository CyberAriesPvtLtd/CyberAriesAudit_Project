import React, { useState, useEffect } from 'react';
import { useAuth } from '../context/AuthContext';

const DEFAULT_PREFS = {
  emailOnUpload: true,
  emailOnAiComplete: true,
  dailyDigest: false,
  autoConfidenceScore: true,
  highlightMissingEvidence: true
};

const Settings = () => {
  const { user } = useAuth();
  const storageKey = `cyberaries_auditor_settings_${user?.id || 'default'}`;

  const [prefs, setPrefs] = useState(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      return saved ? { ...DEFAULT_PREFS, ...JSON.parse(saved) } : DEFAULT_PREFS;
    } catch {
      return DEFAULT_PREFS;
    }
  });
  const [savedMsg, setSavedMsg] = useState('');

  useEffect(() => {
    try {
      const saved = localStorage.getItem(storageKey);
      if (saved) setPrefs({ ...DEFAULT_PREFS, ...JSON.parse(saved) });
    } catch {
      /* ignore parse failure */
    }
  }, [storageKey]);

  const toggle = (key) => {
    setPrefs(prev => ({ ...prev, [key]: !prev[key] }));
    setSavedMsg('');
  };

  const handleSave = () => {
    localStorage.setItem(storageKey, JSON.stringify(prefs));
    setSavedMsg('Preferences saved for your auditor profile.');
  };

  return (
    <div className="page-container">
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <h1 className="page-title">Settings</h1>
      </div>
      <div className="card" style={{ maxWidth: '800px' }}>
        <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>Notification Preferences</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px', marginBottom: '32px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
            <input type="checkbox" checked={prefs.emailOnUpload} onChange={() => toggle('emailOnUpload')} />
            <span style={{ fontSize: '14px', color: 'var(--text-main)' }}>Notify me when a client uploads new evidence</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
            <input type="checkbox" checked={prefs.emailOnAiComplete} onChange={() => toggle('emailOnAiComplete')} />
            <span style={{ fontSize: '14px', color: 'var(--text-main)' }}>Notify me when AI analysis is completed</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
            <input type="checkbox" checked={prefs.dailyDigest} onChange={() => toggle('dailyDigest')} />
            <span style={{ fontSize: '14px', color: 'var(--text-main)' }}>Daily summary digest</span>
          </label>
        </div>

        <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '20px', borderBottom: '1px solid var(--border-color)', paddingBottom: '12px' }}>AI Preferences</h3>

        <div style={{ display: 'flex', flexDirection: 'column', gap: '16px' }}>
          <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
            <input type="checkbox" checked={prefs.autoConfidenceScore} onChange={() => toggle('autoConfidenceScore')} />
            <span style={{ fontSize: '14px', color: 'var(--text-main)' }}>Auto-assign Confidence Score</span>
          </label>
          <label style={{ display: 'flex', alignItems: 'center', gap: '12px', cursor: 'pointer' }}>
            <input type="checkbox" checked={prefs.highlightMissingEvidence} onChange={() => toggle('highlightMissingEvidence')} />
            <span style={{ fontSize: '14px', color: 'var(--text-main)' }}>Highlight missing evidence in Review Panel</span>
          </label>
        </div>

        {savedMsg && (
          <div style={{ marginTop: '20px', padding: '10px 14px', backgroundColor: '#E6F4EA', color: '#137333', borderRadius: '6px', fontSize: '13px' }}>
            {savedMsg}
          </div>
        )}

        <div style={{ marginTop: '24px', display: 'flex', justifyContent: 'flex-end' }}>
          <button className="btn btn-primary" onClick={handleSave}>Save Preferences</button>
        </div>
      </div>
    </div>
  );
};

export default Settings;
