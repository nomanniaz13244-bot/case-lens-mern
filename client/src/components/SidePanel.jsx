import React from 'react';
import { NavLink } from 'react-router-dom';
import { Activity, BookOpen, Bot, ChartNoAxesCombined, FilePenLine, FolderOpen, FolderPlus, Gavel, LayoutDashboard, Package, Search, FileText, Users, Scale } from 'lucide-react';
import { useAuth } from '../context/AuthContext';

const groups = [
  { title: 'CORE', links: [
    { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
    { to: '/workspace', label: 'New Case', icon: FolderPlus },
    { to: '/my-cases', label: 'My Cases', icon: FolderOpen },
  ]},
  { title: 'RESEARCH & ANALYSIS', links: [
    { to: '/research', label: 'Legal Research', icon: Search },
    { to: '/ai-chat', label: 'Legal AI Assistant', icon: Bot },
    { to: '/laws', label: 'Case Laws', icon: Gavel },
  ]},
  { title: 'DRAFTING & REFERENCE', links: [
    { to: '/drafting', label: 'Legal Drafting', icon: FilePenLine },
    { to: '/dictionary', label: 'Legal Dictionary', icon: BookOpen },
  ]},
];

const adminGroups = [
  { title: 'ADMIN PANEL', links: [
    { to: '/admin', label: 'Overview', icon: ChartNoAxesCombined, end: true },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/cases', label: 'All Cases', icon: FileText },
    { to: '/admin/statutes', label: 'Legal Laws', icon: Gavel },
    { to: '/admin/dictionary', label: 'Dictionary', icon: BookOpen },
    { to: '/admin/draft-templates', label: 'Draft Templates', icon: FilePenLine },
    { to: '/admin/packages', label: 'Packages & Pricing', icon: Package },
    { to: '/admin/audit', label: 'Audit Log', icon: Activity },
  ]},
];

export default function SidePanel() {
  const { user, isAuthenticated } = useAuth();
  const visibleGroups = user?.role === 'admin' ? adminGroups : groups;
  if (!isAuthenticated) return null;

  return (
    <aside className="hidden w-[265px] flex-shrink-0 border-r border-gray-200 bg-gray-50 text-gray-900 md:flex md:flex-col">
      <div className="px-5 py-6">
        <div className="flex items-center gap-3">
          <div className="flex h-9 w-9 items-center justify-center rounded-xl border border-gray-300 bg-gray-100 text-gray-700 shadow-[0_0_16px_rgba(0,0,0,0.05)]">
            <Scale className="h-4.5 w-4.5" aria-hidden="true" />
          </div>
          <div>
            <p className="text-sm font-bold text-gray-900">Case Lens</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-gray-500">
              Legal Intelligence
            </p>
          </div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-5" aria-label="Primary navigation">
        {visibleGroups.map((group) => (
          <div key={group.title} className="mb-5">
            <p className="mb-2 px-3 font-mono text-[9px] font-bold tracking-[0.18em] text-gray-400">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className="flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition hover:bg-[#F5F5F5]"
                >
                  <link.icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  {link.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      {user?.role === 'admin' && (
        <div className="border-t border-gray-200 px-5 py-4 font-mono text-[11px] text-gray-400">
          <span className="inline-flex items-center gap-2">
            <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
            <NavLink to="/admin" className="text-gray-300 hover:text-gray-100 transition-colors">
              Admin Panel
            </NavLink>
          </span>
        </div>
      )}
      <div className="border-t border-gray-200 px-5 py-4 font-mono text-[11px] text-gray-400">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-400 shadow-[0_0_8px_rgba(52,211,153,0.7)]" />
          Secure Legal Workspace
        </span>
      </div>
    </aside>
  );
}