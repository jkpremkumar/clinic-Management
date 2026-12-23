-- Each client organization gets one doctor and at most two staff logins (receptionist / worker).
-- Enforced in the database so no code path (API, script, future screen) can exceed it.
CREATE UNIQUE INDEX one_active_doctor_per_clinic ON clinic_members(clinic_id) WHERE role = 'doctor' AND is_active;

CREATE FUNCTION enforce_staff_limit() RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  IF NEW.is_active AND NEW.role <> 'doctor' THEN
    PERFORM pg_advisory_xact_lock(hashtext(NEW.clinic_id::text));
    IF (SELECT count(*) FROM clinic_members
         WHERE clinic_id = NEW.clinic_id AND is_active AND role <> 'doctor' AND id <> NEW.id) >= 2 THEN
      RAISE EXCEPTION 'A clinic can have at most 2 staff logins besides the doctor' USING ERRCODE = 'check_violation';
    END IF;
  END IF;
  RETURN NEW;
END $$;
CREATE TRIGGER clinic_staff_limit BEFORE INSERT OR UPDATE ON clinic_members
  FOR EACH ROW EXECUTE FUNCTION enforce_staff_limit();
