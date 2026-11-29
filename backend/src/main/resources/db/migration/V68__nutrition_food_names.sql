-- Food names by language (K-1287, ADR-100 #4 and Ek 4): a generic food's name as it is shown and searched in a language, with the other
-- words a user may type for it (Turkish bal for USDA Honey; English Lentil soup for the dish Mercimek çorbası). Written by
-- the project from data/food/names.json (its own words, each checked against Wikidata or by hand); no nutrient changes. Not user data.
create table nutrition.food_name
(
    food_id text not null references nutrition.food (id) on delete cascade,
    lang    text not null check (lang ~ '^[a-z]{2}$'),
    name    text not null check (length(name) between 1 and 200),
    aliases text,
    primary key (food_id, lang)
);

-- Every language's names and aliases of the food, one text, so the trigram search finds a food by any of them. Null for a food
-- without names: adding the column rewrites no row.
alter table nutrition.food
    add column localized text;

create or replace function nutrition.food_fold_search() returns trigger
    language plpgsql as
$$
begin
    -- the names after a space only when there are names: a food without them keeps the text it had
    new.search_folded := nutrition.fold_text(new.name || ' ' || coalesce(new.brand, '') || ' ' || coalesce(new.aliases, '')
        || coalesce(' ' || new.localized, ''));
    return new;
end
$$;

drop trigger food_fold_search on nutrition.food;
create trigger food_fold_search
    before insert or update of name, brand, aliases, localized
    on nutrition.food
    for each row
execute function nutrition.food_fold_search();

-- The names file recorded as the other imports are (release = its version; foods = foods named, skipped = ids the database lacks).
alter table nutrition.food_import
    drop constraint food_import_dataset_check;
alter table nutrition.food_import
    add constraint food_import_dataset_check check (dataset in ('FOUNDATION', 'SR_LEGACY', 'FNDDS', 'BRANDED', 'RECIPE', 'SEARCH_FOLDED', 'NAMES')
        or dataset ~ '^OFF(_[A-Z]{2})?$');
