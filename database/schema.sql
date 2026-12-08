CREATE TABLE IF NOT EXISTS public.digibusca_records (
  model text NOT NULL,
  id text NOT NULL,
  data jsonb NOT NULL,
  created_at timestamptz NOT NULL DEFAULT now(),
  updated_at timestamptz NOT NULL DEFAULT now(),
  PRIMARY KEY (model, id)
);

ALTER TABLE public.digibusca_records ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.digibusca_records NO FORCE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'digibusca_runtime') THEN
    CREATE ROLE digibusca_runtime
      LOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
      CONNECTION LIMIT 10;
  ELSE
    ALTER ROLE digibusca_runtime
      WITH LOGIN NOINHERIT NOCREATEDB NOCREATEROLE NOREPLICATION NOBYPASSRLS
      CONNECTION LIMIT 10;
  END IF;
END
$$;

REVOKE CREATE ON SCHEMA public FROM PUBLIC;
GRANT USAGE ON SCHEMA public TO digibusca_runtime;
DO $$
BEGIN
  EXECUTE format('GRANT CONNECT ON DATABASE %I TO digibusca_runtime', current_database());
END
$$;

REVOKE ALL ON TABLE public.digibusca_records FROM PUBLIC;

DO $$
BEGIN
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN
    EXECUTE 'REVOKE ALL ON public.digibusca_records FROM anon';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN
    EXECUTE 'REVOKE ALL ON public.digibusca_records FROM authenticated';
  END IF;
  IF EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN
    EXECUTE 'REVOKE ALL ON public.digibusca_records FROM service_role';
  END IF;
END
$$;

-- Cada instalação tem um espaço operacional e uma única conta proprietária.
-- A identificação do espaço é escolhida na migração e é somente leitura para o app.
CREATE TABLE IF NOT EXISTS public.digibusca_workspace (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  id uuid NOT NULL UNIQUE DEFAULT gen_random_uuid()
);
INSERT INTO public.digibusca_workspace (singleton) VALUES (true)
  ON CONFLICT (singleton) DO NOTHING;

REVOKE ALL ON public.digibusca_workspace FROM PUBLIC, digibusca_runtime;
DO $$
DECLARE papel text;
BEGIN
  FOR papel IN SELECT rolname FROM pg_roles WHERE rolname IN ('anon', 'authenticated', 'service_role') LOOP
    EXECUTE format('REVOKE ALL ON public.digibusca_workspace FROM %I', papel);
  END LOOP;
END
$$;
ALTER TABLE public.digibusca_workspace ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS digibusca_workspace_runtime_read ON public.digibusca_workspace;
CREATE POLICY digibusca_workspace_runtime_read
  ON public.digibusca_workspace FOR SELECT TO digibusca_runtime
  USING (singleton);
GRANT SELECT ON public.digibusca_workspace TO digibusca_runtime;

CREATE OR REPLACE FUNCTION public.digibusca_workspace_id()
RETURNS uuid
LANGUAGE sql STABLE
SET search_path = pg_catalog
AS $$
  SELECT id FROM public.digibusca_workspace WHERE singleton
$$;
REVOKE ALL ON FUNCTION public.digibusca_workspace_id() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.digibusca_workspace_id() TO digibusca_runtime;

ALTER TABLE public.digibusca_records ADD COLUMN IF NOT EXISTS workspace_id uuid;
UPDATE public.digibusca_records
  SET workspace_id = public.digibusca_workspace_id()
  WHERE workspace_id IS NULL;
ALTER TABLE public.digibusca_records
  ALTER COLUMN workspace_id SET DEFAULT public.digibusca_workspace_id(),
  ALTER COLUMN workspace_id SET NOT NULL;

-- Falha na migração se houver mais de um usuário legado no mesmo espaço.
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_workspace_owner_uidx
  ON public.digibusca_records (workspace_id) WHERE model = 'usuario';

DROP POLICY IF EXISTS digibusca_runtime_access ON public.digibusca_records;
CREATE POLICY digibusca_runtime_access
  ON public.digibusca_records
  FOR ALL
  TO digibusca_runtime
  USING (workspace_id = (SELECT public.digibusca_workspace_id()))
  WITH CHECK (workspace_id = (SELECT public.digibusca_workspace_id()));

ALTER TABLE public.digibusca_records FORCE ROW LEVEL SECURITY;

GRANT SELECT, INSERT, UPDATE, DELETE ON TABLE public.digibusca_records TO digibusca_runtime;

CREATE INDEX IF NOT EXISTS digibusca_records_model_idx
  ON public.digibusca_records (model);
CREATE INDEX IF NOT EXISTS digibusca_records_data_gin_idx
  ON public.digibusca_records USING gin (data jsonb_path_ops);

CREATE UNIQUE INDEX IF NOT EXISTS digibusca_usuario_email_uidx
  ON public.digibusca_records ((data->>'email'))
  WHERE model = 'usuario' AND data->>'email' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_tokensenha_hash_uidx
  ON public.digibusca_records ((data->>'hash'))
  WHERE model = 'tokenSenha' AND data->>'hash' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_evento_externo_id_uidx
  ON public.digibusca_records ((data->>'externoId'))
  WHERE model = 'evento' AND data->>'externoId' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_modelo_slug_uidx
  ON public.digibusca_records ((data->>'slug'))
  WHERE model = 'modelo' AND data->>'slug' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_previa_slug_uidx
  ON public.digibusca_records ((data->>'slug'))
  WHERE model = 'previa' AND data->>'slug' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_blacklist_tipo_termo_uidx
  ON public.digibusca_records ((data->>'tipo'), (data->>'termo'))
  WHERE model = 'itemListaNegra' AND data->>'tipo' IS NOT NULL AND data->>'termo' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_skill_slug_uidx
  ON public.digibusca_records ((data->>'slug'))
  WHERE model = 'skill' AND data->>'slug' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_chave_api_hash_uidx
  ON public.digibusca_records ((data->>'hash'))
  WHERE model = 'chaveApi' AND data->>'hash' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_cobranca_token_uidx
  ON public.digibusca_records ((data->>'token'))
  WHERE model = 'cobranca' AND data->>'token' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_conversa_jid_uidx
  ON public.digibusca_records ((data->>'jid'))
  WHERE model = 'conversaAvulsa' AND data->>'jid' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_mensagem_externo_id_uidx
  ON public.digibusca_records ((data->>'externoId'))
  WHERE model = 'mensagemAvulsa' AND data->>'externoId' IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS digibusca_config_chave_uidx
  ON public.digibusca_records ((data->>'chave'))
  WHERE model = 'config' AND data->>'chave' IS NOT NULL;
