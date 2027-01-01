"""Builds data/pantry.json, data/meals.json and data/prices.json from the
Oct 21, 2026 heb.com pull (H-E-B Main St, store 789, Frisco).

Run from the repo root:  python3 tools/build_data.py
"""
import json
from pathlib import Path

PULL_DATE = "2026-10-21"
STORE = {"name": "H-E-B Main St", "number": 789, "address": "4800 Main St, Frisco TX 75033"}

# key, HEB product id, product name, size, section (shopping-list group),
# aisle text from heb.com, list price, current price, flags, coupon
RAW = [
    # Tacos (Tue)
    ("ground-beef",      "1661154",  "H-E-B Prime 1 Ground Beef Chuck, 80% Lean", "1 lb", "Meat", "In Meat Market on the Left Wall", 7.49, 7.49, "", None),
    ("taco-seasoning",   "706450",   "H-E-B Taco Seasoning Mix", "1.25 oz", "Pantry", "Aisle 8", 0.68, 0.68, "coupon", "Buy H-E-B Flour Tortillas 20 ct, get this free (exp 2026-11-03)"),
    ("flour-tortillas",  "465325",   "H-E-B Bakery Flour Tortillas", "20 ct", "Bakery", "On the Right Edge of Bakery", 4.88, 3.96, "pricecut", None),
    ("shredded-cheddar", "127182",   "H-E-B Mild Cheddar Shredded Cheese", "8 oz", "Dairy", "In Meat Market on the Back Wall", 2.98, 2.98, "coupon", "Buy Mi Tienda Fully Cooked Fajitas, get this free (exp 2026-10-27)"),
    ("sour-cream",       "314026",   "H-E-B Regular Sour Cream", "16 oz", "Dairy", "In Dairy on the Right Wall", 2.40, 2.40, "", None),
    ("iceberg-lettuce",  "319375",   "Fresh Iceberg Lettuce", "Each", "Produce", "In Produce on the Left Wall", 2.29, 2.29, "", None),
    ("roma-tomatoes",    "318578",   "Fresh Roma Tomato", "Avg. 0.29 lb (price is per tomato)", "Produce", "In Produce", 0.22, 0.22, "", None),
    ("salsa",            "3463050",  "H-E-B Fresh Salsa - Mild", "16 oz", "Produce", "In Produce on the Front Wall", 4.26, 4.26, "", None),
    ("pico",             "2159976",  "H-E-B Pico de Gallo - Mild", "14 oz", "Produce", "In Produce on the Front Wall", 4.98, 4.98, "", None),
    ("mexican-blend",    "543845",   "H-E-B Mexican Style Shredded Cheese Blend", "8 oz", "Dairy", "In Meat Market on the Back Wall", 2.98, 2.98, "", None),
    # Spaghetti (Wed)
    ("spaghetti",        "1567287",  "H-E-B Spaghetti Noodles", "16 oz", "Pantry", "Aisle 7", 1.12, 1.12, "", None),
    ("marinara",         "1535352",  "H-E-B Healthy Marinara Pasta Sauce", "15.5 oz", "Pantry", "Aisle 7", 2.58, 2.20, "pricecut", None),
    ("parmesan",         "3656524",  "H-E-B Grated Parmesan Cheese", "8 oz", "Dairy", "In Meat Market on the Back Wall", 3.49, 3.49, "", None),
    ("garlic-bread",     "509022",   "H-E-B Frozen Garlic Bread - Traditional", "16 oz", "Frozen", "Aisle 15", 2.38, 2.38, "", None),
    ("yellow-onions",    "449732",   "Fresh Yellow Onions", "3 lb bag", "Produce", "In Produce", 2.82, 2.82, "", None),
    # Meat-and-three (Thu)
    ("kevins-chicken",   "3272540",  "Kevin's Natural Foods Paleo Korean Style BBQ Chicken", "16 oz", "Meal Simple", "On the Right Edge of Meal Simple", 9.78, 9.78, "", None),
    ("broccoli-florets", "1742409",  "Fresh Steamable Broccoli Florets", "12 oz", "Produce", "In Produce on the Front Wall", 2.68, 2.68, "coupon", "Buy Meal Simple chicken (sold hot), get this free (exp 2026-11-03)"),
    ("jasmine-rice",     "2057455",  "H-E-B Thai Hom Mali Jasmine Rice", "2 lbs", "Pantry", "Aisle 7", 3.57, 3.57, "", None),
    ("chicken-breast",   "5244502",  "H-E-B Natural Boneless Chicken Breasts - Value Pack", "Avg. 4.9 lbs", "Meat", "In Meat Market on the Back Wall", 22.98, 14.65, "sale", None),
    # Weekly checklist staples
    ("eggs",             "2177042",  "H-E-B Grade AA Cage Free Large White Eggs", "18 ct", "Dairy", "In Dairy on the Right Wall", 4.29, 4.29, "", None),
    ("whole-milk",       "314130",   "H-E-B Whole Milk", "1 gal", "Dairy", "In Dairy on the Back Wall", 2.82, 2.82, "coupon", "Buy Huggies diapers, get this free (exp 2026-11-03)"),
    ("white-bread",      "395830",   "H-E-B Round Top Large White Enriched Sliced Bread", "20 oz", "Bakery", "Aisle 6", 2.48, 2.48, "coupon", "2 for $4 when you buy 2 (exp 2026-11-03)"),
    ("mandarins",        "10984012", "H-E-B Bella Mandarins (Cuties-style)", "3 lb bag", "Produce", "In Produce", 3.57, 2.97, "sale", None),
    ("oranges",          "10986009", "H-E-B Fresh Navel Oranges", "4 lb bag", "Produce", "In Produce", 5.22, 5.22, "", None),
    ("grapes-red",       "1562550",  "Fresh Red Seedless Grapes", "3 lb", "Produce", "In Produce on the Front Wall", 9.43, 9.43, "", None),
    ("grapes-green",     "1266309",  "Fresh White (Green) Seedless Grapes", "3 lb", "Produce", "In Produce on the Front Wall", 9.43, 9.43, "", None),
    ("strawberries",     "321286",   "Fresh Strawberries", "1 lb", "Produce", "In Produce on the Front Wall", 2.77, 2.77, "", None),
    ("blueberries",      "1146492",  "Fresh Blueberries", "11 oz", "Produce", "In Produce on the Front Wall", 4.19, 4.19, "", None),
    ("pears",            "320727",   "Fresh Bartlett Pears", "3 lbs", "Produce", "In Produce", 3.44, 3.44, "", None),
    ("pineapple",        "8630008",  "H-E-B Fresh Premium Pineapple", "Each", "Produce", "In Produce", 4.70, 4.70, "", None),
    ("watermelon-cut",   "1196328",  "H-E-B Fresh Cut Seedless Watermelon - Large", "Avg. 1.35 lbs", "Produce", "In Produce on the Front Wall", 6.02, 6.02, "", None),
    ("bananas",          "377497",   "Fresh Bunch of Bananas, 4-7 Bananas", "Avg. 2.4 lbs", "Produce", "In Produce", 1.18, 1.18, "", None),
    ("apples",           "12118021", "Rockit Fresh Miniature Apples", "3 lb", "Produce", "In Produce", 7.99, 7.99, "", None),
    ("butter",           "126467",   "H-E-B Sweet Cream Salted Butter Sticks", "4 ct", "Dairy", "In Dairy on the Right Wall", 3.98, 3.58, "pricecut", None),
    ("heb-cola",         "126644",   "H-E-B Original Cola 12 pk Cans", "12 oz cans", "Beverages", "Aisle 27", 5.00, 5.00, "coupon", "2 for $8 when you buy 2 (exp 2026-11-03)"),
    ("coffee",           "7421540",  "CAFE Olé by H-E-B Taste of DFW Medium Roast Ground Coffee", "12 oz", "Beverages", "Aisle 25", 8.98, 8.98, "coupon", "Buy 2, get free H-E-B Twisters cookies (exp 2026-11-03)"),
    ("protein-shakes",   "3766635",  "Slate High Protein Milk Shake - Classic Chocolate (20g)", "11 oz can", "Pantry", "Aisle 5", 3.28, 3.28, "", None),   # Brad: Slate 20g chocolate, sold single
    ("energy-drinks",    "1445080",  "Monster Energy Zero Sugar Energy Drink 4 pk Cans", "16 oz cans", "Beverages", "Aisle 27", 9.48, 9.48, "", None),
    ("celsius",          "1256960",  "Celsius Zero Sugar Sparkling Energy Drinks 4 pk - Wild Berry", "12 oz cans", "Beverages", "Aisle 4", 7.75, 7.75, "", None),
    ("celsius-12",       "5850098",  "Celsius Zero Sugar Variety Pack 12 pk", "12 oz cans", "Beverages", "Aisle 4", 22.54, 22.54, "", None),
    ("red-bull",         "1057226",  "Red Bull Original Energy Drink 4 pk Cans", "12 oz cans", "Beverages", "Aisle 27", 11.48, 11.48, "", None),
    ("bum-energy",       "15819032", "BUM Energy Zero Sugar Energy Drink - Cola", "12 oz can", "Beverages", "Aisle 5", 1.94, 1.94, "", None),
    ("bum-12",           "16106014", "BUM Energy Classic Soda Variety Pack 12 pk", "12 oz cans", "Beverages", "Aisle 4", 24.13, 24.13, "", None),
    ("red-bull-sf",      "1059685",  "Red Bull Sugar Free 4 pk Cans", "12 oz cans", "Beverages", "Aisle 27", 12.05, 12.05, "", None),
    ("monster-ultra-12", "4774005",  "Monster Energy Zero Ultra Sugar Free 12 pk", "16 oz cans", "Beverages", "Aisle 27", 25.18, 22.66, "pricecut", None),
    ("gatorade-zero",    "2764002",  "Gatorade Zero Sugar Lemon Lime 8 pk Bottles", "20 oz bottles", "Beverages", "Aisle 24", 7.32, 7.32, "", None),
    ("sweet-tea",        "1540546",  "H-E-B Texas-Style Brewed Sweet Iced Tea", "64 oz", "Beverages", "Aisle 24", 2.50, 2.50, "", None),
    ("diet-sweet-tea",   "1540553",  "H-E-B Diet Texas-Style Brewed Sweet Iced Tea", "64 oz", "Beverages", "Aisle 24", 2.50, 2.50, "", None),
    ("pure-leaf-unsweet","1870737",  "Pure Leaf Unsweetened Real Brewed Tea", "64 oz", "Beverages", "Aisle 24", 3.64, 3.64, "", None),
    ("diet-cola-cf",     "126850",   "H-E-B Caffeine-Free Diet Original Cola 12 pk Cans", "12 oz cans", "Beverages", "Aisle 27", 5.00, 5.00, "", None),
    ("diet-cola",        "127787",   "H-E-B Diet Original Cola 12 pk Cans", "12 oz cans", "Beverages", "Aisle 27", 5.00, 5.00, "", None),
    ("gatorade",         "149725",   "Gatorade Fruit Punch Thirst Quencher 8 pk Bottles", "20 oz bottles", "Beverages", "Aisle 24", 6.97, 6.97, "", None),   # flavor: Brad to confirm
    ("iced-tea",         "1540560",  "H-E-B Texas-Style Brewed Unsweet Iced Tea", "64 oz", "Beverages", "Aisle 24", 2.38, 2.38, "", None),
    ("goldfish",         "5808502",  "Goldfish Baked Cheddar Crackers - Family Size", "10 oz", "Snacks", "Aisle 11", 3.52, 3.52, "", None),
    ("string-cheese",    "1894949",  "H-E-B Low Moisture Part-Skim Mozzarella String Cheese, 12 ct", "10 oz", "Dairy", "In Meat Market on the Back Wall", 3.89, 3.89, "", None),
    ("peanut-butter",    "1581938",  "H-E-B Made in Texas Creamy Peanut Butter", "18 oz", "Pantry", "Aisle 6", 2.62, 2.62, "", None),
    ("cereal",           "2772004",  "H-E-B Honey & Nut Corn Flakes Cereal with Granola", "18 oz", "Pantry", "Aisle 9", 3.48, 3.48, "", None),
    ("tortilla-chips",   "1387370",  "H-E-B Restaurant-Style White Corn Tortilla Chips - Party Size", "18 oz", "Snacks", "Aisle 12", 3.98, 3.58, "pricecut", None),
    ("frozen-pizza",     "288583",   "H-E-B Uncured Pepperoni Rising Crust Frozen Pizza", "25.45 oz", "Frozen", "Aisle 14", 4.46, 4.46, "coupon", "$1 off any H-E-B frozen pizza (exp 2026-10-27)"),
    ("olive-oil",        "127074",   "H-E-B Extra Virgin Olive Oil", "17 oz", "Pantry", "Aisle 10", 8.28, 8.28, "", None),
    # Added Oct 22 from the nutrition guide list
    ("ground-beef-85"      , "312957", "H-E-B 100% Pure Ground Beef Round, 85% Lean", "1 lb", "Meat", "In Meat Market", 7.23, 7.23, "", None),
    ("ground-beef-90"      , "312958", "H-E-B 100% Pure Ground Beef Sirloin, 90% Lean", "1 lb", "Meat", "In Meat Market", 7.75, 7.75, "", None),
    ("ribeye"              , "371743", "H-E-B Boneless Beef Ribeye Steak, Thick Cut", "Avg. 1.0 lb", "Meat", "In Meat Market", 16.26, 16.26, "", None),
    ("ny-strip"            , "371801", "H-E-B Boneless Beef New York Strip Steak", "Avg. 0.65 lb", "Meat", "In Meat Market", 9.89, 9.89, "", None),
    ("sirloin"             , "371837", "H-E-B Beef Top Sirloin Steak Center Cut Value Pack", "Avg. 2.31 lbs", "Meat", "In Meat Market", 25.43, 25.43, "", None),
    ("flank-steak"         , "371450", "H-E-B Beef Flank Steak", "Avg. 1.21 lbs", "Meat", "In Meat Market", 13.96, 13.96, "", None),
    ("skirt-steak"         , "371434", "H-E-B Beef Inside Skirt Steak", "Avg. 0.87 lb", "Meat", "In Meat Market", 10.41, 10.41, "", None),
    ("pork-chops"          , "372693", "H-E-B Boneless Center Loin Pork Chops - Value Pack", "Avg. 1.64 lbs", "Meat", "In Meat Market", 6.35, 6.35, "", None),
    ("pork-tenderloin"     , "960257", "H-E-B Natural Pork Tenderloin", "Avg. 1.27 lbs", "Meat", "In Meat Market", 9.72, 9.72, "", None),
    ("pork-loin"           , "372757", "H-E-B Boneless Center Cut Pork Loin Roast", "Avg. 2.72 lbs", "Meat", "In Meat Market", 8.54, 8.54, "", None),
    ("pork-sausage"        , "126264", "H-E-B Premium Pork Breakfast Sausage - Regular", "32 oz", "Meat", "In Meat Market", 8.18, 8.18, "", None),
    ("thighs-boneless"     , "790544", "H-E-B Natural Boneless Skinless Chicken Thighs", "Avg. 2.0 lbs", "Meat", "In Meat Market", 9.42, 9.42, "", None),
    ("thighs-bonein"       , "684585", "H-E-B Natural Bone-in Skin-on Chicken Thighs", "Avg. 2.15 lbs", "Meat", "In Meat Market", 4.49, 4.49, "", None),
    ("ground-chicken"      , "938526", "H-E-B Ground Chicken Breast, 97% Lean", "Avg. 1.0 lb", "Meat", "In Meat Market", 3.91, 3.91, "", None),
    ("ground-turkey"       , "529848", "H-E-B Ground Turkey, 93% Lean", "16 oz", "Meat", "In Meat Market", 5.13, 5.13, "", None),
    ("salmon"              , "3608031", "H-E-B Responsibly Raised Fresh Atlantic Salmon Fillet", "per lb", "Seafood", "In Seafood on the Left Wall", 13.62, 13.62, "", None),
    ("catfish"             , "373281", "H-E-B Fish Market Fresh Catfish Fillet", "per lb", "Seafood", "In Seafood on the Left Wall", 8.68, 8.68, "", None),
    ("shrimp"              , "4725053", "H-E-B Wild Caught Frozen Peeled Large Texas Gulf Raw Shrimp", "1 lb", "Seafood", "In Seafood on the Left Wall", 8.37, 8.37, "", None),
    ("russet"              , "318997", "H-E-B Texas Roots Fresh Russet Potatoes", "5 lb bag", "Produce", "In Produce", 2.93, 2.93, "", None),
    ("gold-potatoes"       , "591301", "Fresh Gold Potatoes", "5 lb bag", "Produce", "In Produce", 6.55, 6.55, "", None),
    ("sweet-potato"        , "318978", "Fresh Sweet Potato", "Avg. 0.87 lb", "Produce", "In Produce", 0.9, 0.9, "", None),
    ("basmati"             , "2057447", "H-E-B Extra Long Grain Basmati Rice", "2 lbs", "Pantry", "Aisle 7", 3.8, 3.8, "", None),
    ("oats"                , "1527031", "H-E-B Old Fashioned Oats", "42 oz", "Pantry", "Aisle 9", 4.39, 4.39, "", None),
    ("sourdough"           , "2112928", "H-E-B Bakery Scratch Round Sourdough Bread", "22 oz", "Bakery", "On the Right Edge of Bakery", 4.7, 4.7, "", None),
    ("ezekiel"             , "178352", "Food For Life Ezekiel 4:9 Sprouted Grain Bread", "24 oz", "Frozen", "Aisle 15", 7.33, 7.33, "", None),
    ("siete"               , "2059978", "Siete Almond Flour Grain Free Tortillas", "8 ct", "Frozen", "Aisle 15", 8.25, 8.25, "", None),
    ("corn-tortillas"      , "3989007", "H-E-B Street Taco White Corn Tortillas", "24 ct", "Bakery", "Aisle 6", 1.76, 1.76, "", None),
    ("wheat-bread"         , "672611", "H-E-B 100% Whole Wheat Sliced Bread", "20 oz", "Bakery", "Aisle 6", 2.68, 2.38, "pricecut", None),
    ("burger-buns"         , "5635588", "H-E-B Bakery Brioche Hamburger Buns", "4 ct", "Bakery", "On the Right Edge of Bakery", 4.18, 4.18, "", None),
    ("penne"               , "1567265", "H-E-B Penne Rigate Pasta Noodles", "16 oz", "Pantry", "Aisle 7", 1.18, 1.18, "", None),
    ("rigatoni"            , "2151937", "H-E-B Rigatoni Pasta Noodles", "16 oz", "Pantry", "Aisle 7", 1.18, 1.18, "", None),
    ("butternut"           , "318866", "Fresh Butternut Squash", "Avg. 3.2 lbs", "Produce", "In Produce on the Left Wall", 4.92, 4.92, "", None),
    ("acorn-squash"        , "374723", "Fresh Acorn Squash", "Avg. 1.67 lbs", "Produce", "In Produce on the Left Wall", 2.59, 2.59, "", None),
    ("spaghetti-squash"    , "318864", "Fresh Spaghetti Squash", "Avg. 3.18 lbs", "Produce", "In Produce on the Left Wall", 4.93, 4.93, "", None),
    ("peas"                , "125656", "H-E-B Frozen Green Peas", "16 oz", "Frozen", "Aisle 17", 1.45, 1.45, "", None),
    ("corn"                , "126276", "H-E-B Frozen Super Sweet Corn", "16 oz", "Frozen", "Aisle 17", 1.55, 1.41, "pricecut", None),
    ("raspberries"         , "321289", "Fresh Raspberries", "6 oz", "Produce", "In Produce on the Front Wall", 2.7, 2.7, "", None),
    ("blackberries"        , "321290", "Fresh Blackberries", "6 oz", "Produce", "In Produce on the Front Wall", 3.01, 3.01, "", None),
    ("dates"               , "1623373", "Natural Delights Fresh Pitted Medjool Dates", "12 oz", "Produce", "In Produce", 6.28, 6.28, "", None),
    ("peaches"             , "320978", "H-E-B Yellow Peach", "Avg. 0.53 lb", "Produce", "In Produce", 1.66, 1.66, "", None),
    ("honey"               , "1626659", "H-E-B Texas Wildflower Honey", "12 oz", "Pantry", "Aisle 6", 5.12, 5.12, "", None),
    ("yogurt"              , "313850", "Dannon Whole Milk Plain Yogurt", "32 oz", "Dairy", "In Dairy on the Back Wall", 3.74, 3.74, "", None),
    ("kerrygold"           , "1507870", "Kerrygold Grass-Fed Pure Irish Butter", "8 oz", "Dairy", "In Dairy on the Right Wall", 5.84, 5.84, "", None),
    ("ghee"                , "1928167", "4th & Heart Ghee Clarified Butter - Original", "9 oz", "Pantry", "Aisle 10", 12.05, 12.05, "", None),
    ("tallow"              , "15798526", "Real Good Foods Co. Angus Beef Tallow Cooking Oil", "14 oz", "Pantry", "Aisle 10", 8.37, 8.37, "", None),
    ("avocado-oil"         , "3677516", "H-E-B Avocado Oil", "51 oz", "Pantry", "Aisle 10", 24.65, 24.65, "", None),
    ("coconut-oil"         , "1936524", "H-E-B Organics Refined Coconut Oil", "56 oz", "Pantry", "Aisle 10", 14.31, 14.31, "", None),
    ("avocados"            , "6180070", "H-E-B Fresh Hass Avocados", "5 ct", "Produce", "In Produce", 7.32, 6.27, "pricecut", None),
    ("monterey-jack"       , "126021", "H-E-B Monterey Jack Shredded Cheese", "8 oz", "Dairy", "In Meat Market on the Back Wall", 3.13, 3.13, "", None),
    ("mozzarella"          , "1638093", "H-E-B Low Moisture Whole Mozzarella Shredded Cheese", "8 oz", "Dairy", "In Meat Market on the Back Wall", 3.13, 3.13, "", None),
    ("bacon"               , "1475819", "H-E-B Original Bacon", "12 oz", "Meat", "In Meat Market", 4.61, 4.61, "", None),
    ("heavy-cream"         , "676456", "H-E-B Heavy Whipping Cream", "32 oz", "Dairy", "In Dairy on the Back Wall", 4.98, 4.98, "", None),
    ("half-and-half"       , "583960", "H-E-B Half & Half", "32 oz", "Dairy", "In Dairy on the Back Wall", 2.6, 2.6, "", None),
    ("pistachios"          , "15341015", "Wonderful Unsalted No Shells Pistachios", "6 oz", "Snacks", "Aisle 11", 6.81, 6.81, "", None),
    ("walnuts"             , "1627673", "H-E-B Walnut Halves & Pieces", "11 oz", "Pantry", "Aisle 4", 5.75, 5.75, "", None),
    ("macadamias"          , "13948511", "H-E-B Macadamia Nuts", "6 oz", "Snacks", "Aisle 11", 5.23, 5.23, "", None),
    ("raos"                , "540107", "Rao's Homemade Marinara Sauce", "24 oz", "Pantry", "Aisle 7", 7.9, 7.9, "", None),
    ("cauliflower"         , "319058", "Fresh Cauliflower", "Each", "Produce", "In Produce on the Left Wall", 3.65, 3.65, "", None),
    ("riced-cauliflower"   , "2233669", "H-E-B Frozen Riced Cauliflower", "12 oz", "Frozen", "Aisle 17", 2.35, 2.35, "", None),
    ("asparagus"           , "319073", "Fresh Asparagus Bunch", "Avg. 1.1 lbs", "Produce", "In Produce on the Left Wall", 4.93, 4.93, "", None),
    ("brussels"            , "605648", "Fresh Brussels Sprouts", "1 lb bag", "Produce", "In Produce on the Left Wall", 3.12, 3.12, "", None),
    ("green-beans"         , "374816", "Fresh Green Beans", "Avg. 1.5 lbs", "Produce", "In Produce on the Left Wall", 2.81, 2.81, "", None),
    ("mushrooms"           , "319809", "Fresh Whole White Mushrooms", "8 oz", "Produce", "In Produce on the Left Wall", 1.88, 1.88, "", None),
    ("cremini"             , "481068", "Fresh Sliced Baby Bella Mushrooms", "8 oz", "Produce", "In Produce on the Left Wall", 2.47, 2.47, "", None),
    ("white-onions"        , "1286065", "Fresh White Onions", "3 lb bag", "Produce", "In Produce", 3.66, 3.66, "", None),
    ("red-onion"           , "325170", "Fresh Red Onion", "Avg. 1.0 lb", "Produce", "In Produce", 1.32, 1.32, "", None),
    ("green-onions"        , "374854", "Fresh Green Onions", "Each", "Produce", "In Produce on the Left Wall", 0.72, 0.72, "", None),
    ("bell-peppers"        , "4915011", "H-E-B Fresh Sunrise Bell Peppers (red, yellow, orange)", "3 ct", "Produce", "In Produce", 3.86, 3.86, "", None),
    ("green-bell-peppers"  , "1943983", "Fresh Green Bell Peppers", "3 ct", "Produce", "In Produce", 2.27, 2.27, "", None),
    ("spinach"             , "984624", "H-E-B Fresh Baby Spinach", "6 oz", "Produce", "In Produce on the Left Wall", 2.29, 2.29, "", None),
    ("romaine"             , "319730", "Fresh Romaine Lettuce Hearts", "3 pk", "Produce", "In Produce on the Left Wall", 3.81, 3.81, "", None),
    ("arugula"             , "2956624", "B&W Fresh Baby Arugula", "4 oz", "Produce", "In Produce on the Left Wall", 2.08, 2.08, "", None),
    ("kale"                , "1738190", "H-E-B Texas Roots Fresh Kale Greens", "16 oz", "Produce", "In Produce on the Front Wall", 3.55, 3.55, "", None),
    ("celery"              , "325173", "Fresh Celery Stalk", "Each", "Produce", "In Produce on the Left Wall", 2.07, 2.07, "", None),
    ("baby-carrots"        , "4833574", "H-E-B Fresh Baby Carrots", "1 lb", "Produce", "In Produce on the Front Wall", 1.39, 1.23, "pricecut", None),
    ("radishes"            , "11439511", "H-E-B Fresh Red Radishes", "1 lb bag", "Produce", "In Produce on the Front Wall", 2.6, 2.6, "", None),
    ("green-cabbage"       , "374791", "Fresh Green Cabbage", "Avg. 2.75 lbs", "Produce", "In Produce on the Left Wall", 2.56, 2.56, "", None),
    ("red-cabbage"         , "374790", "Fresh Red Cabbage", "Avg. 2.38 lbs", "Produce", "In Produce on the Left Wall", 2.45, 2.45, "", None),
    ("palmini"             , "6631520", "Palmini Hearts of Palm Angel Hair", "12 oz", "Pantry", "Aisle 5", 4.18, 4.18, "", None),
    ("cilantro"            , "325175", "Fresh Cilantro", "1 bunch", "Produce", "In Produce on the Left Wall", 0.53, 0.53, "", None),
    ("parsley"             , "319480", "Fresh Italian Parsley", "Each", "Produce", "In Produce on the Left Wall", 1.01, 1.01, "", None),
    ("basil"               , "1926156", "Fresh Aqua-dome Basil", "Each", "Produce", "In Produce on the Front Wall", 2.81, 2.81, "", None),
    ("dill"                , "16845012", "Goodness Gardens Fresh Dill", "0.5 oz", "Produce", "In Produce on the Front Wall", 1.87, 1.87, "", None),
    ("sparkling-water"     , "909594", "H-E-B Unsweetened Unflavored Sparkling Water 12 pk", "12 oz cans", "Beverages", "Aisle 24", 5.23, 4.7, "pricecut", None),
    ("yellow-mustard"      , "1762752", "H-E-B Yellow Mustard", "14 oz", "Pantry", "Aisle 6", 1.76, 1.76, "", None),
    ("brown-mustard"       , "1762750", "H-E-B Spicy Brown Mustard", "12 oz", "Pantry", "Aisle 6", 1.86, 1.86, "", None),
    ("cucumber"            , "319432", "Fresh Cucumber", "Each", "Produce", "In Produce on the Left Wall", 0.53, 0.53, "", None),
    ("english-cucumber"    , "319426", "Fresh Seedless (English) Cucumber", "Each", "Produce", "In Produce on the Left Wall", 1.03, 1.03, "", None),
    ("mini-cucumbers"      , "4915012", "H-E-B Fresh Mini Seedless Cucumbers", "16 oz", "Produce", "In Produce on the Left Wall", 2.18, 2.18, "", None),
    ("jalapenos"           , "374686", "Fresh Jalapeño Pepper", "Avg. 0.165 lb", "Produce", "In Produce", 0.17, 0.17, "", None),
    ("serranos"            , "374707", "Fresh Serrano Pepper", "Avg. 0.03 lb", "Produce", "In Produce", 0.08, 0.08, "", None),
    ("red-bell"            , "325164", "Fresh Red Bell Pepper", "Each", "Produce", "In Produce", 1.55, 1.55, "", None),
    ("zucchini"            , "374744", "Fresh Zucchini Squash", "Avg. 0.45 lb", "Produce", "In Produce on the Left Wall", 0.61, 0.61, "", None),
    ("yellow-squash"       , "374745", "Fresh Yellow Squash", "Avg. 0.45 lb", "Produce", "In Produce on the Left Wall", 0.65, 0.65, "", None),
    ("lemons"              , "5695503", "H-E-B Fresh Lemons", "2 lb bag", "Produce", "In Produce", 4.12, 4.12, "", None),
    ("limes"               , "442356", "Fresh Lime", "Each", "Produce", "In Produce", 0.21, 0.21, "", None),
    ("acv"                 , "184255", "Bragg Organic Apple Cider Vinegar with The Mother", "16 oz", "Pantry", "Aisle 7", 4.7, 4.7, "", None),
    ("red-wine-vinegar"    , "1778967", "H-E-B Red Wine Vinegar", "16.9 oz", "Pantry", "Aisle 7", 3.07, 3.07, "", None),
    ("white-vinegar"       , "28184", "Heinz Distilled White Vinegar", "16 oz", "Pantry", "Aisle 7", 1.76, 1.76, "", None),
    ("franks"              , "130312", "Frank's RedHot Original Cayenne Pepper Hot Sauce", "12 fl oz", "Pantry", "Aisle 6", 4.17, 3.72, "pricecut", None),
    ("tabasco"             , "22772", "Tabasco Original Red Pepper Sauce", "5 oz", "Pantry", "Aisle 6", 4.06, 4.06, "", None),
    ("cholula"             , "146593", "Cholula Original Hot Sauce", "5 oz", "Pantry", "Aisle 6", 4.12, 3.71, "pricecut", None),
    ("kosher-salt"         , "88966", "Morton Coarse Kosher Salt", "3 lb", "Pantry", "Aisle 10", 3.68, 3.68, "", None),
    ("sea-salt"            , "1165092", "Morton Fine Sea Salt", "17.6 oz", "Pantry", "Aisle 10", 3.13, 3.13, "", None),
    ("black-pepper"        , "123909", "H-E-B Pure Ground Black Pepper", "2 oz", "Pantry", "Aisle 10", 2.39, 2.39, "", None),
    ("garlic-powder"       , "1627075", "H-E-B California Garlic Powder", "2.35 oz", "Pantry", "Aisle 10", 2.71, 2.71, "", None),
    ("onion-powder"        , "8728043", "H-E-B Onion Powder", "2.4 oz", "Pantry", "Aisle 10", 3.02, 2.71, "pricecut", None),
    ("cumin"               , "1627063", "H-E-B Ground Cumin", "1.8 oz", "Pantry", "Aisle 10", 2.6, 2.6, "", None),
    ("smoked-paprika"      , "8709004", "H-E-B Smoked Paprika", "0.7 oz", "Pantry", "Aisle 10", 2.29, 2.29, "", None),
    ("chili-powder"        , "2768055", "McCormick Chili Powder", "2.5 oz", "Pantry", "Aisle 10", 2.37, 2.37, "", None),
    ("oregano"             , "1627072", "H-E-B Oregano Leaves", "0.5 oz", "Pantry", "Aisle 10", 2.29, 2.29, "", None),
    ("turmeric"            , "8709002", "H-E-B Ground Turmeric", "1 oz", "Pantry", "Aisle 10", 2.29, 2.29, "", None),
    ("green-tea"           , "1644005", "H-E-B Green Tea Bags", "40 ct", "Beverages", "Aisle 25", 4.45, 4.45, "", None),
    # Recipe library pantry, pulled Oct 22, 2026
    # Yogurt, creamers, Chobani drinks, Oct 22
    ('greek-yogurt-plain'        , '1502146', 'Chobani 16g Protein Non Fat Plain Greek Yogurt', '32 oz', 'Dairy', 'In Dairy on the Back Wall', 6.27, 6.27, '', None),
    ('fage-plain'                , '1297099', 'Fage Total 0% Nonfat Plain Greek Yogurt', '32 oz', 'Dairy', 'In Dairy on the Back Wall', 7.31, 7.31, '', None),
    ('greek-yogurt-zero-vanilla' , '11369027', 'Chobani Zero Sugar Non-Fat Vanilla Greek Yogurt', '32 oz', 'Dairy', 'In Dairy on the Back Wall', 6.27, 6.27, '', None),
    ('greek-yogurt-zero-cups'    , '5748010', 'Chobani Zero Sugar Mixed Berry Greek Yogurt Cups', '4 ct', 'Dairy', 'In Dairy on the Back Wall', 4.9, 4.9, '', None),
    ('oikos-triple-zero'         , '1970756', 'Oikos Triple Zero Strawberry Greek Yogurt Cups', '4 ct', 'Dairy', 'In Dairy on the Back Wall', 5.22, 5.22, '', None),
    ('creamer-coffeemate-fv'     , '1621055', 'Coffee mate Creamer - French Vanilla', '64 oz', 'Dairy', 'In Dairy on the Back Wall', 7.22, 7.22, '', None),
    ('creamer-coffeemate-zero'   , '3771003', 'Coffee mate Zero Sugar Creamer - French Vanilla', '64 oz', 'Dairy', 'In Dairy on the Back Wall', 7.22, 7.22, '', None),
    ('creamer-chobani-sweet'     , '4923544', 'Chobani Coffee Creamer - Sweet Cream', '24 oz', 'Dairy', 'In Dairy on the Back Wall', 5.52, 5.52, '', None),
    ('creamer-intl-delight'      , '5142533', 'International Delight Creamer - Sweet & Creamy', '32 oz', 'Dairy', 'In Dairy on the Back Wall', 4.14, 4.14, '', None),
    ('chobani-protein-drink'     , '16312516', 'Chobani Protein Drink - Vanilla', '4 ct', 'Dairy', 'In Dairy on the Back Wall', 10.15, 10.15, '', None),
    ('chobani-20g-drink'         , '4155021', 'Chobani 20g Protein Zero Sugar Yogurt Drink - Vanilla', '10 oz', 'Dairy', 'In Dairy on the Back Wall', 2.91, 2.91, '', None),
    ('chobani-30g-drink'         , '14811013', 'Chobani 30g Protein Zero Sugar Yogurt Drink - Strawberries & Cream', '14 oz', 'Dairy', 'In Dairy on the Back Wall', 3.85, 3.85, '', None),
    ('chobani-15g-drink'         , '15421038', 'Chobani 15g Protein Zero Sugar Yogurt Drink - Cherry Berry', '7 oz', 'Dairy', 'In Dairy on the Back Wall', 2.29, 2.29, '', None),
    # Kid snacks, Oct 22
    ('smartfood-white-cheddar' , '3775001', 'Smartfood White Cheddar Popcorn', '6 oz', 'Snacks', 'Aisle 12', 4.18, 3.15, 'pricecut', None),
    ('smartfood-multipack'     , '3723092', 'Smartfood White Cheddar Popcorn Multipack', '10 ct', 'Snacks', 'Aisle 12', 6.28, 6.28, '', None),
    ('smartpop-microwave'      , '782520', "Orville Redenbacher's SmartPop! Butter Microwave Popcorn", '12 ct', 'Snacks', 'Aisle 11', 5.22, 5.22, '', None),
    ('skinnypop-variety'       , '16199014', 'SkinnyPop Popped Popcorn Multipack - Variety', '18 ct', 'Snacks', 'Aisle 12', 10.47, 10.47, '', None),
    ('chex-mix'                , '460909', 'Chex Mix Traditional - Family Size', '13.5 oz', 'Snacks', 'Aisle 11', 4.16, 4.16, '', None),
    ('chex-mix-multipack'      , '1733783', 'Chex Mix Traditional Multipack', '10 ct', 'Snacks', 'Aisle 11', 6.27, 6.27, '', None),
    ('scooby-grahams'          , '15239035', "Kellogg's Scooby-Doo Baked Graham Cracker Snacks - Honey", '11 oz', 'Snacks', 'Aisle 11', 3.74, 3.74, '', None),
    ('cinnamon-graham-sticks'  , '661103', "Kellogg's Cinnamon Baked Graham Cracker Sticks", '12 ct', 'Snacks', 'Aisle 11', 7.52, 7.52, '', None),
    ('chips-variety-18'        , '2309575', 'Frito Lay Flavor Mix Variety Pack', '18 ct', 'Snacks', 'Aisle 12', 10.47, 10.47, '', None),
    ('chips-variety-42'        , '9603009', 'Frito Lay Bold Mix Variety Pack', '42 ct', 'Snacks', 'Aisle 12', 20.98, 20.98, '', None),
    ('cheesy-chips-variety'    , '5423002', 'H-E-B Cheesy Chips Variety Pack', '10 ct', 'Snacks', 'Aisle 12', 5.23, 5.23, '', None),
    ('cheez-it'                , '1835790', 'Cheez-It Original', '12.4 oz', 'Snacks', 'Aisle 11', 3.96, 3.96, '', None),
    ('cheez-it-variety'        , '4921024', 'Cheez-It Variety Pack', '20 ct', 'Snacks', 'Aisle 11', 10.46, 10.46, '', None),
    ('goldfish-variety'        , '2030694', 'Goldfish Variety Pack - Xtra Cheddar & Colors', '20 ct', 'Snacks', 'Aisle 11', 10.25, 9.2, 'pricecut', None),
    ('ritz-bits'               , '1709855', 'Ritz Bits Cheese Sandwich Crackers', '8.8 oz', 'Snacks', 'Aisle 11', 4.17, 4.17, '', None),
    ('cheese-crackers-heb'     , '15734517', 'H-E-B Cheddar Cheese on Cheese Sandwich Crackers', '8 ct', 'Snacks', 'Aisle 11', 2.63, 2.63, '', None),
    ('pirates-booty'           , '1420193', "Pirate's Booty Aged White Cheddar Puffs", '10 oz', 'Snacks', 'Aisle 12', 7.33, 7.33, '', None),
    ('cheddar-bunnies'         , '618568', "Annie's Cheddar Bunnies", '7.5 oz', 'Snacks', 'Aisle 11', 5.23, 5.23, '', None),
    ('teddy-grahams'           , '15047038', 'Teddy Grahams Honey Multipack', '10 ct', 'Snacks', 'Aisle 11', 6.27, 6.27, '', None),
    ('animal-crackers'         , '15049512', "Barnum's Animal Crackers Multipack", '10 ct', 'Snacks', 'Aisle 11', 6.27, 6.27, '', None),
    ('pretzels'                , '2003233', 'Rold Gold Tiny Twists Pretzels', '16 oz', 'Snacks', 'Aisle 12', 4.18, 4.18, '', None),
    ('cheetos'                 , '3723083', 'Cheetos Crunchy Multipack', '10 ct', 'Snacks', 'Aisle 12', 6.28, 6.28, '', None),
    ('doritos'                 , '3723088', 'Doritos Nacho Cheese Multipack', '10 ct', 'Snacks', 'Aisle 12', 6.28, 6.28, '', None),
    ('lays'                    , '3723076', "Lay's Classic Multipack", '10 ct', 'Snacks', 'Aisle 12', 6.28, 6.28, '', None),
    ('sun-chips'               , '1715701', 'SunChips Harvest Cheddar', '7 oz', 'Snacks', 'Aisle 12', 4.18, 4.18, '', None),
    ('fruit-snacks'            , '1238572', "Welch's Mixed Fruit Snacks - Family Size", '40 ct', 'Snacks', 'Aisle 9', 9.18, 9.18, '', None),
    ('fruit-snacks-22'         , '6015004', "Welch's Mixed Fruit Snacks", '22 ct', 'Snacks', 'Aisle 9', 5.75, 5.75, '', None),
    ('granola-bars'            , '1557594', "Nature Valley Oats 'n Honey Granola Bars", '15 ct', 'Snacks', 'Aisle 9', 7.32, 7.32, '', None),
    ('zbars'                   , '1770172', 'Clif Kid ZBar - Iced Oatmeal Cookie', '6 ct', 'Snacks', 'Aisle 9', 6.11, 6.11, '', None),
    ('nutri-grain'             , '118778', 'Nutri-Grain Strawberry Bars', '8 ct', 'Snacks', 'Aisle 9', 3.44, 3.44, '', None),
    ('rice-krispies-treats'    , '2029849', 'Rice Krispies Treats Variety Pack', '16 ct', 'Snacks', 'Aisle 9', 5.21, 5.21, '', None),
    ('applesauce-pouches'      , '1785330', 'GoGo squeeZ Applesauce Pouches', '12 ct', 'Snacks', 'Aisle 9', 8.37, 8.37, '', None),
    ('mandarin-cups'           , '4122598', 'H-E-B Mandarin Orange Cups', '4 ct', 'Snacks', 'Aisle 9', 2.49, 2.49, '', None),
    ('gogurt'                  , '1017050', 'Yoplait GoGurt Strawberry Tubes', '8 ct', 'Dairy', 'In Dairy on the Back Wall', 3.11, 3.11, '', None),
    ('babybel'                 , '4343501', 'Babybel Original Snack Cheese', '12 ct', 'Deli', 'Back Edge of Deli', 7.33, 7.33, '', None),
    ('oreos'                   , '1627553', 'OREO Cookies - Family Size', '18.12 oz', 'Snacks', 'Aisle 11', 5.22, 5.22, '', None),
    ('uncrustables'            , '2215070', "Smucker's Uncrustables PB & Grape", '10 ct', 'Frozen', 'Aisle 14', 10.33, 10.33, '', None),
    # Kevin's lineup and Cumin Club, Oct 22
    ('kevins-thai-coconut'     , '3272545', "Kevin's Natural Foods Thai Style Coconut Chicken", '16 oz', 'Meal Simple', 'On the Right Edge of Meal Simple', 10.27, 10.27, "", None),
    ('kevins-orange'           , '10591529', "Kevin's Natural Foods Paleo Orange Chicken", '16 oz', 'Meal Simple', 'On the Right Edge of Meal Simple', 10.27, 10.27, "", None),
    ('kevins-sauce-korean'     , '4285007', "Kevin's Natural Foods Paleo Keto Korean BBQ Sauce", '7 oz', 'Pantry', 'Aisle 8', 4.17, 4.17, "", None),
    ('kevins-sauce-lemongrass' , '4285005', "Kevin's Natural Foods Paleo Keto Lemongrass Basil Sauce", '7 oz', 'Pantry', 'Aisle 8', 4.17, 4.17, "", None),
    ('kevins-sauce-taco'       , '4285008', "Kevin's Natural Foods Paleo Keto Classic Taco Sauce", '7 oz', 'Pantry', 'Aisle 8', 4.17, 4.17, "", None),
    ('kevins-bowl-burrito'     , '15324309', "Kevin's Natural Foods Chicken Burrito Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-bolognese'   , '15324308', "Kevin's Natural Foods Beef Bolognese Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-butter'      , '16443047', "Kevin's Natural Foods Butter Chicken Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-teriyaki'    , '15912516', "Kevin's Natural Foods Teriyaki Style Chicken Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-mushroom'    , '15323647', "Kevin's Natural Foods Savory Mushroom Chicken Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-korean'      , '15911546', "Kevin's Natural Foods Korean BBQ Style Chicken Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-parmesan'    , '15323646', "Kevin's Natural Foods Parmesan Basil Chicken Bowl", '9 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-orange'      , '16443545', "Kevin's Natural Foods Orange Chicken Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-thai'        , '15912058', "Kevin's Natural Foods Thai Style Coconut Chicken Bowl", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('kevins-bowl-tomato-pasta', '15911547', "Kevin's Natural Foods Roasted Tomato Chicken Pasta", '9.5 oz', 'Frozen', 'Aisle 15', 6.16, 6.16, "", None),
    ('dal-tadka'               , '16526025', 'The Cumin Club Dal Tadka', '2.5 oz', 'Pantry', 'Aisle 7', 5.23, 5.23, "", None),
    ('dal-makhani'             , '16445512', 'The Cumin Club Dal Makhani', '2.8 oz', 'Pantry', 'Aisle 7', 5.23, 5.23, "", None),
    ('bbq-sauce'           , '1036167', 'H-E-B Specialty Series Texas Style Barbeque Sauce', '14 oz', 'Pantry', 'Aisle 6', 2.56, 2.56, '', None),
    ('pepperoni'           , '11887013', 'H-E-B Premium Uncured Pepperoni Slices - Original', '6 oz', 'Meat', 'In Meat Market', 3.14, 3.14, '', None),
    ('italian-sausage'     , '1077766', 'H-E-B Pork Italian Sausage Links - Mild', 'Avg. 1.25 lbs', 'Meat', 'In Meat Market', 5.89, 5.89, '', None),
    ('black-beans'         , '921748', 'H-E-B Black Beans', '15 oz', 'Pantry', 'Aisle 8', 0.97, 0.97, '', None),
    ('refried-beans'       , '1705903', 'H-E-B Organics Refried Pinto Beans', '16 oz', 'Pantry', 'Aisle 8', 1.56, 1.56, '', None),
    ('smoked-sausage'      , '5432019', 'H-E-B Natural Smoked Beef Sausage Links - Original', '5 ct', 'Meat', 'In Meat Market', 6.81, 6.81, '', None),
    ('mayo'                , '10800562', 'H-E-B Real Mayonnaise', '22 oz', 'Pantry', 'Aisle 6', 3.7, 3.7, '', None),
    ('dill-pickles'        , '123707', 'H-E-B Pickle Me Dilley Hamburger Dill Pickle Chips', '16 oz', 'Pantry', 'Aisle 7', 2.08, 2.08, '', None),
    ('sliced-american'     , '15882537', 'H-E-B American Cheese Singles', '12 oz', 'Dairy', 'In Meat Market', 3.66, 3.66, '', None),
    ('ketchup'             , '1256224', 'H-E-B Tomato Ketchup', '32 oz', 'Pantry', 'Aisle 6', 3.44, 3.44, '', None),
    ('baked-beans'         , '120104', "Bush's Best Original Baked Beans", '28 oz', 'Pantry', 'Aisle 8', 2.96, 2.96, '', None),
    ('frozen-fries'        , '124058', 'Hill Country Fare Frozen Crinkle Cut French Fries', '32 oz', 'Frozen', 'Aisle 17', 3.12, 3.12, '', None),
    ('rotisserie-chicken'  , '15142523', 'Meal Simple by H-E-B Rotisserie Chicken - Seasoned', 'Each', 'Meal Simple', 'In Deli on the Floor Display', 6.79, 6.79, '', None),
    ('frozen-meatballs'    , '288448', 'H-E-B Fully Cooked Frozen Beef & Pork Meatballs - Italian Style', '35 oz', 'Frozen', 'In Meat Market', 9.44, 9.44, '', None),
    ('cajun-seasoning'     , '172479', "Tony Chachere's Original Creole Seasoning", '8 oz', 'Pantry', 'Aisle 10', 2.6, 2.6, '', None),
    ('italian-seasoning'   , '5156568', 'H-E-B Italian Seasoning', '0.75 oz', 'Pantry', 'Aisle 10', 1.13, 1.13, '', None),
    ('brown-sugar'         , '126036', 'H-E-B Brown Sugar', '2 lbs', 'Pantry', 'Aisle 10', 2.54, 2.54, '', None),
    ('cornbread-mix'       , '174330', 'Jiffy Corn Muffin Mix', '8.5 oz', 'Pantry', 'Aisle 10', 0.76, 0.53, 'sale', None),
    ('chicken-broth'       , '2229625', 'H-E-B Chicken Broth', '32 oz', 'Pantry', 'Aisle 8', 2.08, 2.08, '', None),
    ('naan'                , '3748506', 'H-E-B Deli Naan Flatbread - Original', '3 ct', 'Bakery', 'Back Edge of Deli', 3.13, 3.13, '', None),
    ('stir-fry-veg'        , '586413', 'H-E-B Frozen Broccoli Stir Fry Blend', '16 oz', 'Frozen', 'Aisle 17', 2.08, 2.08, '', None),
    ('diced-tomatoes'      , '714571', 'H-E-B Petite Diced Tomatoes', '14.5 oz', 'Pantry', 'Aisle 8', 1.13, 1.13, '', None),
    ('minced-garlic'       , '10041509', 'H-E-B Fresh Chopped Garlic - Single Serve', '3 oz', 'Produce', 'In Produce on the Front Wall', 2.39, 2.39, '', None),
    ('elbow-macaroni'      , '125672', 'H-E-B Elbow Macaroni', '16 oz', 'Pantry', 'Aisle 7', 1.18, 1.18, '', None),
    ('egg-noodles'         , '297086', 'H-E-B Extra Wide Egg Noodles', '16 oz', 'Pantry', 'Aisle 7', 1.88, 1.88, '', None),
    ('sesame-oil'          , '2203995', 'H-E-B Toasted Sesame Oil', '16.9 oz', 'Pantry', 'Aisle 10', 6.29, 6.29, '', None),
    ('pesto'               , '2269353', 'H-E-B Basil Pesto', '6.7 oz', 'Pantry', 'Aisle 7', 3.02, 3.02, '', None),
    ('ranch-seasoning'     , '163624', 'Hidden Valley Original Ranch Seasoning Mix Packet', '2 ct', 'Pantry', 'Aisle 6', 3.4, 3.4, '', None),
    ('hawaiian-rolls'      , '2173547', 'H-E-B Bakery Sweet Aloha Rolls', '12 ct', 'Bakery', 'On the Right Edge of Bakery', 4.18, 3.93, 'pricecut', None),
    ('deli-turkey'         , '125883', 'H-E-B Thick-Sliced Oven-Roasted Turkey Breast Lunch Meat', '8 oz', 'Meat', 'In Meat Market', 3.66, 3.66, '', None),
    ('deli-ham'            , '123605', 'H-E-B Thick-Sliced Honey Ham Lunch Meat', '8 oz', 'Meat', 'In Meat Market', 3.66, 3.66, '', None),
    ('sliced-cheddar'      , '970984', 'H-E-B Mild Cheddar Sliced Cheese', '10 ct', 'Dairy', 'In Meat Market', 3.13, 3.13, '', None),
    ('sliced-swiss'        , '970978', 'H-E-B Swiss Sliced Cheese', '10 ct', 'Dairy', 'In Meat Market', 3.13, 3.13, '', None),
    ('sliced-provolone'    , '970979', 'H-E-B Provolone Sliced Cheese', '10 ct', 'Dairy', 'In Meat Market', 3.13, 3.13, '', None),
    ('grape-jelly'         , '1707986', 'H-E-B Organics Concord Grape Jelly', '17.5 oz', 'Pantry', 'Aisle 6', 4.39, 4.39, '', None),
    ('hot-dog-buns'        , '395866', 'H-E-B Enriched Hot Dog Buns', '8 ct', 'Bakery', 'Aisle 6', 2.39, 2.39, '', None),
    ('hoagie-rolls'        , '475190', 'H-E-B Bakery White Submarine Rolls', '4 ct', 'Bakery', 'On the Right Edge of Bakery', 2.39, 2.39, '', None),
    ('burrito-tortillas'   , '324976', 'H-E-B Burrito Grande Flour Tortillas', '10 ct', 'Bakery', 'Aisle 6', 2.6, 2.6, '', None),
    ('canned-chili'        , '2453022', 'H-E-B Texas Style Chili - No Beans', '15 oz', 'Pantry', 'Aisle 8', 2.5, 2.5, '', None),
    ('tomato-soup'         , '2145995', 'H-E-B Tomato Condensed Soup', '10.5 oz', 'Pantry', 'Aisle 8', 1.24, 1.24, '', None),
    ('chicken-noodle-soup' , '2146056', 'H-E-B Chicken Noodle Condensed Soup', '10.5 oz', 'Pantry', 'Aisle 8', 1.24, 1.24, '', None),
    ('crackers'            , '1688156', 'H-E-B Rich & Crisp Crackers', '13.7 oz', 'Snacks', 'Aisle 11', 3.22, 3.22, '', None),
    ('ranch'               , '16735559', 'Hidden Valley Original Ranch Dressing', '16 oz', 'Pantry', 'Aisle 6', 4.17, 4.17, '', None),
    ('caesar-dressing'     , '586692', 'H-E-B Creamy Garlic Caesar Dressing', '16 oz', 'Pantry', 'Aisle 6', 3.13, 3.13, '', None),
    ('hummus'              , '1837104', 'H-E-B Deli Traditional Hummus', '8 oz', 'Deli', 'Back Edge of Deli', 3.11, 3.11, '', None),
    ('tuna-can'            , '6412035', 'H-E-B Chunk Light Tuna in Water', '5 oz', 'Pantry', 'Aisle 8', 1.05, 1.05, '', None),
    ('english-muffins'     , '398531', "Thomas' Original English Muffins", '6 ct', 'Bakery', 'Aisle 6', 3.96, 3.96, '', None),
    ('yellow-rice'         , '163537', 'Vigo Saffron Yellow Rice', '1 lb', 'Pantry', 'Aisle 7', 2.39, 2.39, '', None),
    ('bulgogi-sauce'       , '1598280', 'bibigo Korean BBQ Marinade & Sauce - Original', '16.9 oz', 'Pantry', 'Aisle 7', 4.34, 4.34, '', None),
    ('kimchi'              , '13475011', 'Cleveland Kitchen Classic Kimchi', '16 oz', 'Produce', 'In Produce on the Front Wall', 6.28, 6.28, '', None),
    ('cherry-tomatoes'     , '470980', 'H-E-B Fresh Grape Tomatoes', '10 oz', 'Produce', 'In Produce', 2.38, 2.38, '', None),
    ('feta'                , '6058072', 'H-E-B Deli Traditional Feta Cheese Crumbles', '6 oz', 'Deli', 'Back Edge of Deli', 4.18, 4.18, '', None),
    ('ground-pork'         , '372990', 'H-E-B Ground Pork, 80% Lean', 'Avg. 1.0 lb', 'Meat', 'In Meat Market', 3.14, 3.14, '', None),
    ('coleslaw-mix'        , '1560068', 'H-E-B Classic Coleslaw Base', '14 oz', 'Produce', 'In Produce on the Left Wall', 1.82, 1.82, '', None),
    ('pulled-pork'         , '6273603', 'H-E-B Fully Cooked Pulled Pork with BBQ Sauce - Smoked', '16 oz', 'Meal Simple', 'On the Right Edge of Meal Simple', 8.39, 8.39, '', None),
    ('hard-taco-shells'    , '2174074', 'H-E-B Yellow Corn Taco Shells', '12 ct', 'Pantry', 'Aisle 6', 1.62, 1.62, '', None),
    ('carnitas'            , '10849568', 'H-E-B Mi Tienda Fully Cooked Seasoned Pork Carnitas', '12 oz', 'Meal Simple', 'On the Right Edge of Meal Simple', 7.34, 7.34, '', None),
    ('blackened-seasoning' , '646989', 'H-E-B Texas Originals Blackened Seasoning Spice Blend', '4.5 oz', 'Pantry', 'Aisle 10', 3.13, 3.13, '', None),
    ('fettuccine'          , '1567293', 'H-E-B Fettuccine Pasta Noodles', '16 oz', 'Pantry', 'Aisle 7', 1.18, 1.18, '', None),
    ('pasta-shells'        , '123896', 'H-E-B Medium Pasta Shells', '16 oz', 'Pantry', 'Aisle 7', 1.18, 1.18, '', None),
    ('lasagna-noodles'     , '126117', 'H-E-B Lasagna Noodles', '16 oz', 'Pantry', 'Aisle 7', 2.08, 2.08, '', None),
    ('ricotta'             , '515646', 'H-E-B Whole Milk Ricotta Cheese', '15 oz', 'Dairy', 'In Meat Market', 3.03, 3.03, '', None),
    ('applesauce'          , '124847', 'H-E-B Unsweetened Applesauce', '23 oz', 'Pantry', 'Aisle 9', 2.96, 2.96, '', None),
    ('cornmeal'            , '126169', 'Hill Country Fare Enriched Yellow Cornmeal', '2 lbs', 'Pantry', 'Aisle 10', 1.96, 1.96, '', None),
    ('tartar-sauce'        , '81424', 'Kraft Tartar Sauce', '12 fl oz', 'Pantry', 'Aisle 6', 2.6, 2.37, 'pricecut', None),
    ('sharp-cheddar'       , '127808', 'H-E-B Sharp Cheddar Cheese', '8 oz', 'Dairy', 'In Meat Market', 3.13, 3.13, '', None),
    ('corn-on-cob'         , '374788', 'Fresh Corn', 'Each', 'Produce', 'In Produce on the Left Wall', 0.53, 0.53, '', None),
    ('pizza-dough'         , '10389013', 'Central Market Frozen Pizza Dough', '16 oz', 'Frozen', 'Aisle 15', 2.6, 2.6, '', None),
    ('soy-sauce'           , '129450', 'Kikkoman All-Purpose Soy Sauce', '10 oz', 'Pantry', 'Aisle 7', 3.09, 3.09, '', None),
    ('teriyaki-sauce'      , '129452', 'Kikkoman Teriyaki Sauce & Marinade', '10 oz', 'Pantry', 'Aisle 7', 3.13, 3.13, '', None),
    ('pineapple-chunks'    , '119384', 'Dole Pineapple Chunks in 100% Pineapple Juice', '20 oz', 'Pantry', 'Aisle 9', 2.33, 2.33, '', None),
    ('tzatziki'            , '16463012', 'Fresh Tzatziki Dip', '12 oz', 'Deli', 'Back Edge of Deli', 4.25, 4.25, '', None),
    ('italian-dressing'    , '122493', 'Wish-Bone Italian Dressing', '15 oz', 'Pantry', 'Aisle 6', 2.92, 2.92, '', None),
    ('hot-dogs'            , '139935', 'Oscar Mayer Bun-Length Beef Hot Dogs', '8 ct', 'Meat', 'In Meat Market', 5.95, 5.95, '', None),
    # Added Jan 1, 2027 for the rebuilt card pool (Main St, store 789, pulled the same day)
    ('lemon-pepper'           , '5156577', 'H-E-B Lemon Pepper Spice Blend', '3.88 oz', 'Pantry', 'Aisle 10', 2.98, 2.98, '', None),
    ('stubbs-chicken-marinade', '272018', "Stubb's Citrus & Onion Chicken Marinade", '12 oz', 'Pantry', 'Aisle 6', 5.58, 5.58, '', None),
    ('allegro-honey-garlic'   , '2482571', 'Allegro Honey Garlic Marinade', '12.7 oz', 'Pantry', 'Aisle 6', 3.62, 3.62, '', None),
    ('alfredo'                , '956878', 'Bertolli Alfredo Sauce with Aged Parmesan Cheese', '15 oz', 'Pantry', 'Aisle 7', 3.08, 3.08, 'coupon', 'Buy 2 Bertolli Alfredo or Red Pasta Sauces, get 3rd free (exp 2027-01-12)'),
    ('ziti'                   , '2151931', 'H-E-B Ziti Pasta Noodles', '16 oz', 'Pantry', 'Aisle 7', 1.12, 1.12, '', None),
    ('chili-seasoning'        , '150231', 'McCormick Chili Seasoning Mix', '1.25 oz', 'Pantry', 'Aisle 8', 1.46, 1.46, 'coupon', 'Buy 2 McCormick Chili Seasoning Mix, get 3rd free (exp 2027-01-05)'),
    ('brown-gravy-mix'        , '706443', 'H-E-B Brown Gravy Mix', '0.87 oz', 'Pantry', 'Aisle 8', 0.56, 0.48, 'pricecut', None),
    ('breadcrumbs'            , '1868712', 'Hill Country Fare Plain Bread Crumbs', '15 oz', 'Pantry', 'Aisle 10', 1.27, 1.27, '', None),
    ('worcestershire'         , '616282', 'H-E-B Worcestershire Sauce', '15 oz', 'Pantry', 'Aisle 6', 1.68, 1.68, '', None),
    ('fajita-seasoning'       , '150129', 'McCormick Fajita Seasoning Mix', '1.12 oz', 'Pantry', 'Aisle 8', 1.68, 1.68, '', None),
    ('fish-fry'               , '119855', 'Louisiana Fish Fry Products Classic Fish Fry Breading Mix', '10 oz', 'Pantry', 'Aisle 10', 2.12, 2.12, '', None),
    ('oats'                   , '1527031', 'H-E-B Old Fashioned Oats', '42 oz', 'Pantry', 'Aisle 9', 4.18, 4.18, '', None),
    ('oikos-pro-drink'        , '11283018', 'Oikos Pro 23g Protein Yogurt Drink - Strawberry Banana', '7 oz', 'Dairy', 'In Dairy on the Back Wall', 2.37, 2.37, '', None),
    ('ready-rice'             , '1250123', "Ben's Original Ready Rice Jasmine Rice", '8.5 oz', 'Pantry', 'Aisle 7', 2.28, 2.28, '', None),
    ('brisket'                , '312996', 'H-E-B Special Trimmed Whole Beef Brisket', 'Avg. 9.65 lbs', 'Meat', 'In Meat Market', 67.45, 62.63, 'pricecut', None),
    ('pork-butt'              , '635337', 'Fresh Bone-in Pork Butt Roast', 'Avg. 9.29 lbs', 'Meat', 'In Meat Market', 16.63, 16.63, '', None),
    ('pork-butt-boneless'     , '372764', 'H-E-B Boneless Pork Butt Roast', 'Avg. 3.3 lbs', 'Meat', 'In Meat Market on the Back Wall', 8.22, 8.22, '', None),
    ('ribs'                   , '1107983', 'H-E-B Natural St. Louis-Style Pork Spareribs', 'Avg. 3.43 lbs', 'Meat', 'In Meat Market', 14.71, 14.71, '', None),
    ('meat-sticks'            , '15678024', 'Tillamook Country Smoker Zero Sugar Original Mini Snack Sticks', '24 ct', 'Snacks', 'Aisle 11', 12.97, 12.97, '', None),
    ('brisket-rub'            , '646987', 'H-E-B Texas Originals Brisket Rub Spice Blend', '6.5 oz', 'Pantry', 'Aisle 10', 2.98, 2.98, '', None),
]

# Products priced on a later day than PULL_DATE.
PULLED_LATER = {pid: "2027-01-01" for pid in ("5156577 272018 2482571 956878 2151931 150231 706443 1868712 616282 150129 119855 1527031 11283018 1250123 312996 635337 372764 1107983 15678024 646987").split()}

# Fallback products, in order of preference after the main one in RAW. The app picks, each week:
# the first in-stock product that is on sale or price-cut; otherwise the first in-stock product.
# Brad: "we like Rockit apples; when those are out of stock or Honeycrisp are on sale, Honeycrisp."
ALTERNATES = {
    "blueberries": [
        ("1669538", "Fresh Jumbo Blueberries", "9.8 oz", "In Produce on the Front Wall", 5.62, 2.77, "sale", None),
    ],
    "mexican-blend": [
        ("947310", "H-E-B Mexican Style Shredded Cheese Blend", "16 oz", "In Meat Market on the Back Wall", 4.97, 3.99, "sale", None),
    ],
    "apples": [
        ("15810062", "H-E-B Fresh Honeycrisp Apples", "3 lb bag", "In Produce", 7.57, 3.28, "pricecut", None),
    ],
}

# Staples Brad only buys at H-E-B when they're on sale (Costco in bulk otherwise).
SALE_ONLY = {"energy-drinks", "celsius", "celsius-12", "red-bull", "red-bull-sf", "bum-energy", "bum-12", "monster-ultra-12"}

# Basics Brad always has: never put on the list from a recipe.
# Spices and sauces: shown under "Make sure you have" (not counted) until he taps "need it".
NEVER = {"kosher-salt", "sea-salt", "black-pepper", "olive-oil", "avocado-oil", "coconut-oil"}
CHECK = {"garlic-powder", "onion-powder", "cumin", "smoked-paprika", "chili-powder", "oregano", "turmeric",
         "italian-seasoning", "cajun-seasoning", "blackened-seasoning", "soy-sauce", "sesame-oil", "teriyaki-sauce",
         "bbq-sauce", "bulgogi-sauce", "franks", "tabasco", "cholula", "yellow-mustard", "brown-mustard", "ketchup",
         "mayo", "ranch", "ranch-seasoning", "caesar-dressing", "italian-dressing", "honey", "acv", "red-wine-vinegar",
         "white-vinegar", "brown-sugar", "minced-garlic", "dill-pickles", "grape-jelly", "tartar-sauce", "cornmeal",
         "ghee", "tallow", "lemon-pepper", "stubbs-chicken-marinade", "allegro-honey-garlic", "worcestershire", "breadcrumbs", "brisket-rub"}
# Meat Brad buys in bulk at Costco and keeps in the freezer (Jan 2027 haul: thighs, ground beef, ground pork, NY strips).
# Cards still pin the H-E-B product for a price, but it shows under "Make sure you have" until he taps "Need it".
FREEZER = {"thighs-boneless", "ground-beef-90", "ground-pork", "ny-strip"}
# What one serving costs on the eating guide (from the guide's Energy Add-Ons and Unlimited Veggies slides). Shown next to snack and fruit picks.
GUIDE = {
    "blueberries": "1¼ cups = 1 carb", "strawberries": "2 cups = 1 carb", "raspberries": "1½ cups = 1 carb", "blackberries": "1½ cups = 1 carb",
    "apples": "1 medium apple = 1 carb", "bananas": "1 banana = 1 carb", "pears": "1 pear = 1 carb", "oranges": "1 large orange = 1 carb",
    "mandarins": "3 clementines = 1 carb", "plums": "3 plums = 1 carb", "dates": "2 dates = 1 carb", "pineapple": "1 cup = 1 carb", "grapes-red": "20 grapes = 1 carb",
    "grapes-green": "20 grapes = 1 carb", "peaches": "2 peaches = 1 carb", "watermelon-cut": "2 cups = 1 carb",
    "pistachios": "20 g = 1 fat", "walnuts": "15 g = 1 fat", "avocados": "½ cup = 1 fat",
    "baby-carrots": "free veggie", "celery": "free veggie", "mini-cucumbers": "free veggie", "radishes": "free veggie", "bell-peppers": "free veggie",
}
STOCK = {**{k: "never" for k in NEVER}, **{k: "check" for k in CHECK}, **{k: "freezer" for k in FREEZER}}

# Weekday lunch themes (Mon Kevin's/heat-and-eat, Tue bowls, Wed sandwiches, Thu quesadillas/Tex-Mex, Fri easy).
LUNCH_THEME = {
    "heat": ["kevins-", "dal-"],
    "bowl": ["taco-beef-rice-bowls-lunch", "teriyaki-chicken-bowls-lunch"],
    "sandwich": [],
    "mex": ["chicken-quesadillas-lunch"],
    "easy": ["steak-salad-lunch"],
}
def lunch_theme(card_id):
    for theme, ids in LUNCH_THEME.items():
        for x in ids:
            if card_id == x or (x.endswith("-") and card_id.startswith(x)):
                return theme
    return None

# Store-walk order for Main St, used by the Reminders export. Entrance is
# Produce, then around the perimeter, then numbered aisles. Adjust once Brad
# confirms his usual path.
SECTION_ORDER = ["Produce", "Bakery", "Deli", "Meal Simple", "Meat", "Seafood", "Dairy", "Pantry", "Snacks", "Beverages", "Frozen", "Health"]

pantry = []
prices = {}   # keyed by H-E-B product id, so every candidate product has its own price record
def price_rec(aisle, list_price, price, flag, coupon):
    return {
        "price": price,
        "listPrice": list_price,
        "onSale": flag == "sale",
        "priceCut": flag == "pricecut",
        "coupon": coupon,
        "couponType": None if not coupon else ("combo" if coupon.startswith("Buy ") else "coupon"),
        "aisle": aisle,
        "available": True,
        "pulled": PULL_DATE,
    }
for key, pid, name, size, section, aisle, list_price, price, flag, coupon in RAW:
    products = [{"hebId": pid, "name": name, "size": size}]
    prices[pid] = price_rec(aisle, list_price, price, flag, coupon)
    if pid in PULLED_LATER: prices[pid]["pulled"] = PULLED_LATER[pid]
    for apid, aname, asize, aaisle, alist, aprice, aflag, acoupon in ALTERNATES.get(key, []):
        products.append({"hebId": apid, "name": aname, "size": asize})
        prices[apid] = price_rec(aaisle, alist, aprice, aflag, acoupon)
    item = {"key": key, "section": section, "products": products}
    if key in SALE_ONLY: item["saleOnly"] = True
    if key in STOCK: item["stock"] = STOCK[key]
    if key in GUIDE: item["guide"] = GUIDE[key]
    pantry.append(item)

# Things Brad wants on the list that have not been matched to an H-E-B product yet (heb.com was blocking lookups on Jan 1, 2027).
# They go on the list with no price and a "no price yet" tag. To finish one: look it up, move it into RAW with its real id and price.
UNPINNED = [
    ("topo-chico",         "Topo Chico Mineral Water",          "12 pk",        "Beverages"),
    ("sparkling-flavored", "Flavored Sparkling Water",          "12 pk",        "Beverages"),
    ("chicken-wings",      "Chicken Wings",                     "about 3 lb",   "Meat"),
    ("sliced-almonds",     "Sliced Almonds",                    "small bag",    "Pantry"),
    ("chuck-roast",        "Beef Chuck Roast",                  "about 3 lb",   "Meat"),
    ("plums",              "Plums",                             "each",         "Produce"),
]
seen_keys = {i["key"] for i in pantry}
for key, name, size, section in UNPINNED:
    assert key not in seen_keys, key
    seen_keys.add(key)
    pid = "unpinned-" + key
    prices[pid] = {**price_rec("", 0, 0, "", None), "pulled": None, "unpriced": True}
    item = {"key": key, "section": section, "products": [{"hebId": pid, "name": name, "size": size}]}
    if key in GUIDE: item["guide"] = GUIDE[key]
    pantry.append(item)

meals = [
    {
        "id": "kevins-chicken-broccoli-rice",
        "name": "Kevin's Korean BBQ Chicken, Broccoli, Rice",
        "kind": "heat-and-add",
        "theme": "easy",
        "serves": 4,
        "items": [
            {"key": "kevins-chicken", "qty": 2},
            {"key": "broccoli-florets", "qty": 1},
            {"key": "jasmine-rice", "qty": 0.25},
        ],
        "notes": "Two 16 oz trays feeds four (one tray is about 2 servings). Chicken heats in a pan in 5 minutes. Broccoli steams in its bag. Rice in the cooker. Where to find it: H-E-B Main St, On the Right Edge of Meal Simple. Pinned from heb.com in October; not re-checked since.",
    },
    {
        "id": "slate-shake",
        "name": "Slate chocolate shake",
        "kind": "breakfast",
        "theme": "breakfast",
        "serves": 1,
        "items": [
            {"key": "protein-shakes", "qty": 1},
        ],
        "plate": {"meat": 3, "carb": 0, "fat": 0, "text": "One can. 20 g protein counts as about 3 oz of meat."},
        "notes": "One can. 20g protein.",
    },
]

# The recipe library (tools/recipes.json): framework cards, quick dinners, lunches.
# Any card item whose key isn't in the pantry is dropped with a warning.
_keys = {p["key"] for p in pantry}
_ids = {m["id"] for m in meals}
for card in json.loads((Path(__file__).resolve().parent / "recipes.json").read_text())["cards"]:
    if card["id"] in _ids:
        continue
    missing = [i["key"] for i in card["items"] if i["key"] not in _keys]
    if missing:
        print(f"  {card['id']}: dropped items not in pantry: {', '.join(missing)}")
        card["items"] = [i for i in card["items"] if i["key"] in _keys]
    if card.get("kind") == "lunch":
        t = lunch_theme(card["id"])
        if t: card["lunchTheme"] = t
        else: print(f"  lunch without a theme: {card['id']}")
    if card["items"]:
        meals.append(card); _ids.add(card["id"])


# Guide numbers for the heat-and-eat cards, worked out from each product's nutrition label on heb.com (Jan 1, 2027):
# meat oz = protein g / 6.67 (the same rule that makes a 20 g shake 3 oz), carb slots = carb g x 4 / 100,
# fat slots = fat g x 9 / 100, each rounded to the nearest half. These are estimates, and the card text says so.
LABEL_PLATES = {
    "kevins-burrito-bowls-lunch": {
        "meat": 4.0,
        "carb": 1.0,
        "fat": 1.0,
        "text": "One bowl each. Label: 28 g protein (counted as about 4 oz meat), 31 g carbs (1 carb), 13 g fat (1 fat). Estimated from the nutrition label."
    },
    "kevins-bolognese-bowls-lunch": {
        "meat": 3.0,
        "carb": 1.5,
        "fat": 1.0,
        "text": "One bowl each. Label: 20 g protein (counted as about 3 oz meat), 33 g carbs (1.5 carb), 12 g fat (1 fat). Estimated from the nutrition label."
    },
    "kevins-butter-bowls-lunch": {
        "meat": 4.5,
        "carb": 1.0,
        "fat": 1.0,
        "text": "One bowl each. Label: 30 g protein (counted as about 4.5 oz meat), 27 g carbs (1 carb), 10 g fat (1 fat). Estimated from the nutrition label."
    },
    "kevins-teriyaki-bowls-lunch": {
        "meat": 3.5,
        "carb": 0.5,
        "fat": 0.5,
        "text": "One bowl each. Label: 25 g protein (counted as about 3.5 oz meat), 17 g carbs (0.5 carb), 4.5 g fat (0.5 fat). Estimated from the nutrition label."
    },
    "kevins-mushroom-bowls-lunch": {
        "meat": 3.5,
        "carb": 1.0,
        "fat": 1.0,
        "text": "One bowl each. Label: 25 g protein (counted as about 3.5 oz meat), 30 g carbs (1 carb), 10 g fat (1 fat). Estimated from the nutrition label."
    },
    "kevins-korean-bowls-lunch": {
        "meat": 3.0,
        "carb": 1.5,
        "fat": 0.5,
        "text": "One bowl each. Label: 21 g protein (counted as about 3 oz meat), 43 g carbs (1.5 carb), 4.5 g fat (0.5 fat). Estimated from the nutrition label."
    },
    "kevins-parmesan-bowls-lunch": {
        "meat": 5.0,
        "carb": 0.5,
        "fat": 1.0,
        "text": "One bowl each. Label: 34 g protein (counted as about 5 oz meat), 10 g carbs (0.5 carb), 10 g fat (1 fat). Estimated from the nutrition label."
    },
    "kevins-orange-bowls-lunch": {
        "meat": 3.0,
        "carb": 1.5,
        "fat": 0.5,
        "text": "One bowl each. Label: 21 g protein (counted as about 3 oz meat), 42 g carbs (1.5 carb), 3 g fat (0.5 fat). Estimated from the nutrition label."
    },
    "kevins-thai-bowls-lunch": {
        "meat": 3.5,
        "carb": 0.5,
        "fat": 1.0,
        "text": "One bowl each. Label: 24 g protein (counted as about 3.5 oz meat), 11 g carbs (0.5 carb), 10 g fat (1 fat). Estimated from the nutrition label."
    },
    "kevins-tomato-pasta-bowls-lunch": {
        "meat": 3.5,
        "carb": 1.0,
        "fat": 1.0,
        "text": "One bowl each. Label: 23 g protein (counted as about 3.5 oz meat), 23 g carbs (1 carb), 10 g fat (1 fat). Estimated from the nutrition label."
    },
    "kevins-chicken-broccoli-rice": {
        "meat": 6.0,
        "carb": 2.5,
        "fat": 0.5,
        "text": "About a third of the two trays (two 5 oz label servings, 40 g protein, counted as about 6 oz meat), 1 cup rice (2 carb), sauce 0.5 carb and 0.5 fat, broccoli free. Estimated from the nutrition label."
    },
    "kevins-thai-coconut-chicken": {
        "meat": 6.0,
        "carb": 2.5,
        "fat": 1.5,
        "text": "About a third of the two trays (two 5 oz label servings, 40 g protein, counted as about 6 oz meat), 1 cup rice (2 carb), sauce 0.5 carb and 1.5 fat, green beans free. Estimated from the nutrition label."
    },
    "kevins-orange-chicken": {
        "meat": 6.0,
        "carb": 3.0,
        "fat": 0.5,
        "text": "About a third of the two trays (two 5 oz label servings, 40 g protein, counted as about 6 oz meat), 1 cup rice (2 carb), sauce 1 carb and 0.5 fat, stir-fry vegetables free. Estimated from the nutrition label."
    },
    "dal-tadka-rice-lunch": {
        "meat": 1.0,
        "carb": 3.0,
        "fat": 0.5,
        "text": "Half a pack each over 1 cup rice. Label: 6 g protein (about 1 oz), 19 g carbs (1 carb) plus the rice (2 carb), 7 g fat (0.5 fat). Lentils, so very little of the day's meat. Estimated from the nutrition label."
    },
    "dal-makhani-rice-lunch": {
        "meat": 1.0,
        "carb": 2.5,
        "fat": 1.0,
        "text": "Half a pack each over 1 cup rice. Label: 7 g protein (about 1 oz), 18 g carbs (0.5 carb) plus the rice (2 carb), 13 g fat (1 fat). Lentils, so very little of the day's meat. Estimated from the nutrition label."
    }
}
for _m in meals:
    if _m["id"] in LABEL_PLATES and not _m.get("plate"):
        _m["plate"] = dict(LABEL_PLATES[_m["id"]])
        # One bowl or half a pack each: Sarah's plate is the same as Brad's, not three quarters of it.
        if _m["kind"] == "lunch": _m["plate"]["each"] = True

out = Path(__file__).resolve().parent.parent / "data"
out.mkdir(exist_ok=True)
(out / "pantry.json").write_text(json.dumps({"store": STORE, "sectionOrder": SECTION_ORDER, "items": pantry}, indent=2) + "\n")
(out / "meals.json").write_text(json.dumps({"meals": meals}, indent=2) + "\n")
# Latest price pull. A refresh writes tools/price_pulls.json (one record per product id) and this lays it over the
# prices typed into RAW above, so rebuilding cards never rolls prices back to an older pull.
pulls_file = Path(__file__).resolve().parent / "price_pulls.json"
pulled_on = PULL_DATE
if pulls_file.exists():
    pulls = json.loads(pulls_file.read_text())
    for pid, rec in pulls["prices"].items():
        if pid in prices:
            prices[pid] = {**price_rec(rec["aisle"] or prices[pid]["aisle"], rec["listPrice"], rec["price"], rec["flag"], rec["coupon"]),
                           "available": rec["available"], "pulled": pulls["pulled"]}
    if all((pr["pulled"] or pulls["pulled"]) >= pulls["pulled"] for pr in prices.values()): pulled_on = pulls["pulled"]
(out / "prices.json").write_text(json.dumps({"store": STORE, "pulled": pulled_on, "prices": prices}, indent=2) + "\n")
print(f"wrote {len(pantry)} pantry items, {len(meals)} meals, {len(prices)} prices")
