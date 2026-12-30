import React, { useMemo, useState } from 'react';
import { Grid3X3 } from 'lucide-react';

const RISK_LEVELS = [
  { key: 'Critical', label: 'Critical', baseBg: '#FEE2E2', darkBg: '#DC2626', lightText: '#991B1B' },
  { key: 'High', label: 'High', baseBg: '#FFEDD5', darkBg: '#EA580C', lightText: '#9A3412' },
  { key: 'Medium', label: 'Medium', baseBg: '#FEF3C7', darkBg: '#D97706', lightText: '#92400E' },
  { key: 'Low', label: 'Low', baseBg: '#E6F4EA', darkBg: '#16A34A', lightText: '#166534' },
];

const normalizeRisk = (raw) => {
  const val = String(raw || '').trim().toLowerCase();
  if (val === 'critical' || val === 'c') return 'Critical';
  if (val === 'high' || val === 'h') return 'High';
  if (val === 'medium' || val === 'm') return 'Medium';
  if (val === 'low' || val === 'l') return 'Low';
  return null;
};

const isEvaluated = (ctrl) =>
  Boolean(ctrl?.complianceStatus && String(ctrl.complianceStatus).trim() !== '');

const hexToRgb = (hex) => {
  const clean = hex.replace('#', '');
  const num = parseInt(clean, 16);
  return [(num >> 16) & 255, (num >> 8) & 255, num & 255];
};

const interpolateColor = (fromHex, toHex, ratio) => {
  const [r1, g1, b1] = hexToRgb(fromHex);
  const [r2, g2, b2] = hexToRgb(toHex);
  const t = Math.max(0, Math.min(1, ratio));
  const r = Math.round(r1 + (r2 - r1) * t);
  const g = Math.round(g1 + (g2 - g1) * t);
  const b = Math.round(b1 + (b2 - b1) * t);
  return `rgb(${r}, ${g}, ${b})`;
};

const getCellStyle = (count, maxCount, level) => {
  if (!count) {
    return {
      backgroundColor: '#F8FAFC',
      color: '#94A3B8',
      border: '1px solid #E2E8F0',
    };
  }
  const ratio = maxCount > 1 ? (count - 1) / (maxCount - 1) : 0.4;
  const bg = interpolateColor(level.baseBg, level.darkBg, ratio * 0.85);
  return {
    backgroundColor: bg,
    color: ratio > 0.5 ? '#FFFFFF' : level.lightText,
    border: `1px solid ${ratio > 0.5 ? level.darkBg : level.baseBg}`,
    fontWeight: '700',
  };
};

const emptyCounts = () => ({ Critical: 0, High: 0, Medium: 0, Low: 0 });

const countRow = (ctrlList) => {
  const counts = emptyCounts();
  const breakdown = {
    Critical: { compliant: 0, partial: 0, nonCompliant: 0, na: 0 },
    High: { compliant: 0, partial: 0, nonCompliant: 0, na: 0 },
    Medium: { compliant: 0, partial: 0, nonCompliant: 0, na: 0 },
    Low: { compliant: 0, partial: 0, nonCompliant: 0, na: 0 },
  };
  let notReviewed = 0; // unevaluated controls
  let unrated = 0;     // evaluated controls without a risk rating (e.g., N/A)
  const unratedBreakdown = { compliant: 0, partial: 0, nonCompliant: 0, na: 0 };

  ctrlList.forEach((c) => {
    if (!isEvaluated(c)) {
      notReviewed += 1;
      return;
    }
    const risk = normalizeRisk(c.riskRating);
    const st = String(c.complianceStatus || '').trim().toLowerCase();
    if (!risk) {
      unrated += 1;
      if (st === 'compliant') unratedBreakdown.compliant += 1;
      else if (st === 'partially compliant') unratedBreakdown.partial += 1;
      else if (st === 'non-compliant') unratedBreakdown.nonCompliant += 1;
      else if (st === 'not applicable') unratedBreakdown.na += 1;
      return;
    }
    counts[risk] += 1;
    if (st === 'compliant') breakdown[risk].compliant += 1;
    else if (st === 'partially compliant') breakdown[risk].partial += 1;
    else if (st === 'non-compliant') breakdown[risk].nonCompliant += 1;
    else if (st === 'not applicable') breakdown[risk].na += 1;
  });

  return {
    counts,
    breakdown,
    notReviewed,
    unrated,
    unratedBreakdown,
    notReviewedTotal: notReviewed + unrated,
  };
};

