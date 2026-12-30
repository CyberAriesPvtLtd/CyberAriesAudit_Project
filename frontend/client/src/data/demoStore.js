// CyberAries Audit — Frontend-Only Demo Store (Client, Auditor & Admin)
// NOTE: This file provides local sample data and frontend-only demonstration
// credentials so the portals run without any backend dependency.
// Demo credentials are NOT production authentication.

const DB_KEY = 'cyberaries_demo_db_v2';

export const DEMO_ACCOUNTS = [
  {
    id: 'USR-CLIENT-01',
    name: 'Priya Nair',
    email: 'client.demo@cyberaries.com',
    username: 'client.demo',
    password: 'ClientDemo@2026',
    role: 'client',
    company_id: 'CMP-DEMO-01',
    designation: 'VP — Information Security',
    phone: '+91 98200 11223',
    portalLabel: 'Client Portal',
    created_at: '2025-11-10T09:30:00.000Z',
  },
  {
    id: 'USR-AUDITOR-01',
    name: 'Vikram Deshmukh',
    email: 'auditor.demo@cyberaries.com',
    username: 'auditor.demo',
    password: 'AuditorDemo@2026',
    role: 'auditor',
    company_id: null,
    designation: 'Lead Cybersecurity Auditor (CISA, ISO 27001 LA)',
    phone: '+91 98201 44556',
    portalLabel: 'Auditor Portal',
    created_at: '2025-10-04T08:15:00.000Z',
  },
  {
    id: 'USR-ADMIN-01',
    name: 'Arjun Sharma',
    email: 'admin.demo@cyberaries.com',
    username: 'admin.demo',
    password: 'AdminDemo@2026',
    role: 'admin',
    company_id: null,
    designation: 'Compliance Operations Director',
    phone: '+91 98202 77889',
    portalLabel: 'Admin Console',
    created_at: '2025-09-01T07:00:00.000Z',
  },
];

