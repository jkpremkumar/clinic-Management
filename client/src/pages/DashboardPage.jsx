import { Flower2, CalendarDays, Users } from 'lucide-react';
import { Link } from 'react-router-dom';
import { useAuth } from '../features/auth/AuthContext.jsx';

export default function DashboardPage() {
  const { user } = useAuth();
  const today = new Date().toLocaleDateString(undefined, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
  return (
    <>
      <section className="mb-6 flex items-start justify-between gap-5">
        <div>
          <h1 className="m-0 text-[25px] font-bold tracking-tight">Welcome, {user.fullName} 👋</h1>
          <p className="mt-2 text-muted">Your clinic workspace is ready. Choose a module from the sidebar to get started.</p>
        </div>
        <div className="flex items-center gap-2 rounded-lg border border-line bg-white px-3 py-2.5 text-xs text-muted"><CalendarDays size={14} />{today}</div>
      </section>
      <section className="rounded-xl border border-line bg-white p-7 shadow-card">
        <div className="flex items-center gap-4">
          <div className="grid h-[52px] w-[52px] place-items-center rounded-xl bg-primary-container text-white"><Flower2 size={26} /></div>
          <div>
            <h2 className="m-0 mb-1.5 text-[19px] font-bold">{user.clinicName}</h2>
            <p className="m-0 leading-relaxed text-muted">Patient records are available separately under <b>Patient Details</b> and are not displayed on this dashboard.</p>
          </div>
        </div>
      </section>
      {(
        <section className="mt-[18px]">
          <h2 className="mb-4 text-base font-bold">Clinic workspace</h2>
          <div className="grid grid-cols-[repeat(auto-fit,minmax(190px,1fr))] gap-4">
            <Link to="/patients" className="rounded-[13px] border border-line bg-white p-[18px] text-left no-underline shadow-card hover:bg-lavender">
              <div className="flex justify-between text-xs text-muted"><span>Open module</span><span className="grid h-8 w-8 place-items-center rounded-lg bg-lavender-2 text-primary"><Users size={16} /></span></div>
              <div className="mt-3.5 text-base font-bold text-ink">Patient Details</div>
              <div className="mt-1 text-[11px] text-muted">Manage patient records separately</div>
            </Link>
          </div>
        </section>
      )}
    </>
  );
}