const formatNotReviewedTooltip = (rowLabel, notReviewed, unrated, unratedBd) => {
  const total = notReviewed + unrated;
  if (!total) return `${rowLabel} — Not Evaluated: 0 controls`;
  const parts = [];
  if (notReviewed) parts.push(`${notReviewed} not yet evaluated`);
  if (unrated) {
    const sub = [];
    if (unratedBd.na) sub.push(`${unratedBd.na} N/A`);
    if (unratedBd.compliant) sub.push(`${unratedBd.compliant} Compliant`);
    if (unratedBd.partial) sub.push(`${unratedBd.partial} Partially Compliant`);
    if (unratedBd.nonCompliant) sub.push(`${unratedBd.nonCompliant} Non-Compliant`);
    parts.push(`${unrated} evaluated without risk rating${sub.length ? ` (${sub.join(', ')})` : ''}`);
  }
  return `${rowLabel} — Not Evaluated: ${total} control${total === 1 ? '' : 's'} (${parts.join('; ')})`;
};

const formatTooltip = (rowLabel, levelLabel, count, bd) => {
  if (!count) return `${rowLabel} — ${levelLabel}: 0 controls`;
  const parts = [];
  if (bd.nonCompliant) parts.push(`${bd.nonCompliant} Non-Compliant`);
  if (bd.partial) parts.push(`${bd.partial} Partially Compliant`);
  if (bd.compliant) parts.push(`${bd.compliant} Compliant`);
  if (bd.na) parts.push(`${bd.na} N/A`);
  const detail = parts.length ? ` (${parts.join(', ')})` : '';
  return `${rowLabel} — ${levelLabel}: ${count} control${count === 1 ? '' : 's'}${detail}`;
};

