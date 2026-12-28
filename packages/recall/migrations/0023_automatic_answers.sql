-- The owner asked for Opus on screenshots and code, and a quicker AI for what is said. That is the choice called
-- "mixed", so a dashboard set to Opus for everything moves to it once. An admin can still choose something else later.
update settings
   set value = jsonb_set(value, '{answers}', '"mixed"'), version = version + 1, updated_at = now()
 where value->>'answers' = 'expert';