function createSeedDatabase() {
  return {
    version: 1,
    companies: [
      {
        id: 'CMP-DEMO-01',
        company_name: 'Apex FinTech Solutions',
        registration_no: 'U65999MH2024PTC001',
        industry: 'Financial Services & Broking',
        created_at: '2025-11-05T10:00:00.000Z',
      },
      {
        id: 'CMP-DEMO-02',
        company_name: 'Meridian Cloud Systems',
        registration_no: 'U72900KA2023PTC002',
        industry: 'Enterprise Cloud Infrastructure',
        created_at: '2025-11-18T11:30:00.000Z',
      },
    ],
    users: [
      ...DEMO_ACCOUNTS.map(({ portalLabel, ...u }) => ({ ...u })),
      {
        id: 'USR-CLIENT-02',
        name: 'Rohan Mehta',
        email: 'rohan.mehta@meridian-demo.example',
        username: 'rohan.demo',
        password: 'SampleUser@2026',
        role: 'client',
        company_id: 'CMP-DEMO-02',
        designation: 'Head of Platform Security',
        phone: '+91 98203 33445',
        created_at: '2025-11-20T09:00:00.000Z',
      },
      {
        id: 'USR-AUDITOR-02',
        name: 'Ananya Kulkarni',
        email: 'ananya.kulkarni@cyberaries-demo.example',
        username: 'ananya.auditor',
        password: 'SampleUser@2026',
        role: 'auditor',
        company_id: null,
        designation: 'Senior GRC Auditor',
        phone: '+91 98204 55667',
        created_at: '2025-10-15T10:45:00.000Z',
      },
    ],
    controls: [
      {
        id: 'CTRL-01',
        control_id: 'CA-GV-01',
        framework_rules: ['GV.PR.S1', 'SEBI-CSCRF 4.1'],
        control_domain: 'Governance',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Board-approved cybersecurity and cyber resilience policy reviewed at least annually with formally assigned CISO accountability.',
        report_desc: 'Cybersecurity Policy & Governance Charter',
        cia_classification: 'Confidentiality, Integrity, Availability',
        primary_evidence: ['Board-approved Information Security Policy (PDF)', 'CISO Appointment Letter / Mandate'],
        secondary_evidence: ['Annual Policy Review Meeting Minutes'],
        created_at: '2025-12-01T08:00:00.000Z',
      },
      {
        id: 'CTRL-02',
        control_id: 'CA-ID-01',
        framework_rules: ['ID.AM.S1', 'SEBI-CSCRF 4.2'],
        control_domain: 'Asset Management',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Maintain an accurate, up-to-date inventory of critical IT assets, cloud workloads, APIs, and data classification owners.',
        report_desc: 'Critical Asset Inventory & Classification Register',
        cia_classification: 'Confidentiality, Integrity',
        primary_evidence: ['Master IT & Cloud Asset Inventory (XLSX)', 'Data Classification Register'],
        secondary_evidence: ['CMDB Reconciliation Report'],
        created_at: '2025-12-01T08:05:00.000Z',
      },
      {
        id: 'CTRL-03',
        control_id: 'CA-PR-01',
        framework_rules: ['PR.AA.S1', 'SEBI-CSCRF 5.1'],
        control_domain: 'Access Control',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Enforce phishing-resistant multi-factor authentication (MFA) for all privileged accounts, VPN access, and production cloud consoles.',
        report_desc: 'MFA & Privileged Access Enforcement',
        cia_classification: 'Confidentiality, Integrity',
        primary_evidence: ['IAM MFA Enforcement Policy Screenshot', 'Privileged Access Review Log'],
        secondary_evidence: ['Quarterly User Access Recertification Sign-off'],
        created_at: '2025-12-01T08:10:00.000Z',
      },
      {
        id: 'CTRL-04',
        control_id: 'CA-PR-02',
        framework_rules: ['PR.DS.S1', 'SEBI-CSCRF 5.3'],
        control_domain: 'Data Protection',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Sensitive customer and trading records must be encrypted at rest (AES-256) and in transit (TLS 1.2+) with managed key rotation.',
        report_desc: 'Encryption Standards & Key Management',
        cia_classification: 'Confidentiality, Integrity',
        primary_evidence: ['KMS Key Rotation Configuration Export', 'TLS Cipher Audit Report'],
        secondary_evidence: ['Database Encryption Compliance Attestation'],
        created_at: '2025-12-01T08:15:00.000Z',
      },
      {
        id: 'CTRL-05',
        control_id: 'CA-DE-01',
        framework_rules: ['DE.CM.S1', 'SEBI-CSCRF 6.1'],
        control_domain: 'Logging & Monitoring',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Centralized SIEM ingestion covering authentication events, firewall changes, EDR alerts, and immutable 180-day log retention.',
        report_desc: 'SIEM Integration & Log Retention',
        cia_classification: 'Integrity, Availability',
        primary_evidence: ['SIEM Data Source Coverage Matrix', 'Log Retention Policy Export'],
        secondary_evidence: ['SOC Alert Escalation Runbook'],
        created_at: '2025-12-01T08:20:00.000Z',
      },
      {
        id: 'CTRL-06',
        control_id: 'CA-PR-03',
        framework_rules: ['PR.PS.S2', 'SEBI-CSCRF 5.5'],
        control_domain: 'Vulnerability Management',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Conduct authenticated vulnerability assessments quarterly and external penetration testing annually with SLA-tracked remediation.',
        report_desc: 'VAPT Cadence & Patch Remediation SLA',
        cia_classification: 'Confidentiality, Integrity, Availability',
        primary_evidence: ['Latest Quarterly VA Scan Summary', 'Remediation Tracker with Ticket IDs'],
        secondary_evidence: ['CERT-In Empanelled PT Engagement Letter'],
        created_at: '2025-12-01T08:25:00.000Z',
      },
      {
        id: 'CTRL-07',
        control_id: 'CA-RS-01',
        framework_rules: ['RS.RP.S1', 'SEBI-CSCRF 7.1'],
        control_domain: 'Incident Response',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Documented incident response plan including 6-hour CERT-In reporting workflow and biannual tabletop simulation exercises.',
        report_desc: 'Incident Response & Regulatory Reporting',
        cia_classification: 'Availability, Integrity',
        primary_evidence: ['Incident Response Plan (v2.x)', 'Tabletop Exercise After-Action Report'],
        secondary_evidence: ['On-call Escalation Contact Directory'],
        created_at: '2025-12-01T08:30:00.000Z',
      },
      {
        id: 'CTRL-08',
        control_id: 'CA-RC-01',
        framework_rules: ['RC.RP.S1', 'SEBI-CSCRF 8.1'],
        control_domain: 'Backup & Recovery',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        control_desc: 'Maintain immutable offline backups with tested RTO/RPO objectives and documented half-yearly disaster recovery drills.',
        report_desc: 'Immutable Backups & DR Drill Verification',
        cia_classification: 'Availability',
        primary_evidence: ['DR Drill Execution Report', 'Backup Immutability Policy Config'],
        secondary_evidence: ['RTO/RPO Achievement Sign-off'],
        created_at: '2025-12-01T08:35:00.000Z',
      },
      {
        id: 'CTRL-09',
        control_id: 'CA-ISO-A51',
        framework_rules: ['A.5.1', 'ISO-27001'],
        control_domain: 'Governance',
        audit_type: 'ISO 27001',
        audit_category: 'ISMS',
        audit_subcategory: 'Annex A Controls',
        control_desc: 'Information security policies and topic-specific policies are defined, approved by management, published, and acknowledged by personnel.',
        report_desc: 'Policies for Information Security',
        cia_classification: 'Confidentiality, Integrity, Availability',
        primary_evidence: ['ISMS Manual & Policy Register', 'Employee Acknowledgement Log'],
        secondary_evidence: ['Internal Audit Review Summary'],
        created_at: '2025-12-02T09:00:00.000Z',
      },
      {
        id: 'CTRL-10',
        control_id: 'CA-ISO-A519',
        framework_rules: ['A.5.19', 'ISO-27001'],
        control_domain: 'Vendor Risk',
        audit_type: 'ISO 27001',
        audit_category: 'ISMS',
        audit_subcategory: 'Annex A Controls',
        control_desc: 'Third-party vendor risk assessments and security SLAs are documented prior to onboarding and reviewed annually for critical suppliers.',
        report_desc: 'Supplier Relationships Security',
        cia_classification: 'Confidentiality, Integrity',
        primary_evidence: ['Third-Party Vendor Risk Register', 'Sample Security Addendum / DPA'],
        secondary_evidence: ['Annual SOC 2 Review Notes for Critical Vendors'],
        created_at: '2025-12-02T09:10:00.000Z',
      },
      {
        id: 'CTRL-11',
        control_id: 'CA-ISO-A816',
        framework_rules: ['A.8.16', 'ISO-27001'],
        control_domain: 'Logging & Monitoring',
        audit_type: 'ISO 27001',
        audit_category: 'ISMS',
        audit_subcategory: 'Annex A Controls',
        control_desc: 'Networks, systems, and applications are monitored for anomalous behavior and appropriate actions are taken to evaluate potential incidents.',
        report_desc: 'Monitoring Activities',
        cia_classification: 'Integrity, Availability',
        primary_evidence: ['Monitoring Coverage Architecture Diagram', 'Weekly Alert Triage Summary'],
        secondary_evidence: ['Correlation Rule Inventory'],
        created_at: '2025-12-02T09:20:00.000Z',
      },
      {
        id: 'CTRL-12',
        control_id: 'CA-SOC-CC61',
        framework_rules: ['CC6.1', 'SOC 2'],
        control_domain: 'Access Control',
        audit_type: 'SOC 2',
        audit_category: 'Trust Services Criteria',
        audit_subcategory: 'Security & Availability',
        control_desc: 'Logical access security software, infrastructure, and architectures protect information assets from unauthorized internal and external access.',
        report_desc: 'Logical Access Controls (CC6.1)',
        cia_classification: 'Confidentiality, Integrity',
        primary_evidence: ['RBAC Role Matrix', 'Production Access Provisioning Tickets'],
        secondary_evidence: ['Deprovisioning Audit Extract'],
        created_at: '2025-12-03T10:00:00.000Z',
      },
    ],
    frameworks: [
      {
        id: 'FW-DEMO-01',
        companyID: 'CMP-DEMO-01',
        company_id: 'CMP-DEMO-01',
        audit_type: 'SEBI CSCRF',
        audit_category: 'RE - Stock Broker',
        audit_subcategory: 'Qualified RE',
        audit_name: 'SEBI CSCRF FY 2025-26 Assessment',
        target_fy: 'FY 2025-26',
        status: 'In Progress',
        assigned_auditors: ['USR-AUDITOR-01'],
        created_at: '2026-01-12T09:00:00.000Z',
      },
      {
        id: 'FW-DEMO-02',
        companyID: 'CMP-DEMO-01',
        company_id: 'CMP-DEMO-01',
        audit_type: 'ISO 27001',
        audit_category: 'ISMS',
        audit_subcategory: 'Annex A Controls',
        audit_name: 'ISO 27001:2022 Readiness Review',
        target_fy: 'FY 2025-26',
        status: 'Pending',
        assigned_auditors: ['USR-AUDITOR-01', 'USR-AUDITOR-02'],
        created_at: '2026-02-02T10:30:00.000Z',
      },
      {
        id: 'FW-DEMO-03',
        companyID: 'CMP-DEMO-02',
        company_id: 'CMP-DEMO-02',
        audit_type: 'SOC 2',
        audit_category: 'Trust Services Criteria',
        audit_subcategory: 'Security & Availability',
        audit_name: 'SOC 2 Type II Security Review',
        target_fy: 'FY 2025-26',
        status: 'In Progress',
        assigned_auditors: ['USR-AUDITOR-01'],
        created_at: '2026-01-25T11:00:00.000Z',
      },
    ],
    auditControls: [
      {
        id: 'AC-DEMO-01',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-01',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Completed',
        compliance_status: 'Compliant',
        risk_rating: 'Low',
        similar_issue: false,
        root_cause_analysis: 'Cybersecurity charter formally approved by the Board and CISO mandate is active.',
        impact_analysis: 'No material governance impact observed.',
        recommendation: 'Continue scheduled annual board review cycle.',
        remediation_days: 30,
        management_response: 'Management acknowledges and maintains annual review calendar.',
        auditor_notes: 'Reviewed signed Board Resolution dated Jan 2026. Policy aligns with SEBI CSCRF governance mandate.',
        evaluated_at: '2026-02-14T14:20:00.000Z',
        created_at: '2026-01-12T09:05:00.000Z',
      },
      {
        id: 'AC-DEMO-02',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-02',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Completed',
        compliance_status: 'Partially Compliant',
        risk_rating: 'Medium',
        similar_issue: false,
        root_cause_analysis: 'Ephemeral staging APIs deployed in Q4 were not yet tagged with data classification owners in the master inventory.',
        impact_analysis: 'Incomplete visibility across non-production interfaces may delay incident triage or patch prioritization.',
        recommendation: 'Automate API discovery sync with the CMDB and assign owners to all 14 uncategorized staging endpoints.',
        remediation_days: 30,
        management_response: 'Platform team will enforce mandatory tagging via Terraform policy by next sprint.',
        auditor_notes: 'Production asset sheet is thorough; staging API inventory reconciliation requires update.',
        evaluated_at: '2026-02-16T11:45:00.000Z',
        created_at: '2026-01-12T09:10:00.000Z',
      },
      {
        id: 'AC-DEMO-03',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-03',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Completed',
        compliance_status: 'Compliant',
        risk_rating: 'Low',
        similar_issue: false,
        root_cause_analysis: 'Hardware security keys and SSO MFA are enforced across all privileged admin roles.',
        impact_analysis: 'Residual credential-stuffing risk is well controlled.',
        recommendation: 'Maintain quarterly dormant account audits.',
        remediation_days: 15,
        management_response: 'Noted; quarterly access reviews remain scheduled.',
        auditor_notes: 'Verified conditional access policy export covering 100% of privileged identities.',
        evaluated_at: '2026-02-17T16:10:00.000Z',
        created_at: '2026-01-12T09:15:00.000Z',
      },
      {
        id: 'AC-DEMO-04',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-04',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Completed',
        compliance_status: 'Compliant',
        risk_rating: 'Low',
        similar_issue: false,
        root_cause_analysis: 'AES-256 encryption at rest and TLS 1.3 enforced on public gateways with automated 90-day KMS rotation.',
        impact_analysis: 'No exposure observed.',
        recommendation: 'Retire legacy TLS 1.2 fallback ciphers on internal gateway during Q2 maintenance.',
        remediation_days: 60,
        management_response: 'Scheduled in Q2 network hardening window.',
        auditor_notes: 'KMS rotation settings and external SSL Labs check verified satisfactorily.',
        evaluated_at: '2026-02-19T10:30:00.000Z',
        created_at: '2026-01-12T09:20:00.000Z',
      },
      {
        id: 'AC-DEMO-05',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-05',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Completed',
        compliance_status: 'Non-Compliant',
        risk_rating: 'High',
        similar_issue: true,
        root_cause_analysis: 'Current hot/warm SIEM retention covers 90 days instead of the mandatory 180-day immutable archive window.',
        impact_analysis: 'Insufficient log retention impairs forensic investigations and violates CSCRF evidentiary timelines.',
        recommendation: 'Configure S3 Object Lock cold archive tier to retain security logs immutably for a minimum of 180 days.',
        remediation_days: 45,
        management_response: 'Security engineering has provisioned archival bucket; policy cutover targeted within 30 days.',
        auditor_notes: 'Uploaded retention policy screenshot shows 90-day expiry. Revised policy and storage lock evidence required.',
        evaluated_at: '2026-02-20T15:00:00.000Z',
        created_at: '2026-01-12T09:25:00.000Z',
      },
      {
        id: 'AC-DEMO-06',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-06',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Pending Review',
        compliance_status: null,
        risk_rating: null,
        similar_issue: null,
        root_cause_analysis: '',
        impact_analysis: '',
        recommendation: '',
        remediation_days: null,
        management_response: '',
        auditor_notes: '',
        evaluated_at: null,
        created_at: '2026-01-12T09:30:00.000Z',
      },
      {
        id: 'AC-DEMO-07',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-07',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Pending',
        compliance_status: null,
        risk_rating: null,
        similar_issue: null,
        root_cause_analysis: '',
        impact_analysis: '',
        recommendation: '',
        remediation_days: null,
        management_response: '',
        auditor_notes: '',
        evaluated_at: null,
        created_at: '2026-01-12T09:35:00.000Z',
      },
      {
        id: 'AC-DEMO-08',
        framework_id: 'FW-DEMO-01',
        control_id: 'CTRL-08',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Pending Review',
        compliance_status: null,
        risk_rating: null,
        similar_issue: null,
        root_cause_analysis: '',
        impact_analysis: '',
        recommendation: '',
        remediation_days: null,
        management_response: '',
        auditor_notes: '',
        evaluated_at: null,
        created_at: '2026-01-12T09:40:00.000Z',
      },
      // ISO 27001 Readiness Review controls
      {
        id: 'AC-DEMO-09',
        framework_id: 'FW-DEMO-02',
        control_id: 'CTRL-09',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Completed',
        compliance_status: 'Compliant',
        risk_rating: 'Low',
        similar_issue: false,
        root_cause_analysis: 'ISMS policy library published on internal intranet with 98% employee sign-off.',
        impact_analysis: 'Minimal residual risk.',
        recommendation: 'Follow up on remaining 2% onboarding acknowledgements.',
        remediation_days: 15,
        management_response: 'HR will close pending onboarding sign-offs this month.',
        auditor_notes: 'Reviewed ISMS manual v3.1 and automated LMS acknowledgement tracking.',
        evaluated_at: '2026-02-18T09:15:00.000Z',
        created_at: '2026-02-02T10:35:00.000Z',
      },
      {
        id: 'AC-DEMO-10',
        framework_id: 'FW-DEMO-02',
        control_id: 'CTRL-10',
        assigned_to: 'USR-AUDITOR-02',
        status: 'Pending',
        compliance_status: null,
        risk_rating: null,
        similar_issue: null,
        root_cause_analysis: '',
        impact_analysis: '',
        recommendation: '',
        remediation_days: null,
        management_response: '',
        auditor_notes: '',
        evaluated_at: null,
        created_at: '2026-02-02T10:40:00.000Z',
      },
      {
        id: 'AC-DEMO-11',
        framework_id: 'FW-DEMO-02',
        control_id: 'CTRL-11',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Pending Review',
        compliance_status: null,
        risk_rating: null,
        similar_issue: null,
        root_cause_analysis: '',
        impact_analysis: '',
        recommendation: '',
        remediation_days: null,
        management_response: '',
        auditor_notes: '',
        evaluated_at: null,
        created_at: '2026-02-02T10:45:00.000Z',
      },
      // SOC 2 Type II Security Review controls (Meridian Cloud Systems)
      {
        id: 'AC-DEMO-12',
        framework_id: 'FW-DEMO-03',
        control_id: 'CTRL-12',
        assigned_to: 'USR-AUDITOR-01',
        status: 'Completed',
        compliance_status: 'Compliant',
        risk_rating: 'Low',
        similar_issue: false,
        root_cause_analysis: 'Role-based provisioning integrates with HR ticketing and enforces least privilege.',
        impact_analysis: 'No control deficiency identified.',
        recommendation: 'Continue sampling terminated user revocation timestamps monthly.',
        remediation_days: 30,
        management_response: 'Confirmed by IT operations team.',
        auditor_notes: 'Sampled 10 onboarding and 5 offboarding tickets; SLAs met within 4 hours.',
        evaluated_at: '2026-02-19T13:00:00.000Z',
        created_at: '2026-01-25T11:05:00.000Z',
      },
    ],
    evidence: [
      {
        id: 'EV-DEMO-01',
        company_id: 'CMP-DEMO-01',
        file_name: 'Apex_Board_Cybersecurity_Policy_2026.pdf',
        file_size: 1482040,
        mime_type: 'application/pdf',
        uploaded_by: 'USR-CLIENT-01',
        status: 'Approved',
        auditor_notes: 'Signed resolution and revision history verified.',
        client_feedback: '',
        reviewed_by: 'USR-AUDITOR-01',
        reviewed_at: '2026-02-14T14:00:00.000Z',
        created_at: '2026-02-10T10:15:00.000Z',
      },
      {
        id: 'EV-DEMO-02',
        company_id: 'CMP-DEMO-01',
        file_name: 'Apex_Asset_Inventory_Q1_2026.xlsx',
        file_size: 542100,
        mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        uploaded_by: 'USR-CLIENT-01',
        status: 'Approved',
        auditor_notes: 'Production assets verified; staging APIs pending tagging.',
        client_feedback: '',
        reviewed_by: 'USR-AUDITOR-01',
        reviewed_at: '2026-02-16T11:30:00.000Z',
        created_at: '2026-02-11T09:40:00.000Z',
      },
      {
        id: 'EV-DEMO-03',
        company_id: 'CMP-DEMO-01',
        file_name: 'IAM_MFA_Conditional_Access_Export.pdf',
        file_size: 892340,
        mime_type: 'application/pdf',
        uploaded_by: 'USR-CLIENT-01',
        status: 'Approved',
        auditor_notes: 'All privileged roles covered under FIDO2/MFA policy.',
        client_feedback: '',
        reviewed_by: 'USR-AUDITOR-01',
        reviewed_at: '2026-02-17T16:00:00.000Z',
        created_at: '2026-02-12T12:20:00.000Z',
      },
      {
        id: 'EV-DEMO-04',
        company_id: 'CMP-DEMO-01',
        file_name: 'SIEM_Retention_Configuration.png',
        file_size: 318450,
        mime_type: 'image/png',
        uploaded_by: 'USR-CLIENT-01',
        status: 'Rejected',
        auditor_notes: 'Retention window is configured to 90 days. CSCRF requires minimum 180 days immutable retention.',
        client_feedback: 'Please upload updated SIEM archive screenshot showing 180-day Object Lock retention policy enabled.',
        reviewed_by: 'USR-AUDITOR-01',
        reviewed_at: '2026-02-20T14:55:00.000Z',
        created_at: '2026-02-15T08:50:00.000Z',
      },
      {
        id: 'EV-DEMO-05',
        company_id: 'CMP-DEMO-01',
        file_name: 'Q1_Internal_VA_Scan_Summary.pdf',
        file_size: 2145600,
        mime_type: 'application/pdf',
        uploaded_by: 'USR-CLIENT-01',
        status: 'Pending Review',
        auditor_notes: '',
        client_feedback: '',
        reviewed_by: null,
        reviewed_at: null,
        created_at: '2026-02-22T11:10:00.000Z',
      },
      {
        id: 'EV-DEMO-06',
        company_id: 'CMP-DEMO-01',
        file_name: 'DR_Drill_Execution_Report_H2.pdf',
        file_size: 1120980,
        mime_type: 'application/pdf',
        uploaded_by: 'USR-CLIENT-01',
        status: 'Pending Review',
        auditor_notes: '',
        client_feedback: '',
        reviewed_by: null,
        reviewed_at: null,
        created_at: '2026-02-23T15:30:00.000Z',
      },
      {
        id: 'EV-DEMO-07',
        company_id: 'CMP-DEMO-01',
        file_name: 'ISMS_Manual_v3.1_Signed.pdf',
        file_size: 1756000,
        mime_type: 'application/pdf',
        uploaded_by: 'USR-CLIENT-01',
        status: 'Approved',
        auditor_notes: 'Complete ISMS scope and policy hierarchy documented.',
        client_feedback: '',
        reviewed_by: 'USR-AUDITOR-01',
        reviewed_at: '2026-02-18T09:10:00.000Z',
        created_at: '2026-02-14T16:40:00.000Z',
      },
      {
        id: 'EV-DEMO-08',
        company_id: 'CMP-DEMO-02',
        file_name: 'Meridian_RBAC_Role_Matrix_2026.xlsx',
        file_size: 428900,
        mime_type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet',
        uploaded_by: 'USR-CLIENT-02',
        status: 'Approved',
        auditor_notes: 'Role separation aligns with least privilege criteria.',
        client_feedback: '',
        reviewed_by: 'USR-AUDITOR-01',
        reviewed_at: '2026-02-19T12:45:00.000Z',
        created_at: '2026-02-15T14:20:00.000Z',
      },
    ],
    evidenceLinks: [
      { id: 'LNK-01', audit_control_id: 'AC-DEMO-01', evidence_item_id: 'EV-DEMO-01' },
      { id: 'LNK-02', audit_control_id: 'AC-DEMO-02', evidence_item_id: 'EV-DEMO-02' },
      { id: 'LNK-03', audit_control_id: 'AC-DEMO-03', evidence_item_id: 'EV-DEMO-03' },
      { id: 'LNK-04', audit_control_id: 'AC-DEMO-05', evidence_item_id: 'EV-DEMO-04' },
      { id: 'LNK-05', audit_control_id: 'AC-DEMO-06', evidence_item_id: 'EV-DEMO-05' },
      { id: 'LNK-06', audit_control_id: 'AC-DEMO-08', evidence_item_id: 'EV-DEMO-06' },
      { id: 'LNK-07', audit_control_id: 'AC-DEMO-09', evidence_item_id: 'EV-DEMO-07' },
      { id: 'LNK-08', audit_control_id: 'AC-DEMO-12', evidence_item_id: 'EV-DEMO-08' },
    ],
    reports: [
      {
        id: 'REP-DEMO-01',
        framework_id: 'FW-DEMO-01',
        name: 'SEBI_CSCRF_FY2025-26_Draft_Report_v1.docx',
        file_name: 'SEBI_CSCRF_FY2025-26_Draft_Report_v1.docx',
        period: 'FY 2025-26',
        status: 'Draft',
        date: '2026-02-21',
        created_at: '2026-02-21T16:00:00.000Z',
        generated_by_name: 'Vikram Deshmukh',
        approved_by_name: null,
        approved_at: null,
      },
      {
        id: 'REP-DEMO-02',
        framework_id: 'FW-DEMO-03',
        name: 'SOC2_TypeII_Security_Review_Report.docx',
        file_name: 'SOC2_TypeII_Security_Review_Report.docx',
        period: 'FY 2025-26',
        status: 'Approved',
        date: '2026-02-20',
        created_at: '2026-02-20T17:15:00.000Z',
        generated_by_name: 'Vikram Deshmukh',
        approved_by_name: 'Arjun Sharma',
        approved_at: '2026-02-21T09:30:00.000Z',
      },
    ],
  };
}

