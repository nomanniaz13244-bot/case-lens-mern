import React from 'react';
import { NavLink } from 'react-router-dom';
import { Activity, BookOpen, Bot, ChartNoAxesCombined, CreditCard, FilePenLine, FolderOpen, FolderPlus, Gavel, LayoutDashboard, Package, Search, FileText, Users, ShieldCheck } from 'lucide-react';
import { useAuth } from '../context/AuthContext';
import BrandMark from './BrandMark';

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
  { title: 'BILLING', links: [
    { to: '/subscription', label: 'Subscription', icon: CreditCard },
  ]},
];

const adminGroups = [
  { title: 'ADMIN PANEL', links: [
    { to: '/admin', label: 'Overview', icon: ChartNoAxesCombined, end: true },
    { to: '/admin/users', label: 'Users', icon: Users },
    { to: '/admin/cases', label: 'All Cases', icon: FileText },
    { to: '/admin/legal-laws', label: 'Legal Laws', icon: Gavel },
    { to: '/admin/dictionary', label: 'Dictionary', icon: BookOpen },
    { to: '/admin/draft-templates', label: 'Draft Templates', icon: FilePenLine },
    { to: '/admin/packages', label: 'Packages & Pricing', icon: Package },
    { to: '/admin/payments', label: 'Payments', icon: CreditCard },
    { to: '/admin/audit-log', label: 'Audit Log', icon: Activity },
  ]},
];

export default function SidePanel() {
  const { user, isAuthenticated } = useAuth();
  const visibleGroups = user?.role === 'admin' ? adminGroups : groups;
  if (!isAuthenticated) return null;

  const linkClass = ({ isActive }) =>
    `flex items-center gap-3 rounded-lg px-3 py-2.5 text-[13px] font-medium transition ${
      isActive
        ? 'bg-black text-white'
        : 'text-slate-700 hover:bg-slate-100 hover:text-slate-900'
    }`;

  return (
    <aside className="w-[265px] flex-shrink-0 flex flex-col border-r border-gray-200 bg-gray-50 text-black">
      <div className="px-5 py-5">
        <div className="flex items-center gap-3">
          <BrandMark />
          <div>
            <p className="text-sm font-bold text-black">Case Lens AI</p>
            <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-gray-500">
              Legal Intelligence
            </p>
          </div>
        </div>
      </div>
      <nav className="flex-1 overflow-y-auto px-3 pb-5" aria-label="Primary navigation">
        {visibleGroups.map((group) => (
          <div key={group.title} className="mb-5">
            <p className="mb-2 px-3 font-mono text-[9px] font-bold tracking-[0.18em] text-gray-500">
              {group.title}
            </p>
            <div className="space-y-1">
              {group.links.map((link) => (
                <NavLink
                  key={link.to}
                  to={link.to}
                  end={link.end}
                  className={linkClass}
                >
                  <link.icon size={18} strokeWidth={1.8} aria-hidden="true" />
                  {link.label}
                </NavLink>
              ))}
            </div>
          </div>
        ))}
      </nav>
      <div className="border-t border-gray-200 px-5 py-4 font-mono text-[11px] text-gray-600">
        <span className="inline-flex items-center gap-2">
          <span className="h-2 w-2 rounded-full bg-emerald-500" />
          Secure Legal Workspace
        </span>
      </div>
    </aside>
  );
}