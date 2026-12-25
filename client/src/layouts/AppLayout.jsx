import { NavLink, Outlet, useLocation } from 'react-router-dom';
import DemoBanner from '../features/demo/DemoBanner.jsx';
import Logo from '../components/Logo.jsx';
import { LayoutDashboard, Users, Sparkles, BarChart3, Settings, LogOut } from 'lucide-react';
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

// Phones: the sidebar becomes a bar of icons at the bottom of the screen.
function TabItem({ to, label, icon: Icon, panel }) {
  const ai = useAiPanel();
  const cls = (on) => `flex min-w-0 flex-1 flex-col items-center gap-0.5 border-0 bg-transparent px-1 py-2 text-[10px] font-semibold no-underline ${on ? 'text-primary' : 'text-muted'}`;
  const body = (on) => (<><span className={`grid h-7 w-12 place-items-center rounded-full ${on ? 'bg-lavender-3' : ''}`}><Icon size={18} /></span><span className="truncate">{label}</span></>);
  if (panel) return <button type="button" onClick={ai.toggle} aria-pressed={ai.open} className={`${cls(ai.open)} cursor-pointer`}>{body(ai.open)}</button>;
  return <NavLink to={to} className={({ isActive }) => cls(isActive)}>{({ isActive }) => body(isActive)}</NavLink>;
}
const short = { 'Patient Details': 'Patients', 'AI Assistant': 'AI' };

export default function AppLayout() {
  const { pathname } = useLocation();
  const crumb = titles[pathname.split('/')[1]] ?? 'Dashboard';
  const ai = useAiPanel();
  const { user, logout, isDoctor } = useAuth();
  const initials = user.fullName.split(/\s+/).slice(0, 2).map((x) => x[0]).join("").toUpperCase();

  return (
    <div className="flex min-h-screen">
      <aside className="print:hidden sticky top-0 max-sm:hidden flex h-screen w-[238px] shrink-0 flex-col gap-6 overflow-y-auto bg-sidebar px-4 py-6 max-md:w-16 max-md:px-2">
        <div className="flex items-center gap-2.5 px-2">
          <Logo size={40} />
          <div className="max-md:hidden">
            <b className="block text-[19px] tracking-tight text-white">Clinq</b>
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
        <header className="print:hidden flex h-[72px] items-center justify-between gap-3 border-b border-line bg-white px-8 max-sm:sticky max-sm:top-0 max-sm:z-30 max-sm:h-14 max-sm:px-4">
          <div className="flex min-w-0 items-center gap-2.5">
            <span className="sm:hidden"><Logo size={32} /></span>
            <div className="min-w-0 truncate text-xs text-muted"><span className="max-sm:hidden">{user.clinicName} / </span><b className="text-ink max-sm:text-[15px]">{crumb}</b></div>
          </div>
          <div className="flex items-center gap-2">
            <button type="button" onClick={logout} aria-label="Sign out" title="Sign out"
              className="grid h-9 w-9 cursor-pointer place-items-center rounded-full border border-line bg-white text-muted sm:hidden"><LogOut size={16} /></button>
            <div title={user.fullName} className="grid h-9 w-9 place-items-center rounded-full bg-lavender-3 text-sm font-bold text-primary">{initials}</div>
          </div>
        </header>
        <DemoBanner />
        <div className="mx-auto max-w-[1250px] px-8 py-8 max-sm:px-3 max-sm:pb-24 max-sm:pt-5 print:m-0 print:max-w-none print:p-0"><Outlet /></div>
      </main>
      <nav className="print:hidden fixed inset-x-0 bottom-0 z-40 flex border-t border-line bg-white/95 px-1 pb-[env(safe-area-inset-bottom)] backdrop-blur sm:hidden" aria-label="Main">
        {[...workspace, ...administration].filter((i) => isDoctor || !i.doctorOnly).map((i) => <TabItem key={i.to} {...i} label={short[i.label] ?? i.label} />)}
      </nav>
    {isDoctor && <div className="print:hidden"><AiPanel /></div>}
    </div>
  );
}