export function loadDemoDb() {
  try {
    const raw = localStorage.getItem(DB_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (parsed && parsed.version === 1 && Array.isArray(parsed.companies)) {
        return parsed;
      }
    }
  } catch {
    // ignore corrupt localStorage
  }
  const seed = createSeedDatabase();
  saveDemoDb(seed);
  return seed;
}

export function saveDemoDb(db) {
  try {
    localStorage.setItem(DB_KEY, JSON.stringify(db));
  } catch {
    // ignore quota errors
  }
}

export function resetDemoDb() {
  const seed = createSeedDatabase();
  saveDemoDb(seed);
  return seed;
}

const makeError = (message, status = 400) => {
  const err = new Error(message);
  err.response = { status, data: { detail: message } };
  return err;
};

const delay = (ms = 120) => new Promise((resolve) => setTimeout(resolve, ms));

const enrichAuditControl = (db, ac) => {
  const control = db.controls.find((c) => c.id === ac.control_id) || null;
  const framework = db.frameworks.find((f) => f.id === ac.framework_id) || null;
  return {
    ...ac,
    control: control ? { ...control } : null,
    framework_rules: control?.framework_rules || [],
    cia_classification: control?.cia_classification || '',
    framework_name: framework?.audit_name || '',
  };
};

const enrichEvidenceLink = (db, link) => {
  const ev = db.evidence.find((e) => e.id === link.evidence_item_id);
  if (!ev) return null;
  const uploader = db.users.find((u) => u.id === ev.uploaded_by);
  return {
    ...link,
    evidence_item: {
      ...ev,
      user: uploader ? { id: uploader.id, name: uploader.name, email: uploader.email } : null,
    },
  };
};

