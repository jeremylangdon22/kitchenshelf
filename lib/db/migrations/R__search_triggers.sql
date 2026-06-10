-- R__search_triggers.sql
-- Maintains search_vector columns on recipe and reference.
-- Repeatable migration — re-runs whenever this file changes.
-- 2026-04-10: force re-run to fix stale ingredient_search_vector_update (renamed ingredient→recipe_ingredient in V26)
-- 2026-04-30: force re-run after recipe_ingredient renamed to recipe_item (V48)

-- ---------------------------------------------------------------------------
-- recipe search_vector
-- Weights: A = title, B = ingredient names, C = description + step instructions
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION recipe_search_vector_update()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.search_vector :=
        setweight(to_tsvector('english', coalesce(NEW.title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(NEW.description, '')), 'C') ||
        setweight(to_tsvector('english', coalesce(NEW.note, '')), 'D');
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER recipe_search_vector_trigger
BEFORE INSERT OR UPDATE ON recipe
FOR EACH ROW EXECUTE FUNCTION recipe_search_vector_update();

-- ---------------------------------------------------------------------------
-- recipe search_vector — ingredient names (weight B)
-- Fires on ingredient insert/update/delete and updates the parent recipe row.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION ingredient_search_vector_update()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_recipe_id BIGINT;
    v_ingredient_text TEXT;
BEGIN
    v_recipe_id := COALESCE(NEW.recipe_id, OLD.recipe_id);

    SELECT string_agg(name, ' ') || ' ' || string_agg(coalesce(note, ''), ' ')
    INTO v_ingredient_text
    FROM recipe_item
    WHERE recipe_id = v_recipe_id;

    UPDATE recipe
    SET search_vector = (
        setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(v_ingredient_text, '')), 'B') ||
        setweight(to_tsvector('english', coalesce(description, '')), 'C') ||
        setweight(to_tsvector('english', coalesce(note, '')), 'D')
    )
    WHERE id = v_recipe_id;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER ingredient_search_vector_trigger
AFTER INSERT OR UPDATE OR DELETE ON recipe_item
FOR EACH ROW EXECUTE FUNCTION ingredient_search_vector_update();

-- ---------------------------------------------------------------------------
-- recipe search_vector — step instructions (weight C)
-- Fires on step insert/update/delete and updates the parent recipe row.
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION step_search_vector_update()
RETURNS trigger LANGUAGE plpgsql AS $$
DECLARE
    v_recipe_id BIGINT;
    v_step_text TEXT;
BEGIN
    v_recipe_id := COALESCE(NEW.recipe_id, OLD.recipe_id);

    SELECT string_agg(s.instruction, ' ') || ' ' || string_agg(coalesce(s.note, ''), ' ')
    INTO v_step_text
    FROM recipe_step s
    WHERE s.recipe_id = v_recipe_id;

    UPDATE recipe
    SET search_vector = (
        setweight(to_tsvector('english', coalesce(title, '')), 'A') ||
        setweight(to_tsvector('english', coalesce(description, '')), 'C') ||
        setweight(to_tsvector('english', coalesce(v_step_text, '')), 'C') ||
        setweight(to_tsvector('english', coalesce(note, '')), 'D')
    )
    WHERE id = v_recipe_id;

    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER step_search_vector_trigger
AFTER INSERT OR UPDATE OR DELETE ON recipe_step
FOR EACH ROW EXECUTE FUNCTION step_search_vector_update();

-- ---------------------------------------------------------------------------
-- reference search_vector
-- Covers: title, url, content (ingredients + steps from scrape)
-- ---------------------------------------------------------------------------
CREATE OR REPLACE FUNCTION reference_search_vector_update()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
    NEW.search_vector :=
        to_tsvector('english',
            coalesce(NEW.title, '') || ' ' ||
            coalesce(NEW.url, '') || ' ' ||
            coalesce(NEW.content, '')
        );
    RETURN NEW;
END;
$$;

CREATE OR REPLACE TRIGGER reference_search_vector_trigger
BEFORE INSERT OR UPDATE ON reference
FOR EACH ROW EXECUTE FUNCTION reference_search_vector_update();
