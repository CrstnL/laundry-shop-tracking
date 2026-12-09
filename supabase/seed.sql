-- =============================================================================
--  Sample data: laundry services and operating hours
--  Run AFTER schema.sql. Safe to run more than once (ON CONFLICT DO NOTHING).
--  Prices are realistic sample values in Philippine pesos (PHP).
-- =============================================================================

insert into public.services (name, description, category, pricing_unit, rate, minimum_charge, turnaround_hours) values
  ('Wash & Fold',
   'Machine wash, tumble dry and neatly folded. Best for everyday clothes.',
   'main', 'per_kg', 35.00, 175.00, 24),
  ('Wash, Dry & Iron',
   'Full service: washed, dried and pressed, returned on hangers or folded.',
   'main', 'per_kg', 60.00, 300.00, 48),
  ('Dry Cleaning',
   'Solvent cleaning for delicate fabrics such as suits, gowns and barong.',
   'main', 'per_piece', 180.00, 0.00, 72),
  ('Ironing Only',
   'Pressing of already-clean garments.',
   'main', 'per_piece', 25.00, 100.00, 24),
  ('Comforter / Blanket Cleaning',
   'Large-item wash for comforters, blankets and bedsheets (one machine load).',
   'main', 'per_load', 250.00, 0.00, 48),
  ('Shoe Cleaning',
   'Deep clean for sneakers and canvas shoes. Price confirmed after inspection.',
   'main', 'quotation', null, 0.00, 72),
  ('Stain Treatment',
   'Pre-treatment of visible stains before washing.',
   'add_on', 'flat', 50.00, 0.00, 24),
  ('Fabric Softener & Fragrance',
   'Premium softener and fragrance of your choice.',
   'add_on', 'flat', 30.00, 0.00, 24),
  ('Hypoallergenic Detergent',
   'Fragrance-free detergent for sensitive skin.',
   'add_on', 'flat', 40.00, 0.00, 24),
  ('Express Service',
   'Priority processing: ready in about 8 hours when ordered before noon.',
   'add_on', 'flat', 100.00, 0.00, 8)
on conflict (name) do nothing;

-- 0 = Sunday … 6 = Saturday
insert into public.operating_hours (day_of_week, opens_at, closes_at, is_closed) values
  (0, '09:00', '17:00', false),
  (1, '07:00', '20:00', false),
  (2, '07:00', '20:00', false),
  (3, '07:00', '20:00', false),
  (4, '07:00', '20:00', false),
  (5, '07:00', '20:00', false),
  (6, '08:00', '18:00', false)
on conflict (day_of_week) do nothing;

-- Part 2: icons shown on the service cards (see services.icon CHECK list).
update public.services s set icon = v.icon
from (values ('Wash & Fold', 'washing-machine'),
             ('Wash, Dry & Iron', 'iron'),
             ('Dry Cleaning', 'shirt'),
             ('Ironing Only', 'iron'),
             ('Comforter / Blanket Cleaning', 'bed'),
             ('Shoe Cleaning', 'footprints'),
             ('Stain Treatment', 'droplets'),
             ('Fabric Softener & Fragrance', 'flower'),
             ('Hypoallergenic Detergent', 'shield'),
             ('Express Service', 'zap')) as v(name, icon)
where s.name = v.name and s.icon = 'shirt';
