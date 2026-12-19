DROP POLICY "People manage their own conversation messages" ON public.conversation_messages;
CREATE POLICY "People manage their own conversation messages" ON public.conversation_messages FOR ALL TO authenticated USING (
  user_id = (select auth.uid())
  AND conversation_id IN (SELECT id FROM public.conversation_threads WHERE user_id = (select auth.uid()))
) WITH CHECK (
  user_id = (select auth.uid())
  AND conversation_id IN (SELECT id FROM public.conversation_threads WHERE user_id = (select auth.uid()))
);