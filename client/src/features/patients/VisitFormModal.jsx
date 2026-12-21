import { useState } from 'react';
import { useFieldArray, useForm } from 'react-hook-form';
import { zodResolver } from '@hookform/resolvers/zod';
import { z } from 'zod';
import { Check, ChevronDown, Pill, Plus, Trash2 } from 'lucide-react';
import { Button, Modal } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { createVisit, todayISO, updateVisit } from './visitsApi.js';

const med = z.object({
  name: z.string().trim().min(1, 'Enter the tablet / medicine name'),
  strength: z.string(), dosage: z.string(), duration: z.string(), instructions: z.string(),
});
const schema = z.object({
  visitDate: z.string().min(1, 'Choose the visit date').refine((v) => v <= todayISO(), 'Visit date cannot be in the future'),
  visitType: z.enum(['Consultation', 'Follow-up']),
  symptoms: z.string(), clinicalNotes: z.string(), followUpDate: z.string(),
  medicines: z.array(med).min(1),
});

const input = 'h-11 w-full rounded-[10px] border border-line bg-white px-3.5 text-[13px] placeholder:text-[#a5a3b5]';
const area = 'w-full resize-y rounded-[10px] border border-line bg-white px-3.5 py-3 text-[13px] leading-relaxed placeholder:text-[#a5a3b5]';
const Field = ({ label, required, error, className = '', children }) => (
  <div className={`grid content-start gap-1.5 ${className}`}>
    <label className="text-xs font-semibold text-[#3d3b4d]">{label}{required && <span className="ml-0.5 text-red-600">*</span>}</label>
    {children}{error && <span role="alert" className="text-[11px] text-red-700">{error}</span>}
  </div>
);
const blank = (o = {}) => ({ name: '', strength: '', dosage: '', duration: '', instructions: '', ...o });
const clean = (m) => ({ name: m.name.trim(), strength: m.strength, dosage: m.dosage, duration: m.duration, instructions: m.instructions });

/**
 * quick = opened from the Word document's Edit button: tablet fields first, other visit details tucked away.
 * visit = existing visit being edited (otherwise a new visit is created).
 */
