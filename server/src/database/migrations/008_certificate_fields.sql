-- Letterhead lines (doctor names / qualifications) printed at the top of the patient certificate.
ALTER TABLE clinics ADD COLUMN letterhead text;

-- Medicine quantity and the dose for each part of the day (e.g. "30ml", "2 Drops"). Older columns stay for existing records.
ALTER TABLE visit_medicines
  ADD COLUMN quantity text,
  ADD COLUMN morning  text,
  ADD COLUMN noon     text,
  ADD COLUMN night    text;
