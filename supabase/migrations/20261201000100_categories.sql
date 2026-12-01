-- Default categories (in a migration so hosted projects get them too).
insert into public.categories (slug, name, description, icon, sort_order) values
  ('houses',     'Houses & Bases',   'Starter homes, mansions and survival bases',        'house',        10),
  ('castles',    'Castles & Medieval','Keeps, walls, villages and fantasy builds',         'castle',       20),
  ('redstone',   'Redstone',         'Contraptions, doors, computers and logic',          'cpu',          30),
  ('farms',      'Farms',            'Mob, crop and resource farms',                       'wheat',        40),
  ('modern',     'Modern & City',    'Skyscrapers, roads and modern architecture',         'building-2',   50),
  ('ships',      'Ships & Vehicles', 'Boats, airships, trains and spacecraft',             'ship',         60),
  ('statues',    'Statues & Art',    'Statues, pixel art and organics',                    'palette',      70),
  ('terrain',    'Terrain',          'Mountains, trees, islands and landscapes',           'mountain',     80),
  ('interiors',  'Interiors',        'Rooms, furniture and decoration',                    'sofa',         90),
  ('other',      'Other',            'Everything else',                                    'shapes',      100)
on conflict (slug) do nothing;