export default function VisitFormModal({ patient, visit, quick = false, onClose, onSaved }) {
  const [serverError, setServerError] = useState('');
  const [showDetails, setShowDetails] = useState(!quick);
  const { register, control, handleSubmit, formState: { errors, isSubmitting } } = useForm({
    resolver: zodResolver(schema),
    defaultValues: {
      visitDate: visit?.visitDate ?? todayISO(), visitType: visit?.visitType ?? 'Consultation',
      symptoms: visit?.symptoms ?? '', clinicalNotes: visit?.clinicalNotes ?? '', followUpDate: visit?.followUpDate ?? '',
      medicines: visit?.medicines?.length ? visit.medicines.map((m) => blank({ ...m, name: m.name, strength: m.strength ?? '', dosage: m.dosage ?? '', duration: m.duration ?? '', instructions: m.instructions ?? '' })) : [blank()],
    },
  });
  const { fields, append, remove } = useFieldArray({ control, name: 'medicines' });

  const onSubmit = async (v) => {
    setServerError('');
    const body = { visitDate: v.visitDate, visitType: v.visitType, symptoms: v.symptoms, clinicalNotes: v.clinicalNotes, followUpDate: v.followUpDate, medicines: v.medicines.map(clean) };
    try { onSaved(visit ? await updateVisit(patient.id, visit.id, body) : await createVisit(patient.id, body)); }
    catch (e) { setServerError(errorMessage(e)); }
  };

  return (
    <Modal width={720} onClose={onClose} icon={Pill}
      title={visit ? 'Edit medicine record' : 'Add medicine record'}
      subtitle={`${patient.fullName} · ${patient.patientCode}${visit ? ` · visit on ${visit.visitDate}` : ' · will be saved as today\'s visit'}`}
      footer={<>
        <span className="text-[11px] text-muted">Only what the doctor prescribes is recorded here.</span>
        <div className="flex gap-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" form="visit-form" disabled={isSubmitting}><Check size={14} />{isSubmitting ? 'Saving…' : 'Save'}</Button>
        </div>
      </>}>
      <form id="visit-form" onSubmit={handleSubmit(onSubmit)} noValidate>
        {fields.map((f, i) => (
          <div key={f.id} className="mb-4 rounded-xl border border-[#e4e0f3] bg-lavender p-4">
            <div className="mb-3 flex items-center justify-between">
              <b className="text-xs text-primary">{fields.length > 1 ? `Tablet ${i + 1}` : 'Tablet / medicine'}</b>
              {fields.length > 1 && <button type="button" onClick={() => remove(i)} aria-label={`Remove tablet ${i + 1}`} className="inline-flex cursor-pointer items-center gap-1 border-0 bg-transparent text-[11px] font-semibold text-red-700"><Trash2 size={12} /> Remove</button>}
            </div>
            <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 max-sm:grid-cols-1">
              <Field label="Tablet / medicine name" required error={errors.medicines?.[i]?.name?.message} className="col-span-2 max-sm:col-span-1">
                <input className={input} autoFocus={i === 0} autoComplete="off" placeholder="e.g. Arnica montana" {...register(`medicines.${i}.name`)} /></Field>
              <Field label="Strength"><input className={input} placeholder="e.g. 30C" {...register(`medicines.${i}.strength`)} /></Field>
              <Field label="Dosage"><input className={input} placeholder="e.g. 3 pills, twice daily" {...register(`medicines.${i}.dosage`)} /></Field>
              <Field label="Duration"><input className={input} placeholder="e.g. 7 days" {...register(`medicines.${i}.duration`)} /></Field>
              <Field label="Doctor's instructions"><input className={input} placeholder="e.g. Before food" {...register(`medicines.${i}.instructions`)} /></Field>
            </div>
          </div>
        ))}
        {fields.length < 10 && <button type="button" onClick={() => append(blank())} className="mb-4 inline-flex cursor-pointer items-center gap-1.5 rounded-lg border border-dashed border-primary-container bg-white px-3 py-2 text-xs font-semibold text-primary hover:bg-lavender"><Plus size={13} /> Add another tablet</button>}

        <button type="button" onClick={() => setShowDetails((s) => !s)} aria-expanded={showDetails}
          className="mb-3 flex w-full cursor-pointer items-center gap-2 border-0 bg-transparent p-0 text-left text-[11px] font-bold uppercase tracking-[.08em] text-primary">
          <ChevronDown size={14} className={`transition-transform ${showDetails ? '' : '-rotate-90'}`} /> Visit details<span className="h-px flex-1 bg-[#e8e5f4]" />
        </button>
        {showDetails && (
          <div className="grid grid-cols-2 gap-x-4 gap-y-3.5 max-sm:grid-cols-1">
            <Field label="Visit date" required error={errors.visitDate?.message}><input className={input} type="date" max={todayISO()} {...register('visitDate')} /></Field>
            <Field label="Visit type"><select className={input} {...register('visitType')}><option>Consultation</option><option>Follow-up</option></select></Field>
            <Field label="Patient-reported symptoms" className="col-span-2 max-sm:col-span-1"><textarea rows={3} className={`${area} min-h-[80px]`} placeholder="What the patient reported at this visit" {...register('symptoms')} /></Field>
            <Field label="Doctor's clinical notes" className="col-span-2 max-sm:col-span-1"><textarea rows={3} className={`${area} min-h-[80px]`} placeholder="Notes from the consultation" {...register('clinicalNotes')} /></Field>
            <Field label="Follow-up date"><input className={input} type="date" {...register('followUpDate')} /></Field>
          </div>
        )}
        {serverError && <p role="alert" className="mb-0 mt-4 rounded-lg bg-red-50 px-3.5 py-2.5 text-xs text-red-700">{serverError}</p>}
      </form>
    </Modal>
  );
}
