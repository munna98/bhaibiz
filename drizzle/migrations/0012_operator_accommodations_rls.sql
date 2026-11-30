-- Migration: 0012_operator_accommodations_rls.sql
-- Scope accommodations table SELECT policy for operators to only allocated accommodations

DROP POLICY IF EXISTS "members read accommodations" ON public.accommodations;
CREATE POLICY "members read accommodations" ON public.accommodations FOR SELECT TO authenticated
  USING (
    public.is_member(company_id) AND (
      NOT public.has_role(company_id, 'operator')
      OR EXISTS (
        SELECT 1 FROM public.operator_accommodations oa
        WHERE oa.user_id = auth.uid() AND oa.company_id = accommodations.company_id AND oa.accommodation_id = accommodations.id
      )
    )
  );
