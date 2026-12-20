CREATE OR REPLACE FUNCTION public.prevent_duplicate_project_names() RETURNS trigger LANGUAGE plpgsql VOLATILE SECURITY INVOKER SET search_path = '' AS $$
BEGIN
  IF TG_OP = 'UPDATE' THEN
    IF NEW.user_id = OLD.user_id AND lower(btrim(NEW.name)) = lower(btrim(OLD.name)) THEN RETURN NEW; END IF;
  END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended(NEW.user_id::text || ':' || lower(btrim(NEW.name)), 0));
  IF EXISTS (SELECT 1 FROM public.projects p WHERE p.user_id = NEW.user_id AND lower(btrim(p.name)) = lower(btrim(NEW.name)) AND p.id <> NEW.id) THEN
    RAISE EXCEPTION 'Project name already used' USING ERRCODE = '23505';
  END IF;
  RETURN NEW;
END;
$$;
CREATE TRIGGER prevent_duplicate_project_names BEFORE INSERT OR UPDATE OF name, user_id ON public.projects FOR EACH ROW EXECUTE FUNCTION public.prevent_duplicate_project_names();