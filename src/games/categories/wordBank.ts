export interface CategoryPrompt {
  category: string
  letter: string
  /** The word the hint spells out. Chosen with the prompt, so every player gets the same hint. */
  hint?: string
  /** Prompts this room has already had, as "category|letter". */
  used?: string[]
}

/** category -> lowercase words used to validate answers for that category */
export const WORD_BANK: Record<string, string[]> = {
  Animals: [
    'alligator', 'alpaca', 'ant', 'anteater', 'antelope', 'ape', 'armadillo', 'baboon', 'badger', 'bat', 'bear',
    'beaver', 'bee', 'bird', 'bison', 'buffalo', 'bull', 'butterfly', 'camel', 'cat', 'caterpillar', 'catfish',
    'chameleon', 'cheetah', 'chicken', 'chimpanzee', 'cobra', 'cockroach', 'cow', 'coyote', 'crab', 'crocodile',
    'crow', 'deer', 'dingo', 'dog', 'dolphin', 'donkey', 'dove', 'dragonfly', 'duck', 'eagle', 'eel', 'elephant',
    'elk', 'emu', 'falcon', 'ferret', 'fish', 'flamingo', 'fly', 'fox', 'frog', 'gazelle', 'gecko', 'giraffe', 'goat',
    'goose', 'gorilla', 'grasshopper', 'guinea pig', 'hamster', 'hare', 'hawk', 'hedgehog', 'hen', 'hippo',
    'hippopotamus', 'horse', 'hummingbird', 'hyena', 'ibex', 'ibis', 'iguana', 'impala', 'insect', 'jackal', 'jaguar',
    'jellyfish', 'kangaroo', 'kingfisher', 'kiwi', 'koala', 'komodo dragon', 'ladybird', 'lamb', 'lemur', 'leopard',
    'lion', 'lizard', 'llama', 'lobster', 'locust', 'lynx', 'magpie', 'manatee', 'meerkat', 'mole', 'mongoose',
    'monkey', 'moose', 'mosquito', 'moth', 'mouse', 'mule', 'narwhal', 'newt', 'nightingale', 'octopus', 'okapi',
    'opossum', 'orangutan', 'orca', 'ostrich', 'otter', 'owl', 'ox', 'oyster', 'panda', 'panther', 'parrot',
    'peacock', 'pelican', 'penguin', 'pig', 'pigeon', 'porcupine', 'puma', 'python', 'quail', 'quokka', 'rabbit',
    'raccoon', 'ram', 'rat', 'raven', 'reindeer', 'rhino', 'rhinoceros', 'rooster', 'salamander', 'salmon',
    'scorpion', 'seahorse', 'seal', 'shark', 'sheep', 'shrimp', 'skunk', 'sloth', 'snail', 'snake', 'sparrow',
    'spider', 'squid', 'squirrel', 'stork', 'swan', 'tadpole', 'tarantula', 'termite', 'tiger', 'toad', 'tortoise',
    'toucan', 'tuna', 'turkey', 'turtle', 'urchin', 'viper', 'vole', 'vulture', 'walrus', 'warthog', 'wasp', 'weasel',
    'whale', 'wolf', 'wombat', 'woodpecker', 'worm', 'yak', 'zebra', 'zebu',
  ],
  Countries: [
    'afghanistan', 'albania', 'algeria', 'andorra', 'angola', 'argentina', 'armenia', 'australia', 'austria',
    'azerbaijan', 'bahamas', 'bahrain', 'bangladesh', 'barbados', 'belarus', 'belgium', 'belize', 'benin', 'bhutan',
    'bolivia', 'bosnia', 'botswana', 'brazil', 'brunei', 'bulgaria', 'burkina faso', 'burundi', 'cambodia',
    'cameroon', 'canada', 'cape verde', 'chad', 'chile', 'china', 'colombia', 'comoros', 'congo', 'costa rica',
    'croatia', 'cuba', 'cyprus', 'czech republic', 'czechia', 'denmark', 'djibouti', 'dominica', 'dominican republic',
    'ecuador', 'egypt', 'el salvador', 'england', 'equatorial guinea', 'eritrea', 'estonia', 'eswatini', 'ethiopia',
    'fiji', 'finland', 'france', 'gabon', 'gambia', 'georgia', 'germany', 'ghana', 'greece', 'grenada', 'guatemala',
    'guinea', 'guinea bissau', 'guyana', 'haiti', 'honduras', 'hungary', 'iceland', 'india', 'indonesia', 'iran',
    'iraq', 'ireland', 'israel', 'italy', 'ivory coast', 'jamaica', 'japan', 'jordan', 'kazakhstan', 'kenya',
    'kiribati', 'kosovo', 'kuwait', 'kyrgyzstan', 'laos', 'latvia', 'lebanon', 'lesotho', 'liberia', 'libya',
    'liechtenstein', 'lithuania', 'luxembourg', 'madagascar', 'malawi', 'malaysia', 'maldives', 'mali', 'malta',
    'mauritania', 'mauritius', 'mexico', 'moldova', 'monaco', 'mongolia', 'montenegro', 'morocco', 'mozambique',
    'myanmar', 'namibia', 'nauru', 'nepal', 'netherlands', 'new zealand', 'nicaragua', 'niger', 'nigeria',
    'north korea', 'north macedonia', 'norway', 'oman', 'pakistan', 'palau', 'palestine', 'panama',
    'papua new guinea', 'paraguay', 'peru', 'philippines', 'poland', 'portugal', 'qatar', 'romania', 'russia',
    'rwanda', 'samoa', 'san marino', 'saudi arabia', 'scotland', 'senegal', 'serbia', 'seychelles', 'sierra leone',
    'singapore', 'slovakia', 'slovenia', 'solomon islands', 'somalia', 'south africa', 'south korea', 'south sudan',
    'spain', 'sri lanka', 'sudan', 'suriname', 'sweden', 'switzerland', 'syria', 'taiwan', 'tajikistan', 'tanzania',
    'thailand', 'togo', 'tonga', 'trinidad and tobago', 'tunisia', 'turkey', 'turkmenistan', 'tuvalu', 'uganda',
    'ukraine', 'united arab emirates', 'united kingdom', 'united states', 'uruguay', 'uzbekistan', 'vanuatu',
    'vatican city', 'venezuela', 'vietnam', 'wales', 'yemen', 'zambia', 'zimbabwe',
  ],
  Cities: [
    'abeokuta', 'abidjan', 'abuja', 'accra', 'addis ababa', 'ado ekiti', 'akure', 'amsterdam', 'asaba', 'athens',
    'atlanta', 'awka', 'bamako', 'bangkok', 'barcelona', 'bauchi', 'beijing', 'benin city', 'berlin', 'birmingham',
    'boston', 'brussels', 'cairo', 'calabar', 'cape town', 'casablanca', 'chicago', 'cotonou', 'dakar', 'dallas',
    'damaturu', 'delhi', 'doha', 'dubai', 'dublin', 'dutse', 'ede', 'edinburgh', 'eket', 'enugu', 'florence',
    'frankfurt', 'freetown', 'geneva', 'glasgow', 'gombe', 'gusau', 'hamburg', 'harare', 'havana', 'helsinki',
    'houston', 'ibadan', 'ijebu ode', 'ikeja', 'ile ife', 'ilorin', 'istanbul', 'iwo', 'jakarta', 'jalingo', 'jeddah',
    'jerusalem', 'johannesburg', 'jos', 'kaduna', 'kampala', 'kano', 'karachi', 'katsina', 'kigali', 'kinshasa',
    'kumasi', 'lafia', 'lagos', 'lisbon', 'liverpool', 'lokoja', 'lome', 'london', 'los angeles', 'luanda', 'lusaka',
    'madrid', 'maiduguri', 'makurdi', 'manchester', 'melbourne', 'miami', 'milan', 'minna', 'mombasa', 'montreal',
    'moscow', 'mumbai', 'munich', 'nairobi', 'naples', 'new delhi', 'new york', 'nnewi', 'nsukka', 'ogbomoso', 'ondo',
    'onitsha', 'oslo', 'osogbo', 'ottawa', 'owerri', 'owo', 'oxford', 'paris', 'perth', 'port harcourt', 'prague',
    'pretoria', 'quebec', 'quito', 'rabat', 'rio de janeiro', 'riyadh', 'rome', 'sagamu', 'san francisco', 'sapele',
    'seoul', 'shanghai', 'singapore', 'sokoto', 'stockholm', 'sydney', 'tehran', 'tokyo', 'toronto', 'tripoli',
    'tunis', 'ughelli', 'umuahia', 'utrecht', 'uyo', 'vancouver', 'venice', 'vienna', 'warri', 'warsaw', 'washington',
    'wellington', 'windhoek', 'yaounde', 'yenagoa', 'yokohama', 'yola', 'york', 'zanzibar', 'zaria', 'zurich',
  ],
  Foods: [
    'abacha', 'akara', 'amala', 'apple pie', 'asaro', 'avocado toast', 'bacon', 'banga soup', 'barbecue', 'beans',
    'biscuit', 'bole', 'boli', 'bread', 'burger', 'burrito', 'cake', 'cereal', 'cheese', 'chicken', 'chin chin',
    'chips', 'chocolate', 'coconut rice', 'couscous', 'croissant', 'curry', 'custard', 'date', 'dodo', 'donut',
    'doughnut', 'dumpling', 'eba', 'eclair', 'edikang ikong', 'egg', 'egusi', 'ekpang', 'ewa agoyin', 'fish',
    'frejon', 'fried rice', 'fries', 'fufu', 'garri', 'gbegiri', 'ginger bread', 'gizzard', 'goat meat', 'granola',
    'hamburger', 'honey', 'hot dog', 'hummus', 'ice cream', 'icing', 'indomie', 'isi ewu', 'iyan', 'jam', 'jelly',
    'jollof rice', 'kebab', 'ketchup', 'kilishi', 'kuli kuli', 'kunu', 'lamb', 'lasagna', 'lentils', 'lobster',
    'macaroni', 'masa', 'meat pie', 'meatball', 'milk', 'moi moi', 'muffin', 'nachos', 'nkwobi', 'noodles', 'nougat',
    'nuggets', 'oatmeal', 'ofada rice', 'ogbono soup', 'ogi', 'oha soup', 'okra soup', 'omelette', 'pancake', 'pap',
    'pasta', 'pepper soup', 'pie', 'pizza', 'plantain', 'popcorn', 'porridge', 'pounded yam', 'puff puff', 'quiche',
    'quinoa', 'ramen', 'ravioli', 'rice', 'roast', 'salad', 'sandwich', 'sausage', 'semovita', 'shawarma', 'soup',
    'spaghetti', 'steak', 'stew', 'sushi', 'suya', 'taco', 'tapioca', 'tart', 'toast', 'turkey', 'tuwo', 'udon',
    'ugba', 'ukodo', 'vanilla', 'vegetable soup', 'venison', 'waffle', 'wheat', 'white soup', 'wrap', 'yam',
    'yam porridge', 'yogurt', 'ziti', 'zobo',
  ],
  'Fruits & Vegetables': [
    'agbalumo', 'apple', 'apricot', 'artichoke', 'asparagus', 'aubergine', 'avocado', 'banana', 'beetroot',
    'bitter leaf', 'blackberry', 'blueberry', 'breadfruit', 'broccoli', 'cabbage', 'carrot', 'cashew', 'cauliflower',
    'celery', 'cherry', 'coconut', 'corn', 'cranberry', 'cucumber', 'date', 'dragon fruit', 'durian', 'eggplant',
    'elderberry', 'endive', 'fig', 'fluted pumpkin', 'garlic', 'ginger', 'grape', 'grapefruit', 'green beans',
    'guava', 'honeydew', 'horseradish', 'iceberg lettuce', 'jackfruit', 'jalapeno', 'kale', 'kiwi', 'kumquat', 'leek',
    'lemon', 'lettuce', 'lime', 'lychee', 'mango', 'melon', 'mint', 'mulberry', 'mushroom', 'nectarine', 'okra',
    'olive', 'onion', 'orange', 'papaya', 'parsley', 'pawpaw', 'peach', 'pear', 'peas', 'pepper', 'pineapple',
    'plantain', 'plum', 'pomegranate', 'potato', 'pumpkin', 'quince', 'radish', 'raisin', 'raspberry', 'rhubarb',
    'scent leaf', 'soursop', 'spinach', 'squash', 'strawberry', 'sweet potato', 'tamarind', 'tangerine', 'tomato',
    'turnip', 'ube', 'udara', 'ugu', 'vanilla bean', 'watercress', 'waterleaf', 'watermelon', 'wild mango', 'yam',
    'zucchini',
  ],
  'Movies & Shows': [
    'a quiet place', 'aladdin', 'alien', 'anikulapo', 'annabelle', 'arrow', 'avatar', 'avengers', 'bad boys',
    'barbie', 'batman', 'big brother', 'black panther', 'blade', 'breaking bad', 'brotherhood', 'cars', 'casablanca',
    'chief daddy', 'cobra kai', 'coco', 'community', 'creed', 'dangal', 'dark', 'deadpool', 'dexter', 'django',
    'dumbo', 'dune', 'elesin oba', 'elf', 'empire', 'encanto', 'euphoria', 'expendables', 'family guy',
    'fast and furious', 'fences', 'flash', 'forrest gump', 'friends', 'frozen', 'game of thrones', 'gangs of lagos',
    'get out', 'ghostbusters', 'gladiator', 'glee', 'godzilla', 'gravity', 'halloween', 'heat', 'hercules',
    'home alone', 'house of the dragon', 'how i met your mother', 'hulk', 'inception', 'insecure', 'inside out',
    'insidious', 'interstellar', 'invincible', 'ip man', 'iron man', 'jagun jagun', 'jaws', 'jenifa', 'john wick',
    'joker', 'jumanji', 'jurassic park', 'king kong', 'king of boys', 'kingsman', 'kung fu panda', 'lego movie',
    'lion king', 'living in bondage', 'logan', 'loki', 'lost', 'lucifer', 'lupin', 'madagascar', 'matrix', 'megamind',
    'merlin', 'minions', 'moana', 'modern family', 'money heist', 'mulan', 'nanny mcphee', 'narcos', 'naruto', 'nemo',
    'nope', 'notebook', 'october 1', 'oldboy', 'omo ghetto', 'one piece', 'oppenheimer', 'ozark', 'parasite',
    'peaky blinders', 'pinocchio', 'power', 'predator', 'prison break', 'psycho', 'quantum leap', 'queen charlotte',
    'queen sono', 'rambo', 'rango', 'ratatouille', 'riverdale', 'rocky', 'rush hour', 'scandal', 'shaft', 'shrek',
    'sinners', 'skyfall', 'spiderman', 'squid game', 'suits', 'superman', 'taken', 'tangled', 'ted lasso',
    'the wedding party', 'titanic', 'top gun', 'toy story', 'transformers', 'twilight', 'ugly betty', 'unforgiven',
    'up', 'upgrade', 'us', 'vampire diaries', 'veep', 'venom', 'vertigo', 'vikings', 'wakanda forever', 'wall-e',
    'wednesday', 'westworld', 'white chicks', 'wicked', 'wonka', 'x men', 'xena', 'yellowstone', 'yesterday', 'you',
    'young sheldon', 'zodiac', 'zootopia', 'zorro',
  ],
  'Sports & Games': [
    'american football', 'archery', 'arm wrestling', 'athletics', 'ayo', 'badminton', 'baseball', 'basketball',
    'billiards', 'bowling', 'boxing', 'cards', 'checkers', 'chess', 'cricket', 'curling', 'cycling', 'darts',
    'diving', 'dodgeball', 'dominoes', 'draughts', 'equestrian', 'esports', 'fencing', 'football', 'formula one',
    'frisbee', 'futsal', 'go', 'golf', 'gymnastics', 'handball', 'hide and seek', 'high jump', 'hockey', 'horse racing', 'horse riding', 'hurdles',
    'ice hockey', 'ice skating', 'javelin', 'jenga', 'jiu jitsu', 'judo', 'kabaddi', 'karate', 'kayaking',
    'kickboxing', 'lacrosse', 'long jump', 'ludo', 'luge', 'mahjong', 'marathon', 'monopoly', 'motocross', 'netball',
    'ninjutsu', 'olympics', 'orienteering', 'paintball', 'ping pong', 'poker', 'pole vault', 'polo', 'puzzle',
    'quidditch', 'quiz', 'racing', 'roulette', 'rowing', 'rugby', 'running', 'sailing', 'scrabble', 'shot put',
    'skateboarding', 'skiing', 'snooker', 'soccer', 'sprint', 'squash', 'sudoku', 'surfing', 'swimming',
    'table tennis', 'taekwondo', 'ten ten', 'tennis', 'triathlon', 'tug of war', 'ultimate', 'uno', 'vaulting',
    'volleyball', 'water polo', 'weightlifting', 'whot', 'word search', 'wrestling', 'wushu', 'yachting', 'yoga',
    'zorbing', 'zumba',
  ],
  Jobs: [
    'accountant', 'actor', 'analyst', 'architect', 'artist', 'astronaut', 'auditor', 'baker', 'banker', 'barber',
    'bartender', 'bricklayer', 'broker', 'builder', 'butcher', 'carpenter', 'cashier', 'chef', 'cleaner', 'clerk',
    'coach', 'cobbler', 'consultant', 'cook', 'dancer', 'dentist', 'designer', 'developer', 'diplomat', 'doctor',
    'driver', 'economist', 'editor', 'electrician', 'engineer', 'farmer', 'fashion designer', 'firefighter',
    'fisherman', 'florist', 'gardener', 'geologist', 'goldsmith', 'guard', 'hairdresser', 'historian', 'hunter',
    'illustrator', 'imam', 'inspector', 'interpreter', 'investor', 'janitor', 'jeweller', 'jockey', 'journalist',
    'judge', 'keeper', 'kindergarten teacher', 'lawyer', 'lecturer', 'librarian', 'lifeguard', 'locksmith', 'manager',
    'marketer', 'mason', 'mechanic', 'midwife', 'miner', 'model', 'musician', 'nanny', 'navigator', 'news anchor',
    'nurse', 'nutritionist', 'officer', 'optician', 'optometrist', 'painter', 'pastor', 'pharmacist', 'photographer',
    'pilot', 'plumber', 'police officer', 'porter', 'professor', 'programmer', 'quantity surveyor', 'realtor',
    'receptionist', 'referee', 'reporter', 'researcher', 'sailor', 'scientist', 'secretary', 'shoemaker', 'singer',
    'soldier', 'student', 'surgeon', 'tailor', 'teacher', 'technician', 'therapist', 'trader', 'translator', 'tutor',
    'umpire', 'undertaker', 'upholsterer', 'usher', 'vendor', 'vet', 'veterinarian', 'vulcanizer', 'waiter',
    'watchman', 'weaver', 'web developer', 'welder', 'writer', 'yoga instructor', 'youtuber', 'zookeeper',
    'zoologist',
  ],
  'Things at Home': [
    'air conditioner', 'alarm clock', 'apron', 'armchair', 'basin', 'bed', 'blanket', 'blender', 'bookshelf', 'bowl',
    'broom', 'bucket', 'bulb', 'candle', 'carpet', 'chair', 'clock', 'comb', 'cooker', 'cup', 'cupboard', 'curtain',
    'desk', 'detergent', 'dish', 'door', 'drawer', 'dustbin', 'duvet', 'electric kettle', 'envelope', 'extension box',
    'fan', 'flask', 'fork', 'freezer', 'fridge', 'frying pan', 'gas cooker', 'generator', 'glass', 'grater', 'hammer',
    'hanger', 'heater', 'inverter', 'iron', 'ironing board', 'jar', 'jug', 'kettle', 'key', 'knife', 'ladder',
    'ladle', 'lamp', 'laptop', 'mat', 'mattress', 'microwave', 'mirror', 'mop', 'mortar', 'mug', 'nail cutter',
    'napkin', 'needle', 'net', 'ottoman', 'oven', 'padlock', 'pestle', 'phone', 'pillow', 'plate', 'pot', 'quilt',
    'radio', 'razor', 'refrigerator', 'remote', 'rug', 'scissors', 'shelf', 'sink', 'soap', 'sofa', 'speaker',
    'sponge', 'spoon', 'stool', 'stove', 'table', 'television', 'toothbrush', 'torch', 'towel', 'tray', 'umbrella',
    'utensil', 'vacuum cleaner', 'vase', 'ventilator', 'wallclock', 'wardrobe', 'washing machine', 'water dispenser',
    'whisk', 'window', 'yarn', 'zipper',
  ],
  'Body Parts': [
    'abdomen', 'ankle', 'appendix', 'arm', 'armpit', 'artery', 'back', 'belly', 'bladder', 'bone', 'brain', 'buttock',
    'calf', 'cheek', 'chest', 'chin', 'collarbone', 'cornea', 'ear', 'elbow', 'esophagus', 'eye', 'eyebrow',
    'eyelash', 'face', 'femur', 'finger', 'fist', 'foot', 'forehead', 'gall bladder', 'groin', 'gum', 'hair', 'hand',
    'head', 'heart', 'heel', 'hip', 'index finger', 'intestine', 'iris', 'jaw', 'joint', 'kidney', 'knee', 'knuckle',
    'larynx', 'leg', 'lip', 'liver', 'lung', 'moustache', 'mouth', 'muscle', 'nail', 'navel', 'neck', 'nerve', 'nose',
    'nostril', 'oesophagus', 'ovary', 'palm', 'pancreas', 'pelvis', 'pupil', 'retina', 'rib', 'shin', 'shoulder',
    'skin', 'skull', 'spine', 'spleen', 'stomach', 'temple', 'tendon', 'thigh', 'throat', 'thumb', 'toe', 'tongue',
    'tooth', 'ulna', 'uterus', 'vein', 'vertebra', 'waist', 'windpipe', 'wrist',
  ],
  'Clothing & Accessories': [
    'agbada', 'ankara', 'anklet', 'apron', 'aso oke', 'bag', 'beanie', 'belt', 'blazer', 'blouse', 'boots', 'bra',
    'bracelet', 'buba', 'cap', 'cardigan', 'coat', 'crown', 'cufflink', 'dashiki', 'dress', 'dungarees', 'earring',
    'fez', 'fila', 'flip flops', 'gele', 'glasses', 'gloves', 'goggles', 'gown', 'handbag', 'hat', 'headband',
    'heels', 'hoodie', 'ipele', 'iro', 'jacket', 'jalabiya', 'jeans', 'jersey', 'jumper', 'kaftan', 'kimono',
    'knickers', 'lace', 'leggings', 'loafers', 'mask', 'mittens', 'muffler', 'necklace', 'necktie', 'nightgown',
    'overall', 'overcoat', 'pants', 'pendant', 'poncho', 'pullover', 'purse', 'pyjamas', 'raincoat', 'ring', 'robe',
    'sandals', 'scarf', 'shirt', 'shoes', 'shorts', 'skirt', 'slippers', 'sneakers', 'socks', 'sokoto', 'suit',
    'sunglasses', 'sweater', 't shirt', 'tie', 'trainers', 'trousers', 'turban', 'tuxedo', 'underwear', 'uniform',
    'veil', 'vest', 'visor', 'waistcoat', 'wallet', 'watch', 'wig', 'wrapper', 'wristband', 'yarmulke', 'zip up',
  ],
}