export default function RiskHeatmap({
  allControls = {},
  assignedAudits = [],
  currentAudit = '',
  onSelectAudit,
}) {
  const [viewMode, setViewMode] = useState('auto'); // 'auto' | 'framework' | 'domain'

  const frameworkSummaries = useMemo(() => {
    return assignedAudits.map((auditName) => {
      const list = allControls[auditName] || [];
      const total = list.length;
      const evaluated = list.filter(isEvaluated).length;
      const hasActivity = total > 0 && evaluated > 0;
      const ready = total > 0 && evaluated === total;
      const rowStats = countRow(list);
      return {
        auditName,
        total,
        evaluated,
        hasActivity,
        ready,
        ...rowStats,
        controls: list,
      };
    });
  }, [allControls, assignedAudits]);

  const activeFrameworks = frameworkSummaries.filter((f) => f.hasActivity);
  const readyFrameworks = frameworkSummaries.filter((f) => f.ready);
  const currentSummary = frameworkSummaries.find((f) => f.auditName === currentAudit) || null;

  const effectiveMode =
    viewMode === 'auto'
      ? activeFrameworks.length > 1
        ? 'framework'
        : 'domain'
      : viewMode;

  const domainRows = useMemo(() => {
    if (!currentSummary || !currentSummary.hasActivity) return [];
    const grouped = new Map();
    currentSummary.controls.forEach((c) => {
      const dom = c.domain || 'General';
      if (!grouped.has(dom)) grouped.set(dom, []);
      grouped.get(dom).push(c);
    });
    return Array.from(grouped.entries()).map(([domain, list]) => {
      const rowStats = countRow(list);
      return { label: domain, total: list.length, ...rowStats };
    });
  }, [currentSummary]);

  const tableRows =
    effectiveMode === 'framework'
      ? activeFrameworks.map((f) => ({
          key: f.auditName,
          label: f.auditName,
          total: f.total,
          counts: f.counts,
          breakdown: f.breakdown,
          notReviewed: f.notReviewed,
          unrated: f.unrated,
          unratedBreakdown: f.unratedBreakdown,
          notReviewedTotal: f.notReviewedTotal,
          isActive: f.auditName === currentAudit,
          clickable: Boolean(onSelectAudit),
        }))
      : domainRows.map((d) => ({
          key: d.label,
          label: d.label,
          total: d.total,
          counts: d.counts,
          breakdown: d.breakdown,
          notReviewed: d.notReviewed,
          unrated: d.unrated,
          unratedBreakdown: d.unratedBreakdown,
          notReviewedTotal: d.notReviewedTotal,
          isActive: false,
          clickable: false,
        }));

  const maxCellCount = useMemo(() => {
    let max = 1;
    tableRows.forEach((row) => {
      RISK_LEVELS.forEach((lvl) => {
        if (row.counts[lvl.key] > max) max = row.counts[lvl.key];
      });
    });
    return max;
  }, [tableRows]);

  const showMatrix =
    effectiveMode === 'framework'
      ? activeFrameworks.length > 0
      : Boolean(currentSummary?.hasActivity && domainRows.length > 0);

  return (
    <div
      className="dashboard-section-card"
      style={{
        marginTop: '24px',
        marginBottom: '24px',
        overflow: 'hidden',
        backgroundColor: '#F8FAFC',
        border: '1px solid #CBD5E1',
      }}
    >
      <div
        className="section-header"
        style={{
          display: 'flex',
          justifyContent: 'space-between',
          alignItems: 'center',
          flexWrap: 'wrap',
          gap: '12px',
          backgroundColor: '#1E293B',
          borderBottom: showMatrix ? '1px solid #334155' : 'none',
          padding: '16px 24px',
        }}
      >
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
          <Grid3X3 size={17} style={{ color: '#F87171' }} />
          <span className="section-title" style={{ color: '#FFFFFF' }}>
            Risk Rating Heatmap
          </span>
        </div>

        {activeFrameworks.length > 0 && (
          <div style={{ display: 'flex', gap: '6px' }}>
            <button
              type="button"
              onClick={() => setViewMode('framework')}
              style={{
                padding: '5px 10px',
                fontSize: '12px',
                fontWeight: '600',
                borderRadius: '6px',
                border: effectiveMode === 'framework' ? '1px solid var(--primary)' : '1px solid #475569',
                cursor: 'pointer',
                backgroundColor: effectiveMode === 'framework' ? 'var(--primary)' : '#334155',
                color: effectiveMode === 'framework' ? '#FFFFFF' : '#E2E8F0',
              }}
            >
              By Framework
            </button>
            <button
              type="button"
              onClick={() => setViewMode('domain')}
              style={{
                padding: '5px 10px',
                fontSize: '12px',
                fontWeight: '600',
                borderRadius: '6px',
                border: effectiveMode === 'domain' ? '1px solid var(--primary)' : '1px solid #475569',
                cursor: 'pointer',
                backgroundColor: effectiveMode === 'domain' ? 'var(--primary)' : '#334155',
                color: effectiveMode === 'domain' ? '#FFFFFF' : '#E2E8F0',
              }}
            >
              By Domain
            </button>
          </div>
        )}
      </div>

      {showMatrix && (
        <div style={{ padding: '20px 24px', backgroundColor: '#F8FAFC' }}>
          <div style={{ overflowX: 'auto' }}>
            <table style={{ width: '100%', borderCollapse: 'separate', borderSpacing: '6px', minWidth: '620px' }}>
              <thead>
                <tr>
                  <th
                    style={{
                      textAlign: 'left',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                      color: 'var(--text-secondary)',
                      padding: '6px 8px',
                      width: '28%',
                    }}
                  >
                    {effectiveMode === 'framework' ? 'Framework' : `${currentAudit} — Domain`}
                  </th>
                  {RISK_LEVELS.map((lvl) => (
                    <th
                      key={lvl.key}
                      style={{
                        textAlign: 'center',
                        fontSize: '11.5px',
                        fontWeight: '700',
                        textTransform: 'uppercase',
                        letterSpacing: '0.4px',
                        color: lvl.lightText,
                        padding: '6px 8px',
                      }}
                    >
                      {lvl.label}
                    </th>
                  ))}
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                      color: '#475569',
                      padding: '6px 8px',
                      width: '14%',
                    }}
                  >
                    Not Evaluated
                  </th>
                  <th
                    style={{
                      textAlign: 'center',
                      fontSize: '11.5px',
                      fontWeight: '700',
                      textTransform: 'uppercase',
                      letterSpacing: '0.4px',
                      color: 'var(--text-secondary)',
                      padding: '6px 8px',
                      width: '9%',
                    }}
                  >
                    Total
                  </th>
                </tr>
              </thead>
              <tbody>
                {tableRows.map((row) => (
                  <tr key={row.key}>
                    <td
                      onClick={row.clickable ? () => onSelectAudit(row.key) : undefined}
                      style={{
                        padding: '10px 12px',
                        fontSize: '13px',
                        fontWeight: '600',
                        color: 'var(--text-primary)',
                        backgroundColor: row.isActive ? '#FEF2F2' : '#FFFFFF',
                        border: `1px solid ${row.isActive ? 'var(--primary)' : 'var(--border-color)'}`,
                        borderRadius: '8px',
                        cursor: row.clickable ? 'pointer' : 'default',
                      }}
                      title={row.clickable ? `Switch dashboard to ${row.label}` : row.label}
                    >
                      {row.label}
                    </td>
                    {RISK_LEVELS.map((lvl) => {
                      const count = row.counts[lvl.key];
                      const style = getCellStyle(count, maxCellCount, lvl);
                      return (
                        <td
                          key={lvl.key}
                          title={formatTooltip(row.label, lvl.label, count, row.breakdown[lvl.key])}
                          style={{
                            ...style,
                            textAlign: 'center',
                            padding: '10px 8px',
                            borderRadius: '8px',
                            fontSize: '13.5px',
                            transition: 'transform 0.12s ease',
                          }}
                        >
                          {count}
                        </td>
                      );
                    })}
                    <td
                      title={formatNotReviewedTooltip(row.label, row.notReviewed, row.unrated, row.unratedBreakdown)}
                      style={{
                        textAlign: 'center',
                        padding: '10px 8px',
                        borderRadius: '8px',
                        fontSize: '13.5px',
                        fontWeight: row.notReviewedTotal > 0 ? '700' : '400',
                        color: row.notReviewedTotal > 0 ? '#334155' : '#94A3B8',
                        backgroundColor: row.notReviewedTotal > 0 ? '#E2E8F0' : '#F8FAFC',
                        border: `1px solid ${row.notReviewedTotal > 0 ? '#CBD5E1' : '#E2E8F0'}`,
                      }}
                    >
                      {row.notReviewedTotal}
                    </td>
                    <td
                      style={{
                        textAlign: 'center',
                        padding: '10px 8px',
                        borderRadius: '8px',
                        fontSize: '13px',
                        fontWeight: '700',
                        color: 'var(--text-primary)',
                        backgroundColor: '#F8FAFC',
                        border: '1px solid #E2E8F0',
                      }}
                    >
                      {row.total}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div
            style={{
              display: 'flex',
              justifyContent: 'space-between',
              alignItems: 'center',
              flexWrap: 'wrap',
              gap: '8px',
              marginTop: '10px',
              paddingLeft: '6px',
              fontSize: '11.5px',
              color: 'var(--text-secondary)',
            }}
          >
            <span>
              Critical + High + Medium + Low + Not Evaluated always equals Total controls. Hover any cell for breakdown.
            </span>
            {effectiveMode === 'framework' && readyFrameworks.length < frameworkSummaries.length && (
              <span>
                {readyFrameworks.length} of {frameworkSummaries.length} frameworks fully evaluated.
              </span>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
