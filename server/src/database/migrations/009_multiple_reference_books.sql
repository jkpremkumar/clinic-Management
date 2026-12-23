-- A clinic can now upload several reference books itself (is_active = "switched on").
DROP INDEX IF EXISTS one_active_reference_per_clinic;
ALTER TABLE reference_documents
  ADD COLUMN IF NOT EXISTS error text,
  ADD COLUMN IF NOT EXISTS unreadable_pages int NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS size_bytes bigint,
  ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES users(id);
