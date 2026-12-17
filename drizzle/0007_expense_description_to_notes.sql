-- Custom SQL migration file, put your code below! --
UPDATE "expenses"
SET "notes" = NULLIF(concat_ws(E'\n\n', NULLIF("description", ''), NULLIF("notes", '')), ''),
    "version" = "version" + 1;
