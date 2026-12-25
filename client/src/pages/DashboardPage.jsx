import { CalendarDays, Users } from 'lucide-react';
import Logo from '../components/Logo.jsx';
import { Link } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <>
      <section className="mb-6 flex items-start justify-between gap-5">
        <div>
          <h1 className="m-0 text-[25px] font-bold tracking-tight max-sm:text-[21px]">Welcome, {user.fullName} 👋</h1>
        </div>
        <div className="flex shrink-0 items-center gap-2 rounded-lg border border-line bg-white px-3 py-2.5 text-xs text-muted max-sm:hidden"><CalendarDays size={14} />{today}</div>
      </section>
      <section className="rounded-xl border border-line bg-white p-7 shadow-card max-sm:p-4">
        <div className="flex items-center gap-4 max-sm:items-start max-sm:gap-3">
          <Logo size={52} />
          <div>
            <h2 className="m-0 mb-1.5 text-[19px] font-bold max-sm:text-[16px]">{user.clinicName}</h2>
            <p className="m-0 leading-relaxed text-muted max-sm:text-[13px]">Patient records are available separately under <b>Patient Details</b> and are not displayed on this dashboard.</p>
          </div>
        </div>
      </section>
      {(
        <section className="mt-[18px]">
          <h2 className="mb-4 text-base font-bold">Clinic workspace</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
            <Link to="/patients" className="rounded-[13px] border border-line bg-white p-[18px] text-left no-underline shadow-card hover:bg-lavender">
              <div className="flex items-center justify-between gap-3"><span className="text-base font-bold text-ink">Patient Details</span><span className="grid h-8 w-8 place-items-center rounded-lg bg-lavender-2 text-primary"><Users size={16} /></span></div>
              <div className="mt-1 text-[11px] text-muted">Manage patient records separately</div>
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
