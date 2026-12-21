import { useState } from 'react';
import { useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, Pencil, UserPlus } from 'lucide-react';
import { Button, Modal } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { createPatient, updatePatient } from './patientsApi.js';
import { useAuth } from '../auth/AuthContext.jsx';

const schema = z.object({
  fullName: z.string().trim().min(2, 'Please enter the patient name'),
  phone: z.string().trim().refine((v) => v === '' || /^[0-9+\-\s()]{7,20}$/.test(v), 'Enter a valid phone number'),
  age: z.string().regex(/^(\d{1,3})?$/, 'Enter a valid age').refine((v) => v === '' || Number(v) <= 120, 'Age must be 0–120'),
  gender: z.string().nullable().transform((v) => v ?? ''),
  address: z.string(),
  status: z.enum(['Active', 'Follow-up', 'Inactive']),
  reportedIssue: z.string().trim().min(1, 'Please enter the issue reported by the patient'),
  notes: z.string(),
});

const input = 'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[13px] placeholder:text-[#a5a3b5] disabled:bg-[#f3f1f8] disabled:text-muted';
const textarea = 'w-full resize-y rounded-[10px] border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed placeholder:text-[#a5a3b5] disabled:bg-[#f3f1f8] disabled:text-muted';

function Field({ label, required, error, hint, className = '', children }) {
  return (
    <div className={`grid content-start gap-1.5 ${className}`}>
      <label className="text-xs font-semibold text-[#3d3b4d]">{label}{required && <span className="ml-0.5 text-red-600">*</span>}</label>
      {children}
      {error ? <span role="alert" className="text-[11px] text-red-700">{error}</span> : hint ? <span className="text-[11px] text-muted">{hint}</span> : null}
    </div>
  );
}

function Section({ title, children }) {
  return (
    <section className="mb-6 last:mb-0">
      <h3 className="mb-3 mt-0 flex items-center gap-2 text-[11px] font-bold uppercase tracking-[.08em] text-primary">
        <span className="h-px w-3.5 bg-primary-container" />{title}<span className="h-px flex-1 bg-[#e8e5f4]" />
      </h3>
      {children}
    </section>
  );
}

// Pill-style single choice built on real radio inputs (keyboard and screen-reader friendly).
function Pills({ name, options, register, disabled }) {
  return (
    <div role="radiogroup" aria-label={name} className="flex h-11 gap-1.5 rounded-[10px] border border-line bg-[#f6f4fb] p-1">
      {options.map((o) => (
        <label key={o} className={`relative flex-1 ${disabled ? 'cursor-not-allowed opacity-60' : 'cursor-pointer'}`}>
          <input type="radio" value={o} disabled={disabled} {...register(name)} className="peer sr-only" />
          <span className="grid h-full place-items-center rounded-[7px] text-xs font-semibold text-muted transition-colors peer-checked:bg-primary peer-checked:text-white peer-checked:shadow-[0_2px_8px_#2a14b440] peer-focus-visible:ring-2 peer-focus-visible:ring-primary-container peer-focus-visible:ring-offset-1 hover:bg-white peer-checked:hover:bg-primary">{o}</span>
        </label>
      ))}
    </div>
  );
}

export default function PatientFormModal({ patient, onClose, onSaved }) {
  const { isDoctor, user } = useAuth();
  const [serverError, setServerError] = useState('');
  const { register, handleSubmit, watch, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      fullName: patient?.fullName ?? '', phone: patient?.phone ?? '', age: patient?.age?.toString() ?? '',
      gender: patient?.gender ?? null, address: patient?.address ?? '',
      status: patient?.status ?? 'Active', reportedIssue: patient?.reportedIssue ?? '', notes: patient?.notes ?? '',
    },
  });
  // Receptionists may only register/edit contact details, never clinical fields.
  const canEditClinical = isDoctor || !patient;
  const issueLen = watch('reportedIssue')?.length ?? 0;

  const onSubmit = async (v) => {
    setServerError('');
    const body = { fullName: v.fullName, phone: v.phone, age: v.age, gender: v.gender, address: v.address };
    if (canEditClinical) { body.reportedIssue = v.reportedIssue; body.status = v.status; }
    if (isDoctor) body.notes = v.notes;
    try { onSaved(patient ? await updatePatient(patient.id, body) : await createPatient(body)); }
    catch (e) { setServerError(errorMessage(e)); }
  };

  return (
    <Modal width={760} onClose={onClose} icon={patient ? Pencil : UserPlus}
      title={patient ? 'Edit patient details' : 'Add new patient'}
      subtitle={patient ? `${patient.patientCode} · ${patient.fullName}` : `Register a patient at ${user.clinicName}`}
      footer={<>
        <span className="text-[11px] text-muted"><span className="text-red-600">*</span> Required fields</span>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="patient-form" disabled={isSubmitting}><Check size={14} />{isSubmitting ? 'Saving…' : patient ? 'Save changes' : 'Save patient'}</Button>
        </div>
      </>}>
      <form id="patient-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        <Section title="Patient information">
          <div className="grid grid-cols-6 gap-x-4 gap-y-4 max-sm:grid-cols-1">
            <Field label="Full name" required error={errors.fullName?.message} className="col-span-4 max-sm:col-span-1">
              <input className={input} placeholder="e.g. Ravi Kumar" autoFocus autoComplete="off" {...register('fullName')} /></Field>
            <Field label="Age" error={errors.age?.message} className="col-span-2 max-sm:col-span-1">
              <input className={input} inputMode="numeric" placeholder="Years" autoComplete="off" {...register('age')} /></Field>
            <Field label="Gender" className="col-span-3 max-sm:col-span-1"><Pills name="gender" options={['Female', 'Male', 'Other']} register={register} /></Field>
            <Field label="Status" className="col-span-3 max-sm:col-span-1"><Pills name="status" options={['Active', 'Follow-up', 'Inactive']} register={register} disabled={!canEditClinical} /></Field>
          </div>
        </Section>

        <Section title="Contact">
          <div className="grid grid-cols-6 gap-x-4 gap-y-4 max-sm:grid-cols-1">
            <Field label="Phone number" error={errors.phone?.message} hint="Optional" className="col-span-2 max-sm:col-span-1">
              <input className={input} type="tel" placeholder="Mobile number" autoComplete="off" {...register('phone')} /></Field>
            <Field label="Address" hint="Optional" className="col-span-4 max-sm:col-span-1">
              <input className={input} placeholder="Street, area, city" autoComplete="off" {...register('address')} /></Field>
          </div>
        </Section>

        <Section title="Reason for visit">
          <Field label="Patient-reported issue" required error={errors.reportedIssue?.message}
            hint={`Write what the patient says, in their own words.${canEditClinical ? '' : ' Only the doctor can change this.'}`}>
            <textarea rows={4} maxLength={4000} disabled={!canEditClinical} className={`${textarea} min-h-[110px]`}
              placeholder="Example: Headache for 3 days, difficulty sleeping…" {...register('reportedIssue')} />
            <span className="text-right text-[10px] text-[#9b99ab]">{issueLen} / 4000</span>
          </Field>
        </Section>

        {isDoctor && (
          <Section title="Doctor's notes">
            <Field label="Additional notes" hint="Optional. Visible to doctors only. Avoid unnecessary sensitive details.">
              <textarea rows={3} maxLength={4000} className={`${textarea} min-h-[84px]`} placeholder="Any other notes for this patient…" {...register('notes')} />
            </Field>
          </Section>
        )}

        {serverError && <p role="alert" className="mb-0 mt-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs text-red-700">{serverError}</p>}
      </form>
    </Modal>
  );
}
