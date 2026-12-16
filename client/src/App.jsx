import AdminPanel from './pages/AdminPanel';
import React from 'react';
import { BrowserRouter, Navigate, Outlet, Route, Routes } from 'react-router-dom';
import LandingPage from './pages/LandingPage';
import Search from './pages/Search';
import AIChat from './pages/AIChat';
import Login from './pages/Login';
import Register from './pages/Register';
import Dashboard from './pages/Dashboard';
import Admin from './pages/Admin';
import CaseDetail from './pages/CaseDetail';
import CaseWorkspace from './pages/CaseWorkspace';
import LegalDrafting from './pages/LegalDrafting';
import LegalResearch from './pages/LegalResearch';
import CaseLawsPage from './pages/CaseLaws';
import LegalDictionary from './pages/LegalDictionary';
import MyCases from './pages/MyCases';
import Facts from './pages/case-tabs/Facts';
import LegalIssues from './pages/case-tabs/LegalIssues';
import CaseLaws from './pages/case-tabs/CaseLaws';
import Precedents from './pages/case-tabs/Precedents';
import Arguments from './pages/case-tabs/Arguments';
import { AuthProvider } from './context/AuthContext';
import Navbar from './components/Navbar';
import SidePanel from './components/SidePanel';
import ProtectedRoute from './components/ProtectedRoute';

function PublicLayout() {
  return (
    <div className="min-h-screen flex flex-col bg-[#050B14] text-slate-100 font-sans">
      <Outlet />
    </div>
  );
}

function DashboardLayout() {
  return (
    <ProtectedRoute>
      <div className="min-h-screen bg-[#050B14] text-slate-100 flex flex-col font-sans">
        <Navbar />
        <div className="flex-1 flex overflow-hidden">
          <SidePanel />
          <div className="min-w-0 flex-1 flex flex-col overflow-hidden">
            <Outlet />
          </div>
        </div>
      </div>
    </ProtectedRoute>
  );
}

const protectedPage = (page) => <ProtectedRoute>{page}</ProtectedRoute>;
const adminPage = (page) => <ProtectedRoute adminOnly>{page}</ProtectedRoute>;

export default function App() {
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public Routes — isolated from Dashboard Navbar & Sidebar */}
          <Route element={<PublicLayout />}>
            <Route path="/" element={<LandingPage />} />
            <Route path="/login" element={<Login />} />
            <Route path="/register" element={<Register />} />
          </Route>

          {/* Protected Dashboard Routes — includes Top Navbar & Sidebar */}
          <Route element={<DashboardLayout />}>
            <Route path="/dashboard" element={<Dashboard />} />
            <Route path="/workspace" element={<CaseWorkspace />} />
            <Route path="/my-cases" element={<MyCases />} />
            <Route path="/ai-chat" element={<AIChat />} />
            <Route path="/research" element={<LegalResearch />} />
            <Route path="/laws" element={<CaseLawsPage />} />
            <Route path="/drafting" element={<LegalDrafting />} />
            <Route path="/dictionary" element={<LegalDictionary />} />
            <Route path="/search" element={<div className="flex-1 overflow-y-auto bg-[#050B14]"><Search /></div>} />
            <Route path="/case-detail/:caseId" element={<CaseDetail />} />
            <Route path="/case-detail/:caseId/facts" element={<Facts />} />
            <Route path="/case-detail/:caseId/legal-issues" element={<LegalIssues />} />
            <Route path="/case-detail/:caseId/case-laws" element={<CaseLaws />} />
            <Route path="/case-detail/:caseId/precedents" element={<Precedents />} />
            <Route path="/case-detail/:caseId/arguments" element={<Arguments />} />
            <Route path="/admin" element={<AdminPanel />} />
          </Route>

          {/* Redirects & Fallback */}
          <Route path="/admin" element={<Navigate to="/dashboard" replace />} />
          <Route path="/admin/*" element={<Navigate to="/dashboard" replace />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
}