DROP POLICY IF EXISTS "Users can enroll themselves in courses" ON public.course_enrollments;
CREATE POLICY "Users can enroll themselves in free courses" ON public.course_enrollments
FOR INSERT TO authenticated
WITH CHECK (
  auth.uid() = user_id
  AND EXISTS (
    SELECT 1 FROM public.program_catalog pc
    WHERE pc.slug = course_enrollments.program_slug
      AND (COALESCE(pc.price_amount, 0) = 0 OR pc.is_free_on_ios = true)
  )
);

DROP POLICY IF EXISTS "Users can insert own subscription" ON public.user_subscriptions;
DROP POLICY IF EXISTS "Users can update own subscription" ON public.user_subscriptions;

DROP POLICY IF EXISTS "Users can view all reactions" ON public.feed_reactions;
CREATE POLICY "Users can view reactions in accessible channels" ON public.feed_reactions
FOR SELECT TO authenticated
USING (
  auth.uid() = user_id
  OR public.has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.feed_posts p
    WHERE p.id = feed_reactions.post_id
      AND public.has_channel_access(auth.uid(), p.channel_id)
  )
);

DROP POLICY IF EXISTS "Authenticated users can read notifications" ON public.round_update_notifications;
CREATE POLICY "Enrolled users can read round notifications" ON public.round_update_notifications
FOR SELECT TO authenticated
USING (
  public.has_role(auth.uid(), 'admin'::app_role)
  OR EXISTS (
    SELECT 1 FROM public.course_enrollments ce
    WHERE ce.user_id IN (SELECT public.account_family_ids(auth.uid()))
      AND (ce.round_id = round_update_notifications.round_id
           OR ce.program_slug = round_update_notifications.program_slug)
  )
);

DROP POLICY IF EXISTS "Authenticated users can read app settings" ON public.app_settings;
CREATE POLICY "Authenticated users can read app settings" ON public.app_settings
FOR SELECT TO authenticated
USING (
  key NOT LIKE 'sent\_%'
  AND key NOT LIKE 'live\_followup\_%'
);

DROP POLICY IF EXISTS "Recipients can read dedicated moments" ON public.user_moments;
CREATE POLICY "Recipients can read dedicated moments" ON public.user_moments
FOR SELECT TO authenticated
USING (
  EXISTS (
    SELECT 1 FROM public.dedications d
    WHERE d.moment_id = user_moments.id
      AND d.recipient_id = auth.uid()
      AND EXISTS (
        SELECT 1 FROM public.friendships f
        WHERE f.status = 'accepted'
          AND ((f.requester_id = d.sender_id AND f.addressee_id = auth.uid())
            OR (f.addressee_id = d.sender_id AND f.requester_id = auth.uid()))
      )
  )
);

REVOKE ALL ON FUNCTION public.aperture_full_reset(uuid) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.aperture_full_reset(uuid) TO service_role;