import React, { useEffect, useState } from 'react';
import axios from 'axios';
import { useNavigate } from 'react-router-dom';
import { Briefcase, FileText, Sparkles, TrendingUp, Plus } from 'lucide-react';

const getAuthToken = () => localStorage.getItem('case_lens_token') || localStorage.getItem('token');

export default function Dashboard() {
  const [stats, setStats] = useState({ cases: 0, drafts: 0, credits: 25 });
  const [recentCases, setRecentCases] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState(null);
  const navigate = useNavigate();

  // Safe fetch function
  useEffect(() => {
    const fetchDashboardData = async () => {
      try {
        setLoading(true);
        const token = getAuthToken();
        
        // Fetch cases
        const casesRes = await axios.get('/api/workspace/my-cases', {
          headers: { Authorization: `Bearer ${token}` }
        });
        
        const casesData = casesRes.data?.data || casesRes.data || [];
        const safeCases = Array.isArray(casesData) ? casesData : [];
        
        setRecentCases(safeCases.slice(0, 3));
        setStats(prev => ({ ...prev, cases: safeCases.length }));
        
      } catch (err) {
        console.error('Dashboard fetch error:', err);
        // Don't crash, just show error
        setError('Could not load your cases. Please check your connection.');
      } finally {
        setLoading(false);
      }
    };
    
    fetchDashboardData();
  }, []);

  return (
    <div className="min-h-screen bg-gray-50 p-8">
      <div className="max-w-6xl mx-auto">
        
        {/* Header */}
        <div className="flex justify-between items-center mb-8">
          <div>
            <p className="text-xs text-gray-500 font-bold uppercase tracking-widest mb-1">Welcome Back</p>
            <h1 className="text-3xl font-bold text-black">Legal Dashboard</h1>
          </div>
          <button
            onClick={() => navigate('/workspace')}
            className="bg-black text-white px-6 py-3 rounded-lg font-bold hover:bg-gray-800 transition-colors flex items-center gap-2"
          >
            <Plus className="w-5 h-5" /> New Case
          </button>
        </div>

        {/* Error Message */}
        {error && (
          <div className="bg-red-50 border border-red-200 text-red-600 p-4 rounded-lg mb-6">
            {error}
          </div>
        )}

        {/* Stats Cards */}
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6 mb-8">
          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-black rounded-lg">
                <Briefcase className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-gray-500 text-sm font-medium">Total Cases</p>
                <p className="text-2xl font-bold text-black">{stats.cases}</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-black rounded-lg">
                <FileText className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-gray-500 text-sm font-medium">Legal Drafts</p>
                <p className="text-2xl font-bold text-black">{stats.drafts}</p>
              </div>
            </div>
          </div>

          <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
            <div className="flex items-center gap-4">
              <div className="p-3 bg-black rounded-lg">
                <Sparkles className="w-6 h-6 text-white" />
              </div>
              <div>
                <p className="text-gray-500 text-sm font-medium">AI Credits</p>
                <p className="text-2xl font-bold text-black">{stats.credits}</p>
              </div>
            </div>
          </div>
        </div>

        {/* Recent Cases */}
        <div className="bg-white border border-gray-200 rounded-xl p-6 shadow-sm">
          <h2 className="text-xl font-bold text-black mb-4 flex items-center gap-2">
            <TrendingUp className="w-5 h-5" /> Recent Cases
          </h2>
          
          {loading ? (
            <p className="text-gray-500">Loading cases...</p>
          ) : recentCases.length === 0 ? (
            <div className="text-center py-10">
              <p className="text-gray-500 mb-4">No cases yet. Start by creating a new one.</p>
              <button
                onClick={() => navigate('/workspace')}
                className="bg-black text-white px-6 py-2 rounded-lg font-bold hover:bg-gray-800"
              >
                Create First Case
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {recentCases.map((c) => (
                <div
                  key={c._id}
                  onClick={() => navigate(`/case-detail/${c._id}`)}
                  className="p-4 border border-gray-200 rounded-lg hover:border-black hover:bg-gray-50 transition-all cursor-pointer"
                >
                  <h3 className="font-bold text-black">{c.caseTitle || 'Untitled Case'}</h3>
                  <p className="text-sm text-gray-500 line-clamp-1">{c.summary || 'No summary'}</p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}