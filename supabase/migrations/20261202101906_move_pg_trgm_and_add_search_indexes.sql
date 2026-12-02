-- Move pg_trgm out of the exposed public schema while preserving fuzzy-search behavior.
ALTER EXTENSION pg_trgm SET SCHEMA extensions;

-- Accelerate the fuzzy name / phone filters in app/api/search-clients.
CREATE INDEX IF NOT EXISTS clients_name_trgm_idx
  ON public.clients USING gin (name extensions.gin_trgm_ops);

CREATE INDEX IF NOT EXISTS client_phones_phone_trgm_idx
  ON public.client_phones USING gin (phone extensions.gin_trgm_ops);
