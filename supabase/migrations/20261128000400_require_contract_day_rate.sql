-- Existing listings can still be read, closed or returned for correction.
alter table public.employer_contracts add constraint listing_contract_rate_required
  check (employment_type <> 'contract' or status not in ('pending', 'published') or day_rate_gbp is not null)
  not valid;