const createDemoToken = (role, userId) => {
  const payload = btoa(JSON.stringify({ sub: userId, role, demo: true, iat: Date.now() }));
  return `demo.${payload}.local`;
};

const triggerTextDownload = (fileName, content, mime = 'text/plain;charset=utf-8') => {
  const blob = new Blob([content], { type: mime });
  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', fileName);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  window.URL.revokeObjectURL(url);
};

// ─── Demo Auth ─────────────────────────────────────────────────

export const demoLogin = async (identifier, password, expectedRole = null) => {
  await delay(180);
  const db = loadDemoDb();
  const cleanId = String(identifier || '').trim().toLowerCase();
  const cleanPwd = String(password || '');

  if (!cleanId || !cleanPwd) {
    throw makeError('Please enter both your email/username and password.', 400);
  }

  const matchedUser = db.users.find(
    (u) =>
      String(u.email || '').toLowerCase() === cleanId ||
      String(u.username || '').toLowerCase() === cleanId
  );

  if (!matchedUser || matchedUser.password !== cleanPwd) {
    throw makeError('Invalid email or password. Please verify your demo credentials and try again.', 401);
  }

  const userRole = String(matchedUser.role || '').toLowerCase();
  if (expectedRole && userRole !== expectedRole.toLowerCase()) {
    const portalMap = {
      client: 'Client Portal',
      auditor: 'Auditor Portal',
      admin: 'Admin Console',
    };
    const actualPortal = portalMap[userRole] || userRole;
    const targetPortal = portalMap[expectedRole.toLowerCase()] || expectedRole;
    const article = ['a', 'e', 'i', 'o', 'u'].includes(expectedRole[0].toLowerCase()) ? 'an' : 'a';
    throw makeError(
      `Access denied. This account belongs to the ${actualPortal}. Please sign in with ${article} ${expectedRole.toUpperCase()} account for the ${targetPortal}.`,
      403
    );
  }

  const { password: _omitted, ...safeUser } = matchedUser;
  return {
    access_token: createDemoToken(userRole, safeUser.id),
    token_type: 'demo-bearer',
    must_change_password: false,
    user: safeUser,
  };
};

