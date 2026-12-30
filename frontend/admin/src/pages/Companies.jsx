import React, { useState } from 'react';
import { useApp } from '../context/AppContext';
import ExcelTable from '../components/ExcelTable';
import Modal from '../components/Modal';
import { Building2, AlertCircle } from 'lucide-react';

export default function Companies() {
  const { companies, clients, audits, addCompany, updateCompany, deleteCompany } = useApp();
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);
  const [isEditModalOpen, setIsEditModalOpen] = useState(false);
  const [selectedCompany, setSelectedCompany] = useState(null);
  const [errorMsg, setErrorMsg] = useState('');

  const [formData, setFormData] = useState({
    name: '',
    registrationNumber: '',
  });

  const [editFormData, setEditFormData] = useState({
    id: '',
    name: '',
    registrationNumber: '',
  });

  const companiesWithCounts = React.useMemo(() => {
    return companies.map((company) => ({
      ...company,
      auditsCount: audits.filter((a) => a.companyId === company.id || a.company === company.name).length,
      clientsCount: clients.filter((c) => c.company_id === company.id).length,
    }));
  }, [companies, audits, clients]);

  const columns = [
    { header: 'ID', accessor: 'displayId', sortable: true },
    { header: 'Company Name', accessor: 'name', sortable: true },
    { header: 'Registration Number', accessor: 'registrationNumber', sortable: true },
    { header: 'Client Users', accessor: 'clientsCount', sortable: true },
    { header: 'Compliance Audits', accessor: 'auditsCount', sortable: true },
    { header: 'Creation Date', accessor: 'createdDate', sortable: true },
  ];

  const handleDelete = async (row) => {
    if (!window.confirm(`Delete company "${row.name}"?`)) return;
    setErrorMsg('');
    try {
      await deleteCompany(row.id);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to delete company.');
    }
  };

  const tableActions = [
    {
      label: 'View Profile',
      onClick: (row) => {
        setSelectedCompany(row);
        setIsViewModalOpen(true);
      },
    },
    {
      label: 'Edit Company',
      onClick: (row) => {
        setSelectedCompany(row);
        setEditFormData({
          id: row.id,
          name: row.name,
          registrationNumber: row.registrationNumber || '',
        });
        setErrorMsg('');
        setIsEditModalOpen(true);
      },
    },
    {
      label: 'Delete Company',
      onClick: (row) => handleDelete(row),
    },
  ];

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!formData.name || !formData.registrationNumber) return;
    setErrorMsg('');
    try {
      await addCompany(formData);
      setFormData({ name: '', registrationNumber: '' });
      setIsModalOpen(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to create company.');
    }
  };

  const handleEditSubmit = async (e) => {
    e.preventDefault();
    if (!editFormData.name || !editFormData.registrationNumber) return;
    setErrorMsg('');
    try {
      await updateCompany(editFormData);
      setIsEditModalOpen(false);
    } catch (err) {
      setErrorMsg(err.response?.data?.detail || err.message || 'Failed to update company.');
    }
  };

  return (
    <div className="page-container">
      <div className="page-header">
        <div className="page-title-section">
          <h1 className="page-title">Registered Companies</h1>
          <p className="page-subtitle">Manage client organizations and their registration identifiers.</p>
        </div>
        <button
          className="btn btn-primary"
          onClick={() => {
            setErrorMsg('');
            setIsModalOpen(true);
          }}
        >
          + Add Company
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
        data={companiesWithCounts}
        searchPlaceholder="Search by name, registration number, or ID..."
        searchKeys={['name', 'displayId', 'id', 'registrationNumber']}
        actions={tableActions}
        tableName="Companies_Registry"
      />

      {/* CREATE NEW COMPANY */}
      <Modal isOpen={isModalOpen} onClose={() => setIsModalOpen(false)} title="Register New Company">
        <form onSubmit={handleSubmit}>
          <div className="form-group">
            <label className="form-label">Company Name</label>
            <input
              type="text"
              className="form-input"
              placeholder="e.g. Acme Securities Ltd"
              value={formData.name}
              onChange={(e) => setFormData({ ...formData, name: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Registration Number</label>
            <input
              type="text"
              className="form-input"
              placeholder="Enter Company Registration Number"
              value={formData.registrationNumber}
              onChange={(e) => setFormData({ ...formData, registrationNumber: e.target.value })}
              required
            />
          </div>

          <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              <Building2 size={16} /> Register Company
            </button>
          </div>
        </form>
      </Modal>

      {/* VIEW COMPANY MODAL */}
      <Modal isOpen={isViewModalOpen} onClose={() => setIsViewModalOpen(false)} title="Company Profile Details">
        {selectedCompany && (
          <div>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '16px', fontSize: '13.5px', borderBottom: '1px solid var(--border-color)', paddingBottom: '16px', marginBottom: '16px' }}>
              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Company ID</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany.displayId || selectedCompany.id}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Company Name</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany.name}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Registration Number</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany.registrationNumber || 'N/A'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Creation Date</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany.createdDate || '—'}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Client Users</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany.clientsCount}</strong>
              </div>
              <div>
                <span style={{ color: 'var(--text-secondary)', display: 'block' }}>Compliance Audits</span>
                <strong style={{ color: 'var(--text-primary)' }}>{selectedCompany.auditsCount}</strong>
              </div>
            </div>

            <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
              <button className="btn btn-secondary" onClick={() => setIsViewModalOpen(false)}>
                Close Profile
              </button>
            </div>
          </div>
        )}
      </Modal>

      {/* EDIT COMPANY MODAL */}
      <Modal isOpen={isEditModalOpen} onClose={() => setIsEditModalOpen(false)} title="Edit Company Details">
        <form onSubmit={handleEditSubmit}>
          <div className="form-group">
            <label className="form-label">Company Name</label>
            <input
              type="text"
              className="form-input"
              value={editFormData.name}
              onChange={(e) => setEditFormData({ ...editFormData, name: e.target.value })}
              required
            />
          </div>

          <div className="form-group">
            <label className="form-label">Registration Number</label>
            <input
              type="text"
              className="form-input"
              placeholder="Enter Company Registration Number"
              value={editFormData.registrationNumber}
              onChange={(e) => setEditFormData({ ...editFormData, registrationNumber: e.target.value })}
              required
            />
          </div>

          <div className="modal-footer" style={{ margin: '24px -24px -24px -24px' }}>
            <button type="button" className="btn btn-secondary" onClick={() => setIsEditModalOpen(false)}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary">
              Save Changes
            </button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
