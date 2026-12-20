import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import axios from 'axios';
import { useLocation, useNavigate } from 'react-router-dom';
import { Activity, BookOpen, BriefcaseBusiness, ChartNoAxesCombined, CreditCard, Eye, FileText, FilePenLine, LoaderCircle, Package, Pencil, Plus, Search, ShieldCheck, Trash2, Users, X, Upload } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const tabs = [
  { id: 'overview', label: 'Overview', icon: ChartNoAxesCombined },
  { id: 'users', label: 'Users', icon: Users },
  { id: 'cases', label: 'All cases', icon: BriefcaseBusiness },
  { id: 'statutes', label: 'Legal laws', icon: BookOpen },
  { id: 'dictionary', label: 'Dictionary', icon: BookOpen },
  { id: 'draft-templates', label: 'Draft templates', icon: FilePenLine },
  { id: 'packages', label: 'Packages & pricing', icon: Package },
  { id: 'payments', label: 'Payments', icon: CreditCard },
  { id: 'audit', label: 'Audit log', icon: Activity },
];
const inputClass = 'w-full rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm outline-none focus:border-black';
const buttonClass = 'inline-flex items-center justify-center gap-2 rounded-lg bg-black px-3 py-2 text-sm font-semibold text-white hover:bg-gray-800 disabled:opacity-50';
const secondaryClass = 'inline-flex items-center justify-center gap-2 rounded-lg border border-gray-300 bg-white px-3 py-2 text-sm font-semibold text-gray-800 hover:bg-gray-50';
const dateLabel = (date) => date ? new Date(date).toLocaleDateString() : '—';
const professionLabel = (value) => ({ advocate: 'Advocate', lawyer: 'Lawyer', legal_researcher: 'Legal researcher', law_student: 'Law student', law_firm: 'Law firm', other: 'Other' }[value] || 'Other');
const categoryLabel = (value) => value === 'general' ? 'General' : professionLabel(value);

function Field({ label, children, className = '' }) {
  return <label className={`block space-y-1.5 text-xs font-semibold text-gray-600 ${className}`}><span>{label}</span>{children}</label>;
}

function Modal({ title, onClose, children }) {
  return <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 p-4" onMouseDown={(event) => event.target === event.currentTarget && onClose()}>
    <section className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-2xl">
      <div className="mb-5 flex items-center justify-between"><h2 className="text-lg font-bold">{title}</h2><button className="rounded-lg p-2 hover:bg-gray-100" onClick={onClose} aria-label="Close"><X size={18} /></button></div>
      {children}
    </section>
  </div>;
}

