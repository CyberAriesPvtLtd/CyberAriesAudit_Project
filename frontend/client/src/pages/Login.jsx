import React, { useState, useEffect } from 'react';
import { useClient } from '../context/ClientContext';
import { useNavigate, useLocation } from 'react-router-dom';
import { Eye, EyeOff, Mail, Lock, Clock, ShieldAlert, ArrowRight } from 'lucide-react';

export default function Login() {
  const { login } = useClient();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const storedMsg = sessionStorage.getItem('session_expired_message');
    const isExpiredParam =
      (location.search && location.search.includes('expired=1')) ||
      (window.location.hash && window.location.hash.includes('expired=1'));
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

    if (!email.trim() || !password) {
      setError('Please enter both your email address and password.');
      return;
    }

    setSubmitting(true);
    const result = await login(email.trim(), password);
    setSubmitting(false);

    if (result.success) {
      navigate('/dashboard', { replace: true });
    } else {
      setError(result.error || 'Invalid credentials.');
    }
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-redesign">
        <div className="auth-logo-container">
          <img src="/assets/logos/cyberaries-logo.png" alt="CyberAries Logo" className="auth-logo-img" />
        </div>

        <div className="auth-card-header">
          <div className="auth-role-tag">Client Portal</div>
          <h2 className="auth-card-title">Sign in to your workspace</h2>
          <p className="auth-card-subtitle">
            Upload audit evidence, review control status, and track compliance readiness.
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
            <label htmlFor="client-email" className="auth-field-label">Email or Username</label>
            <div className="auth-input-wrapper">
              <input
                id="client-email"
                type="text"
                className="auth-input-field"
                placeholder="name@company.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={submitting}
                autoComplete="username"
                required
              />
              <Mail size={16} className="auth-input-icon" />
            </div>
          </div>

          <div className="auth-input-group" style={{ marginBottom: '20px' }}>
            <label htmlFor="client-password" className="auth-field-label">Password</label>
            <div className="auth-input-wrapper">
              <input
                id="client-password"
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