export const demoChangePassword = async (userId, currentPassword, newPassword) => {
  await delay(150);
  const db = loadDemoDb();
  const user = db.users.find((u) => u.id === userId);
  if (!user) throw makeError('User account not found.', 404);
  if (user.password !== currentPassword) {
    throw makeError('Current password is incorrect.', 400);
  }
  if (!newPassword || newPassword.length < 8) {
    throw makeError('New password must be at least 8 characters long.', 400);
  }
  user.password = newPassword;
  saveDemoDb(db);
  return { message: 'Demo account password updated locally.' };
};

// ─── Demo Companies ────────────────────────────────────────────

export const demoGetCompanies = async () => {
  await delay(80);
  return [...loadDemoDb().companies];
};

export const demoGetCompanyById = async (companyId) => {
  await delay(60);
  const comp = loadDemoDb().companies.find((c) => c.id === companyId);
  if (!comp) throw makeError('Company not found.', 404);
  return { ...comp };
};

export const demoCreateCompany = async ({ company_name, registration_no }) => {
  await delay(120);
  const db = loadDemoDb();
  const created = {
    id: `CMP-DEMO-${String(db.companies.length + 1).padStart(2, '0')}-${Date.now().toString().slice(-3)}`,
    company_name,
    registration_no,
    created_at: new Date().toISOString(),
  };
  db.companies.push(created);
  saveDemoDb(db);
  return created;
};

export const demoUpdateCompany = async (id, { company_name, registration_no }) => {
  await delay(120);
  const db = loadDemoDb();
  const target = db.companies.find((c) => c.id === id);
  if (!target) throw makeError('Company not found.', 404);
  target.company_name = company_name ?? target.company_name;
  target.registration_no = registration_no ?? target.registration_no;
  saveDemoDb(db);
  return { ...target };
};

export const demoDeleteCompany = async (id) => {
  await delay(120);
  const db = loadDemoDb();
  db.companies = db.companies.filter((c) => c.id !== id);
  saveDemoDb(db);
  return { deleted: true, id };
};

// ─── Demo Users ────────────────────────────────────────────────

export const demoGetUsers = async () => {
  await delay(80);
  return loadDemoDb().users.map(({ password, ...safe }) => safe);
};

export const demoGetUserById = async (id) => {
  await delay(60);
  const user = loadDemoDb().users.find((u) => u.id === id);
  if (!user) throw makeError('User not found.', 404);
  const { password, ...safe } = user;
  return safe;
};

export const demoCreateUser = async ({ name, email, username, password, role, company_id }) => {
  await delay(140);
  const db = loadDemoDb();
  const exists = db.users.some(
    (u) =>
      String(u.email || '').toLowerCase() === String(email || '').toLowerCase() ||
      String(u.username || '').toLowerCase() === String(username || '').toLowerCase()
  );
  if (exists) throw makeError('A user with this email or username already exists in the demo directory.', 409);
  const created = {
    id: `USR-${role.toUpperCase()}-${Date.now().toString().slice(-4)}`,
    name,
    email,
    username,
    password: password || 'DemoUser@2026',
    role: String(role).toLowerCase(),
    company_id: company_id || null,
    created_at: new Date().toISOString(),
  };
  db.users.push(created);
  saveDemoDb(db);
  const { password: _p, ...safe } = created;
  return safe;
};

