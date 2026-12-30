import React, { useState, useEffect } from 'react';
import { useClient } from '../context/ClientContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Mail, Lock, Clock } from 'lucide-react';

export default function Login() {
  const { login } = useClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const storedMsg = sessionStorage.getItem('session_expired_message');
    const isExpiredParam = (location.search && location.search.includes('expired=1')) || (window.location.hash && window.location.hash.includes('expired=1'));
    if (storedMsg) {
      setSessionExpiredMsg(storedMsg);
      sessionStorage.removeItem('session_expired_message');
    } else if (isExpiredParam) {
      setSessionExpiredMsg('Your session has expired. Please log in again to continue.');
    }
  }, [location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSessionExpiredMsg('');

    const result = await login(email, password);
    if (result.success) {
      navigate('/dashboard');
    } else {
      setError(result.error || 'Invalid credentials.');
    }
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-redesign">
        {/* Logo centered inside card */}
        <div className="auth-logo-container">
          <img src="/assets/logos/cyberaries-logo.png" alt="CyberAries Logo" className="auth-logo-img" />
        </div>

        <div className="auth-card-header">
          <h2 className="auth-card-title">Client Portal</h2>
          <p className="auth-card-subtitle">Access your compliance workspace to upload evidence and track audit review progress.</p>
        </div>

        {sessionExpiredMsg && (
          <div style={{
            display: 'flex',
            alignItems: 'center',
            gap: '8px',
            padding: '12px 14px',
            fontSize: '13px',
            marginBottom: '16px',
            backgroundColor: '#FEF3C7',
            border: '1px solid #FDE68A',
            color: '#92400E',
            borderRadius: '8px',
            lineHeight: '1.4'
          }}>
            <Clock size={16} style={{ flexShrink: 0, color: '#B45309' }} />
            <span>{sessionExpiredMsg}</span>
          </div>
        )}

        {error && (
          <div className="error-message" style={{ padding: '12px', fontSize: '13px', marginBottom: '16px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', borderRadius: '8px' }}>
            {error}
          </div>
        )}

        <form onSubmit={handleSubmit}>
          <div className="auth-input-group">
            <label className="form-label" style={{ fontSize: '13px', fontWeight: '600', color: '#64748B' }}>Email or Username</label>
            <div className="auth-input-wrapper">
              <input 
                type="text" 
                className="auth-input-field" 
                required 
                placeholder="e.g. client@company.com or username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
              />
              <Mail size={16} className="auth-input-icon" />
            </div>
          </div>

          <div className="auth-input-group">
            <label className="form-label" style={{ fontSize: '13px', fontWeight: '600', color: '#64748B' }}>Account Password</label>
            <div className="auth-input-wrapper">
              <input 
                type={showPassword ? "text" : "password"} 
                className="auth-input-field" 
                required 
                placeholder="••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
              <Lock size={16} className="auth-input-icon" />
              <button 
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-btn-primary" style={{ marginTop: '8px' }}>
            Secure Portal Login &rarr;
          </button>
        </form>
      </div>
    </div>
  );
}
