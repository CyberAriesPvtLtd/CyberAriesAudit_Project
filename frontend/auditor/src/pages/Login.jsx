import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Eye, EyeOff, Mail, Lock, ShieldAlert, Clock, ArrowRight, Info } from 'lucide-react';
import logo from '../assets/cyberaries-logo.png';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');
  const [resetNotice, setResetNotice] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const { login } = useAuth();
  const navigate = useNavigate();
  const location = useLocation();

  useEffect(() => {
    const storedMsg = sessionStorage.getItem('auditor_session_expired_message');
    const isExpiredParam = location.search && location.search.includes('expired=1');
    if (storedMsg) {
      setSessionExpiredMsg(storedMsg);
      sessionStorage.removeItem('auditor_session_expired_message');
    } else if (isExpiredParam) {
      setSessionExpiredMsg('Your session has expired. Please log in again to continue.');
    }
  }, [location]);

  const handleLogin = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    setSessionExpiredMsg('');
    setResetNotice('');

    if (!email.trim() || !password) {
      setErrorMsg('Please enter both your email address and password.');
      return;
    }

    setIsSubmitting(true);
    const result = await login(email.trim(), password);

    if (result.success) {
      setEmail('');
      setPassword('');
      navigate('/dashboard', { replace: true });
    } else {
      setErrorMsg(result.error || 'Authentication failed. Please check your credentials.');
      setIsSubmitting(false);
    }
  };

  const handleForgotPassword = (e) => {
    e.preventDefault();
    setResetNotice('Password recovery is managed by your CyberAries administrator. Please contact your administrator to reset your password.');
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-redesign">
        <div className="auth-logo-container">
          <img src={logo} alt="CyberAries Logo" className="auth-logo-img" />
        </div>

        <div className="auth-card-header">
          <div className="auth-role-tag">Auditor Portal</div>
          <h2 className="auth-card-title">Sign in to Auditor Console</h2>
          <p className="auth-card-subtitle">
            Review assigned engagements, verify client evidence, and prepare compliance reports.
          </p>
        </div>

        {sessionExpiredMsg && (
          <div className="auth-alert auth-alert-warning">
            <Clock size={16} style={{ flexShrink: 0 }} />
            <span>{sessionExpiredMsg}</span>
          </div>
        )}

        {errorMsg && (
          <div className="auth-alert auth-alert-error" role="alert">
            <ShieldAlert size={16} style={{ flexShrink: 0 }} />
            <span>{errorMsg}</span>
          </div>
        )}

        {resetNotice && (
          <div className="auth-alert auth-alert-info">
            <Info size={16} style={{ flexShrink: 0 }} />
            <span>{resetNotice}</span>
          </div>
        )}

        <form onSubmit={handleLogin} noValidate>
          <div className="auth-input-group">
            <label htmlFor="auditor-email" className="auth-field-label">Email or Username</label>
            <div className="auth-input-wrapper">
              <input
                id="auditor-email"
                type="text"
                className="auth-input-field"
                placeholder="name@cyberaries.com"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSubmitting}
                autoComplete="username"
                required
              />
              <Mail size={16} className="auth-input-icon" />
            </div>
          </div>

          <div className="auth-input-group" style={{ marginBottom: '20px' }}>
            <div className="auth-label-row">
              <label htmlFor="auditor-password" className="auth-field-label" style={{ marginBottom: 0 }}>Password</label>
              <a href="#forgot-password" onClick={handleForgotPassword} className="auth-forgot-link">
                Forgot password?
              </a>
            </div>
            <div className="auth-input-wrapper">
              <input
                id="auditor-password"
                type={showPassword ? 'text' : 'password'}
                className="auth-input-field"
                placeholder="Enter your password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                autoComplete="current-password"
                required
              />
              <Lock size={16} className="auth-input-icon" />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                disabled={isSubmitting}
                aria-label={showPassword ? 'Hide password' : 'Show password'}
              >
                {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-btn-primary" disabled={isSubmitting}>
            <span>{isSubmitting ? 'Signing in…' : 'Sign In'}</span>
            {!isSubmitting && <ArrowRight size={16} />}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
