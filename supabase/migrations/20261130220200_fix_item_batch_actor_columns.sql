-- The item batch prepare trigger writes actor columns that the original table
-- did not define. Add them so receiving stock records the actor correctly.

alter table public.item_batches
  add column if not exists created_by uuid references auth.users (id),
  add column if not exists updated_by uuid references auth.users (id);
