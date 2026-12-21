import { useState } from 'react';
import { ConfirmDialog } from '../../components/ui.jsx';
import { errorMessage } from '../../services/api.js';
import { deletePatient } from './patientsApi.js';

export default function DeletePatientDialog({ patient, onCancel, onDeleted }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const confirm = async () => {
    setBusy(true); setError('');
    try { await deletePatient(patient.id); onDeleted(patient); }
    catch (e) { setError(errorMessage(e)); setBusy(false); }
  };
  return (
    <ConfirmDialog title="Delete patient record?" confirmLabel="Delete permanently" busy={busy} error={error} onConfirm={confirm} onCancel={onCancel}>
      <p className="m-0">You are about to permanently delete <b>{patient.fullName}</b> ({patient.patientCode}) and everything recorded for this patient.</p>
      <p className="mb-0 mt-2 font-semibold text-red-700">This removes the record from the database and cannot be undone.</p>
    </ConfirmDialog>
  );
}
