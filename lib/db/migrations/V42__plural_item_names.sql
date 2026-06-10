-- Rename countable seeded items to plural form for consistency.
-- Pairs with R__seed_food_items.sql which now uses plural names throughout.

-- VEGETABLES
UPDATE item SET name = 'Carrots'                WHERE name = 'Carrot'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Potatoes'               WHERE name = 'Potato'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Sweet Potatoes'         WHERE name = 'Sweet Potato'          AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Beets'                  WHERE name = 'Beet'                  AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Turnips'                WHERE name = 'Turnip'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Parsnips'               WHERE name = 'Parsnip'               AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Radishes'               WHERE name = 'Radish'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Onions'                 WHERE name = 'Onion'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Yellow Onions'          WHERE name = 'Yellow Onion'          AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Red Onions'             WHERE name = 'Red Onion'             AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'White Onions'           WHERE name = 'White Onion'           AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Shallots'               WHERE name = 'Shallot'               AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Leeks'                  WHERE name = 'Leek'                  AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Green Onions'           WHERE name = 'Green Onion'           AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Tomatoes'               WHERE name = 'Tomato'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Cherry Tomatoes'        WHERE name = 'Cherry Tomato'         AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Roma Tomatoes'          WHERE name = 'Roma Tomato'           AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Heirloom Tomatoes'      WHERE name = 'Heirloom Tomato'       AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Bell Peppers'           WHERE name = 'Bell Pepper'           AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Jalapeños'              WHERE name = 'Jalapeño'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Serrano Peppers'        WHERE name = 'Serrano Pepper'        AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Poblano Peppers'        WHERE name = 'Poblano Pepper'        AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Habaneros'              WHERE name = 'Habanero'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Eggplants'              WHERE name = 'Eggplant'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Pumpkins'               WHERE name = 'Pumpkin'               AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Green Beans'            WHERE name = 'Green Bean'            AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Artichokes'             WHERE name = 'Artichoke'             AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Cucumbers'              WHERE name = 'Cucumber'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Cremini Mushrooms'      WHERE name = 'Cremini Mushroom'      AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Shiitake Mushrooms'     WHERE name = 'Shiitake Mushroom'     AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Portobello Mushrooms'   WHERE name = 'Portobello Mushroom'   AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'White Button Mushrooms' WHERE name = 'White Button Mushroom' AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Oyster Mushrooms'       WHERE name = 'Oyster Mushroom'       AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Porcini Mushrooms'      WHERE name = 'Porcini Mushroom'      AND chef_id IS NULL AND is_seeded = TRUE;

-- FRUITS
UPDATE item SET name = 'Lemons'                 WHERE name = 'Lemon'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Limes'                  WHERE name = 'Lime'                  AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Oranges'                WHERE name = 'Orange'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Grapefruits'            WHERE name = 'Grapefruit'            AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Blood Oranges'          WHERE name = 'Blood Orange'          AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Clementines'            WHERE name = 'Clementine'            AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Meyer Lemons'           WHERE name = 'Meyer Lemon'           AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Strawberries'           WHERE name = 'Strawberry'            AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Blueberries'            WHERE name = 'Blueberry'             AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Raspberries'            WHERE name = 'Raspberry'             AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Blackberries'           WHERE name = 'Blackberry'            AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Cranberries'            WHERE name = 'Cranberry'             AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Peaches'                WHERE name = 'Peach'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Nectarines'             WHERE name = 'Nectarine'             AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Plums'                  WHERE name = 'Plum'                  AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Cherries'               WHERE name = 'Cherry'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Apricots'               WHERE name = 'Apricot'               AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Apples'                 WHERE name = 'Apple'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Pears'                  WHERE name = 'Pear'                  AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Quinces'                WHERE name = 'Quince'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Bananas'                WHERE name = 'Banana'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Mangoes'                WHERE name = 'Mango'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Pineapples'             WHERE name = 'Pineapple'             AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Papayas'                WHERE name = 'Papaya'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Avocados'               WHERE name = 'Avocado'               AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Coconuts'               WHERE name = 'Coconut'               AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Watermelons'            WHERE name = 'Watermelon'            AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Cantaloupes'            WHERE name = 'Cantaloupe'            AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Honeydews'              WHERE name = 'Honeydew'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Grapes'                 WHERE name = 'Grape'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Figs'                   WHERE name = 'Fig'                   AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Pomegranates'           WHERE name = 'Pomegranate'           AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Passion Fruits'         WHERE name = 'Passion Fruit'         AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Guavas'                 WHERE name = 'Guava'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Lychees'                WHERE name = 'Lychee'                AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Dates'                  WHERE name = 'Date'                  AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Dried Cranberries'      WHERE name = 'Dried Cranberry'       AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Dried Apricots'         WHERE name = 'Dried Apricot'         AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Prunes'                 WHERE name = 'Prune'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Plantains'              WHERE name = 'Plantain'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Dragon Fruits'          WHERE name = 'Dragon Fruit'          AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Kiwis'                  WHERE name = 'Kiwi'                  AND chef_id IS NULL AND is_seeded = TRUE;

-- FRESH HERBS
UPDATE item SET name = 'Bay Leaves'             WHERE name = 'Bay Leaf'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Makrut Lime Leaves'     WHERE name = 'Makrut Lime Leaf'      AND chef_id IS NULL AND is_seeded = TRUE;

-- FISH
UPDATE item SET name = 'Sardines'               WHERE name = 'Sardine'               AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Anchovies'              WHERE name = 'Anchovy'               AND chef_id IS NULL AND is_seeded = TRUE;

-- POULTRY
UPDATE item SET name = 'Chicken Breasts'        WHERE name = 'Chicken Breast'        AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Turkey Breasts'         WHERE name = 'Turkey Breast'         AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Duck Breasts'           WHERE name = 'Duck Breast'           AND chef_id IS NULL AND is_seeded = TRUE;

-- BAKERY
UPDATE item SET name = 'Baguettes'              WHERE name = 'Baguette'              AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'English Muffins'        WHERE name = 'English Muffin'        AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Bagels'                 WHERE name = 'Bagel'                 AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Flour Tortillas'        WHERE name = 'Flour Tortilla'        AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Corn Tortillas'         WHERE name = 'Corn Tortilla'         AND chef_id IS NULL AND is_seeded = TRUE;
UPDATE item SET name = 'Croissants'             WHERE name = 'Croissant'             AND chef_id IS NULL AND is_seeded = TRUE;

-- HOUSEHOLD
UPDATE item SET name = 'Toothbrushes'           WHERE name = 'Toothbrush'            AND chef_id IS NULL AND is_seeded = TRUE;
