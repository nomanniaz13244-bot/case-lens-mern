import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Trash2, FolderOpen, Search, Filter } from 'lucide-react';

const getAuthToken = () =>
  localStorage.getItem('case_lens_token') || localStorage.getItem('token');

export default function MyCases() {
  const [cases, setCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const [deletingId, setDeletingId] = useState(null);
  
  // Search and Filter State
  const [searchTerm, setSearchTerm] = useState('');
  const [statusFilter, setStatusFilter] = useState('All');
  
  const navigate = useNavigate();

  const fetchCases = async () => {
    try {
      setLoading(true);
      const token = getAuthToken();
      const response = await axios.get('/api/workspace/my-cases', {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      const fetchedCases = response.data?.data || response.data || [];
      setCases(Array.isArray(fetchedCases) ? fetchedCases : []);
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
    if (!window.confirm('Are you sure you want to delete this case? This action cannot be undone.')) return;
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

  // Filter Logic
  const filteredCases = cases.filter((c) => {
    const matchesSearch = 
      (c.caseTitle?.toLowerCase() || '').includes(searchTerm.toLowerCase()) ||
      (c.summary?.toLowerCase() || '').includes(searchTerm.toLowerCase());
    
    const matchesStatus = statusFilter === 'All' || c.status === statusFilter;
    
    return matchesSearch && matchesStatus;
  });

  const getStatusBadge = (status) => {
    const s = status || 'Open';
    if (s === 'Open') return 'bg-green-100 text-green-800 border-green-200';
    if (s === 'In Progress') return 'bg-yellow-100 text-yellow-800 border-yellow-200';
    return 'bg-gray-100 text-gray-800 border-gray-200';
  };

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <p className="text-xs text-gray-500 font-bold tracking-widest uppercase mb-1">User Workspace</p>
            <h1 className="text-3xl font-bold text-black">My Cases</h1>
          </div>
          <button
            onClick={() => navigate('/workspace')}
            className="bg-black text-white px-6 py-2 rounded-lg font-bold hover:bg-gray-800 transition-colors"
          >
            + Create New Case
          </button>
        </div>

        {/* Search & Filter Bar */}
        <div className="flex flex-col md:flex-row gap-4 mb-8">
          <div className="flex-1 relative">
            <Search className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <input
              type="text"
              placeholder="Search cases by title or keyword..."
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              className="w-full bg-white border border-gray-300 text-black rounded-lg pl-10 pr-4 py-3 focus:outline-none focus:border-black"
            />
          </div>
          <div className="relative">
            <Filter className="absolute left-3 top-1/2 transform -translate-y-1/2 text-gray-400 w-5 h-5" />
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="bg-white border border-gray-300 text-black rounded-lg pl-10 pr-8 py-3 focus:outline-none focus:border-black appearance-none cursor-pointer"
            >
              <option value="All">All Status</option>
              <option value="Open">Open</option>
              <option value="In Progress">In Progress</option>
              <option value="Closed">Closed</option>
            </select>
          </div>
        </div>

        {/* Error State */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-lg mb-6">
            {error}
          </div>
        )}

        {/* Content Area */}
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
              {searchTerm || statusFilter !== 'All' ? 'No cases match your search criteria.' : "You haven't created any cases yet."}
            </p>
            {!searchTerm && statusFilter === 'All' && (
              <button
                onClick={() => navigate('/workspace')}
                className="bg-black text-white px-6 py-2 rounded-lg font-bold hover:bg-gray-800 transition-colors"
              >
                Create Your First Case
              </button>
            )}
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredCases.map((legalCase) => (
              <div
                key={legalCase._id}
                className="bg-white rounded-xl border border-gray-200 shadow-sm hover:shadow-md transition-shadow overflow-hidden flex flex-col group"
              >
                <div className="p-6 flex-1">
                  <div className="flex justify-between items-start mb-3">
                    <h3 className="text-lg font-bold text-black line-clamp-2 pr-2">
                      {legalCase.caseTitle || 'Untitled Case'}
                    </h3>
                    <span className={`px-2 py-1 text-[10px] font-bold uppercase rounded-full whitespace-nowrap border ${getStatusBadge(legalCase.status)}`}>
                      {legalCase.status || 'Open'}
                    </span>
                  </div>
                  <p className="text-sm text-gray-600 mb-4 line-clamp-3">
                    {legalCase.summary || 'No summary available for this case.'}
                  </p>
                  <div className="text-xs text-gray-400">
                    Created: {new Date(legalCase.createdAt || Date.now()).toLocaleDateString()}
                  </div>
                </div>
                <div className="px-6 py-4 bg-gray-50 border-t border-gray-200 flex justify-between items-center">
                  <button
                    onClick={() => navigate(`/case-detail/${legalCase._id}`)}
                    className="text-sm font-bold text-black hover:text-gray-700 flex items-center gap-1"
                  >
                    Open Workspace <span className="text-lg leading-none">→</span>
                  </button>
                  <button
                    onClick={() => handleDelete(legalCase._id)}
                    disabled={deletingId === legalCase._id}
                    className="text-gray-400 hover:text-red-500 transition-colors disabled:opacity-50"
                    title="Delete Case"
                  >
                    <Trash2 className="w-5 h-5" />
                  </button>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>
    </div>
  );
}