-- Remove the default seeded FAMILY discount code.
delete from public.discount_codes where code = 'FAMILY';
