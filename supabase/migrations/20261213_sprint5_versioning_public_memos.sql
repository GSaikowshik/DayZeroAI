-- Sprint 5 Draft Migration (Review before applying in Supabase SQL Editor)
-- Adds Idea Pivot Versioning, Shareable Public Memos (/memo/<slug>), and Collaborator Comments.

ALTER TABLE public.startup_ideas
  ADD COLUMN IF NOT EXISTS parent_idea_id bigint REFERENCES public.startup_ideas(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS version_num integer NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS version_label text,
  ADD COLUMN IF NOT EXISTS public_slug text UNIQUE,
  ADD COLUMN IF NOT EXISTS is_public boolean NOT NULL DEFAULT false;

CREATE INDEX IF NOT EXISTS idx_startup_ideas_public_slug
  ON public.startup_ideas (public_slug)
  WHERE is_public = true;

CREATE INDEX IF NOT EXISTS idx_startup_ideas_parent
  ON public.startup_ideas (parent_idea_id)
  WHERE parent_idea_id IS NOT NULL;

-- Allow read-only access ONLY to explicitly shared public validation memos
DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'startup_ideas'
      AND policyname = 'Allow public read on shared memos'
  ) THEN
    CREATE POLICY "Allow public read on shared memos"
      ON public.startup_ideas
      FOR SELECT
      USING (is_public = true);
  END IF;
END $$;

-- Collaborator inline comments & risk votes on shared memos
CREATE TABLE IF NOT EXISTS public.memo_comments (
  id bigserial PRIMARY KEY,
  idea_id bigint NOT NULL REFERENCES public.startup_ideas(id) ON DELETE CASCADE,
  author_name text NOT NULL,
  section_key text NOT NULL DEFAULT 'general',
  body text NOT NULL,
  upvotes integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT now()
);

ALTER TABLE public.memo_comments ENABLE ROW LEVEL SECURITY;

DO $$
BEGIN
  IF NOT EXISTS (
    SELECT 1 FROM pg_policies
    WHERE schemaname = 'public'
      AND tablename = 'memo_comments'
      AND policyname = 'Allow read comments on accessible memos'
  ) THEN
    CREATE POLICY "Allow read comments on accessible memos"
      ON public.memo_comments
      FOR SELECT
      USING (
        EXISTS (
          SELECT 1 FROM public.startup_ideas s
          WHERE s.id = memo_comments.idea_id
            AND (s.is_public = true OR s.user_id = auth.uid())
        )
      );
  END IF;
END $$;
