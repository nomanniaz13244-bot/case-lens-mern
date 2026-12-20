import React, { useEffect, useState } from 'react';
import axios from '../config';
import { useNavigate } from 'react-router-dom';
import { Trash2, FolderOpen, Search, Filter } from 'lucide-react';

const getAuthToken = () =>
  localStorage.getItem('case_lens_token') || localStorage.getItem('token');

const normalizeStatus = (status) => {
  if (!status) return 'Active';
  const s = String(status).toLowerCase();
  if (s === 'closed' || s === 'lost') return 'Closed';
  if (s === 'active' || s === 'open' || s === 'in progress') return 'Active';
  return 'Active';
};

const statusClasses = (status) => {
  if (status === 'Closed') {
    return 'bg-gray-100 text-gray-700 border-gray-300';
  }
  return 'bg-green-50 text-green-700 border-green-300';
};

export default function MyCases() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  const [updatingId, setUpdatingId] = useState(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  const [courtTypeFilter, setCourtTypeFilter] = useState('All');
  const navigate = useNavigate();

  const fetchCases = async () => {
    try {
      setLoading(true);
      const token = getAuthToken();
      const response = await axios.get('/api/workspace/my-cases', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const fetched = response.data?.data || response.data || [];
      setCases(Array.isArray(fetched) ? fetched : []);
      setError(null);
    } catch (err) {
      console.error('Failed to fetch cases:', err);
      setError('Unable to load cases. Please check your connection.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchCases();
  }, []);

  const handleDelete = async (caseId) => {
    if (!window.confirm('Are you sure you want to delete this case?')) return;
    try {
      setDeletingId(caseId);
      const token = getAuthToken();
      await axios.delete(`/api/workspace/case/${caseId}`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      setCases((prev) => prev.filter((c) => c._id !== caseId));
    } catch (err) {
      console.error('Delete failed:', err);
      alert('Unable to delete this case. Please try again.');
    } finally {
      setDeletingId(null);
    }
  };

  const handleToggleStatus = async (caseId, currentStatus) => {
    const newStatus = normalizeStatus(currentStatus) === 'Active' ? 'Closed' : 'Active';
    try {
      setUpdatingId(caseId);
      const token = getAuthToken();
      const res = await axios.patch(
        `/api/workspace/case/${caseId}/status`,
        { status: newStatus },
        { headers: token ? { Authorization: `Bearer ${token}` } : {} }
      );
      const updatedStatus = res.data?.data?.status || newStatus;
      setCases((prev) =>
        prev.map((c) => (c._id === caseId ? { ...c, status: updatedStatus } : c))
      );
    } catch (err) {
      console.error('Status update failed:', err);
      alert(err.response?.data?.message || 'Unable to update status.');
    } finally {
      setUpdatingId(null);
    }
  };

  const filteredCases = cases.filter((c) => {
    const searchOk =
      (c.caseTitle || '').toLowerCase().includes(searchTerm.toLowerCase()) ||
      (c.summary || '').toLowerCase().includes(searchTerm.toLowerCase());
    const statusOk = statusFilter === 'All' || normalizeStatus(c.status) === statusFilter;
    const caseCourtType = c.courtType || 'Other';
    const courtOk = courtTypeFilter === 'All' || caseCourtType === courtTypeFilter;
    return searchOk && statusOk && courtOk;
  });

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <p className="text-xs text-gray-500 font-bold uppercase tracking-widest mb-1">User Workspace</p>
            <h1 className="text-3xl font-bold text-black">My Cases</h1>
          </div>
          <button
            onClick={() => navigate('/workspace')}
            className="bg-black text-white px-6 py-2 rounded-lg font-bold hover:bg-gray-800 transition-colors"
          >
            + Create New Case
          </button>
        </div>

        {/* Search + Filter */}
        <div className="flex flex-col md:flex-row gap-4 mb-8">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search cases by title or keyword..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white border border-gray-300 text-black rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-black"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white border border-gray-300 text-black rounded-lg pl-10 pr-8 py-3 focus:outline-none focus:border-black appearance-none cursor-pointer"
            >
              <option value="All">All Status</option>
              <option value="Active">Active</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 -translate-y-1/2 text-gray-400 w-5 h-5" />
            <select
              value={courtTypeFilter}
              onChange={(e) => setCourtTypeFilter(e.target.value)}
              aria-label="Filter by court type"
              className="bg-white border border-gray-300 text-black rounded-lg pl-10 pr-8 py-3 focus:outline-none focus:border-black appearance-none cursor-pointer"
            >
              <option value="All">All Courts</option>
              <option value="Supreme Court">Supreme Court</option>
              <option value="High Court">High Court</option>
              <option value="District Court">District Court</option>
              <option value="Session Court">Session Court</option>
              <option value="Other">Other</option>
            </select>
          </div>
        </div>

        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-lg mb-6">
            {error}
          </div>
        )}

        {loading ? (
          <div className="text-center py-20">
            <div className="w-10 h-10 border-4 border-black border-t-transparent rounded-full animate-spin mx-auto mb-4"></div>
            <p className="text-gray-500">Loading your cases...</p>
          </div>
        ) : filteredCases.length === 0 ? (
          <div className="bg-white border border-gray-200 rounded-xl p-12 text-center shadow-sm">
            <FolderOpen className="w-12 h-12 text-gray-400 mx-auto mb-4" />
            <h3 className="text-lg font-semibold text-black mb-2">No cases found</h3>
            <p className="text-gray-500 mb-6">
              {searchTerm || statusFilter !== 'All'
                ? 'No cases match your criteria.'
                : "You haven't created any cases yet."}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCases.map((c) => {
              const status = normalizeStatus(c.status);
              const isUpdating = updatingId === c._id;
              return (
                <div
                  key={c._id}
                  className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col"
                >
                  <div className="p-6 flex-1">
                    {/* Header: title left, status right */}
                    <div className="flex items-start justify-between gap-3 mb-3">
                      <h3 className="text-lg font-bold text-black line-clamp-2 flex-1 min-w-0">
                        {c.caseTitle || 'Untitled Case'}
                      </h3>
                      <button
                        onClick={() => handleToggleStatus(c._id, status)}
                        disabled={isUpdating}
                        title="Click to toggle status"
                        className={`shrink-0 inline-flex items-center gap-1.5 px-2.5 py-1 text-[11px] font-semibold uppercase tracking-wide rounded-md border transition-colors cursor-pointer hover:opacity-80 disabled:opacity-50 ${statusClasses(status)}`}
                      >
                        <span
                          className={`w-1.5 h-1.5 rounded-full ${
                            status === 'Closed' ? 'bg-gray-400' : 'bg-green-500'
                          }`}
                        ></span>
                        {isUpdating ? '...' : status}
                      </button>
                    </div>

                    <p className="text-sm text-gray-600 mb-4 line-clamp-3">
                      {c.summary || 'No summary available for this case.'}
                    </p>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-gray-400">
                      <span>Created: {new Date(c.createdAt || Date.now()).toLocaleDateString()}</span>
                      <span className="inline-flex items-center rounded-md border border-gray-200 bg-gray-100 px-2 py-0.5 text-[11px] font-semibold text-gray-700">
                        {c.courtType || 'Other'}
                      </span>
                    </div>
                  </div>

                  <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-between items-center">
                    <button
                      onClick={() => navigate(`/case-detail/${c._id}`)}
                      className="text-sm font-bold text-black hover:text-gray-700 flex items-center gap-1"
                    >
                      Open Workspace <span className="text-lg leading-none">→</span>
                    </button>
                    <button
                      onClick={() => handleDelete(c._id)}
                      disabled={deletingId === c._id}
                      className="text-gray-400 hover:text-red-500 transition-colors disabled:opacity-50"
                      title="Delete Case"
                    >
                      <Trash2 className="w-5 h-5" />
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}