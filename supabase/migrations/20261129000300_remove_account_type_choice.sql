-- Sign-up records the workspace. Legacy accounts without a recorded type
-- require administrator review, like accounts with conflicting activity.
drop function public.choose_account_type(text);
