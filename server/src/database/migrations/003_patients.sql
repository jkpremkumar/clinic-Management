-- Restricted app role: no superuser/owner privileges, so row-level security applies to it.
GRANT USAGE ON SCHEMA public TO clinic_app;
GRANT SELECT, INSERT, UPDATE, DELETE ON ALL TABLES IN SCHEMA public TO clinic_app;
GRANT USAGE, SELECT ON ALL SEQUENCES IN SCHEMA public TO clinic_app;
REVOKE ALL ON schema_migrations FROM clinic_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT SELECT, INSERT, UPDATE, DELETE ON TABLES TO clinic_app;
ALTER DEFAULT PRIVILEGES IN SCHEMA public GRANT USAGE, SELECT ON SEQUENCES TO clinic_app;

CREATE TABLE patient_sequences (
  clinic_id   uuid PRIMARY KEY REFERENCES clinics(id),
  next_value  int NOT NULL
);

CREATE TABLE patients (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id          uuid NOT NULL REFERENCES clinics(id),
  patient_code       text NOT NULL,                       -- PT-1001, unique per clinic
  full_name          text NOT NULL,
  date_of_birth      date,
  age                int CHECK (age BETWEEN 0 AND 120),
  gender             text CHECK (gender IN ('Female','Male','Other')),
  phone              text NOT NULL,
  email              text,
  address            text,
  registration_date  date NOT NULL DEFAULT CURRENT_DATE,  -- set by server; drives "new patient" reports
  reported_issue     text NOT NULL,
  notes              text,
  status             text NOT NULL DEFAULT 'Active' CHECK (status IN ('Active','Follow-up','Inactive')),
  created_by         uuid REFERENCES users(id),
  created_at         timestamptz NOT NULL DEFAULT now(),
  updated_at         timestamptz NOT NULL DEFAULT now(),
  deleted_at         timestamptz,
  UNIQUE (clinic_id, patient_code)
);
CREATE INDEX patients_clinic_reg_idx ON patients(clinic_id, registration_date);
CREATE INDEX patients_clinic_name_idx ON patients(clinic_id, lower(full_name));

-- Row-level security: a query can only see/write rows of the clinic set for the transaction.
ALTER TABLE patients ENABLE ROW LEVEL SECURITY;
ALTER TABLE patients FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON patients
  USING (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid);

ALTER TABLE patient_sequences ENABLE ROW LEVEL SECURITY;
ALTER TABLE patient_sequences FORCE ROW LEVEL SECURITY;
CREATE POLICY tenant_isolation ON patient_sequences
  USING (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)
  WITH CHECK (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid);
