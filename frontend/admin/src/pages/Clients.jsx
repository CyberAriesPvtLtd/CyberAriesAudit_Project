import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import ExcelTable from '../components/ExcelTable';
import Modal from '../components/Modal';
import { UserPlus, CheckCircle, AlertCircle } from 'lucide-react';

const TARGET_FYS = ['FY 2024-25', 'FY 2025-26', 'FY 2026-27', 'FY 2027-28'];

export default function Clients() {
  const {
    clients,
    companies,
    audits,
    auditors,
    rulebook,
    addClient,
    reassignClientCompany,
    deleteUserAccount,
    addAudit,
  } = useApp();

  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [formData, setFormData] = useState({
    name: '',
    companyId: '',
    email: '',
    username: '',
    password: '',
    confirmPassword: '',
  });

  const [selectedClient, setSelectedClient] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isReassignCompanyOpen, setIsReassignCompanyOpen] = useState(false);
  const [isCreateAssignModalOpen, setIsCreateAssignModalOpen] = useState(false);
  const [reassignCompanyId, setReassignCompanyId] = useState('');
  const [errorMsg, setErrorMsg] = useState('');

  const [createAssignForm, setCreateAssignForm] = useState({
    auditName: '',
    framework: '',
    category: '',
    subcategory: '',
    targetFY: 'FY 2025-26',
    auditor: '',
  });

  const dynamicFrameworks = [...new Set(rulebook.map((r) => r.frameworkType).filter(Boolean))];
  const dynamicCategories = [...new Set(rulebook.map((r) => r.frameworkCategory).filter(Boolean))];
  const dynamicSubcategories = React.useMemo(() => {
    if (!createAssignForm.category) return [];
    return [
      ...new Set(
        rulebook
          .filter((r) => r.frameworkCategory === createAssignForm.category && r.frameworkSubcategory)
          .map((r) => r.frameworkSubcategory)
      ),
    ];
  }, [rulebook, createAssignForm.category]);

  const getClientAudits = (client) => {
    if (!client) return [];
    return audits.filter(
      (a) =>
        (client.company_id && a.companyId === client.company_id) ||
        a.company === client.company
    );
  };

  const handleViewAudits = (client) => {
    setSelectedClient(client);
    setIsViewModalOpen(true);
  };

  const handleOpenReassignCompany = (client) => {
    setSelectedClient(client);
    setReassignCompanyId(client.company_id || '');
    setErrorMsg('');
    setIsReassignCompanyOpen(true);
  };

  const handleCreateAndAssignAudit = (client) => {
    setSelectedClient(client);
    setErrorMsg('');
    setCreateAssignForm({
      auditName: '',
      framework: dynamicFrameworks[0] || '',
      category: dynamicCategories[0] || '',
      subcategory: '',
      targetFY: 'FY 2025-26',
      auditor: auditors[0]?.name || '',
    });
    setIsCreateAssignModalOpen(true);
  };

  const handleDeleteClient = async (client) => {
    if (!window.confirm(`Delete client user "${client.name}" (${client.username})?`)) return;
    setErrorMsg('');
    try {
      await deleteUserAccount(client.id, client.name);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to delete client user.');
    }
  };

  const columns = [
    { header: 'ID', accessor: 'displayId', sortable: true },
    { header: 'Full Name', accessor: 'name', sortable: true },
    { header: 'Client Company', accessor: 'company', sortable: true },
    { header: 'Official Email', accessor: 'email', sortable: true },
    { header: 'Username', accessor: 'username', sortable: true },
    {
      header: 'Company Audits',
      accessor: 'auditsCount',
      sortable: false,
      cell: (row) => {
        const count = getClientAudits(row).length;
        const badgeLabel = count === 1 ? '1 Audit' : `${count} Audits`;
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
            onClick={() => handleViewAudits(row)}
          >
            {badgeLabel}
          </button>
        );
      },
    },
    { header: 'Created Date', accessor: 'createdDate', sortable: true },
  ];

  const filterOptions = [
    { label: 'Company', key: 'company', options: companies.map((c) => c.name) },
  ];

  const tableActions = [
    { label: 'View Assigned Audits', onClick: (row) => handleViewAudits(row) },
    { label: 'Create & Assign Audit', onClick: (row) => handleCreateAndAssignAudit(row) },
    { label: 'Reassign Company', onClick: (row) => handleOpenReassignCompany(row) },
    { label: 'Delete Client', onClick: (row) => handleDeleteClient(row) },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (
      !formData.name ||
      !formData.companyId ||
      !formData.email ||
      !formData.username ||
      !formData.password ||
      !formData.confirmPassword
    ) {
      setErrorMsg('All fields are required.');
      return;
    }
    if (formData.password !== formData.confirmPassword) {
      setErrorMsg('Passwords do not match.');
      return;
    }
    try {
      await addClient(formData);
      setFormData({
        name: '',
        companyId: '',
        email: '',
        username: '',
        password: '',
        confirmPassword: '',
      });
      setIsCreateModalOpen(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to create client.');
    }
  };

  const handleReassignCompanySubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    try {
      await reassignClientCompany(selectedClient.id, reassignCompanyId);
      setIsReassignCompanyOpen(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to reassign company.');
    }
  };

  const handleCreateAssignSubmit = async (e) => {
    e.preventDefault();
    setErrorMsg('');
    if (!createAssignForm.auditName || !createAssignForm.framework || !createAssignForm.targetFY) {
      setErrorMsg('Audit Name, Framework, and Target FY are required.');
      return;
    }
    try {
      await addAudit({
        companyId: selectedClient.company_id,
        company: selectedClient.company,
        framework: createAssignForm.framework,
        category: createAssignForm.category,
        subcategory: createAssignForm.subcategory,
        auditName: createAssignForm.auditName,
        targetFY: createAssignForm.targetFY,
        auditors: createAssignForm.auditor ? [createAssignForm.auditor] : [],
      });
      setIsCreateAssignModalOpen(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to create audit.');
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Client Contact Center</h1>
          <p className="page-subtitle">Manage client portal users and their company assignments.</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setErrorMsg('');
            setIsCreateModalOpen(true);
          }}
        >
          + Create Client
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
        data={clients}
        searchPlaceholder="Search by ID, name, company, email, username..."
        searchKeys={['displayId', 'name', 'company', 'email', 'username']}
        filterOptions={filterOptions}
        actions={tableActions}
        tableName="Clients_Registry"
      />

      {/* CREATE CLIENT MODAL */}
      <Modal isOpen={isCreateModalOpen} onClose={() => setIsCreateModalOpen(false)} title="Create Client Account">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Full Name</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Priya Sharma"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Client Company</label>
            <select
              className="form-input"
              value={formData.companyId}
              onChange={(e) => setFormData({ ...formData, companyId: e.target.value })}
              required
            >
              <option value="">Select client company</option>
              {companies.map((comp) => (
                <option key={comp.id} value={comp.id}>{comp.name}</option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Official Email</label>
            <input
              type="email"
              className="form-input"
              placeholder="client@company.com"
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
              placeholder="e.g. priya_sharma"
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
              <UserPlus size={16} /> Create Client
            </button>
          </div>
        </form>
      </Modal>

      {/* VIEW ASSIGNED AUDITS MODAL */}
      <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title="Client Details & Company Audits">
        {selectedClient && (
          <div>
            <div style={{ borderBottom: '1px solid var(--border-color)', paddingBottom: '16px', marginBottom: '16px' }}>
              <h3 style={{ fontSize: '15px', fontWeight: '700', marginBottom: '12px', color: 'var(--text-primary)' }}>Client Details</h3>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '12px', fontSize: '13px' }}>
                <div>
                  <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Client Name</span>
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedClient.name}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Company Name</span>
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedClient.company}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Official Email</span>
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedClient.email}</span>
                </div>
                <div>
                  <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Username</span>
                  <span style={{ fontWeight: '600', color: 'var(--text-primary)' }}>{selectedClient.username}</span>
                </div>
              </div>
            </div>

            <div>
              <h3 style={{ fontSize: '15px', fontWeight: '700', marginBottom: '12px', color: 'var(--text-primary)' }}>Company Audits</h3>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '16px' }}>
                {getClientAudits(selectedClient).map((audit) => (
                  <div
                    key={audit.id}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '6px',
                      padding: '12px 16px',
                      backgroundColor: 'var(--bg-hover)',
                      borderRadius: 'var(--radius-md)',
                      border: '1px solid var(--border-color)',
                      fontSize: '13.5px',
                    }}
                  >
                    <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <CheckCircle size={16} style={{ color: '#10B981' }} />
                        <span style={{ fontWeight: '700', color: 'var(--text-primary)' }}>
                          {audit.auditName} ({audit.framework})
                        </span>
                      </div>
                      <span className={`badge ${audit.status === 'Completed' ? 'badge-completed' : audit.status === 'Pending' ? 'badge-pending' : 'badge-in_progress'}`}>
                        {audit.status}
                      </span>
                    </div>
                    <div style={{ display: 'flex', gap: '16px', fontSize: '12.5px', color: 'var(--text-secondary)', paddingLeft: '24px' }}>
                      <span>Target FY: <strong>{audit.targetFY}</strong></span>
                      <span>Auditor(s): <strong>{audit.auditors?.length ? audit.auditors.join(', ') : 'Unassigned'}</strong></span>
                    </div>
                  </div>
                ))}
                {getClientAudits(selectedClient).length === 0 && (
                  <span style={{ color: 'var(--text-secondary)', fontSize: '13px', fontStyle: 'italic' }}>
                    No audits currently assigned for this company.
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

      {/* REASSIGN COMPANY MODAL */}
      <Modal isOpen={isReassignCompanyOpen} onClose={() => setIsReassignCompanyOpen(false)} title="Reassign Client Company">
        {selectedClient && (
          <form onSubmit={handleReassignCompanySubmit}>
            <div style={{ marginBottom: '16px', fontSize: '13.5px' }}>
              <span style={{ color: 'var(--text-secondary)' }}>Client: </span>
              <strong>{selectedClient.name}</strong>
            </div>
            <div className="form-group">
              <label className="form-label">Target Company</label>
              <select
                className="form-input"
                value={reassignCompanyId}
                onChange={(e) => setReassignCompanyId(e.target.value)}
                required
              >
                <option value="">Select company</option>
                {companies.map((c) => (
                  <option key={c.id} value={c.id}>{c.name}</option>
                ))}
              </select>
            </div>
            <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsReassignCompanyOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Save Company Assignment
              </button>
            </div>
          </form>
        )}
      </Modal>

      {/* CREATE & ASSIGN NEW AUDIT MODAL */}
      <Modal isOpen={isCreateAssignModalOpen} onClose={() => setIsCreateAssignModalOpen(false)} title="Create & Assign Audit for Company">
        {selectedClient && (
          <form onSubmit={handleCreateAssignSubmit}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Audit Name</label>
                <input
                  type="text"
                  className="form-input"
                  placeholder="e.g. SEBI CSCRF FY 2025-26"
                  value={createAssignForm.auditName}
                  onChange={(e) => setCreateAssignForm({ ...createAssignForm, auditName: e.target.value })}
                  required
                />
              </div>
              <div className="form-group">
                <label className="form-label">Company Name</label>
                <input type="text" className="form-input" value={selectedClient.company} disabled />
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Audit Framework</label>
                <select
                  className="form-input"
                  value={createAssignForm.framework}
                  onChange={(e) => setCreateAssignForm({ ...createAssignForm, framework: e.target.value })}
                  required
                >
                  <option value="">Select Framework</option>
                  {dynamicFrameworks.map((f) => (
                    <option key={f} value={f}>{f}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Target FY</label>
                <select
                  className="form-input"
                  value={createAssignForm.targetFY}
                  onChange={(e) => setCreateAssignForm({ ...createAssignForm, targetFY: e.target.value })}
                  required
                >
                  {TARGET_FYS.map((fy) => (
                    <option key={fy} value={fy}>{fy}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Audit Category</label>
                <select
                  className="form-input"
                  value={createAssignForm.category}
                  onChange={(e) => setCreateAssignForm({ ...createAssignForm, category: e.target.value, subcategory: '' })}
                  required
                >
                  <option value="">Select Category</option>
                  {dynamicCategories.map((cat) => (
                    <option key={cat} value={cat}>{cat}</option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Audit Subcategory</label>
                <select
                  className="form-input"
                  value={createAssignForm.subcategory}
                  onChange={(e) => setCreateAssignForm({ ...createAssignForm, subcategory: e.target.value })}
                  disabled={!createAssignForm.category}
                >
                  <option value="">Select Subcategory</option>
                  {dynamicSubcategories.map((sub) => (
                    <option key={sub} value={sub}>{sub}</option>
                  ))}
                </select>
              </div>
            </div>

            <div className="form-group">
              <label className="form-label">Assign Lead Auditor (Optional)</label>
              <select
                className="form-input"
                value={createAssignForm.auditor}
                onChange={(e) => setCreateAssignForm({ ...createAssignForm, auditor: e.target.value })}
              >
                <option value="">Unassigned</option>
                {auditors.map((aud) => (
                  <option key={aud.id} value={aud.name}>{aud.name}</option>
                ))}
              </select>
            </div>

            <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
              <button type="button" className="btn btn-secondary" onClick={() => setIsCreateAssignModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary">
                Create & Assign Audit
              </button>
            </div>
          </form>
        )}
      </Modal>
    </div>
  );
}
