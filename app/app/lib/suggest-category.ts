export function suggestCategory(name: string): { parent: string; sub: string } | null {
  const has = (words: string[]) =>
    words.some(w => new RegExp(`\\b${w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i').test(name))

  const rules: [string[], string, string][] = [
    [['beef', 'steak', 'brisket', 'sirloin', 'ribeye', 'flank steak', 'chuck', 'ground beef', 'burger patty', 'short rib', 'oxtail'], 'Meat & Seafood', 'Beef'],
    [['pork', 'bacon', 'ham', 'prosciutto', 'sausage', 'salami', 'chorizo', 'pancetta', 'lard', 'guanciale', 'mortadella', 'pepperoni'], 'Meat & Seafood', 'Pork'],
    [['chicken', 'turkey', 'duck', 'cornish hen', 'quail'], 'Meat & Seafood', 'Poultry'],
    [['lamb', 'mutton', 'rack of lamb'], 'Meat & Seafood', 'Lamb'],
    [['salmon', 'tuna', 'cod', 'halibut', 'tilapia', 'trout', 'sea bass', 'mahi', 'anchovy', 'anchovies', 'sardine', 'sardines', 'herring', 'snapper', 'swordfish', 'catfish', 'perch', 'flounder', 'sole', 'branzino', 'mackerel'], 'Meat & Seafood', 'Fish'],
    [['shrimp', 'crab', 'lobster', 'scallop', 'scallops', 'mussel', 'mussels', 'clam', 'clams', 'oyster', 'oysters', 'squid', 'octopus', 'crayfish'], 'Meat & Seafood', 'Shellfish'],
    [['eggplant', 'carrot', 'carrots', 'broccoli', 'spinach', 'kale', 'lettuce', 'tomato', 'tomatoes', 'cucumber', 'zucchini', 'squash', 'bell pepper', 'onion', 'onions', 'garlic', 'celery', 'corn', 'peas', 'asparagus', 'artichoke', 'brussels sprout', 'cauliflower', 'mushroom', 'mushrooms', 'potato', 'potatoes', 'radish', 'beet', 'beets', 'leek', 'leeks', 'shallot', 'shallots', 'chard', 'arugula', 'turnip', 'fennel', 'cabbage', 'bok choy', 'sweet potato', 'yam', 'tomatillo', 'jalapeño', 'jalapeno', 'serrano', 'habanero', 'scallion', 'scallions', 'parsnip', 'rutabaga', 'kohlrabi', 'jicama', 'okra', 'collard', 'endive', 'radicchio', 'watercress'], 'Produce', 'Vegetables'],
    [['apple', 'apples', 'banana', 'bananas', 'orange', 'oranges', 'lemon', 'lemons', 'lime', 'limes', 'grape', 'grapes', 'strawberry', 'strawberries', 'blueberry', 'blueberries', 'raspberry', 'raspberries', 'cherry', 'cherries', 'peach', 'peaches', 'mango', 'mangoes', 'pineapple', 'watermelon', 'melon', 'plum', 'plums', 'pear', 'pears', 'kiwi', 'coconut', 'avocado', 'avocados', 'fig', 'figs', 'pomegranate', 'papaya', 'guava', 'passion fruit', 'cantaloupe', 'honeydew', 'nectarine', 'nectarines', 'apricot', 'apricots', 'tangerine', 'clementine', 'grapefruit', 'persimmon', 'quince', 'dragonfruit'], 'Produce', 'Fruits'],
    [['basil', 'cilantro', 'parsley', 'rosemary', 'thyme', 'sage', 'mint', 'dill', 'chive', 'chives', 'tarragon', 'oregano', 'chervil', 'lemongrass', 'bay leaf', 'bay leaves', 'marjoram', 'savory'], 'Produce', 'Fresh Herbs'],
    [['eggs', 'egg'], 'Dairy & Eggs', 'Eggs'],
    [['butter', 'ghee', 'margarine', 'clarified butter'], 'Dairy & Eggs', 'Butter'],
    [['cheddar', 'parmesan', 'parmigiano', 'mozzarella', 'brie', 'feta', 'gouda', 'ricotta', 'gruyere', 'gruyère', 'provolone', 'gorgonzola', 'camembert', 'manchego', 'asiago', 'pecorino', 'halloumi', 'burrata', 'cottage cheese', 'cream cheese', 'cheese'], 'Dairy & Eggs', 'Cheese'],
    [['yogurt', 'creme fraiche', 'crème fraîche', 'sour cream', 'labneh', 'kefir'], 'Dairy & Eggs', 'Yogurt'],
    [['milk', 'cream', 'buttermilk', 'half and half', 'oat milk', 'almond milk', 'soy milk', 'coconut cream', 'heavy cream', 'whipping cream', 'evaporated milk', 'condensed milk'], 'Dairy & Eggs', 'Milk & Cream'],
    [['olive oil', 'vegetable oil', 'canola oil', 'sesame oil', 'avocado oil', 'sunflower oil', 'grapeseed oil', 'coconut oil', 'peanut oil', 'truffle oil'], 'Dry Goods', 'Oils'],
    [['balsamic', 'vinegar', 'rice vinegar', 'red wine vinegar', 'white wine vinegar', 'apple cider vinegar', 'sherry vinegar'], 'Dry Goods', 'Vinegars'],
    [['ketchup', 'mustard', 'mayonnaise', 'mayo', 'hot sauce', 'soy sauce', 'worcestershire', 'fish sauce', 'oyster sauce', 'sriracha', 'tahini', 'miso', 'pesto', 'relish', 'salsa', 'jam', 'jelly', 'hoisin', 'teriyaki', 'marinara', 'aioli', 'chimichurri', 'tzatziki', 'hummus', 'pasta sauce', 'tomato sauce', 'chili sauce', 'ponzu', 'gochujang', 'sambal', 'harissa', 'XO sauce'], 'Dry Goods', 'Condiments & Sauces'],
    [['almond', 'almonds', 'cashew', 'cashews', 'walnut', 'walnuts', 'pecan', 'pecans', 'peanut', 'peanuts', 'pistachio', 'pistachios', 'pine nut', 'pine nuts', 'macadamia', 'hazelnut', 'hazelnuts', 'sunflower seeds', 'pumpkin seeds', 'sesame seeds', 'chia seeds', 'flaxseed', 'hemp seeds', 'poppy seeds'], 'Dry Goods', 'Nuts & Seeds'],
    [['lentils', 'lentil', 'chickpeas', 'chickpea', 'black beans', 'black bean', 'kidney beans', 'kidney bean', 'navy beans', 'pinto beans', 'cannellini', 'split peas', 'dried beans', 'dried bean', 'white beans', 'edamame'], 'Dry Goods', 'Dried Legumes'],
    [['rice', 'pasta', 'noodles', 'noodle', 'quinoa', 'oats', 'barley', 'farro', 'couscous', 'polenta', 'bulgur', 'breadcrumbs', 'bread crumbs', 'panko', 'spaghetti', 'penne', 'linguine', 'fettuccine', 'udon', 'ramen', 'orzo', 'gnocchi', 'tortellini', 'ravioli', 'lasagna', 'farfalle', 'rigatoni', 'vermicelli', 'angel hair', 'buckwheat', 'millet', 'amaranth', 'teff', 'spelt', 'grits', 'oatmeal', 'rolled oats', 'steel cut oats', 'wild rice', 'basmati', 'jasmine rice'], 'Dry Goods', 'Grains & Pasta'],
    [['chicken broth', 'beef broth', 'vegetable broth', 'chicken stock', 'beef stock', 'diced tomatoes', 'tomato paste', 'canned tomatoes', 'coconut milk', 'broth', 'stock'], 'Dry Goods', 'Canned & Jarred'],
    [['cumin', 'paprika', 'cinnamon', 'turmeric', 'coriander', 'chili powder', 'cayenne', 'garlic powder', 'onion powder', "za'atar", 'zaatar', 'sumac', 'cardamom', 'nutmeg', 'cloves', 'star anise', 'allspice', 'italian seasoning', 'herbes de provence', 'old bay', 'cajun seasoning', 'curry powder', 'garam masala', 'five spice', 'smoked paprika', 'chili flakes', 'red pepper flakes', 'black pepper', 'white pepper', 'salt', 'sea salt', 'kosher salt', 'dried oregano', 'dried basil', 'dried thyme', 'dried rosemary', 'dried parsley', 'dried dill', 'dried mint', 'dried chili', 'seasoning', 'ras el hanout', 'berbere', 'baharat', 'dukkah', 'annatto', 'saffron', 'fennel seeds', 'mustard seeds', 'caraway', 'celery seeds', 'fenugreek', 'asafoetida'], 'Baking & Spices', 'Dried Herbs & Spices'],
    [['sugar', 'brown sugar', 'powdered sugar', 'baking powder', 'baking soda', 'yeast', 'vanilla extract', 'vanilla', 'chocolate chips', 'chocolate', 'cocoa powder', 'cocoa', 'honey', 'maple syrup', 'molasses', 'cornstarch', 'corn starch', 'gelatin', 'cream of tartar', 'confectioners', 'flour', 'cake flour', 'bread flour', 'almond flour', 'corn syrup', 'agave', 'xanthan gum', 'pectin', 'food coloring', 'sprinkles', 'demerara', 'turbinado'], 'Baking & Spices', 'Baking'],
    [['sourdough', 'baguette', 'ciabatta', 'pita', 'naan', 'flatbread', 'hamburger buns', 'hot dog buns', 'bagels', 'bagel', 'english muffin', 'sandwich bread', 'whole wheat bread', 'white bread', 'rye bread', 'brioche', 'challah', 'focaccia', 'tortilla', 'tortillas', 'bread rolls', 'bread'], 'Bakery', 'Bread'],
    [['croissant', 'croissants', 'danish', 'scone', 'scones', 'pastry', 'muffin', 'muffins', 'crumpet', 'phyllo', 'puff pastry'], 'Bakery', 'Pastry'],
    [['wine', 'rosé', 'champagne', 'prosecco', 'chardonnay', 'cabernet', 'merlot', 'pinot noir', 'sauvignon blanc', 'riesling', 'pinot grigio'], 'Beverages', 'Wine'],
    [['beer', 'ale', 'lager', 'stout', 'porter', 'ipa'], 'Beverages', 'Beer'],
    [['whiskey', 'bourbon', 'rum', 'gin', 'vodka', 'tequila', 'brandy', 'liqueur', 'vermouth', 'bitters', 'mezcal', 'sake', 'kahlua', 'amaretto', 'baileys', 'cointreau', 'grand marnier'], 'Beverages', 'Spirits & Mixers'],
    [['juice', 'lemonade', 'soda', 'sparkling water', 'ginger ale', 'club soda', 'tonic water', 'coconut water'], 'Beverages', 'Juices & Drinks'],
    [['tea', 'coffee', 'espresso', 'matcha', 'herbal tea', 'green tea', 'black tea', 'chamomile', 'chai'], 'Beverages', 'Tea & Coffee'],
  ]

  for (const [keywords, parent, sub] of rules) {
    if (has(keywords)) return { parent, sub }
  }
  return null
}
