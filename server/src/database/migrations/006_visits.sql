CREATE TABLE visits (
  id              uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id       uuid NOT NULL REFERENCES clinics(id),
  patient_id      uuid NOT NULL REFERENCES patients(id) ON DELETE CASCADE,
  visit_date      date NOT NULL,
  visit_type      text NOT NULL DEFAULT 'Consultation' CHECK (visit_type IN ('Consultation','Follow-up')),
  symptoms        text,                      -- patient-reported symptoms for this visit
  clinical_notes  text,                      -- doctor's notes
  follow_up_date  date,
  created_by      uuid REFERENCES users(id),
  created_at      timestamptz NOT NULL DEFAULT now(),
  updated_at      timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX visits_patient_idx ON visits(clinic_id, patient_id, visit_date DESC, created_at DESC);

CREATE TABLE visit_medicines (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     uuid NOT NULL REFERENCES clinics(id),
  visit_id      uuid NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  position      int  NOT NULL DEFAULT 0,
  medicine_name text NOT NULL,
  strength      text,
  dosage        text,
  duration      text,
  instructions  text
);
CREATE INDEX visit_medicines_visit_idx ON visit_medicines(visit_id, position);

-- Audit history: the previous state of a visit is kept every time it is edited.
CREATE TABLE visit_revisions (
  id          bigserial PRIMARY KEY,
  clinic_id   uuid NOT NULL REFERENCES clinics(id),
  visit_id    uuid NOT NULL REFERENCES visits(id) ON DELETE CASCADE,
  changed_by  uuid REFERENCES users(id),
  changed_at  timestamptz NOT NULL DEFAULT now(),
  snapshot    jsonb NOT NULL
);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['visits','visit_medicines','visit_revisions'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)
      WITH CHECK (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;