export const demoUpdateUser = async (id, updates) => {
  await delay(120);
  const db = loadDemoDb();
  const user = db.users.find((u) => u.id === id);
  if (!user) throw makeError('User not found.', 404);
  Object.assign(user, updates);
  saveDemoDb(db);
  const { password, ...safe } = user;
  return safe;
};

export const demoReassignUserCompany = async (userId, companyId) => {
  return demoUpdateUser(userId, { company_id: companyId || null });
};

export const demoDeleteUser = async (id) => {
  await delay(120);
  const db = loadDemoDb();
  if (DEMO_ACCOUNTS.some((d) => d.id === id)) {
    throw makeError('Core demo login accounts cannot be deleted in demo mode.', 400);
  }
  db.users = db.users.filter((u) => u.id !== id);
  saveDemoDb(db);
  return { deleted: true, id };
};

// ─── Demo Master Controls ──────────────────────────────────────

export const demoGetControls = async () => {
  await delay(80);
  return [...loadDemoDb().controls];
};

export const demoCreateControl = async (controlData) => {
  await delay(120);
  const db = loadDemoDb();
  const created = {
    id: `CTRL-${Date.now().toString().slice(-4)}`,
    created_at: new Date().toISOString(),
    ...controlData,
  };
  db.controls.push(created);
  saveDemoDb(db);
  return created;
};

export const demoUploadControlsExcel = async (file) => {
  await delay(250);
  return {
    inserted: 0,
    updated: 0,
    skipped: 0,
    filename: file?.name || 'framework.xlsx',
    message: 'Excel import validated locally.',
  };
};

// ─── Demo Frameworks / Audits ──────────────────────────────────

export const demoGetAuditFrameworks = async () => {
  await delay(80);
  return [...loadDemoDb().frameworks];
};

export const demoGetCompanyAuditFrameworks = async (companyId) => {
  await delay(80);
  return loadDemoDb().frameworks.filter((f) => f.companyID === companyId || f.company_id === companyId);
};

export const demoGetAuditFrameworkById = async (id) => {
  await delay(60);
  const fw = loadDemoDb().frameworks.find((f) => f.id === id);
  if (!fw) throw makeError('Audit framework not found.', 404);
  return { ...fw };
};

export const demoCreateAuditFramework = async (frameworkData) => {
  await delay(140);
  const db = loadDemoDb();
  const fwId = `FW-DEMO-${Date.now().toString().slice(-4)}`;
  const created = {
    id: fwId,
    companyID: frameworkData.companyID || frameworkData.company_id,
    company_id: frameworkData.companyID || frameworkData.company_id,
    audit_type: frameworkData.audit_type,
    audit_category: frameworkData.audit_category || '',
    audit_subcategory: frameworkData.audit_subcategory || '',
    audit_name: frameworkData.audit_name || `${frameworkData.audit_type} Assessment`,
    target_fy: frameworkData.target_fy || 'FY 2025-26',
    status: frameworkData.status || 'Pending',
    assigned_auditors: frameworkData.assigned_auditors || [],
    created_at: new Date().toISOString(),
  };
  db.frameworks.push(created);

  // Seed matching controls for the newly created demo framework
  const matching = db.controls.filter((c) => c.audit_type === created.audit_type);
  const toAttach = matching.length > 0 ? matching : db.controls.slice(0, 3);
  toAttach.forEach((ctrl, idx) => {
    db.auditControls.push({
      id: `AC-${fwId}-${idx + 1}`,
      framework_id: fwId,
      control_id: ctrl.id,
      assigned_to: created.assigned_auditors[0] || null,
      status: 'Pending',
      compliance_status: null,
      risk_rating: null,
      similar_issue: null,
      root_cause_analysis: '',
      impact_analysis: '',
      recommendation: '',
      remediation_days: null,
      management_response: '',
      auditor_notes: '',
      evaluated_at: null,
      created_at: new Date().toISOString(),
    });
  });

  saveDemoDb(db);
  return created;
};

export const demoUpdateAuditFramework = async (id, updates) => {
  await delay(120);
  const db = loadDemoDb();
  const fw = db.frameworks.find((f) => f.id === id);
  if (!fw) throw makeError('Audit framework not found.', 404);
  Object.assign(fw, updates);
  if (updates.companyID) fw.company_id = updates.companyID;
  saveDemoDb(db);
  return { ...fw };
};

export const demoDeleteAuditFramework = async (id) => {
  await delay(120);
  const db = loadDemoDb();
  db.frameworks = db.frameworks.filter((f) => f.id !== id);
  db.auditControls = db.auditControls.filter((ac) => ac.framework_id !== id);
  db.reports = db.reports.filter((r) => r.framework_id !== id);
  saveDemoDb(db);
  return { deleted: true, id };
};

// ─── Demo Audit Controls ───────────────────────────────────────

export const demoGetAuditControls = async () => {
  await delay(80);
  const db = loadDemoDb();
  return db.auditControls.map((ac) => enrichAuditControl(db, ac));
};

export const demoGetAuditControlsByFramework = async (frameworkId) => {
  await delay(80);
  const db = loadDemoDb();
  return db.auditControls
    .filter((ac) => ac.framework_id === frameworkId)
    .map((ac) => enrichAuditControl(db, ac));
};

export const demoGetAuditControlById = async (id) => {
  await delay(60);
  const db = loadDemoDb();
  const ac = db.auditControls.find((a) => a.id === id);
  if (!ac) throw makeError('Audit control not found.', 404);
  return enrichAuditControl(db, ac);
};

export const demoUpdateAuditControl = async (id, updates) => {
  await delay(120);
  const db = loadDemoDb();
  const ac = db.auditControls.find((a) => a.id === id);
  if (!ac) throw makeError('Audit control not found.', 404);
  Object.assign(ac, updates);
  saveDemoDb(db);
  return enrichAuditControl(db, ac);
};

export const demoEvaluateAuditControl = async (id, evaluationData) => {
  await delay(160);
  const db = loadDemoDb();
  const ac = db.auditControls.find((a) => a.id === id);
  if (!ac) throw makeError('Audit control not found.', 404);

  const isDraft = Boolean(evaluationData.is_draft);
  ac.compliance_status = evaluationData.compliance_status ?? ac.compliance_status;
  ac.risk_rating = evaluationData.risk_rating ?? ac.risk_rating;
  ac.similar_issue = evaluationData.similar_issue ?? ac.similar_issue;
  ac.root_cause_analysis = evaluationData.root_cause_analysis ?? ac.root_cause_analysis;
  ac.impact_analysis = evaluationData.impact_analysis ?? ac.impact_analysis;
  ac.recommendation = evaluationData.recommendation ?? ac.recommendation;
  ac.remediation_days = evaluationData.remediation_days ?? ac.remediation_days;
  ac.management_response = evaluationData.management_response ?? ac.management_response;
  ac.auditor_notes = evaluationData.auditor_notes ?? ac.auditor_notes;
  ac.status = isDraft ? 'In Progress' : 'Completed';
  ac.evaluated_at = isDraft ? ac.evaluated_at : new Date().toISOString();

  // Update framework status based on control evaluations
  const siblings = db.auditControls.filter((x) => x.framework_id === ac.framework_id);
  const fw = db.frameworks.find((f) => f.id === ac.framework_id);
  if (fw) {
    const allDone = siblings.length > 0 && siblings.every((x) => x.status === 'Completed');
    fw.status = allDone ? 'Under Review' : 'In Progress';
  }

  saveDemoDb(db);
  return enrichAuditControl(db, ac);
};

