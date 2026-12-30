import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import ExcelTable from '../components/ExcelTable';
import Modal from '../components/Modal';
import { ShieldAlert, UserCheck, Trash2, AlertCircle } from 'lucide-react';

export default function Auditors() {
  const {
    auditors,
    addAuditor,
    deleteUserAccount,
    audits,
    companies,
    assignClientToAuditor,
    removeClientFromAuditor,
  } = useApp();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
  });

  const [selectedAuditor, setSelectedAuditor] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isAssignModalOpen, setIsAssignModalOpen] = useState(false);
  const [isRemoveModalOpen, setIsRemoveModalOpen] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const getAuditorClients = (auditorIdentifier) => {
    const auditorObj = auditors.find(
      (a) => a.name === auditorIdentifier || a.id === auditorIdentifier
    );
    const auditorName = auditorObj ? auditorObj.name : auditorIdentifier;
    const auditorId = auditorObj ? auditorObj.id : null;

    const list = audits
      .filter(
        (a) =>
          (a.auditors || []).includes(auditorName) ||
          a.auditor === auditorName ||
          (auditorId && (a.assigned_auditors || []).includes(auditorId))
      )
      .map((a) => a.company)
      .filter((c) => c && c !== 'Unknown Company');

    if (auditorObj?.company_id) {
      const directCompany = companies.find((c) => c.id === auditorObj.company_id);
      if (directCompany && !list.includes(directCompany.name)) {
        list.push(directCompany.name);
      }
    }

    return [...new Set(list)];
  };

  const handleViewClients = (auditor) => {
    setSelectedAuditor(auditor);
    setIsViewModalOpen(true);
  };

  const handleAssignClient = (auditor) => {
    setSelectedAuditor(auditor);
    setSelectedCompany('');
    setErrorMsg('');
    setIsAssignModalOpen(true);
  };

  const handleRemoveClient = (auditor) => {
    setSelectedAuditor(auditor);
    setErrorMsg('');
    setIsRemoveModalOpen(true);
  };

  const handleDeleteAuditor = async (auditor) => {
    if (!window.confirm(`Delete auditor "${auditor.name}" (${auditor.username})?`)) return;
    setErrorMsg('');
    try {
      await deleteUserAccount(auditor.id, auditor.name);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to delete auditor.');
    }
  };

  const columns = [
    { header: 'ID', accessor: 'displayId', sortable: true },
    { header: 'Full Name', accessor: 'name', sortable: true },
    { header: 'Official Email', accessor: 'email', sortable: true },
    { header: 'Username', accessor: 'username', sortable: true },
    {
      header: 'Assigned Clients',
      accessor: 'clientsCount',
      sortable: false,
      cell: (row) => {
        const count = getAuditorClients(row.name).length;
        const badgeLabel = count === 1 ? '1 Client' : `${count} Clients`;
        return (
          <button
            className="badge badge-active"
            style={{
              border: 'none',
              cursor: 'pointer',
              fontWeight: '600',
              padding: '6px 12px',
              borderRadius: '12px',
            }}
            onClick={() => handleViewClients(row)}
          >
            {badgeLabel}
          </button>
        );
      },
    },
    {
      header: 'Assigned Audits',
      accessor: 'assignments',
      sortable: false,
      cell: (row) => {
        const auditCount = audits.filter(
          (a) =>
            (a.auditors || []).includes(row.name) ||
            a.auditor === row.name ||
            (row.id && (a.assigned_auditors || []).includes(row.id))
        ).length;
        const badgeLabel = auditCount === 1 ? '1 Audit' : `${auditCount} Audits`;
        return (
          <button
            className="badge badge-completed"
            style={{
              border: 'none',
              cursor: 'pointer',
              fontWeight: '600',
              padding: '6px 12px',
              borderRadius: '12px',
              backgroundColor: '#E6F4EA',
              color: '#137333',
            }}
            onClick={() => handleViewClients(row)}
          >
            {badgeLabel}
          </button>
        );
      },
    },
    { header: 'Created Date', accessor: 'createdDate', sortable: true },
  ];

  const tableActions = [
    { label: 'View Assigned Clients & Audits', onClick: (row) => handleViewClients(row) },
    { label: 'Assign Client', onClick: (row) => handleAssignClient(row) },
    { label: 'Remove Client', onClick: (row) => handleRemoveClient(row) },
    { label: 'Delete Auditor', onClick: (row) => handleDeleteAuditor(row) },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!formData.name || !formData.email || !formData.username || !formData.password || !formData.confirmPassword) {
      setErrorMsg('All fields are required.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    try {
      await addAuditor(formData);
      setFormData({ name: '', email: '', username: '', password: '', confirmPassword: '' });
      setIsCreateModalOpen(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to create auditor.');
    }
  };

  const handleAssignSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!selectedCompany) {
      setErrorMsg('Please select a company to assign.');
      return;
    }
    try {
      await assignClientToAuditor(selectedAuditor.name, selectedCompany);
      setIsAssignModalOpen(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to assign client.');
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Compliance Auditors</h1>
          <p className="page-subtitle">Manage staff auditors and their assigned client companies/audits.</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setErrorMsg('');
            setIsCreateModalOpen(true);
          }}
        >
          + Create Auditor
        </button>
      </div>

      {errorMsg && (
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', padding: '12px 16px', marginBottom: '16px', backgroundColor: '#FEF2F2', border: '1px solid #FCA5A5', color: '#DC2626', borderRadius: '8px', fontSize: '13.5px' }}>
          <AlertCircle size={16} />
          <span>{errorMsg}</span>
        </div>
      )}

      <ExcelTable
        columns={columns}
        data={auditors}
        searchPlaceholder="Search by ID, name, email, username..."
        searchKeys={['displayId', 'name', 'email', 'username']}
        actions={tableActions}
        tableName="Auditors_Registry"
      />

      {/* CREATE AUDITOR */}
      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create Auditor">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Rohan Verma"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Official Email</label>
            <input
              type="email"
              className="form-input"
              placeholder="auditor@cyberaries.com"
              value={formData.email}
              onChange={(e) => setFormData({ ...formData, email: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Username</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. r_verma"
              value={formData.username}
              onChange={(e) => setFormData({ ...formData, username: e.target.value })}
              required
            />
          </div>

          <div className="form-row">
            <div className="form-group">
              <label className="form-label">Password</label>
              <input
                type="password"
                className="form-input"
                placeholder="••••••••"
                value={formData.password}
                onChange={(e) => setFormData({ ...formData, password: e.target.value })}
                required
              />
            </div>

            <div className="form-group">
              <label className="form-label">Confirm Password</label>
              <input
                type="password"
                className="form-input"
                placeholder="••••••••"
                value={formData.confirmPassword}
                onChange={(e) => setFormData({ ...formData, confirmPassword: e.target.value })}
                required
              />
            </div>
          </div>

          <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsCreateModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <ShieldAlert size={16} /> Create Auditor
            </button>
          </div>
        </form>
      </Modal>

      {/* VIEW ASSIGNED CLIENTS MODAL */}
      <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title="Auditor Client Assignments">
        {selectedAuditor && (
          <div>
            <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Auditor Name: </span>
              <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedAuditor.name}</span>
            </div>

            <div>
              <h3 style={{ fontSize: '15px', fontWeight: '700', marginBottom: '12px', color: 'var(--text-primary)' }}>Assigned Companies</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                {getAuditorClients(selectedAuditor.name).map((comp) => {
                  const companyAudits = audits.filter(
                    (a) =>
                      a.company === comp &&
                      ((a.auditors || []).includes(selectedAuditor.name) ||
                        a.auditor === selectedAuditor.name ||
                        (selectedAuditor.id && (a.assigned_auditors || []).includes(selectedAuditor.id)))
                  );
                  return (
                    <div
                      key={comp}
                      style={{
                        display: 'flex',
                        flexDirection: 'column',
                        gap: '4px',
                        padding: '12px 14px',
                        backgroundColor: 'var(--bg-hover)',
                        borderRadius: 'var(--radius-md)',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                        <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>{comp}</span>
                        <span className="badge badge-active" style={{ fontSize: '11px' }}>
                          {companyAudits.length} {companyAudits.length === 1 ? 'Audit' : 'Audits'}
                        </span>
                      </div>
                      <div style={{ fontSize: '11.5px', color: 'var(--text-secondary)' }}>
                        Frameworks:{' '}
                        {companyAudits.length > 0
                          ? companyAudits.map((a) => `${a.framework}${a.category ? ` (${a.category})` : ''}`).join(', ')
                          : 'Direct company assignment (no framework audits yet)'}
                      </div>
                    </div>
                  );
                })}
                {getAuditorClients(selectedAuditor.name).length === 0 && (
                  <span style={{ color: 'var(--text-secondary)', fontSize: '13px', fontStyle: 'italic' }}>
                    No client companies currently assigned.
                  </span>
                )}
              </div>
            </div>

            <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
              <button className="btn btn-secondary" onClick={() => setIsViewModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* ASSIGN CLIENT MODAL */}
      <Modal isOpen={isAssignModalOpen} onClose={() => setIsAssignModalOpen(false)} title="Assign Client Company">
        {selectedAuditor && (
          <form onSubmit={handleAssignSubmit}>
            <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Assigning client to: </span>
              <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedAuditor.name}</span>
            </div>

            <div className="form-group">
              <label className="form-label">Select Client Company</label>
              <select
                className="form-input"
                value={selectedCompany}
                onChange={(e) => setSelectedCompany(e.target.value)}
                required
              >
                <option value="">Select company</option>
                {companies.map((comp) => {
                  const alreadyAssigned = getAuditorClients(selectedAuditor.name).includes(comp.name);
                  return (
                    <option key={comp.id} value={comp.name} disabled={alreadyAssigned}>
                      {comp.name} {alreadyAssigned ? '(Already Assigned)' : ''}
                    </option>
                  );
                })}
              </select>
            </div>

            <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsAssignModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                <UserCheck size={16} /> Assign Client
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* REMOVE CLIENT MODAL */}
      <Modal isOpen={isRemoveModalOpen} onClose={() => setIsRemoveModalOpen(false)} title="Remove Assigned Client">
        {selectedAuditor && (
          <div>
            <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '12px', marginBottom: '16px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Auditor: </span>
              <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedAuditor.name}</span>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '8px' }}>
              {getAuditorClients(selectedAuditor.name).map((comp) => (
                <div
                  key={comp}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    padding: '10px 14px',
                    backgroundColor: 'var(--bg-hover)',
                    borderRadius: 'var(--radius-md)',
                    border: '1px solid var(--border-color)',
                  }}
                >
                  <span style={{ fontWeight: '600', fontSize: '13.5px', color: 'var(--text-primary)' }}>{comp}</span>
                  <button
                    className="btn btn-outline"
                    style={{
                      padding: '4px 10px',
                      fontSize: '12px',
                      color: 'var(--primary)',
                      borderColor: 'var(--primary)',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                    onClick={async () => {
                      if (window.confirm(`Are you sure you want to remove ${comp} from ${selectedAuditor.name}?`)) {
                        try {
                          await removeClientFromAuditor(selectedAuditor.name, comp);
                        } catch (err) {
                          setErrorMsg(err.response?.data?.detail || err.message || 'Failed to remove client.');
                        }
                      }
                    }}
                  >
                    <Trash2 size={12} /> Remove
                  </button>
                </div>
              ))}
              {getAuditorClients(selectedAuditor.name).length === 0 && (
                <span style={{ color: 'var(--text-secondary)', fontSize: '13px', fontStyle: 'italic', padding: '16px 0' }}>
                  No client companies currently assigned.
                </span>
              )}
            </div>

            <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
              <button className="btn btn-secondary" onClick={() => setIsRemoveModalOpen(false)}>
                Close
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
