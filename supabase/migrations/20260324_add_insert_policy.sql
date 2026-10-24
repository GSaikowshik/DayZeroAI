-- Migration: Add INSERT policy and foreign key for startup_ideas
-- Run via: supabase db push OR paste into Supabase SQL Editor

-- 1. Ensure RLS is enabled
ALTER TABLE startup_ideas ENABLE ROW LEVEL SECURITY;

-- 2. Add INSERT policy for authenticated users inserting their own records
DROP POLICY IF EXISTS "Users can insert own ideas" ON startup_ideas;
CREATE POLICY "Users can insert own ideas"
  ON startup_ideas
  FOR INSERT
  WITH CHECK (auth.uid() = user_id);

-- 3. Add UPDATE policy for completeness
DROP POLICY IF EXISTS "Users can update own ideas" ON startup_ideas;
CREATE POLICY "Users can update own ideas"
  ON startup_ideas
  FOR UPDATE
  USING (auth.uid() = user_id);

-- 4. Add DELETE policy for users to manage their history
DROP POLICY IF EXISTS "Users can delete own ideas" ON startup_ideas;
CREATE POLICY "Users can delete own ideas"
  ON startup_ideas
  FOR DELETE
  USING (auth.uid() = user_id);