export const demoAiSynthesizeControl = async (id, { raw_note = '', compliance_status = 'Non-Compliant' } = {}) => {
  await delay(300);
  const db = loadDemoDb();
  const ac = db.auditControls.find((a) => a.id === id);
  const ctrl = ac ? db.controls.find((c) => c.id === ac.control_id) : null;
  const label = ctrl?.report_desc || 'this security control';
  const noteSnippet = raw_note.trim() ? ` Based on observation: "${raw_note.trim()}".` : '';

  if (compliance_status === 'Compliant') {
    return {
      root_cause_analysis: `Verified control design and supporting artifacts for ${label}.${noteSnippet}`,
      impact_analysis: 'No material compliance gap identified during the demo review period.',
      recommendation: 'Maintain existing control execution cadence and review policy documentation annually.',
      management_response: 'Management concurs with the assessment outcome.',
      remediation_days: 30,
      auditor_notes: `[Draft Synthesis] ${label} meets control expectations.${noteSnippet}`,
    };
  }
  return {
    root_cause_analysis: `Formal documentation or technical enforcement for ${label} does not fully align with the target requirement.${noteSnippet}`,
    impact_analysis: 'Increases exposure to security misconfigurations, audit exceptions, or delayed incident containment.',
    recommendation: `Remediate gaps identified under ${label}, attach updated evidence artifacts, and schedule re-verification.`,
    management_response: 'Management acknowledges the demo observation and commits to remediation planning within the target SLA.',
    remediation_days: compliance_status === 'Partially Compliant' ? 30 : 45,
    auditor_notes: `[Draft Synthesis] ${compliance_status} observation recorded for ${label}.${noteSnippet}`,
  };
};

// ─── Demo Evidence ─────────────────────────────────────────────

export const demoGetEvidenceByCompany = async (companyId) => {
  await delay(80);
  const db = loadDemoDb();
  return db.evidence
    .filter((e) => e.company_id === companyId)
    .map((e) => ({
      ...e,
      user: db.users.find((u) => u.id === e.uploaded_by) || null,
    }));
};

export const demoGetEvidenceForAuditControl = async (auditControlId) => {
  await delay(60);
  const db = loadDemoDb();
  return db.evidenceLinks
    .filter((l) => l.audit_control_id === auditControlId)
    .map((l) => enrichEvidenceLink(db, l))
    .filter(Boolean);
};

export const demoGetEvidenceBatch = async (auditControlIds = []) => {
  await delay(80);
  const db = loadDemoDb();
  const idSet = new Set(auditControlIds);
  return db.evidenceLinks
    .filter((l) => idSet.has(l.audit_control_id))
    .map((l) => enrichEvidenceLink(db, l))
    .filter(Boolean);
};

export const demoGetEvidenceDownloadUrl = async (evidenceItemId) => {
  await delay(100);
  const db = loadDemoDb();
  const ev = db.evidence.find((e) => e.id === evidenceItemId);
  if (!ev) throw makeError('Evidence item not found.', 404);
  const content = [
    'CYBERARIES AUDIT — DEMO EVIDENCE ARTIFACT PREVIEW',
    '=================================================',
    `File Name: ${ev.file_name}`,
    `Status: ${ev.status}`,
    `Uploaded: ${ev.created_at}`,
    `Auditor Notes: ${ev.auditor_notes || 'None'}`,
    '',
    'This is a placeholder preview generated locally in Demo Mode.',
  ].join('\n');
  const blob = new Blob([content], { type: 'text/plain;charset=utf-8' });
  return {
    download_url: URL.createObjectURL(blob),
    file_name: ev.file_name,
    mime_type: 'text/plain',
    file_size: ev.file_size,
  };
};

export const demoUpdateEvidenceNotes = async (evidenceItemId, auditor_notes) => {
  await delay(100);
  const db = loadDemoDb();
  const ev = db.evidence.find((e) => e.id === evidenceItemId);
  if (!ev) throw makeError('Evidence item not found.', 404);
  ev.auditor_notes = auditor_notes;
  saveDemoDb(db);
  return { ...ev };
};

export const demoUpdateClientFeedback = async (evidenceItemId, client_feedback) => {
  await delay(100);
  const db = loadDemoDb();
  const ev = db.evidence.find((e) => e.id === evidenceItemId);
  if (!ev) throw makeError('Evidence item not found.', 404);
  ev.client_feedback = client_feedback;
  saveDemoDb(db);
  return { ...ev };
};

export const demoUpdateEvidenceStatus = async (evidenceItemId, status, reviewed_by, client_feedback = null) => {
  await delay(120);
  const db = loadDemoDb();
  const ev = db.evidence.find((e) => e.id === evidenceItemId);
  if (!ev) throw makeError('Evidence item not found.', 404);
  ev.status = status;
  ev.reviewed_by = reviewed_by || ev.reviewed_by;
  ev.reviewed_at = new Date().toISOString();
  if (client_feedback !== null && client_feedback !== undefined) {
    ev.client_feedback = client_feedback;
  }
  saveDemoDb(db);
  return { ...ev };
};

export const demoUploadEvidenceFile = async ({
  file,
  companyId,
  uploadedBy,
  auditControlId,
  onProgress,
}) => {
  if (onProgress) onProgress(35);
  await delay(180);
  if (onProgress) onProgress(75);
  await delay(150);

  const db = loadDemoDb();
  const evId = `EV-DEMO-${Date.now().toString().slice(-5)}`;
  const createdEv = {
    id: evId,
    company_id: companyId,
    file_name: file?.name || 'uploaded_evidence.pdf',
    file_size: file?.size || 1024,
    mime_type: file?.type || 'application/octet-stream',
    uploaded_by: uploadedBy,
    status: 'Pending Review',
    auditor_notes: '',
    client_feedback: '',
    reviewed_by: null,
    reviewed_at: null,
    created_at: new Date().toISOString(),
  };
  db.evidence.push(createdEv);

  const linkedIds = [];
  if (auditControlId) {
    db.evidenceLinks.push({
      id: `LNK-${Date.now().toString().slice(-5)}`,
      audit_control_id: auditControlId,
      evidence_item_id: evId,
    });
    linkedIds.push(auditControlId);
    const ac = db.auditControls.find((a) => a.id === auditControlId);
    if (ac && ac.status === 'Pending') ac.status = 'Pending Review';
  }

  saveDemoDb(db);
  if (onProgress) onProgress(100);
  return { evidence: createdEv, linked_audit_control_ids: linkedIds };
};

export const demoLinkEvidenceToControl = async (auditControlId, evidenceItemId) => {
  await delay(100);
  const db = loadDemoDb();
  const exists = db.evidenceLinks.some(
    (l) => l.audit_control_id === auditControlId && l.evidence_item_id === evidenceItemId
  );
  if (!exists) {
    db.evidenceLinks.push({
      id: `LNK-${Date.now().toString().slice(-5)}`,
      audit_control_id: auditControlId,
      evidence_item_id: evidenceItemId,
    });
    saveDemoDb(db);
  }
  return { linked: true };
};

