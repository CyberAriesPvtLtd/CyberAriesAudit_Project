import React, { useState, useEffect } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';
import { Eye, EyeOff, Mail, Lock, ShieldAlert, Clock } from 'lucide-react';
import logo from '../assets/cyberaries-logo.png';

const Login = () => {
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');
  const [sessionExpiredMsg, setSessionExpiredMsg] = useState('');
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
    setIsSubmitting(true);

    const result = await login(email, password);
    
    if (result.success) {
      setEmail('');
      setPassword('');
      navigate('/dashboard', { replace: true });
    } else {
      setErrorMsg(result.error || 'Authentication failed. Please check your credentials.');
      setIsSubmitting(false);
    }
  };

  const [resetNotice, setResetNotice] = useState('');

  const handleForgotPassword = (e) => {
    e.preventDefault();
    setResetNotice('Password recovery is managed by your CyberAries administrator. Please contact your administrator to reset your password.');
  };

  return (
    <div className="auth-page-wrapper">
      <div className="auth-card-redesign">
        {/* Logo centered inside card */}
        <div className="auth-logo-container">
          <img src={logo} alt="CyberAries Logo" className="auth-logo-img" />
        </div>

        <div className="auth-card-header">
          <h2 className="auth-card-title">Auditor Portal</h2>
          <p className="auth-card-subtitle">Access assignments, examine evidence, and compile draft reports.</p>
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

        {errorMsg && (
          <div className="error-message" style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px', fontSize: '13px', marginBottom: '16px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', borderRadius: '8px' }}>
            <ShieldAlert size={16} />
            <span>{errorMsg}</span>
          </div>
        )}

        {resetNotice && (
          <div style={{ padding: '10px 12px', fontSize: '12.5px', marginBottom: '16px', backgroundColor: '#EFF6FF', border: '1px solid #BFDBFE', color: '#1E40AF', borderRadius: '8px' }}>
            {resetNotice}
          </div>
        )}

        <form onSubmit={handleLogin}>
          <div className="auth-input-group">
            <label className="form-label" style={{ fontSize: '13px', fontWeight: '600', color: '#64748B' }}>Email or Username</label>
            <div className="auth-input-wrapper">
              <input
                type="text"
                className="auth-input-field"
                placeholder="auditor@company.com or username"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                disabled={isSubmitting}
                required
              />
              <Mail size={16} className="auth-input-icon" />
            </div>
          </div>

          <div className="auth-input-group">
            <div className="label-row" style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
              <label className="form-label" style={{ fontSize: '13px', fontWeight: '600', color: '#64748B', marginBottom: 0 }}>Password</label>
              <a 
                href="#forgot-password" 
                onClick={handleForgotPassword} 
                className="forgot-password-link"
                style={{ fontSize: '13px', textDecoration: 'none', color: '#E53935', fontWeight: '600' }}
              >
                Forgot Password?
              </a>
            </div>
            <div style={{ position: 'relative', display: 'flex', alignItems: 'center' }}>
              <input
                type={showPassword ? "text" : "password"}
                className="auth-input-field"
                placeholder="••••••••••••"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                disabled={isSubmitting}
                required
              />
              <Lock size={16} className="auth-input-icon" />
              <button
                type="button"
                className="auth-password-toggle"
                onClick={() => setShowPassword(!showPassword)}
                disabled={isSubmitting}
              >
                {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
              </button>
            </div>
          </div>

          <button type="submit" className="auth-btn-primary" style={{ marginTop: '8px' }} disabled={isSubmitting}>
            {isSubmitting ? 'Verifying Credentials...' : 'Sign In'}
          </button>
        </form>
      </div>
    </div>
  );
};

export default Login;
