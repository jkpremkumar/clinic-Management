-- One approved reference document (versioned) per clinic, managed by the platform owner via CLI.
CREATE TABLE reference_documents (
  id           uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id    uuid NOT NULL REFERENCES clinics(id),
  name         text NOT NULL,
  file_sha256  text NOT NULL,
  version      int  NOT NULL,
  page_count   int  NOT NULL,
  status       text NOT NULL DEFAULT 'processing' CHECK (status IN ('processing','ready','failed')),
  is_active    boolean NOT NULL DEFAULT false,
  created_at   timestamptz NOT NULL DEFAULT now(),
  UNIQUE (clinic_id, file_sha256),            -- prevents duplicate ingestion
  UNIQUE (clinic_id, version)
);
CREATE UNIQUE INDEX one_active_reference_per_clinic ON reference_documents(clinic_id) WHERE is_active;

CREATE TABLE document_chunks (
  id            uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id     uuid NOT NULL REFERENCES clinics(id),
  document_id   uuid NOT NULL REFERENCES reference_documents(id) ON DELETE CASCADE,
  chunk_index   int  NOT NULL,
  page_start    int  NOT NULL,
  page_end      int  NOT NULL,
  content       text NOT NULL,
  tsv           tsvector GENERATED ALWAYS AS (to_tsvector('english', content)) STORED,
  UNIQUE (document_id, chunk_index)
);
CREATE INDEX document_chunks_tsv_idx ON document_chunks USING gin(tsv);
CREATE INDEX document_chunks_doc_idx ON document_chunks(document_id);

-- Embeddings as packed float32 (bytea). Kept separate so the store can move to pgvector later
-- without touching chunks.
CREATE TABLE document_embeddings (
  chunk_id    uuid PRIMARY KEY REFERENCES document_chunks(id) ON DELETE CASCADE,
  clinic_id   uuid NOT NULL REFERENCES clinics(id),
  model       text NOT NULL,
  embedding   bytea NOT NULL
);

CREATE TABLE ai_chat_sessions (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  clinic_id   uuid NOT NULL REFERENCES clinics(id),
  user_id     uuid NOT NULL REFERENCES users(id),
  title       text NOT NULL,
  created_at  timestamptz NOT NULL DEFAULT now(),
  updated_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_sessions_user_idx ON ai_chat_sessions(clinic_id, user_id, updated_at DESC);

CREATE TABLE ai_chat_messages (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  session_id  uuid NOT NULL REFERENCES ai_chat_sessions(id) ON DELETE CASCADE,
  clinic_id   uuid NOT NULL REFERENCES clinics(id),
  role        text NOT NULL CHECK (role IN ('user','assistant')),
  content     text NOT NULL,
  sources     jsonb NOT NULL DEFAULT '[]',
  mode        text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX ai_messages_session_idx ON ai_chat_messages(session_id, created_at);

DO $$
DECLARE t text;
BEGIN
  FOREACH t IN ARRAY ARRAY['reference_documents','document_chunks','document_embeddings','ai_chat_sessions','ai_chat_messages'] LOOP
    EXECUTE format('ALTER TABLE %I ENABLE ROW LEVEL SECURITY', t);
    EXECUTE format('ALTER TABLE %I FORCE ROW LEVEL SECURITY', t);
    EXECUTE format($p$CREATE POLICY tenant_isolation ON %I
      USING (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)
      WITH CHECK (clinic_id = nullif(current_setting('app.clinic_id', true), '')::uuid)$p$, t);
  END LOOP;
END $$;