export const demoUnlinkEvidence = async (linkId) => {
  await delay(80);
  const db = loadDemoDb();
  db.evidenceLinks = db.evidenceLinks.filter((l) => l.id !== linkId);
  saveDemoDb(db);
  return { deleted: true };
};

export const demoDeleteEvidenceItem = async (evidenceItemId) => {
  await delay(100);
  const db = loadDemoDb();
  db.evidence = db.evidence.filter((e) => e.id !== evidenceItemId);
  db.evidenceLinks = db.evidenceLinks.filter((l) => l.evidence_item_id !== evidenceItemId);
  saveDemoDb(db);
  return { deleted: true };
};

// ─── Demo Reports ──────────────────────────────────────────────

const buildReportPreview = (db, frameworkId) => {
  const fw = db.frameworks.find((f) => f.id === frameworkId);
  const comp = fw ? db.companies.find((c) => c.id === fw.companyID) : null;
  const acs = db.auditControls.filter((a) => a.framework_id === frameworkId);

  let compliant = 0;
  let partial = 0;
  let nonCompliant = 0;
  let na = 0;

  const rows = acs.map((ac, idx) => {
    const ctrl = db.controls.find((c) => c.id === ac.control_id) || {};
    const status = ac.compliance_status || 'Pending Review';
    if (status === 'Compliant') compliant += 1;
    else if (status === 'Partially Compliant') partial += 1;
    else if (status === 'Non-Compliant') nonCompliant += 1;
    else if (status === 'Not Applicable') na += 1;

    const links = db.evidenceLinks.filter((l) => l.audit_control_id === ac.id);
    const evNames = links
      .map((l) => db.evidence.find((e) => e.id === l.evidence_item_id)?.file_name)
      .filter(Boolean);

    return {
      sr_no: idx + 1,
      clause: (ctrl.framework_rules || []).join(', ') || ctrl.control_id || ac.id,
      system: ctrl.control_domain || 'Security',
      description: ctrl.report_desc || ctrl.control_desc || 'Control Requirement',
      status,
      risk: ac.risk_rating || 'Unrated',
      cia: ctrl.cia_classification || 'C, I, A',
      evidence: evNames.join('; ') || 'No evidence uploaded',
      root_cause: ac.root_cause_analysis || '-',
      impact: ac.impact_analysis || '-',
      recommendation: ac.recommendation || '-',
      remediation_days: ac.remediation_days ? `${ac.remediation_days} Days` : '-',
      management_response: ac.management_response || '-',
    };
  });

  const applicable = Math.max(0, rows.length - na);
  const score = applicable > 0 ? Math.round((compliant / applicable) * 100) : 0;

  return {
    summary: {
      company_name: comp?.company_name || 'Organization',
      audit_name: fw?.audit_name || 'Compliance Audit',
      target_fy: fw?.target_fy || 'FY 2025-26',
      total_controls: rows.length,
      evaluated_controls: acs.filter((a) => a.status === 'Completed').length,
      compliant,
      partially_compliant: partial,
      non_compliant: nonCompliant,
      not_applicable: na,
      compliance_score: score,
    },
    rows,
  };
};

export const demoGetAuditReports = async (frameworkId) => {
  await delay(80);
  return loadDemoDb().reports.filter((r) => r.framework_id === frameworkId);
};

export const demoGetReportSummary = async (frameworkId) => {
  await delay(80);
  return buildReportPreview(loadDemoDb(), frameworkId).summary;
};

export const demoGetReportPreview = async (frameworkId) => {
  await delay(120);
  return buildReportPreview(loadDemoDb(), frameworkId);
};

export const demoGenerateAuditReport = async (frameworkId, generatedByName = 'Vikram Deshmukh') => {
  await delay(260);
  const db = loadDemoDb();
  const fw = db.frameworks.find((f) => f.id === frameworkId);
  if (!fw) throw makeError('Audit framework not found.', 404);
  const existingCount = db.reports.filter((r) => r.framework_id === frameworkId).length;
  const rep = {
    id: `REP-DEMO-${Date.now().toString().slice(-4)}`,
    framework_id: frameworkId,
    name: `${fw.audit_type.replace(/\s+/g, '_')}_Report_Draft_v${existingCount + 1}.docx`,
    file_name: `${fw.audit_type.replace(/\s+/g, '_')}_Report_Draft_v${existingCount + 1}.txt`,
    period: fw.target_fy || 'FY 2025-26',
    status: 'Draft',
    date: new Date().toISOString().split('T')[0],
    created_at: new Date().toISOString(),
    generated_by_name: generatedByName,
    approved_by_name: null,
    approved_at: null,
  };
  db.reports.unshift(rep);
  saveDemoDb(db);
  return { report: rep, filename: rep.file_name };
};

export const demoUpdateAuditReportStatus = async (frameworkId, reportId, status) => {
  await delay(140);
  const db = loadDemoDb();
  const rep = db.reports.find((r) => r.id === reportId && r.framework_id === frameworkId);
  if (!rep) throw makeError('Report not found.', 404);
  rep.status = status;
  if (String(status).toLowerCase() === 'approved') {
    rep.approved_by_name = 'Arjun Sharma';
    rep.approved_at = new Date().toISOString();
  }
  const fw = db.frameworks.find((f) => f.id === frameworkId);
  if (fw && String(status).toLowerCase() === 'approved') {
    fw.status = 'Completed';
  }
  saveDemoDb(db);
  return { report: { ...rep }, framework_status: fw?.status || null };
};

export const demoDeleteAuditReport = async (frameworkId, reportId) => {
  await delay(100);
  const db = loadDemoDb();
  db.reports = db.reports.filter((r) => !(r.id === reportId && r.framework_id === frameworkId));
  saveDemoDb(db);
  return { deleted: true };
};

export const demoDownloadAuditReport = async (frameworkId) => {
  await delay(180);
  const db = loadDemoDb();
  const preview = buildReportPreview(db, frameworkId);
  const fileName = `CyberAries_Report_${frameworkId}.txt`;
  const lines = [
    'CYBERARIES AUDIT — COMPLIANCE REPORT SUMMARY',
    '============================================',
    `Organization : ${preview.summary.company_name}`,
    `Assessment   : ${preview.summary.audit_name}`,
    `Target FY    : ${preview.summary.target_fy}`,
    `Score        : ${preview.summary.compliance_score}% (${preview.summary.compliant} Compliant / ${preview.summary.total_controls} Total)`,
    `Observations : ${preview.summary.partially_compliant} Partially Compliant, ${preview.summary.non_compliant} Non-Compliant`,
    '',
    'CONTROL SUMMARY:',
    '----------------',
    ...preview.rows.map(
      (r) => `${r.sr_no}. [${r.clause}] ${r.description} — ${r.status} (Risk: ${r.risk})\n   Observation: ${r.root_cause}\n   Recommendation: ${r.recommendation}`
    ),
  ];
  triggerTextDownload(fileName, lines.join('\n'));
  return fileName;
};

export const demoTestConnection = async () => {
  await delay(40);
  return { status: 'demo-local', mode: 'frontend-only' };
};
