import React, { useEffect, useState } from 'react';
import { useNavigate, useLocation } from 'react-router-dom';
import { useAuth } from '../context/AuthContext';

const AdminPanel = () => {
  const navigate = useNavigate();
  const location = useLocation();
  const { user, isAuthenticated, logout } = useAuth();

  const [stats, setStats] = useState({
    totalUsers: 0,
    totalCases: 0,
    totalDrafts: 0,
  });
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  const fetchStats = async () => {
    try {
      const response = await fetch('/api/admin/stats', {
        headers: { Authorization: `Bearer ${user?.token || user?.accessToken || ''}` },
      });
      if (response.ok) {
        const data = await response.json();
        setStats(data.data || {
          totalUsers: 0,
          totalCases: 0,
          totalDrafts: 0,
        });
      } else {
        setError('Failed to fetch admin stats.');
      }
    } catch (err) {
      setError('Error fetching admin stats.');
    }
  };

  const fetchUsers = async () => {
    try {
      const response = await fetch('/api/admin/users', {
        headers: { Authorization: `Bearer ${user?.token || user?.accessToken || ''}` },
      });
      if (response.ok) {
        const data = await response.json();
        setUsers(data.data || []);
      } else {
        setError('Failed to fetch users.');
      }
    } catch (err) {
      setError('Error fetching users.');
    }
  };

  useEffect(() => {
    if (isAuthenticated && user?.role === 'admin') {
      fetchStats();
      fetchUsers();
    }
  }, [isAuthenticated, user?.role]);

  return (
    <div className="min-h-screen bg-white text-gray-900 p-6">
      <div className="mx-auto max-w-7xl">
        <div className="mb-8">
          <h2 className="text-2xl font-bold text-gray-900">Admin Panel</h2>
          <p className="mt-1 text-sm text-gray-400">Dashboard with overview and user management.</p>
        </div>

        {/* Stats Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-6 mb-8">
          <div className="rounded-xl border border-gray-300 bg-gray-50 p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-500">Total Users</p>
            <p className="mt-2 text-2xl font-bold text-gray-900">{stats.totalUsers}</p>
          </div>
          <div className="rounded-xl border border-gray-300 bg-gray-50 p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-500">Total Cases</p>
            <p className="mt-2 text-2xl font-bold text-gray-900">{stats.totalCases}</p>
          </div>
          <div className="rounded-xl border border-gray-300 bg-gray-50 p-6 shadow-sm">
            <p className="text-sm font-medium text-gray-500">Total Drafts</p>
            <p className="mt-2 text-2xl font-bold text-gray-900">{stats.totalDrafts}</p>
          </div>
        </div>

        {/* Users Table */}
        <div className="rounded-xl border border-gray-300 bg-gray-50 p-6 shadow-sm">
          <h3 className="text-xl font-bold text-gray-900 mb-4">All Users</h3>
          {loading ? (
            <p className="text-gray-400">Loading users...</p>
          ) : users.length === 0 ? (
            <p className="text-gray-500">No users found.</p>
          ) : (
            <table className="w-full text-sm text-gray-400">
              <thead className="border-b border-gray-200">
                <tr>
                  <th className="py-3 px-4">Name</th>
                  <th className="py-3 px-4">Email</th>
                  <th className="py-3 px-4">Role</th>
                  <th className="py-3 px-4">Actions</th>
                </tr>
              </thead>
              <tbody>
                {users.map((user) => (
                  <tr key={user._id || user.id} className="border-b border-gray-200">
                    <td className="py-3 px-4">{user.fullName || 'N/A'}</td>
                    <td className="py-3 px-4">{user.email || 'N/A'}</td>
                    <td className="py-3 px-4">
                      <span className={user.role === 'admin' ? 'text-emerald-400' : 'text-gray-500'}>
                        {user.role}
                      </span>
                    </td>
                    <td className="py-3 px-4">
                      <span className="text-gray-400 text-xs">View</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>
    </div>
  );
};

export default AdminPanel;