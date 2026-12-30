import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useApp } from '../context/AppContext';
import logo from '../assets/cyberaries-logo.png';
import { ShieldAlert, User, Lock, Eye, EyeOff, Clock, ArrowRight } from 'lucide-react';

export default function Login() {
  const { loginAdmin } = useApp();
  const navigate = useNavigate();
  const location = useLocation();
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');

  useEffect(() => {
    const storedMsg = sessionStorage.getItem('admin_session_expired_message');
    const isExpiredParam =
      (location.search && location.search.includes('expired=1')) ||
      (window.location.hash && window.location.hash.includes('expired=1'));
    if (storedMsg) {
      setSessionExpiredMsg(storedMsg);
      sessionStorage.removeItem('admin_session_expired_message');
    } else if (isExpiredParam) {
      setSessionExpiredMsg('Your admin session has expired. Please log in again to continue.');
    }
  }, [location]);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSessionExpiredMsg('');

    if (!username.trim() || !password) {
      setError('Please enter both username/email and password.');
      return;
    }

    setSubmitting(true);
    const result = await loginAdmin(username.trim(), password);
    setSubmitting(false);

    if (result.success) {
      if (result.mustChangePassword) {
        navigate('/settings', { state: { forcePasswordChange: true } });
      } else {
        navigate('/dashboard', { replace: true });
      }
    } else {
      setError(result.error || 'Invalid credentials.');
    }
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-redesign">
        <div className="auth-logo-container">
          <img src={logo} alt="CyberAries Logo" className="auth-logo-img" />
        </div>

        <div className="auth-card-header">
          <div className="auth-role-tag">Admin Console</div>
          <h2 className="auth-card-title">Sign in to Admin Console</h2>
          <p className="auth-card-subtitle">
            Manage companies, compliance frameworks, client accounts, and auditor assignments.
          </p>
        </div>

        {sessionExpiredMsg && (
          <div className="auth-alert auth-alert-warning">
            <Clock size={16} style={{ flexShrink: 0 }} />
            <span>{sessionExpiredMsg}</span>
          </div>
        )}

        {error && (
          <div className="auth-alert auth-alert-error" role="alert">
            <ShieldAlert size={16} style={{ flexShrink: 0 }} />
            <span>{error}</span>
          </div>
        )}

        <form onSubmit={handleSubmit} noValidate>
          <div className="auth-input-group">
            <label htmlFor="admin-username" className="auth-field-label">Email or Username</label>
            <div className="auth-input-wrapper">
              <input
                id="admin-username"
                type="text"
                className="auth-input-field"
                placeholder="admin@cyberaries.com"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
                disabled={submitting}
                autoComplete="username"
                required
              />
              <User size={16} className="auth-input-icon" />
            </div>
          </div>

          <div className="auth-input-group" style={{ marginBottom: '20px' }}>
            <label htmlFor="admin-password" className="auth-field-label">Password</label>
            <div className="auth-input-wrapper">
              <input
                id="admin-password"
                type={showPassword ? 'text' : 'password'}
                className="auth-input-field"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={submitting}
                autoComplete="current-password"
                required
              />
              <Lock size={16} className="auth-input-icon" />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-btn-primary" disabled={submitting}>
            <span>{submitting ? 'Signing in…' : 'Sign In'}</span>
            {!submitting && <ArrowRight size={16} />}
          </button>
        </form>
      </div>
    </div>
  );
}
