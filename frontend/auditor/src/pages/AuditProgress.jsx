import React, { useMemo } from 'react';
import { PieChart, Pie, Cell, ResponsiveContainer, BarChart, Bar, XAxis, YAxis, Tooltip, CartesianGrid } from 'recharts';
import { useAuth } from '../context/AuthContext';

const AuditProgress = () => {
  const { selectedClient, selectedAudit, activeAuditData } = useAuth();

  const score = activeAuditData.progress.score;
  const total = activeAuditData.progress.total;
  const completed = activeAuditData.progress.completed;
  const pending = activeAuditData.stats.pending;
  const aiReview = activeAuditData.stats.aiReview;
  const manual = Math.max(0, total - completed - pending - aiReview);
  const allCtrls = activeAuditData.controls || [];
  const compliantCount = allCtrls.filter(c => c.compliance_status === 'Compliant').length;
  const partialCount = allCtrls.filter(c => c.compliance_status === 'Partially Compliant').length;
  const nonCompliantCount = allCtrls.filter(c => c.compliance_status === 'Non-Compliant').length;
  const naCount = allCtrls.filter(c => c.compliance_status === 'Not Applicable').length;
  const applicableCount = total - naCount;
  const complianceScore = applicableCount > 0
    ? Math.round((compliantCount / applicableCount) * 100)
    : (compliantCount === total && total > 0 ? 100 : 0);

  const overallData = [
    { name: 'Evaluated', value: score, color: '#137333' },
    { name: 'Pending', value: Math.max(0, 100 - score), color: 'var(--border-color)' },
  ];

  // Aggregate real domain progress from assigned controls
  const domainData = useMemo(() => {
    const controls = activeAuditData.controls || [];
    const grouped = {};
    controls.forEach(c => {
      const domainName = c.control?.control_domain || 'General';
      if (!grouped[domainName]) {
        grouped[domainName] = { total: 0, completed: 0 };
      }
      grouped[domainName].total += 1;
      if (c.status === 'Completed' || c.status === 'Approved') {
        grouped[domainName].completed += 1;
      }
    });

    return Object.entries(grouped).map(([name, counts]) => {
      const pct = counts.total > 0 ? Math.round((counts.completed / counts.total) * 100) : 0;
      return {
        name,
        completed: pct,
        pending: 100 - pct
      };
    });
  }, [activeAuditData.controls]);

  return (
    <div className="page-container">
      <div className="page-header" style={{ marginBottom: '24px' }}>
        <h1 className="page-title">Audit Progress{selectedClient ? ` : ${selectedClient}` : ''}</h1>
        <p className="page-subtitle">
          {selectedAudit ? `Track completion metrics for ${selectedAudit}.` : 'Select an assigned client and audit framework to inspect progress.'}
        </p>
      </div>

      <div className="responsive-two-col">
        <div className="card">
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '20px' }}>Overall Progress</h3>
          <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'center' }}>
            <div style={{ position: 'relative', width: '200px', height: '200px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={overallData}
                    innerRadius={70}
                    outerRadius={90}
                    startAngle={90}
                    endAngle={-270}
                    dataKey="value"
                    stroke="none"
                  >
                    {overallData.map((entry, index) => (
                      <Cell key={`cell-${index}`} fill={entry.color} />
                    ))}
                  </Pie>
                </PieChart>
              </ResponsiveContainer>
              <div style={{ position: 'absolute', top: '50%', left: '50%', transform: 'translate(-50%, -50%)', textAlign: 'center' }}>
                <span style={{ fontSize: '32px', fontWeight: 700, color: 'var(--text-main)' }}>{score}%</span>
              </div>
            </div>

            <div style={{ width: '100%', marginTop: '24px' }}>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Total Controls</span>
                <span style={{ fontWeight: 600 }}>{total}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Evaluated</span>
                <span style={{ fontWeight: 600, color: '#137333' }}>{completed}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Compliance Score</span>
                <span style={{ fontWeight: 600, color: 'var(--primary)' }}>{complianceScore}% ({compliantCount}/{applicableCount})</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Issues (Partial / Non-Compliant)</span>
                <span style={{ fontWeight: 600, color: nonCompliantCount > 0 ? '#C5221F' : '#B06000' }}>{partialCount} / {nonCompliantCount}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0', borderBottom: '1px solid var(--border-color)' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>Under AI Analysis</span>
                <span style={{ fontWeight: 600, color: 'var(--text-main)' }}>{aiReview}</span>
              </div>
              <div style={{ display: 'flex', justifyContent: 'space-between', padding: '12px 0' }}>
                <span style={{ color: 'var(--text-secondary)', fontSize: '14px' }}>In Progress / Open</span>
                <span style={{ fontWeight: 600, color: '#B06000' }}>{manual + pending}</span>
              </div>
            </div>
          </div>
        </div>

        <div className="card">
          <h3 style={{ fontSize: '16px', fontWeight: 600, marginBottom: '20px' }}>Progress by Security Domain</h3>
          {domainData.length === 0 ? (
            <p style={{ fontSize: '13.5px', color: 'var(--text-secondary)' }}>No control domain data available for the active framework.</p>
          ) : (
            <div style={{ height: '350px' }}>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={domainData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                  <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="var(--border-color)" />
                  <XAxis type="number" domain={[0, 100]} hide />
                  <YAxis dataKey="name" type="category" axisLine={false} tickLine={false} tick={{ fill: 'var(--text-secondary)', fontSize: 13 }} width={140} />
                  <Tooltip cursor={{ fill: 'var(--bg-main)' }} contentStyle={{ borderRadius: '8px', border: 'none', boxShadow: 'var(--shadow-md)' }} />
                  <Bar dataKey="completed" stackId="a" fill="var(--primary)" radius={[0, 0, 0, 0]} barSize={24} />
                  <Bar dataKey="pending" stackId="a" fill="var(--border-color)" radius={[0, 4, 4, 0]} barSize={24} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

export default AuditProgress;
