-- Records when booking emails were sent so a retried request never emails twice.
-- Only the service role (the book function) writes it; admins can read it.
alter table public.appointments add column confirmation_emailed_at timestamptz;