export default function Admin() {
  const { user } = useAuth();
  const location = useLocation();
  const navigate = useNavigate();
  const [tab, setTab] = useState('overview');
  const [data, setData] = useState(null);
  const [items, setItems] = useState([]);
  const [query, setQuery] = useState('');
  const [professionFilter, setProfessionFilter] = useState('');
  const [approvalFilter, setApprovalFilter] = useState('');
  const [pagination, setPagination] = useState(null);
  const [page, setPage] = useState(1);
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');
  const [notice, setNotice] = useState('');
  const [editing, setEditing] = useState(null);
  const [selected, setSelected] = useState([]);
  const [importOpen, setImportOpen] = useState(false);
  const [viewingUser, setViewingUser] = useState(null);
  const [assigningUser, setAssigningUser] = useState(null);
  const [paymentStatusFilter, setPaymentStatusFilter] = useState('');
  const [paymentGatewayFilter, setPaymentGatewayFilter] = useState('');
  const [addPaymentOpen, setAddPaymentOpen] = useState(false);
  const [bulkPlanOpen, setBulkPlanOpen] = useState(false);
  const [bulkCreditsOpen, setBulkCreditsOpen] = useState(false);
  const [userPackages, setUserPackages] = useState([]);
  const [packageView, setPackageView] = useState('pricing');
  const [packageUsersRefreshKey, setPackageUsersRefreshKey] = useState(0);

  useEffect(() => {
    const pathTab = location.pathname.split('/')[2] || 'overview';
    const normalizedTab = ({ 'legal-laws': 'statutes', 'audit-log': 'audit' })[pathTab] || pathTab;
    const validTab = tabs.some(({ id }) => id === normalizedTab) ? normalizedTab : 'overview';
    setTab(validTab);
    setPage(1);
    setQuery('');
    setProfessionFilter('');
    setApprovalFilter('');
    setSelected([]);
    setEditing(null);
    setImportOpen(false);
    setViewingUser(null);
    setAssigningUser(null);
    setPaymentStatusFilter('');
    setPaymentGatewayFilter('');
    setPackageView('pricing');
  }, [location.pathname]);

  const selectTab = (id) => {
    setTab(id);
    setPage(1);
    setQuery('');
    setProfessionFilter('');
    setApprovalFilter('');
    setSelected([]);
    setError('');
    const route = ({ statutes: 'legal-laws', audit: 'audit-log' })[id] || id;
    navigate(id === 'overview' ? '/admin' : `/admin/${route}`);
  };

  const endpoint = useMemo(() => ({ approvals: '/api/admin/pending-users', users: '/api/admin/users', cases: '/api/admin/cases', statutes: '/api/admin/statutes', dictionary: '/api/admin/dictionary', 'draft-templates': '/api/admin/draft-templates', packages: '/api/admin/packages', payments: '/api/admin/payments', audit: '/api/admin/audit-logs' }[tab]), [tab]);

  const load = useCallback(async () => {
    setLoading(true); setError('');
    try {
      const authToken = localStorage.getItem('case_lens_token') || localStorage.getItem('token');
      const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      if (tab === 'overview') {
        const [dashboardRes, statsRes] = await Promise.all([
          axios.post('/api/admin/dashboard', {}, { headers }),
          axios.get('/api/admin/stats', { headers }).catch(() => ({ data: { data: {} } })),
        ]);
        const dashData = dashboardRes.data.data || {};
        const statsData = statsRes.data?.data || {};
        setData({
          ...dashData,
          totals: {
            ...(dashData.totals || {}),
            users: statsData.totalUsers ?? dashData.totals?.users ?? 0,
            cases: statsData.totalCases ?? dashData.totals?.cases ?? 0,
            drafts: statsData.totalDrafts ?? 0,
          },
        });
      } else {
        const response = await axios.get(endpoint, { headers, params: { q: query, page, limit: 20, profession: tab === 'packages' ? undefined : professionFilter || undefined, category: tab === 'packages' ? professionFilter || undefined : undefined, approvalStatus: tab === 'approvals' ? 'pending_approval' : (approvalFilter || undefined), status: tab === 'payments' ? paymentStatusFilter || undefined : undefined, gateway: tab === 'payments' ? paymentGatewayFilter || undefined : undefined } });
        setItems(response.data.data || []);
        setPagination(response.data.pagination || null);
      }
    } catch (requestError) {
      console.error('Admin fetch error:', requestError.response?.status, requestError.response?.data || requestError.message);
      setError(requestError.response?.data?.message || requestError.message || 'Admin request failed.');
    } finally { setLoading(false); }
  }, [tab, endpoint, query, page, professionFilter, approvalFilter, paymentStatusFilter, paymentGatewayFilter]);

  useEffect(() => { load(); }, [load]);

  const notify = (message) => { setNotice(message); window.setTimeout(() => setNotice(''), 3500); };
  const save = async (event) => {
    event.preventDefault();
    const form = new FormData(event.currentTarget);
    const payload = Object.fromEntries(form.entries());
    if (tab === 'cases' || tab === 'statutes') payload.keywords = payload.keywords || '';
    if (tab === 'dictionary') payload.relatedTerms = payload.relatedTerms || '';
    if (tab === 'cases' && !payload.decisionDate) delete payload.decisionDate;
    if (tab === 'packages') {
      payload.credits = Number(payload.credits); payload.price = Number(payload.price); payload.durationDays = Number(payload.durationDays || 30); payload.isActive = payload.isActive === 'true';
    }
    setSaving(true); setError('');
    try {
      const url = `${endpoint}${editing?._id ? `/${editing._id}` : ''}`;
      const response = await axios({ method: editing?._id ? 'patch' : 'post', url, data: payload });
      setEditing(null); notify(editing?._id ? 'Changes saved.' : 'Item created.');
      if (tab === 'users') setItems((current) => current.map((item) => item._id === response.data.data._id ? { ...item, ...response.data.data } : item));
      else load();
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not save changes.'); }
    finally { setSaving(false); }
  };

  const remove = async (item) => {
    const label = item.caseTitle || item.sectionNumber || item.term || item.name;
    if (!window.confirm(`Delete “${label}”? This cannot be undone.`)) return;
    try { await axios.delete(`${endpoint}/${item._id}`); setItems((current) => current.filter((entry) => entry._id !== item._id)); notify('Item deleted.'); }
    catch (requestError) { setError(requestError.response?.data?.message || 'Could not delete item.'); }
  };

  const removeUser = async (item) => {
    if (!window.confirm(`Permanently delete ${item.fullName || item.email} and their cases, drafts, and chat history? This cannot be undone.`)) return;
    try {
      await axios.delete(`/api/admin/users/${item._id}`);
      setItems((current) => current.filter((entry) => entry._id !== item._id));
      setSelected((current) => current.filter((id) => id !== item._id));
      notify('User account and associated private data deleted.');
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not delete user.'); }
  };

  const toggleSelected = (id) => setSelected((current) => current.includes(id) ? current.filter((value) => value !== id) : [...current, id]);
  const toggleAll = (rows, checked) => setSelected((current) => checked ? [...new Set([...current, ...rows.map((row) => row._id)])] : current.filter((id) => !rows.some((row) => row._id === id)));
  const bulkAction = async (action) => {
    if (!selected.length) return;
    const isUser = tab === 'users';
    const isDelete = action === 'delete';
    if (isDelete && !window.confirm(`Permanently delete ${selected.length} selected ${tab}?`)) return;
    try {
      const response = isDelete
        ? await axios.post(isUser ? '/api/admin/users/bulk-delete' : `${endpoint}/bulk-delete`, { ids: selected })
        : await axios.patch(isUser ? '/api/admin/users/bulk-update' : '/api/admin/packages/bulk-update', { ids: selected, action });
      const changedIds = selected;
      if (isDelete) setItems((current) => current.filter((item) => !changedIds.includes(item._id)));
      else if (isUser) setItems((current) => current.map((item) => changedIds.includes(item._id) ? (['approve', 'reject'].includes(action) ? { ...item, approvalStatus: action === 'approve' ? 'approved' : 'rejected' } : { ...item, isActive: action === 'activate' }) : item));
      else setItems((current) => current.map((item) => changedIds.includes(item._id) ? { ...item, isActive: action === 'activate' } : item));
      setSelected([]);
      notify(isDelete ? `${response.data.deleted} records deleted.` : `${response.data.updated} records updated.`);
    } catch (requestError) { setError(requestError.response?.data?.message || 'Bulk action failed.'); }
  };

  const importCsv = async (file, mode) => {
    const form = new FormData();
    form.append('file', file);
    try {
      const resource = tab === 'statutes' ? 'statutes' : tab;
      const response = await axios.post(`/api/admin/bulk/${resource}?mode=${mode}`, form);
      const result = response.data;
      const rowErrors = result.errors?.slice(0, 8).map((entry) => `Row ${entry.row}: ${entry.message}`).join(' · ');
      setImportOpen(false);
      setSelected([]);
      notify(result.message || 'CSV import complete.');
      await load();
      if (rowErrors) setError(rowErrors);
    } catch (requestError) { setImportOpen(false); setError(requestError.response?.data?.message || 'CSV import failed.'); }
  };

  const openUserDetails = async (item) => {
    setViewingUser({ loading: true });
    try {
      const authToken = localStorage.getItem('case_lens_token') || localStorage.getItem('token');
      const headers = authToken ? { Authorization: `Bearer ${authToken}` } : {};
      const [userResponse, packageResponse] = await Promise.all([
        axios.get(`/api/admin/users/${item._id}`, { headers }),
        axios.get('/api/admin/packages', { headers }),
      ]);
      setUserPackages(packageResponse.data.data || []);
      const payload = userResponse.data?.data || {};
      const resolvedUser = payload.user || payload;
      setViewingUser({
        ...resolvedUser,
        payments: payload.payments || userResponse.data?.payments || [],
        auditLogs: payload.auditLogs || userResponse.data?.auditLogs || [],
        casesCount: payload.casesCount ?? userResponse.data?.casesCount ?? 0,
      });
    } catch (requestError) {
      console.error('Admin user details error:', requestError.response?.data || requestError.message);
      setViewingUser(null);
      setError(requestError.response?.data?.message || requestError.message || 'Could not load this user profile.');
    }
  };

  const saveUserDetails = async (profile) => {
    try {
      const response = await axios.patch(`/api/admin/users/${profile._id}`, profile);
      setItems((current) => current.map((item) => item._id === profile._id ? { ...item, ...response.data.data } : item));
      setPackageUsersRefreshKey((value) => value + 1);
      setViewingUser(null);
    setAssigningUser(null);
    setPaymentStatusFilter('');
    setPaymentGatewayFilter('');
      notify('User profile and subscription updated.');
    } catch (requestError) { setError(requestError.response?.data?.message || 'Could not save user details.'); }
  };

  const adjustCredits = async (item, delta) => {
    try {
      const response = await axios.patch(`/api/admin/users/${item._id}/credits`, { credits: delta });
      setItems((current) => current.map((entry) => entry._id === item._id ? { ...entry, credits: response.data.data.credits } : entry));
      notify(`Added +${delta} credits to ${item.fullName || item.email}.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not adjust credits.');
    }
  };

  const toggleActiveUser = async (item) => {
    try {
      const nextActive = item.isActive === false;
      const response = await axios.patch(`/api/admin/users/${item._id}/active`, { isActive: nextActive });
      setItems((current) => current.map((entry) => entry._id === item._id ? { ...entry, isActive: response.data.data.isActive } : entry));
      notify(nextActive ? `Activated ${item.email}.` : `Suspended ${item.email}.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not update account status.');
    }
  };

  const submitAssignPlan = async (userId, payload) => {
    try {
      const response = await axios.patch(`/api/admin/users/${userId}/plan`, payload);
      setItems((current) => current.map((entry) => entry._id === userId ? { ...entry, ...response.data.data } : entry));
      setAssigningUser(null);
      notify(response.data.message || 'Plan assigned.');
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not assign plan.');
    }
  };

  const approveUserAction = async (item) => {
    try {
      await axios.post(`/api/admin/approve/${item._id}`);
      setItems((current) => current.filter((entry) => entry._id !== item._id));
      notify(`Approved ${item.fullName || item.email} (+25 welcome credits).`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not approve user.');
    }
  };

  const rejectUserAction = async (item) => {
    try {
      await axios.post(`/api/admin/reject/${item._id}`);
      setItems((current) => current.filter((entry) => entry._id !== item._id));
      notify(`Rejected ${item.fullName || item.email}.`);
    } catch (requestError) {
      setError(requestError.response?.data?.message || 'Could not reject user.');
    }
  };

  if (user?.role !== 'admin') return <main className="admin-content flex-1 overflow-y-auto p-6 text-slate-900"><div className="mx-auto mt-12 max-w-lg rounded-2xl border bg-white p-8 text-center"><ShieldCheck className="mx-auto mb-3" /><h1 className="text-xl font-bold">Admin access required</h1><p className="mt-2 text-sm text-gray-600">This area is available to authorized administrators.</p></div></main>;

  return <main className="admin-content flex-1 overflow-y-auto bg-[#F5F5F5] p-4 text-slate-900 sm:p-8">
    <div className="mx-auto max-w-7xl space-y-6">
      <header className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between"><div><p className="text-xs font-bold uppercase tracking-[.18em] text-gray-500">Case Lens AI · Control center</p><h1 className="mt-1 text-3xl font-extrabold">Admin panel</h1><p className="mt-1 text-sm text-gray-600">Manage platform content, accounts and subscription packages.</p></div><div className="text-sm text-gray-500">Signed in as <span className="font-semibold text-gray-900">{user?.fullName}</span></div></header>
      {notice && <div role="status" className="rounded-lg border border-green-200 bg-green-50 px-4 py-3 text-sm text-green-800">{notice}</div>}
      {error && <div role="alert" className="flex items-start justify-between gap-3 rounded-lg border border-red-200 bg-red-50 px-4 py-3 text-sm text-red-700"><span>{error}</span><button onClick={() => setError('')} aria-label="Dismiss"><X size={16} /></button></div>}
      {tab === 'cases' && <p className="rounded-lg border border-blue-200 bg-blue-50 px-4 py-3 text-sm text-blue-900">All Cases contains public legal precedents only. Lawyers’ private workspace cases are excluded.</p>}
      {tab !== 'overview' && <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div className="flex flex-col gap-2 sm:flex-row">
          {(tab !== 'packages' || packageView === 'pricing') && <label className="relative block w-full sm:max-w-sm"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400" /><input value={query} onChange={(event) => { setQuery(event.target.value); setPage(1); }} placeholder={tab === 'packages' ? 'Search package name or exact price…' : `Search ${tab}…`} className={`${inputClass} pl-9`} /></label>}
          {tab === 'users' && <select className={`${inputClass} sm:w-48`} value={professionFilter} onChange={(event) => { setProfessionFilter(event.target.value); setPage(1); }} aria-label="Filter by profession"><option value="">All professions</option><option value="advocate">Advocate</option><option value="lawyer">Lawyer</option><option value="legal_researcher">Legal researcher</option><option value="law_student">Law student</option><option value="law_firm">Law firm</option><option value="other">Other</option></select>}
          {tab === 'packages' && packageView === 'pricing' && <CategoryFilter value={professionFilter} onChange={(value) => { setProfessionFilter(value); setPage(1); }} label="Filter package category" />}
          {tab === 'users' && <select className={`${inputClass} sm:w-40`} value={approvalFilter} onChange={(event) => { setApprovalFilter(event.target.value); setPage(1); }} aria-label="Filter by approval"><option value="">All approvals</option><option value="pending">Pending approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select>}
          {tab === 'payments' && <>
            <select className={`${inputClass} sm:w-40`} value={paymentStatusFilter} onChange={(e) => { setPaymentStatusFilter(e.target.value); setPage(1); }} aria-label="Filter by payment status"><option value="">All statuses</option><option value="success">Success</option><option value="pending">Pending</option><option value="failed">Failed</option><option value="refunded">Refunded</option></select>
            <select className={`${inputClass} sm:w-40`} value={paymentGatewayFilter} onChange={(e) => { setPaymentGatewayFilter(e.target.value); setPage(1); }} aria-label="Filter by gateway"><option value="">All gateways</option><option value="stripe">Stripe</option><option value="manual">Manual</option></select>
          </>}
        </div>
        <div className="flex flex-wrap items-center gap-2">
      {selected.length > 0 && (tab === 'users' ? null : (['cases', 'statutes', 'dictionary', 'draft-templates'].includes(tab) || (tab === 'packages' && packageView === 'pricing')) ? <><span className="text-xs text-gray-500">{selected.length} selected</span>{tab === 'packages' && <><button className={secondaryClass} onClick={() => bulkAction('activate')}>Activate</button><button className={secondaryClass} onClick={() => bulkAction('deactivate')}>Deactivate</button></>}<button className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={() => bulkAction('delete')}><Trash2 size={15} /> Delete selected</button></> : null)}
          {['cases', 'statutes', 'dictionary', 'draft-templates', 'users'].includes(tab) && <button className={secondaryClass} onClick={() => setImportOpen(true)}><Upload size={15} /> Import CSV</button>}
          {tab === 'payments' && <button className={buttonClass} onClick={() => setAddPaymentOpen(true)}><Plus size={16} /> Add Payment</button>}
          {(['cases', 'statutes', 'dictionary', 'draft-templates'].includes(tab) || (tab === 'packages' && packageView === 'pricing')) && <button className={buttonClass} onClick={() => setEditing({})}><Plus size={16} /> Add {tab === 'cases' ? 'case' : tab === 'statutes' ? 'law' : tab === 'dictionary' ? 'term' : tab === 'draft-templates' ? 'template' : 'package'}</button>}
        </div>
      </div>}
      {tab === 'users' && selected.length > 0 && (
        <div className="sticky top-2 z-20 flex flex-wrap items-center justify-between gap-3 rounded-xl border border-gray-300 bg-white/95 px-4 py-3 shadow-md backdrop-blur">
          <div className="flex items-center gap-3">
            <span className="text-sm font-bold text-black">
              {selected.length} {selected.length === 1 ? 'user' : 'users'} selected
            </span>
            <button
              type="button"
              onClick={() => setSelected([])}
              className="text-xs font-semibold text-gray-500 underline hover:text-black"
            >
              Clear selection
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button type="button" className={buttonClass} onClick={() => setBulkPlanOpen(true)}>
              <Package size={15} /> Bulk Assign Plan
            </button>
            <button type="button" className={secondaryClass} onClick={() => setBulkCreditsOpen(true)}>
              <Plus size={15} /> Bulk Add Credits
            </button>
            <button type="button" className={secondaryClass} onClick={() => bulkAction('approve')}>Approve</button>
            <button type="button" className={secondaryClass} onClick={() => bulkAction('reject')}>Reject</button>
            <button type="button" className={secondaryClass} onClick={() => bulkAction('activate')}>Activate</button>
            <button type="button" className={secondaryClass} onClick={() => bulkAction('suspend')}>Suspend</button>
            <button type="button" className="inline-flex items-center gap-2 rounded-lg border border-red-200 px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50" onClick={() => bulkAction('delete')}><Trash2 size={15} /> Delete selected</button>
          </div>
        </div>
      )}
      {loading ? <div className="flex min-h-56 items-center justify-center text-gray-500"><LoaderCircle className="mr-2 animate-spin" size={18} />Loading admin data…</div> : tab === 'overview' ? <Overview data={data} onNavigate={selectTab} /> : tab === 'approvals' ? <ApprovalsTable items={items} onApprove={approveUserAction} onReject={rejectUserAction} /> : tab === 'users' ? <UsersTable items={items} selected={selected} onToggle={toggleSelected} onToggleAll={toggleAll} onView={openUserDetails} onAssignPlan={setAssigningUser} onAddCredits={adjustCredits} onToggleActive={toggleActiveUser} onDelete={removeUser} onSave={async (item, patch) => {
  try {
    const roleRes = await axios.patch(`/api/admin/users/${item._id}/role`, {
      approvalStatus: patch.approvalStatus,
      role: patch.role,
      credits: patch.credits,
    });
    let merged = roleRes.data?.data || {};
    if (item._id !== user?._id) {
      const activeRes = await axios.patch(`/api/admin/users/${item._id}/active`, {
        isActive: patch.isActive,
      });
      merged = { ...merged, ...(activeRes.data?.data || {}) };
    }
    setItems((current) => current.map((entry) => entry._id === item._id ? { ...entry, ...merged } : entry));
    notify('User updated.');
  } catch (e) {
    setError(e.response?.data?.message || 'Could not update user.');
    throw e;
  }
}} currentUserId={user?._id} /> : tab === 'cases' ? <CasesTable items={items} selected={selected} onToggle={toggleSelected} onToggleAll={toggleAll} onEdit={setEditing} onDelete={remove} /> : tab === 'statutes' ? <StatutesTable items={items} selected={selected} onToggle={toggleSelected} onToggleAll={toggleAll} onEdit={setEditing} onDelete={remove} /> : tab === 'dictionary' ? <DictionaryTable items={items} selected={selected} onToggle={toggleSelected} onToggleAll={toggleAll} onEdit={setEditing} onDelete={remove} /> : tab === 'draft-templates' ? <TemplatesTable items={items} selected={selected} onToggle={toggleSelected} onToggleAll={toggleAll} onEdit={setEditing} onDelete={remove} /> : tab === 'packages' ? <div className="space-y-5">{packageView === 'management' ? <PackageUsersSearch refreshKey={packageUsersRefreshKey} onView={openUserDetails} /> : <PackagesTable items={items} selected={selected} onToggle={toggleSelected} onToggleAll={toggleAll} onEdit={setEditing} onDelete={remove} pricingOnly />}</div> : tab === 'payments' ? <PaymentsTable items={items} /> : <AuditTable items={items} />}
      {pagination?.pages > 1 && <div className="flex items-center justify-between rounded-xl border border-gray-200 bg-white px-4 py-3 text-sm"><span>Page {pagination.page} of {pagination.pages} · {pagination.total} records</span><div className="flex gap-2"><button className={secondaryClass} disabled={page <= 1} onClick={() => setPage((value) => value - 1)}>Previous</button><button className={secondaryClass} disabled={page >= pagination.pages} onClick={() => setPage((value) => value + 1)}>Next</button></div></div>}
    </div>
    {editing && tab === 'cases' && <Modal title={editing._id ? 'Edit legal case' : 'Add legal case'} onClose={() => setEditing(null)}><CaseForm value={editing} onSubmit={save} onCancel={() => setEditing(null)} saving={saving} />{error && <p className="mt-3 text-sm text-red-600">{error}</p>}</Modal>}
    {editing && tab === 'statutes' && <Modal title={editing._id ? 'Edit statute' : 'Add statute'} onClose={() => setEditing(null)}><StatuteForm value={editing} onSubmit={save} onCancel={() => setEditing(null)} saving={saving} />{error && <p className="mt-3 text-sm text-red-600">{error}</p>}</Modal>}
    {editing && tab === 'dictionary' && <Modal title={editing._id ? 'Edit dictionary term' : 'Add legal term'} onClose={() => setEditing(null)}><DictionaryForm value={editing} onSubmit={save} onCancel={() => setEditing(null)} saving={saving} />{error && <p className="mt-3 text-sm text-red-600">{error}</p>}</Modal>}
    {editing && tab === 'draft-templates' && <Modal title={editing._id ? 'Edit draft template' : 'Add draft template'} onClose={() => setEditing(null)}><DraftTemplateForm value={editing} onSubmit={save} onCancel={() => setEditing(null)} saving={saving} />{error && <p className="mt-3 text-sm text-red-600">{error}</p>}</Modal>}
    {editing && tab === 'packages' && <Modal title={editing._id ? 'Edit package' : 'Add package'} onClose={() => setEditing(null)}><PackageForm value={editing} onSubmit={save} onCancel={() => setEditing(null)} saving={saving} />{error && <p className="mt-3 text-sm text-red-600">{error}</p>}</Modal>}
    {importOpen && <Modal title={`Bulk import ${tab}`} onClose={() => setImportOpen(false)}><ImportForm resource={tab} onImport={importCsv} onCancel={() => setImportOpen(false)} /></Modal>}
    {viewingUser && (viewingUser.loading ? <Modal title="User profile" onClose={() => setViewingUser(null)}><div className="py-10 text-center text-gray-500"><LoaderCircle className="mx-auto mb-2 animate-spin" />Loading account details…</div></Modal> : <UserDetailsModal user={viewingUser} packages={userPackages} onClose={() => setViewingUser(null)} onSave={saveUserDetails} />)}
    {assigningUser && <AssignPlanModal user={assigningUser} onClose={() => setAssigningUser(null)} onSubmit={(payload) => submitAssignPlan(assigningUser._id, payload)} />}
    {addPaymentOpen && <AddPaymentModal onClose={() => setAddPaymentOpen(false)} onCreated={(msg) => { setAddPaymentOpen(false); notify(msg || 'Manual payment recorded.'); load(); }} />}
    {bulkPlanOpen && (
      <BulkAssignPlanModal
        userIds={selected}
        onClose={() => setBulkPlanOpen(false)}
        onAssigned={(count) => {
          setBulkPlanOpen(false);
          setSelected([]);
          notify(`Plan assigned to ${count} user${count === 1 ? '' : 's'}`);
          load();
        }}
      />
    )}
    {bulkCreditsOpen && (
      <BulkAddCreditsModal
        userIds={selected}
        onClose={() => setBulkCreditsOpen(false)}
        onUpdated={(msg) => {
          setBulkCreditsOpen(false);
          setSelected([]);
          notify(msg || 'Credits updated for selected users.');
          load();
        }}
      />
    )}
  </main>;
}

function Overview({ data, onNavigate }) {
  const totals = data?.totals || {};
  const max = Math.max(1, ...(data?.signups || []).map((day) => day.count));
  return <div className="space-y-5">
    <section className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">{[
      ['Total users', totals.users, Users], ['Total cases', totals.cases, FileText], ['Total drafts', totals.drafts, FilePenLine], ['Total revenue (PKR)', `PKR ${Number(totals.totalRevenue ?? 0).toLocaleString()}`, CreditCard], ['Pending approvals', totals.pendingUsers, ShieldCheck], ['Active accounts', totals.activeUsers, ShieldCheck], ['Legal laws', totals.statutes, BookOpen], ['Dictionary terms', totals.dictionaryTerms, BookOpen], ['Active draft templates', totals.draftTemplates, FilePenLine],
    ].map(([label, value, Icon]) => <div key={label} className="rounded-xl border border-gray-200 bg-white p-5"><div className="flex items-center justify-between"><span className="text-sm text-gray-500">{label}</span><Icon size={18} className="text-gray-500" /></div><p className="mt-3 text-3xl font-bold text-slate-900">{value ?? 0}</p>{label === 'Active accounts' && <p className="mt-1 text-xs text-slate-500">{totals.suspendedUsers ?? 0} suspended</p>}</div>)}</section>
    <section className="grid gap-5 xl:grid-cols-2"><div className="rounded-xl border border-gray-200 bg-white p-5"><div className="mb-4 flex items-center justify-between"><div><h2 className="font-bold">New account registrations</h2><p className="mt-1 text-xs text-gray-500">Last 30 days</p></div><ChartNoAxesCombined size={18} className="text-gray-500" /></div><div className="flex h-36 items-end gap-1 border-b border-gray-100 px-1">{(data?.signups || []).map((day) => <div key={day._id} className="group relative flex h-full flex-1 items-end" title={`${day._id}: ${day.count}`}><div className="w-full rounded-t bg-gray-800" style={{ height: `${Math.max(4, (day.count / max) * 100)}%` }} /></div>)}</div><div className="mt-2 flex justify-between text-[10px] text-gray-400"><span>{data?.signups?.[0]?._id || 'No registrations'}</span><span>{data?.signups?.at(-1)?._id || ''}</span></div></div>
      <div className="rounded-xl border border-gray-200 bg-white p-5"><h2 className="mb-3 font-bold">Recent platform activity</h2>{data?.recentActivity?.length ? <div className="divide-y divide-gray-100">{data.recentActivity.slice(0, 5).map((entry) => <div className="flex items-start justify-between gap-3 py-3" key={entry._id}><div><p className="text-sm font-semibold">{entry.action.replaceAll('.', ' ')}</p><p className="mt-0.5 text-xs text-gray-500">{entry.actorName} · {entry.details || entry.targetType}</p></div><span className="shrink-0 text-xs text-gray-400">{dateLabel(entry.createdAt)}</span></div>)}</div> : <p className="py-8 text-center text-sm text-gray-500">No admin actions recorded yet.</p>}</div></section>
    <div className="flex flex-wrap gap-2">{[['users', 'Manage users'], ['cases', 'Manage all cases'], ['statutes', 'Manage legal laws'], ['dictionary', 'Manage dictionary'], ['draft-templates', 'Manage draft templates'], ['packages', 'Manage packages']].map(([id, label]) => <button className={secondaryClass} key={id} onClick={() => onNavigate(id)}>{label} →</button>)}</div>
  </div>;
}

function ApprovalsTable({ items, onApprove, onReject }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table className="w-full min-w-[780px] text-left text-sm">
        <thead className="bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            {['User', 'Profession', 'Organization', 'Email Verified', 'Registered', 'Actions'].map((h) => (
              <th className="px-4 py-3" key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((item) => (
            <tr key={item._id}>
              <td className="px-4 py-3">
                <p className="font-semibold text-black">{item.fullName}</p>
                <p className="text-xs text-gray-500">{item.email}</p>
              </td>
              <td className="px-4 py-3">{professionLabel(item.profession)}</td>
              <td className="px-4 py-3 text-gray-600">{item.organization || '—'}</td>
              <td className="px-4 py-3">
                <span className="inline-flex rounded-full bg-green-100 px-2.5 py-0.5 text-xs font-semibold text-green-800">
                  Verified
                </span>
              </td>
              <td className="px-4 py-3 text-gray-500">{dateLabel(item.createdAt)}</td>
              <td className="px-4 py-3">
                <div className="flex gap-2">
                  <button
                    type="button"
                    className={buttonClass}
                    onClick={() => onApprove(item)}
                  >
                    Approve (+25 credits)
                  </button>
                  <button
                    type="button"
                    className="rounded-lg border border-red-200 px-3 py-2 text-xs font-semibold text-red-700 hover:bg-red-50"
                    onClick={() => onReject(item)}
                  >
                    Reject
                  </button>
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
      {!items.length && <Empty text="No accounts awaiting approval." />}
    </div>
  );
}

function UsersTable({ items, selected, onToggle, onToggleAll, onSave, onView, onAssignPlan, onAddCredits, onToggleActive, onDelete, currentUserId }) {
  const [drafts, setDrafts] = useState({});
  const update = (item, change) => setDrafts((current) => ({ ...current, [item._id]: { ...(current[item._id] || item), ...change } }));
  const clearDraft = (id) => setDrafts((current) => { const next = { ...current }; delete next[id]; return next; });
  const selectable = items.filter((item) => item._id !== currentUserId);
  return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[1220px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select users" checked={selectable.length > 0 && selectable.every((item) => selected.includes(item._id))} onChange={(e) => onToggleAll(selectable, e.target.checked)} /></th>{['User', 'Profession', 'Approval', 'Role', 'Credits', 'Plan & Expiry', 'Status', 'Joined', 'Actions'].map((x) => <th className="px-4 py-3" key={x}>{x}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{items.map((item) => { const row = drafts[item._id] || item; const changed = Boolean(drafts[item._id]); const planLabel = item.subscription?.plan || item.subscriptionPackageName || item.plan || 'Free'; const subStatus = item.subscription?.status || item.subscriptionStatus || 'none'; const subExpiry = item.subscription?.endDate || item.subscriptionEndsAt || item.planExpiry; return <tr key={item._id}><td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${item.email}`} checked={selected.includes(item._id)} disabled={item._id === currentUserId} onChange={() => onToggle(item._id)} /></td><td className="px-4 py-3"><p className="font-semibold">{item.fullName}</p><p className="text-xs text-gray-500">{item.email}</p></td><td className="px-4 py-3">{professionLabel(item.profession)}{item.organization && <p className="text-xs text-gray-500">{item.organization}</p>}</td><td className="px-4 py-3"><select className={`${inputClass} min-w-32`} value={row.approvalStatus || 'approved'} onChange={(e) => update(item, { approvalStatus: e.target.value })}><option value="pending_email">Pending Email</option><option value="pending_approval">Pending Approval</option><option value="approved">Approved</option><option value="rejected">Rejected</option></select></td><td className="px-4 py-3"><select className={`${inputClass} min-w-24`} value={row.role} onChange={(e) => update(item, { role: e.target.value })} disabled={item._id === currentUserId}><option value="user">User</option><option value="admin">Admin</option></select></td><td className="px-4 py-3"><div className="flex items-center gap-1"><input className={`${inputClass} w-20`} type="number" min="0" value={row.credits ?? 0} onChange={(e) => update(item, { credits: Number(e.target.value) })} /><button type="button" onClick={() => onAddCredits(item, 25)} className="rounded border border-gray-300 px-1.5 py-1 text-xs font-semibold hover:bg-gray-100" title="Add 25 credits">+25</button><button type="button" onClick={() => onAddCredits(item, 100)} className="rounded border border-gray-300 px-1.5 py-1 text-xs font-semibold hover:bg-gray-100" title="Add 100 credits">+100</button></div></td><td className="px-4 py-3"><span className="font-medium">{planLabel}</span><p className="text-xs capitalize text-gray-500">{subStatus}{subExpiry ? ` · ${dateLabel(subExpiry)}` : ''}</p></td><td className="px-4 py-3"><button type="button" disabled={item._id === currentUserId} onClick={() => update(item, { isActive: row.isActive === false })} className={`rounded-full px-2.5 py-1 text-xs font-semibold ${row.isActive === false ? 'bg-red-100 text-red-700 hover:bg-red-200' : 'bg-green-100 text-green-800 hover:bg-green-200'} disabled:opacity-50`} title="Toggle active status (click Save to persist)">{row.isActive === false ? 'Suspended' : 'Active'}</button></td><td className="px-4 py-3 text-gray-500">{dateLabel(item.createdAt)}</td><td className="px-4 py-3"><div className="flex flex-wrap gap-1.5"><button className={secondaryClass} onClick={() => onAssignPlan(item)}><Package size={14} /> Assign Plan</button><button className={secondaryClass} onClick={() => onView(item)}><Eye size={14} /> Details</button><button className={secondaryClass} disabled={!changed} onClick={async () => { try { await onSave(item, { approvalStatus: row.approvalStatus || 'approved', role: row.role, credits: Number(row.credits), isActive: row.isActive !== false }); clearDraft(item._id); } catch {} }}><Pencil size={14} /> Save</button><button className="rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50 disabled:cursor-not-allowed disabled:opacity-40" disabled={item._id === currentUserId} onClick={() => onDelete(item)} aria-label={`Delete ${item.email}`} title="Delete user"><Trash2 size={15} /></button></div></td></tr>; })}</tbody></table>{!items.length && <Empty text="No users found." />}</div>;
}

function PaymentsTable({ items }) {
  const apiBase = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
  const resolveUrl = (url) => (!url ? '' : url.startsWith('http') ? url : `${apiBase}${url}`);
  return (
    <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white">
      <table className="w-full min-w-[880px] text-left text-sm">
        <thead className="bg-gray-50 text-xs uppercase text-gray-500">
          <tr>
            {['User', 'Amount', 'Plan', 'Gateway', 'Status', 'Date', 'Screenshot', 'Note / Tx ID'].map((h) => (
              <th className="px-4 py-3" key={h}>{h}</th>
            ))}
          </tr>
        </thead>
        <tbody className="divide-y divide-gray-100">
          {items.map((p) => {
            const imgUrl = resolveUrl(p.screenshotUrl);
            return (
              <tr key={p._id}>
                <td className="px-4 py-3">
                  <p className="font-semibold text-black">{p.userId?.fullName || 'User'}</p>
                  <p className="text-xs text-gray-500">{p.userId?.email || String(p.userId || '')}</p>
                </td>
                <td className="px-4 py-3 font-semibold">{p.amount > 0 ? `${p.currency || 'PKR'} ${Number(p.amount).toLocaleString()}` : 'PKR 0'}</td>
                <td className="px-4 py-3 font-semibold">{p.plan}</td>
                <td className="px-4 py-3 capitalize">{p.gateway}</td>
                <td className="px-4 py-3">
                  <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${p.status === 'success' ? 'bg-green-100 text-green-800' : p.status === 'failed' ? 'bg-red-100 text-red-800' : 'bg-gray-100 text-gray-700'}`}>
                    {p.status}
                  </span>
                </td>
                <td className="px-4 py-3 text-gray-500">{p.createdAt ? new Date(p.createdAt).toLocaleString() : '—'}</td>
                <td className="px-4 py-3">
                  {imgUrl ? (
                    <a href={imgUrl} target="_blank" rel="noreferrer" className="inline-flex items-center gap-2 text-xs font-semibold text-black underline hover:text-gray-700">
                      <img src={imgUrl} alt="Payment receipt" className="h-9 w-9 rounded border border-gray-200 object-cover" />
                      View
                    </a>
                  ) : (
                    <span className="text-xs text-gray-400">—</span>
                  )}
                </td>
                <td className="px-4 py-3 text-xs text-gray-500">{p.note || p.transactionId || '—'}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!items.length && <Empty text="No payment records found." />}
    </div>
  );
}

function AddPaymentModal({ onClose, onCreated }) {
  const [users, setUsers] = useState([]);
  const [packages, setPackages] = useState([]);
  const [loading, setLoading] = useState(true);
  const [userId, setUserId] = useState('');
  const [plan, setPlan] = useState('');
  const [amount, setAmount] = useState('');
  const [credits, setCredits] = useState('');
  const [note, setNote] = useState('');
  const [screenshot, setScreenshot] = useState(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    Promise.all([
      axios.get('/api/admin/users', { params: { limit: 100 } }),
      axios.get('/api/admin/packages'),
    ])
      .then(([uRes, pRes]) => {
        if (!active) return;
        const userList = uRes.data?.data || [];
        const pkgList = pRes.data?.data || [];
        setUsers(userList);
        setPackages(pkgList);
        if (userList[0]) setUserId(userList[0]._id);
        const firstPkg = pkgList.find((p) => p.isActive !== false) || pkgList[0];
        if (firstPkg) {
          setPlan(firstPkg.name);
          setAmount(String(firstPkg.price ?? 0));
          setCredits(String(firstPkg.credits ?? 0));
        }
      })
      .catch(() => {
        if (active) setError('Failed to load users or packages.');
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => { active = false; };
  }, []);

  const handlePlanChange = (nextPlan) => {
    setPlan(nextPlan);
    const matched = packages.find((p) => p.name === nextPlan);
    if (matched) {
      setAmount(String(matched.price ?? 0));
      setCredits(String(matched.credits ?? 0));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userId) { setError('Please select a user.'); return; }
    setSaving(true);
    setError('');
    try {
      const formData = new FormData();
      formData.append('userId', userId);
      formData.append('amount', amount || '0');
      formData.append('plan', plan || 'Pro');
      formData.append('credits', credits || '0');
      formData.append('note', note);
      if (screenshot) formData.append('screenshot', screenshot);
      const res = await axios.post('/api/admin/payments/add', formData, {
        headers: { 'Content-Type': 'multipart/form-data' },
      });
      onCreated(res.data?.message || 'Payment added successfully.');
    } catch (err) {
      setError(err.response?.data?.message || 'Failed to record payment.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title="Add Manual Payment" onClose={onClose}>
      {loading ? (
        <div className="flex items-center justify-center py-8 text-sm text-gray-500">
          <LoaderCircle size={16} className="mr-2 animate-spin" /> Loading users &amp; packages...
        </div>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          <Field label="User *">
            <select className={inputClass} value={userId} onChange={(e) => setUserId(e.target.value)} required>
              {users.map((u) => (
                <option key={u._id} value={u._id}>{u.fullName} ({u.email})</option>
              ))}
            </select>
          </Field>
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Plan *">
              <select className={inputClass} value={plan} onChange={(e) => handlePlanChange(e.target.value)} required>
                {packages.map((pkg) => (
                  <option key={pkg._id} value={pkg.name}>{pkg.name}</option>
                ))}
                {!packages.length && <option value="Pro">Pro</option>}
              </select>
            </Field>
            <Field label="Amount (PKR) *">
              <input className={inputClass} type="number" min="0" step="0.01" required value={amount} onChange={(e) => setAmount(e.target.value)} />
            </Field>
            <Field label="Credits to Assign *">
              <input className={inputClass} type="number" min="0" required value={credits} onChange={(e) => setCredits(e.target.value)} />
            </Field>
          </div>
          <Field label="Payment Screenshot (Image)">
            <input className={inputClass} type="file" accept="image/*" onChange={(e) => setScreenshot(e.target.files?.[0] || null)} />
          </Field>
          <Field label="Note">
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="e.g., Bank transfer / JazzCash / Easypaisa ref" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryClass} onClick={onClose}>Cancel</button>
            <button type="submit" className={buttonClass} disabled={saving}>
              {saving && <LoaderCircle size={15} className="animate-spin" />}
              Submit Payment
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function BulkAssignPlanModal({ userIds, onClose, onAssigned }) {
  const [packages, setPackages] = useState([]);
  const [loadingPackages, setLoadingPackages] = useState(true);
  const [plan, setPlan] = useState('');
  const [credits, setCredits] = useState('200');
  const [durationDays, setDurationDays] = useState('30');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    let active = true;
    axios.get('/api/admin/packages')
      .then((res) => {
        if (!active) return;
        const activeList = (res.data?.data || []).filter((pkg) => pkg.isActive !== false);
        setPackages(activeList);
        const defaultPkg = activeList.find((p) => p.name.toLowerCase() === 'pro') || activeList[0];
        if (defaultPkg) {
          setPlan(defaultPkg.name);
          setCredits(String(defaultPkg.credits ?? 0));
          setDurationDays(String(defaultPkg.durationDays || (defaultPkg.billingPeriod === 'year' ? 365 : 30)));
        }
      })
      .catch(() => {
        if (active) setError('Could not load active packages.');
      })
      .finally(() => {
        if (active) setLoadingPackages(false);
      });
    return () => { active = false; };
  }, []);

  const handlePlanSelect = (nextPlan) => {
    setPlan(nextPlan);
    const matched = packages.find((p) => p.name === nextPlan);
    if (matched) {
      setCredits(String(matched.credits ?? 0));
      setDurationDays(String(matched.durationDays || (matched.billingPeriod === 'year' ? 365 : 30)));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!plan || !userIds.length) return;
    setSaving(true);
    setError('');
    try {
      const res = await axios.post('/api/admin/users/bulk-plan', {
        userIds,
        plan,
        credits: Number(credits),
        durationDays: Number(durationDays),
      });
      const assignedCount = res.data?.data?.assignedCount ?? userIds.length;
      onAssigned(assignedCount);
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk plan assignment failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Bulk Assign Plan (${userIds.length} user${userIds.length === 1 ? '' : 's'})`} onClose={onClose}>
      {loadingPackages ? (
        <div className="flex items-center justify-center py-8 text-sm text-gray-500">
          <LoaderCircle size={16} className="mr-2 animate-spin" /> Loading active packages...
        </div>
      ) : packages.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-600">
          No active packages found. Create an active package in Packages &amp; Pricing first.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Plan *">
              <select className={inputClass} value={plan} onChange={(e) => handlePlanSelect(e.target.value)} required>
                {packages.map((pkg) => (
                  <option key={pkg._id} value={pkg.name}>
                    {pkg.name} ({pkg.currency || 'PKR'} {Number(pkg.price).toLocaleString()})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Credits *">
              <input className={inputClass} type="number" min="0" required value={credits} onChange={(e) => setCredits(e.target.value)} />
            </Field>
            <Field label="Duration (days) *">
              <input className={inputClass} type="number" min="1" required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} />
            </Field>
          </div>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryClass} onClick={onClose}>Cancel</button>
            <button type="submit" className={buttonClass} disabled={saving}>
              {saving && <LoaderCircle size={15} className="animate-spin" />}
              Confirm Assign
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function BulkAddCreditsModal({ userIds, onClose, onUpdated }) {
  const [delta, setDelta] = useState('50');
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!userIds.length) return;
    setSaving(true);
    setError('');
    try {
      const res = await axios.post('/api/admin/users/bulk-credits', {
        userIds,
        delta: Number(delta),
      });
      onUpdated(res.data?.message || `Credits updated for ${res.data?.data?.updatedCount ?? userIds.length} users.`);
    } catch (err) {
      setError(err.response?.data?.message || 'Bulk credits update failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Bulk Add Credits (${userIds.length} user${userIds.length === 1 ? '' : 's'})`} onClose={onClose}>
      <form onSubmit={handleSubmit} className="space-y-4">
        {error && <p className="rounded-lg border border-red-200 bg-red-50 px-3 py-2 text-xs text-red-700">{error}</p>}
        <Field label="Credits Delta (positive to add, negative to deduct) *">
          <input className={inputClass} type="number" required value={delta} onChange={(e) => setDelta(e.target.value)} />
        </Field>
        <div className="flex justify-end gap-2 pt-2">
          <button type="button" className={secondaryClass} onClick={onClose}>Cancel</button>
          <button type="submit" className={buttonClass} disabled={saving}>
            {saving && <LoaderCircle size={15} className="animate-spin" />}
            Apply Credits
          </button>
        </div>
      </form>
    </Modal>
  );
}

function AssignPlanModal({ user, onClose, onSubmit }) {
  const [packages, setPackages] = useState([]);
  const [loadingPackages, setLoadingPackages] = useState(true);
  const [plan, setPlan] = useState('');
  const [credits, setCredits] = useState('200');
  const [durationDays, setDurationDays] = useState('30');
  const [addToExisting, setAddToExisting] = useState(false);
  const [note, setNote] = useState('');
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    let active = true;
    const fetchPackages = async () => {
      try {
        const res = await axios.get('/api/admin/packages');
        if (!active) return;
        const activeList = (res.data?.data || []).filter((pkg) => pkg.isActive !== false);
        setPackages(activeList);
        const defaultPkg = activeList.find((p) => p.name.toLowerCase() === 'pro') || activeList[0];
        if (defaultPkg) {
          setPlan(defaultPkg.name);
          setCredits(String(defaultPkg.credits ?? 0));
          setDurationDays(String(defaultPkg.durationDays ?? (defaultPkg.billingPeriod === 'year' ? 365 : defaultPkg.billingPeriod === 'month' ? 30 : 0)));
        }
      } catch {
        // fallback handled by empty state
      } finally {
        if (active) setLoadingPackages(false);
      }
    };
    fetchPackages();
    return () => { active = false; };
  }, []);

  const handlePlanSelect = (nextPlan) => {
    setPlan(nextPlan);
    const matched = packages.find((p) => p.name === nextPlan);
    if (matched) {
      setCredits(String(matched.credits ?? 0));
      setDurationDays(String(matched.durationDays ?? (matched.billingPeriod === 'year' ? 365 : matched.billingPeriod === 'month' ? 30 : 0)));
    }
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (!plan) return;
    setSaving(true);
    try {
      await onSubmit({
        plan,
        credits: Number(credits),
        durationDays: Number(durationDays),
        addToExisting,
        note,
      });
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal title={`Assign Plan — ${user.fullName || user.email}`} onClose={onClose}>
      {loadingPackages ? (
        <div className="flex items-center justify-center py-8 text-sm text-gray-500">
          <LoaderCircle size={16} className="mr-2 animate-spin" /> Loading active packages...
        </div>
      ) : packages.length === 0 ? (
        <p className="py-6 text-center text-sm text-gray-600">
          No active packages found. Create an active package in Packages &amp; Pricing first.
        </p>
      ) : (
        <form onSubmit={handleSubmit} className="space-y-4">
          <div className="grid gap-4 sm:grid-cols-3">
            <Field label="Plan">
              <select className={inputClass} value={plan} onChange={(e) => handlePlanSelect(e.target.value)}>
                {packages.map((pkg) => (
                  <option key={pkg._id} value={pkg.name}>
                    {pkg.name} ({pkg.currency || 'PKR'} {Number(pkg.price).toLocaleString()})
                  </option>
                ))}
              </select>
            </Field>
            <Field label="Credits">
              <input className={inputClass} type="number" min="0" required value={credits} onChange={(e) => setCredits(e.target.value)} />
            </Field>
            <Field label="Duration (days)">
              <input className={inputClass} type="number" min="0" required value={durationDays} onChange={(e) => setDurationDays(e.target.value)} />
            </Field>
          </div>
          <label className="flex items-center gap-2 text-xs font-medium text-gray-700">
            <input type="checkbox" checked={addToExisting} onChange={(e) => setAddToExisting(e.target.checked)} />
            Add to existing credits (current balance: {user.credits ?? 0}) instead of overwriting
          </label>
          <Field label="Admin Note (optional)">
            <input className={inputClass} value={note} onChange={(e) => setNote(e.target.value)} placeholder="Admin assigned" />
          </Field>
          <div className="flex justify-end gap-2 pt-2">
            <button type="button" className={secondaryClass} onClick={onClose}>Cancel</button>
            <button type="submit" className={buttonClass} disabled={saving}>
              {saving && <LoaderCircle size={15} className="animate-spin" />}
              Save
            </button>
          </div>
        </form>
      )}
    </Modal>
  );
}

function CasesTable({ items, selected, onToggle, onToggleAll, onEdit, onDelete }) { return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select cases" checked={items.length > 0 && items.every((item) => selected.includes(item._id))} onChange={(e) => onToggleAll(items, e.target.checked)} /></th>{['Case', 'Court', 'Citation', 'Updated', 'Actions'].map((x) => <th className="px-4 py-3" key={x}>{x}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{items.map((item) => <tr key={item._id}><td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${item.caseTitle}`} checked={selected.includes(item._id)} onChange={() => onToggle(item._id)} /></td><td className="max-w-sm px-4 py-3 font-semibold">{item.caseTitle}</td><td className="px-4 py-3">{item.courtName}</td><td className="px-4 py-3 text-gray-500">{item.citation || '—'}</td><td className="px-4 py-3 text-gray-500">{dateLabel(item.updatedAt)}</td><td className="px-4 py-3"><RowActions item={item} onEdit={onEdit} onDelete={onDelete} /></td></tr>)}</tbody></table>{!items.length && <Empty text="No legal cases found." />}</div>; }
function StatutesTable({ items, selected, onToggle, onToggleAll, onEdit, onDelete }) { return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[700px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select statutes" checked={items.length > 0 && items.every((item) => selected.includes(item._id))} onChange={(e) => onToggleAll(items, e.target.checked)} /></th>{['Provision', 'Act', 'Title', 'Category', 'Actions'].map((x) => <th className="px-4 py-3" key={x}>{x}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{items.map((item) => <tr key={item._id}><td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${item.sectionNumber}`} checked={selected.includes(item._id)} onChange={() => onToggle(item._id)} /></td><td className="px-4 py-3 font-semibold">{item.sectionNumber}</td><td className="px-4 py-3">{item.actName}</td><td className="max-w-sm px-4 py-3 text-gray-600">{item.title || '—'}</td><td className="px-4 py-3">{item.category}</td><td className="px-4 py-3"><RowActions item={item} onEdit={onEdit} onDelete={onDelete} /></td></tr>)}</tbody></table>{!items.length && <Empty text="No statutes found." />}</div>; }
function DictionaryTable({ items, selected, onToggle, onToggleAll, onEdit, onDelete }) { return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[780px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select dictionary terms" checked={items.length > 0 && items.every((item) => selected.includes(item._id))} onChange={(event) => onToggleAll(items, event.target.checked)} /></th>{['Term', 'Category', 'English definition', 'Urdu explanation', 'Actions'].map((heading) => <th className="px-4 py-3" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{items.map((item) => <tr key={item._id}><td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${item.term}`} checked={selected.includes(item._id)} onChange={() => onToggle(item._id)} /></td><td className="px-4 py-3 font-semibold">{item.term}</td><td className="px-4 py-3">{item.category}</td><td className="max-w-xs px-4 py-3 text-gray-600">{item.englishDefinition}</td><td className="max-w-xs px-4 py-3 text-gray-600" dir="rtl">{item.urduExplanation}</td><td className="px-4 py-3"><RowActions item={item} onEdit={onEdit} onDelete={onDelete} /></td></tr>)}</tbody></table>{!items.length && <Empty text="No dictionary terms found." />}</div>; }
function TemplatesTable({ items, selected, onToggle, onToggleAll, onEdit, onDelete }) { return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[720px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select templates" checked={items.length > 0 && items.every((item) => selected.includes(item._id))} onChange={(event) => onToggleAll(items, event.target.checked)} /></th>{['Template', 'Description', 'Status', 'Updated', 'Actions'].map((heading) => <th className="px-4 py-3" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{items.map((item) => <tr key={item._id}><td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${item.name}`} checked={selected.includes(item._id)} onChange={() => onToggle(item._id)} /></td><td className="px-4 py-3 font-semibold">{item.name}</td><td className="max-w-sm px-4 py-3 text-gray-600">{item.description || '—'}</td><td className="px-4 py-3">{item.isActive ? 'Available to users' : 'Inactive'}</td><td className="px-4 py-3 text-gray-500">{dateLabel(item.updatedAt)}</td><td className="px-4 py-3"><RowActions item={{ ...item, name: item.name }} onEdit={onEdit} onDelete={onDelete} /></td></tr>)}</tbody></table>{!items.length && <Empty text="No extra draft templates yet." />}</div>; }
function PackagesTable({ items, selected, onToggle, onToggleAll, onEdit, onDelete, pricingOnly }) { return <section className="space-y-3">{pricingOnly && <div><h2 className="text-lg font-bold">Package Pricing</h2><p className="text-sm text-gray-600">Manage package allowances and pricing here. Search by package name or exact price.</p></div>}<div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[800px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr><th className="w-10 px-4 py-3"><input type="checkbox" aria-label="Select packages" checked={items.length > 0 && items.every((item) => selected.includes(item._id))} onChange={(e) => onToggleAll(items, e.target.checked)} /></th>{['Package', 'Category', 'Credits / tokens', 'Price', 'Billing', 'Status', 'Actions'].map((x) => <th className="px-4 py-3" key={x}>{x}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{items.map((item) => <tr key={item._id}><td className="px-4 py-3"><input type="checkbox" aria-label={`Select ${item.name}`} checked={selected.includes(item._id)} onChange={() => onToggle(item._id)} /></td><td className="px-4 py-3 font-semibold">{item.name}<p className="text-xs font-normal text-gray-500">{item.description}</p></td><td className="px-4 py-3">{categoryLabel(item.category || 'general')}</td><td className="px-4 py-3">{item.credits}</td><td className="px-4 py-3 font-semibold">{item.currency} {Number(item.price).toLocaleString()}</td><td className="px-4 py-3">{item.billingPeriod}</td><td className="px-4 py-3">{item.isActive ? 'Active' : 'Inactive'}</td><td className="px-4 py-3"><RowActions item={item} onEdit={onEdit} onDelete={onDelete} /></td></tr>)}</tbody></table>{!items.length && <Empty text="No packages found." />}</div></section>; }

function CategoryFilter({ value, onChange, label, includeGeneral = true }) { return <select className={`${inputClass} sm:w-52`} value={value} onChange={(event) => onChange(event.target.value)} aria-label={label}><option value="">All categories</option>{includeGeneral && <option value="general">General</option>}<option value="advocate">Advocate</option><option value="lawyer">Lawyer</option><option value="legal_researcher">Legal researcher</option><option value="law_student">Law student</option><option value="law_firm">Law firm</option><option value="other">Other</option></select>; }

function PackageUsersSearch({ onView, refreshKey }) {
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState('');
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [hasSearched, setHasSearched] = useState(false);
  const requestId = useRef(0);
  const findUsers = useCallback(async (event) => {
    event?.preventDefault();
    const currentRequest = ++requestId.current;
    setLoading(true); setError(''); setHasSearched(true);
    try {
      const response = await axios.get('/api/admin/users', { params: { q: search.trim() || undefined, profession: category || undefined, limit: 100 } });
      if (currentRequest === requestId.current) setUsers(response.data.data || []);
    } catch (requestError) {
      if (currentRequest === requestId.current) setError(requestError.response?.data?.message || 'Could not search users.');
    } finally {
      if (currentRequest === requestId.current) setLoading(false);
    }
  }, [search, category]);
  useEffect(() => {
    if (!search.trim() && !category) {
      if (hasSearched) { setUsers([]); setHasSearched(false); }
      return undefined;
    }
    const timer = window.setTimeout(() => findUsers(), 300);
    return () => window.clearTimeout(timer);
  }, [search, category, findUsers]);
  useEffect(() => { if (refreshKey && hasSearched) findUsers(); }, [refreshKey, hasSearched, findUsers]);
  return <section className="space-y-4 rounded-xl border border-gray-200 bg-white p-5"><div><h2 className="text-lg font-bold">Find a user’s package</h2><p className="text-sm text-gray-600">Search by user name or email, filter by profession, then open the profile to review or update the package.</p></div><form onSubmit={findUsers} className="flex flex-col gap-2 sm:flex-row"><input className={inputClass} value={search} onChange={(event) => setSearch(event.target.value)} placeholder="Search user name or email…" /><CategoryFilter value={category} onChange={setCategory} label="Filter users by profession" includeGeneral={false} /><button className={buttonClass} disabled={loading}><Search size={15} />{loading ? 'Searching…' : 'Search users'}</button></form>{error && <p role="alert" className="text-sm text-red-700">{error}</p>}{users.length > 0 && <div className="overflow-x-auto"><table className="w-full min-w-[750px] text-left text-sm"><thead className="border-b text-xs uppercase text-gray-500"><tr>{['User', 'Profession', 'Current package', 'Expires', 'Credits remaining', 'Actions'].map((heading) => <th className="px-3 py-2" key={heading}>{heading}</th>)}</tr></thead><tbody className="divide-y">{users.map((entry) => <tr key={entry._id}><td className="px-3 py-3"><span className="font-semibold">{entry.fullName}</span><span className="block text-xs text-gray-500">{entry.email}</span></td><td className="px-3 py-3">{professionLabel(entry.profession)}</td><td className="px-3 py-3">{entry.subscriptionPackageId?.name || entry.subscriptionPackageName || 'Free'}</td><td className="px-3 py-3">{expiryLabel(entry.subscriptionEndsAt)}</td><td className="px-3 py-3">{entry.credits ?? 0}</td><td className="px-3 py-3"><button className={secondaryClass} onClick={() => onView(entry)}><Eye size={14} />Details / Update</button></td></tr>)}</tbody></table></div>}{!users.length && !loading && <p className="text-sm text-gray-500">{hasSearched ? 'No users found. Try another name, email, or profession.' : 'Start typing a name or email to find a user’s package.'}</p>}<p className="rounded-lg bg-amber-50 p-3 text-xs text-amber-900">The app currently stores remaining credits, but it does not yet debit AI requests. The usage figure is the recorded credit allowance minus the current balance, not the model provider’s exact token count.</p></section>;
}

function expiryLabel(date) { if (!date) return 'No expiry set'; const days = Math.ceil((new Date(date).getTime() - Date.now()) / 86400000); return days < 0 ? `Expired ${Math.abs(days)} days ago` : `${days} days left`; }
function AuditTable({ items }) { return <div className="overflow-x-auto rounded-xl border border-gray-200 bg-white"><table className="w-full min-w-[650px] text-left text-sm"><thead className="bg-gray-50 text-xs uppercase text-gray-500"><tr>{['When', 'Administrator', 'Action', 'Target', 'Details'].map((x) => <th className="px-4 py-3" key={x}>{x}</th>)}</tr></thead><tbody className="divide-y divide-gray-100">{items.map((item) => <tr key={item._id}><td className="whitespace-nowrap px-4 py-3 text-gray-500">{item.createdAt ? new Date(item.createdAt).toLocaleString() : '—'}</td><td className="px-4 py-3 font-medium">{item.actorName || 'Admin'}</td><td className="px-4 py-3">{item.action}</td><td className="px-4 py-3">{item.targetType}</td><td className="max-w-sm px-4 py-3 text-gray-500">{item.details || item.targetId || '—'}</td></tr>)}</tbody></table>{!items.length && <Empty text="No audit entries yet. Admin changes will appear here." />}</div>; }
function RowActions({ item, onEdit, onDelete, allowDelete = true }) { return <div className="flex gap-2"><button className={secondaryClass} onClick={() => onEdit(item)} aria-label="Edit"><Pencil size={14} /> Edit</button>{allowDelete && <button className="rounded-lg border border-red-200 p-2 text-red-700 hover:bg-red-50" onClick={() => onDelete(item)} aria-label="Delete"><Trash2 size={15} /></button>}</div>; }
function Empty({ text }) { return <p className="px-4 py-10 text-center text-sm text-gray-500">{text}</p>; }
function FormActions({ onClose, saving }) { return <div className="mt-5 flex justify-end gap-2"><button type="button" className={secondaryClass} onClick={onClose}>Cancel</button><button className={buttonClass} disabled={saving}>{saving && <LoaderCircle size={15} className="animate-spin" />}Save</button></div>; }

function CaseForm({ value, onSubmit, onCancel, saving }) { return <form onSubmit={onSubmit}><div className="grid gap-4 sm:grid-cols-2">
  <Field label="Case title *" className="sm:col-span-2"><input name="caseTitle" required defaultValue={value.caseTitle || ''} className={inputClass} /></Field><Field label="Court *"><input name="courtName" required defaultValue={value.courtName || ''} className={inputClass} /></Field><Field label="Citation"><input name="citation" defaultValue={value.citation || ''} className={inputClass} /></Field><Field label="Judge(s)"><input name="judgeNames" defaultValue={value.judgeNames || ''} className={inputClass} /></Field><Field label="Case type"><input name="caseType" defaultValue={value.caseType || 'General'} className={inputClass} /></Field><Field label="Decision date"><input type="date" name="decisionDate" defaultValue={value.decisionDate ? new Date(value.decisionDate).toISOString().slice(0, 10) : ''} className={inputClass} /></Field><Field label="Keywords (comma separated)"><input name="keywords" defaultValue={(value.keywords || []).join(', ')} className={inputClass} /></Field><Field label="Summary *" className="sm:col-span-2"><textarea name="summary" required rows="4" defaultValue={value.summary || ''} className={inputClass} /></Field><Field label="Full text" className="sm:col-span-2"><textarea name="fullText" rows="5" defaultValue={value.fullText || ''} className={inputClass} /></Field><Field label="Verdict" className="sm:col-span-2"><textarea name="verdict" rows="2" defaultValue={value.verdict || ''} className={inputClass} /></Field>
  </div><FormActions onClose={onCancel} saving={saving} /></form>; }
function StatuteForm({ value, onSubmit, onCancel, saving }) { return <form onSubmit={onSubmit}><div className="grid gap-4 sm:grid-cols-2"><Field label="Act name *"><input name="actName" required defaultValue={value.actName || ''} className={inputClass} /></Field><Field label="Section / article *"><input name="sectionNumber" required defaultValue={value.sectionNumber || ''} className={inputClass} /></Field><Field label="Title"><input name="title" defaultValue={value.title || ''} className={inputClass} /></Field><Field label="Category"><input name="category" defaultValue={value.category || 'General'} className={inputClass} /></Field><Field label="Keywords (comma separated)" className="sm:col-span-2"><input name="keywords" defaultValue={(value.keywords || []).join(', ')} className={inputClass} /></Field><Field label="Section text *" className="sm:col-span-2"><textarea name="sectionText" required rows="7" defaultValue={value.sectionText || ''} className={inputClass} /></Field></div><FormActions onClose={onCancel} saving={saving} /></form>; }
function DictionaryForm({ value, onSubmit, onCancel, saving }) { return <form onSubmit={onSubmit}><div className="grid gap-4 sm:grid-cols-2"><Field label="Legal term *"><input name="term" required defaultValue={value.term || ''} className={inputClass} /></Field><Field label="Category *"><select name="category" required defaultValue={value.category || 'General'} className={inputClass}>{['Criminal', 'Civil', 'Constitutional', 'Family', 'General'].map((category) => <option key={category}>{category}</option>)}</select></Field><Field label="English definition *" className="sm:col-span-2"><textarea name="englishDefinition" required rows="3" defaultValue={value.englishDefinition || ''} className={inputClass} /></Field><Field label="Urdu explanation *" className="sm:col-span-2"><textarea name="urduExplanation" required rows="4" dir="rtl" defaultValue={value.urduExplanation || ''} className={inputClass} /></Field><Field label="Example" className="sm:col-span-2"><textarea name="example" rows="2" defaultValue={value.example || ''} className={inputClass} /></Field><Field label="Related terms (separate with |)" className="sm:col-span-2"><input name="relatedTerms" defaultValue={(value.relatedTerms || []).join(' | ')} className={inputClass} /></Field></div><FormActions onClose={onCancel} saving={saving} /></form>; }
function DraftTemplateForm({ value, onSubmit, onCancel, saving }) { return <form onSubmit={onSubmit}><div className="space-y-4"><Field label="Template name *"><input name="name" required maxLength="100" defaultValue={value.name || ''} className={inputClass} /></Field><Field label="Description"><input name="description" defaultValue={value.description || ''} className={inputClass} /></Field><Field label="Drafting instructions / scaffold *"><textarea name="scaffold" required rows="12" maxLength="12000" defaultValue={value.scaffold || ''} placeholder="Describe the required document structure, headings, clauses, and placeholders..." className={inputClass} /></Field><Field label="Availability"><select name="isActive" defaultValue={String(value.isActive !== false)} className={inputClass}><option value="true">Available to users</option><option value="false">Inactive</option></select></Field></div><FormActions onClose={onCancel} saving={saving} /></form>; }
function PackageForm({ value, onSubmit, onCancel, saving }) { return <form onSubmit={onSubmit}><div className="grid gap-4 sm:grid-cols-2"><Field label="Package name *"><input name="name" required defaultValue={value.name || ''} className={inputClass} /></Field><Field label="Category"><select name="category" defaultValue={value.category || 'general'} className={inputClass}><option value="general">General</option><option value="advocate">Advocate</option><option value="lawyer">Lawyer</option><option value="legal_researcher">Legal researcher</option><option value="law_student">Law student</option><option value="law_firm">Law firm</option><option value="other">Other</option></select></Field><Field label="Credits / tokens *"><input name="credits" type="number" min="0" required defaultValue={value.credits ?? ''} className={inputClass} /></Field><Field label="Price *"><input name="price" type="number" min="0" step="0.01" required defaultValue={value.price ?? 0} className={inputClass} /></Field><Field label="Duration (days)"><input name="durationDays" type="number" min="0" defaultValue={value.durationDays ?? 30} className={inputClass} /></Field><Field label="Currency"><input name="currency" defaultValue={value.currency || 'PKR'} className={inputClass} /></Field><Field label="Billing period"><select name="billingPeriod" defaultValue={value.billingPeriod || 'month'} className={inputClass}><option value="month">Monthly</option><option value="year">Yearly</option><option value="one-time">One time</option></select></Field><Field label="Status"><select name="isActive" defaultValue={String(value.isActive !== false)} className={inputClass}><option value="true">Active</option><option value="false">Inactive</option></select></Field><Field label="Features (comma or newline separated)" className="sm:col-span-2"><textarea name="features" rows="2" defaultValue={(value.features || []).join('\n')} className={inputClass} /></Field><Field label="Description" className="sm:col-span-2"><textarea name="description" rows="2" defaultValue={value.description || ''} className={inputClass} /></Field></div><FormActions onClose={onCancel} saving={saving} /></form>; }

function UserDetailsModal({ user, packages, onClose, onSave }) {
  const existingPackageId = user.subscriptionPackageId?._id || user.subscriptionPackageId || '';
  const [profession, setProfession] = useState(user.profession || 'other');
  const [organization, setOrganization] = useState(user.organization || '');
  const [packageId, setPackageId] = useState(String(existingPackageId));
  const [status, setStatus] = useState(user.subscriptionStatus || 'free');
  const [startedAt, setStartedAt] = useState(user.subscriptionStartedAt ? new Date(user.subscriptionStartedAt).toISOString().slice(0, 10) : '');
  const [endsAt, setEndsAt] = useState(user.subscriptionEndsAt ? new Date(user.subscriptionEndsAt).toISOString().slice(0, 10) : '');
  const [saving, setSaving] = useState(false);
  const selectedPackage = packages.find((item) => item._id === packageId);
  const currentPackage = typeof user.subscriptionPackageId === 'object' ? user.subscriptionPackageId : null;
  const packageAllowance = currentPackage?.credits || selectedPackage?.credits || 0;
  const creditsUsed = Math.max(Number(user.creditsUsed || 0), Math.max(0, packageAllowance - Number(user.credits || 0)));
  const submit = async (event) => {
    event.preventDefault(); setSaving(true);
    try { await onSave({ _id: user._id, profession, organization, subscriptionPackageId: packageId, subscriptionStatus: packageId ? status : 'free', subscriptionStartedAt: packageId ? startedAt || null : null, subscriptionEndsAt: packageId ? endsAt || null : null }); }
    finally { setSaving(false); }
  };
  return <Modal title="User profile & subscription" onClose={onClose}>
    <div className="mb-5 grid gap-3 sm:grid-cols-2">
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4"><p className="text-xs text-gray-500">Full name</p><p className="mt-1 font-semibold">{user.fullName}</p></div>
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4"><p className="text-xs text-gray-500">Email address</p><p className="mt-1 break-all font-semibold">{user.email}</p></div>
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4"><p className="text-xs text-gray-500">Joined</p><p className="mt-1 font-semibold">{user.createdAt ? new Date(user.createdAt).toLocaleString() : '—'}</p></div>
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4"><p className="text-xs text-gray-500">Access / credits</p><p className="mt-1 font-semibold">{user.role} · {user.isActive === false ? 'Suspended' : 'Active'} · {user.credits ?? 0} credits · {user.casesCount ?? 0} cases</p></div>
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4"><p className="text-xs text-gray-500">Current package / expiry</p><p className="mt-1 font-semibold">{currentPackage?.name || user.subscriptionPackageName || 'Free'} · {expiryLabel(user.subscriptionEndsAt)}</p><p className="mt-1 text-xs text-gray-600">{currentPackage ? `${currentPackage.category || 'general'} · ${currentPackage.currency} ${Number(currentPackage.price).toLocaleString()} / ${currentPackage.billingPeriod}` : 'No paid package assigned'}</p></div>
      <div className="rounded-xl border border-gray-200 bg-gray-50 p-4"><p className="text-xs text-gray-500">Token / credit usage</p><p className="mt-1 font-semibold">{creditsUsed} used · {user.credits ?? 0} remaining</p><p className="mt-1 text-xs text-gray-600">Package allowance: {packageAllowance} credits</p></div>
    </div>
    <form onSubmit={submit} className="space-y-4">
      <h3 className="border-b pb-2 text-sm font-bold">Professional category</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Profession"><select className={inputClass} value={profession} onChange={(event) => setProfession(event.target.value)}><option value="advocate">Advocate</option><option value="lawyer">Lawyer</option><option value="legal_researcher">Legal researcher</option><option value="law_student">Law student</option><option value="law_firm">Law firm</option><option value="other">Other</option></select></Field>
        <Field label="Organization / firm"><input className={inputClass} value={organization} onChange={(event) => setOrganization(event.target.value)} /></Field>
      </div>
      <h3 className="border-b pb-2 pt-2 text-sm font-bold">Subscription details</h3>
      <div className="grid gap-4 sm:grid-cols-2">
        <Field label="Package"><select className={inputClass} value={packageId} onChange={(event) => { const id = event.target.value; setPackageId(id); setStatus(id ? 'active' : 'free'); if (id && !startedAt) setStartedAt(new Date().toISOString().slice(0, 10)); }}><option value="">Free / no package</option>{packages.map((item) => <option key={item._id} value={item._id} disabled={!item.isActive && String(item._id) !== String(existingPackageId)}>{item.name}{item.isActive ? '' : ' (inactive)'}</option>)}</select></Field>
        <Field label="Subscription status"><select className={inputClass} value={packageId ? status : 'free'} disabled={!packageId} onChange={(event) => setStatus(event.target.value)}><option value="free">Free</option><option value="active">Active</option><option value="expired">Expired</option><option value="cancelled">Cancelled</option></select></Field>
        <Field label="Started on"><input className={inputClass} type="date" value={startedAt} disabled={!packageId} onChange={(event) => setStartedAt(event.target.value)} /></Field>
        <Field label="Ends on (optional)"><input className={inputClass} type="date" value={endsAt} disabled={!packageId} onChange={(event) => setEndsAt(event.target.value)} /></Field>
      </div>
      {selectedPackage && <div className="rounded-lg border border-gray-200 bg-gray-50 p-3 text-sm"><span className="font-semibold">{selectedPackage.name}</span><span className="text-gray-600"> · {selectedPackage.category || 'general'} · {selectedPackage.credits} credits · {selectedPackage.currency} {Number(selectedPackage.price).toLocaleString()} / {selectedPackage.billingPeriod}{selectedPackage.description ? ` · ${selectedPackage.description}` : ''}</span></div>}
      <p className="rounded-lg bg-amber-50 p-3 text-xs leading-relaxed text-amber-900">Subscription assignment is currently managed by the administrator. Payment transactions are not connected to this panel.</p>
      <div className="flex justify-end gap-2"><button type="button" className={secondaryClass} onClick={onClose}>Close</button><button className={buttonClass} disabled={saving}>{saving && <LoaderCircle size={15} className="animate-spin" />}Save profile</button></div>
    </form>
  </Modal>;
}

function ImportForm({ resource, onImport, onCancel }) {
  const [file, setFile] = useState(null);
  const [mode, setMode] = useState(resource === 'users' ? 'update' : 'insert');
  const [busy, setBusy] = useState(false);
  const columns = {
    users: 'email,fullName,profession,organization,role,credits,isActive',
    cases: 'caseTitle,courtName,summary,citation,judgeNames,decisionDate,caseType,fullText,keywords,verdict',
    statutes: 'actName,sectionNumber,sectionText,title,category,keywords',
    dictionary: 'term,englishDefinition,urduExplanation,example,category,relatedTerms',
    'draft-templates': 'name,description,scaffold,isActive',
    packages: 'name,category,credits,price,currency,billingPeriod,description,isActive',
  }[resource];
  const downloadTemplate = () => {
    const blob = new Blob([`${columns}\n`], { type: 'text/csv;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const anchor = document.createElement('a');
    anchor.href = url; anchor.download = `${resource}-template.csv`; anchor.click();
    URL.revokeObjectURL(url);
  };
  const submit = async (event) => {
    event.preventDefault();
    if (!file) return;
    setBusy(true);
    try { await onImport(file, mode); } finally { setBusy(false); }
  };
  return <form onSubmit={submit} className="space-y-4">
    <p className="text-sm leading-relaxed text-gray-600">Upload a CSV file with up to 500 rows. Use the template headers exactly as shown. Rows are matched by {resource === 'cases' ? 'citation (or case title + court)' : resource === 'statutes' ? 'act name + section number' : resource === 'dictionary' ? 'term' : resource === 'draft-templates' || resource === 'packages' ? 'name' : 'email address'}.</p>
    <button type="button" className={secondaryClass} onClick={downloadTemplate}>Download CSV template</button>
    {resource === 'users' ? <div className="rounded-lg bg-gray-50 p-3 text-sm text-gray-600">User CSV imports update existing accounts only. Use the Users table to suspend or activate multiple accounts.</div> : <Field label="Import behavior"><select className={inputClass} value={mode} onChange={(event) => setMode(event.target.value)}><option value="insert">Insert new rows</option><option value="update">Update matching rows only</option><option value="upsert">Insert new and update matching rows</option></select></Field>}
    <Field label="CSV file"><input type="file" accept=".csv,text/csv" required className={inputClass} onChange={(event) => setFile(event.target.files?.[0] || null)} /></Field>
    <p className="text-xs text-gray-500">Separate keywords or related terms with |. CSV template text can contain line breaks when quoted. Maximum file size is 5 MB.</p>
    <div className="flex justify-end gap-2"><button type="button" className={secondaryClass} onClick={onCancel}>Cancel</button><button className={buttonClass} disabled={!file || busy}>{busy && <LoaderCircle size={15} className="animate-spin" />}<Upload size={15} />Import CSV</button></div>
  </form>;
}
