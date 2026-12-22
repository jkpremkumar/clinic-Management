import { NavLink, Outlet, useLocation } from 'react-router-dom';
import { LayoutDashboard, Users, Sparkles, BarChart3, Settings, Flower2, LogOut } from 'lucide-react';
import { useAuth } from '../features/auth/AuthContext.jsx';
import { useAiPanel } from '../features/ai-assistant/AiPanelContext.jsx';
import AiPanel from '../features/ai-assistant/AiPanel.jsx';

const workspace = [
  { to: '/dashboard', label: 'Dashboard', icon: LayoutDashboard },
  { to: '/patients', label: 'Patient Details', icon: Users },
  { to: '/ai', label: 'AI Assistant', icon: Sparkles, doctorOnly: true, panel: true },
  { to: '/reports', label: 'Reports', icon: BarChart3, doctorOnly: true },
];
const administration = [
  { to: '/settings', label: 'Settings', icon: Settings },
];
const titles = { dashboard: 'Dashboard', patients: 'Patient Details', ai: 'AI Assistant', reports: 'Reports', settings: 'Settings' };

function NavItem({ to, label, icon: Icon, panel }) {
  const ai = useAiPanel();
  if (panel) {
    return (
      <button type="button" onClick={ai.toggle} aria-pressed={ai.open}
        className={`flex w-full cursor-pointer items-center gap-3 rounded-lg border-0 px-3 py-2.5 text-left text-sm font-semibold transition-colors ${ai.open ? 'bg-primary-container text-white' : 'bg-transparent text-[#e4e1ed] hover:bg-primary-container hover:text-white'}`}>
        <Icon size={18} /><span className="max-md:hidden">{label}</span>
      </button>
    );
  }
  return (
    <NavLink
      to={to}
      className={({ isActive }) =>
        `flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-semibold no-underline transition-colors ${
          isActive ? 'bg-primary-container text-white' : 'text-[#e4e1ed] hover:bg-primary-container hover:text-white'
        }`
      }
    >
      <Icon size={18} />
      <span className="max-md:hidden">{label}</span>
    </NavLink>
  );
}

export default function AppLayout() {
  const { pathname } = useLocation();
  const crumb = titles[pathname.split('/')[1]] ?? 'Dashboard';
  const ai = useAiPanel();
  const { user, logout, isDoctor } = useAuth();
  const initials = user.fullName.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

  return (
    <div className="flex min-h-screen">
      <aside className="print:hidden sticky top-0 flex h-screen w-[238px] shrink-0 flex-col gap-6 overflow-y-auto bg-sidebar px-4 py-6 max-md:w-16 max-md:px-2">
        <div className="flex items-center gap-2.5 px-2">
          <div className="grid h-10 w-10 place-items-center rounded-xl bg-primary-container text-white"><Flower2 size={22} /></div>
          <div className="max-md:hidden">
            <b className="block text-[17px] tracking-tight text-white">ClinicCare</b>
            <small className="text-[11px] text-[#c3c0ff]">Homeopathy clinic</small>
          </div>
        </div>
        <div>
          <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-[#c3c0ff] max-md:hidden">Workspace</div>
          <nav className="grid gap-1">{workspace.filter((i) => (isDoctor || !i.doctorOnly) && (user.role !== "worker" || !i.notWorker)).map((i) => <NavItem key={i.to} {...i} />)}</nav>
        </div>
        <div className="mt-auto">
          <div className="mb-2 px-3 text-[10px] font-bold uppercase tracking-widest text-[#c3c0ff] max-md:hidden">Administration</div>
          <nav className="grid gap-1">{administration.filter((i) => isDoctor || !i.doctorOnly).map((i) => <NavItem key={i.to} {...i} />)}
            <button type="button" onClick={logout}
              className="flex w-full cursor-pointer items-center gap-3 rounded-xl border-0 bg-transparent px-3 py-3 text-left text-sm font-semibold text-[#e5e1ee] hover:bg-white/10 max-md:justify-center max-md:px-0">
              <LogOut size={18} /><span className="max-md:hidden">Sign out</span>
            </button></nav>
        </div>
      </aside>

      <main className="min-w-0 flex-1 print:block">
        <header className="print:hidden flex h-[72px] items-center justify-between border-b border-line bg-white px-8 max-sm:px-4">
          <div className="text-xs text-muted">{user.clinicName} / <b className="text-ink">{crumb}</b></div>
          <div className="flex items-center gap-4">
            <div title={user.fullName} className="grid h-9 w-9 place-items-center rounded-full bg-lavender-3 text-sm font-bold text-primary">{initials}</div>
          </div>
        </header>
        <div className="mx-auto max-w-[1250px] px-8 py-8 max-sm:px-3 print:m-0 print:max-w-none print:p-0"><Outlet /></div>
      </main>
    {isDoctor && <div className="print:hidden"><AiPanel /></div>}
    </div>
  );
}
