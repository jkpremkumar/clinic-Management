-- Free-form "Word" document the doctor writes for each patient (one per patient, saved permanently).
CREATE TABLE patient_word_notes (
  patient_id  uuid PRIMARY KEY REFERENCES patients(id) ON DELETE CASCADE,
  clinic_id   uuid NOT NULL REFERENCES clinics(id),
  content     text NOT NULL DEFAULT '',
  updated_by  uuid REFERENCES users(id),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX patient_word_notes_clinic_idx ON patient_word_notes(clinic_id);
ALTER TABLE patient_word_notes ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_word_notes FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON patient_word_notes
  USING (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid);
GRANT SELECT, INSERT, UPDATE, DELETE ON patient_word_notes TO clinic_app;
