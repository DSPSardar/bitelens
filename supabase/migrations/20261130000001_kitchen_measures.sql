-- Kitchen measures: the app shows cups, spoons and pieces instead of grams, because most
-- people have no kitchen scale. Each ingredient says how many grams are in one home unit.
-- The columns are nullable so this applies cleanly to a database that already has
-- ingredients; the seed fills them, and the app falls back to "piece" when one is missing.
alter table public.ingredients
  add column measure_one text,
  add column measure_many text,
  add column measure_grams numeric(7, 2) check (measure_grams > 0),
  -- 'usda' = from USDA FoodData Central portion data; 'kitchen' = a standard kitchen conversion
  add column measure_source text check (measure_source in ('usda', 'kitchen'));