export const CATEGORIES: string[] = Object.keys(WORD_BANK)

const LETTERS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ'.split('')

/** A letter is only asked if it has this many answers, so players have a real choice and can be unique. */
const MIN_ANSWERS = 4

/** Every category and letter pair that can be asked. */
const PROMPTS: CategoryPrompt[] = CATEGORIES.flatMap((category) =>
  LETTERS.filter((letter) => wordsFor(category, letter).length >= MIN_ANSWERS).map((letter) => ({ category, letter })),
)

const keyOf = (p: CategoryPrompt) => `${p.category}|${p.letter}`

/**
 * Picks a prompt the room hasn't had yet. The previous prompt carries the history, so it holds whichever device
 * picks the next one. The category also differs from the previous round's.
 */
export function getRandomPrompt(previous?: CategoryPrompt): CategoryPrompt {
  let used = previous ? (previous.used ?? [keyOf(previous)]) : []
  let pool = PROMPTS.filter((p) => !used.includes(keyOf(p)))
  if (pool.length === 0) {
    used = []
    pool = PROMPTS
  }
  const categories = [...new Set(pool.map((p) => p.category))]
  const others = categories.filter((c) => c !== previous?.category)
  const category = pickOne(others.length > 0 ? others : categories)
  const prompt = pickOne(pool.filter((p) => p.category === category))
  // Without a leading "the", so the hint starts with the round's letter.
  const hint = pickOne(wordsFor(prompt.category, prompt.letter)).replace(/^the /, '')
  return { ...prompt, hint, used: [...used, keyOf(prompt)] }
}

function pickOne<T>(items: T[]): T {
  return items[Math.floor(Math.random() * items.length)]
}

/** Case, spacing, punctuation and a leading "the" don't make an answer different. */
export function normalizeAnswer(answer: string): string {
  return answer
    .toLowerCase()
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .trim()
    .replace(/^the\s+/, '')
    .replace(/[^a-z0-9]/g, '')
}

/** An answer is valid if it starts with the round's letter and appears in that category's word bank. */
export function isValidAnswer(category: string, letter: string, answer: string): boolean {
  const normalized = normalizeAnswer(answer)
  if (!normalized) return false
  return wordsFor(category, letter).some((word) => normalizeAnswer(word) === normalized)
}

/** All words in a category that start with the given letter, e.g. for showing examples or hints. */
export function wordsFor(category: string, letter: string): string[] {
  const bank = WORD_BANK[category] ?? []
  return bank.filter((word) => word.replace(/^the /, '')[0].toUpperCase() === letter.toUpperCase())
}

/** The word to hint at. A round started without one falls back to the first match, which is the same everywhere. */
export function hintFor(prompt: CategoryPrompt): string | null {
  return prompt.hint ?? wordsFor(prompt.category, prompt.letter)[0]?.replace(/^the /, '') ?? null
}
