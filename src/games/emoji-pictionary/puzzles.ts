export const KINDS = ['Movie', 'Song', 'Place', 'Food', 'Word'] as const
export type Kind = (typeof KINDS)[number]

export interface Puzzle {
  kind: Kind
  emojis: string
  answer: string
  /** Other spellings or names that count. */
  also: string[]
  /** Shown instead of the kind, for puzzles written for a theme. */
  label?: string
}

// One puzzle per line: emojis|answer|other answers that count.
// Country flags are left out on purpose: Windows shows them as two letters, which gives the answer away. Very new
// emojis are left out too, as older phones show an empty box.
const BANK: Record<Kind, string> = {
  Movie: `
🦁👑|The Lion King
🚢🧊💔|Titanic
🕷️🧑|Spider-Man|Spiderman
❄️👸⛄|Frozen
🔍🐠|Finding Nemo|Finding Dory
🦇🧔|Batman|The Batman
👻🚫🔫|Ghostbusters
🦖🏞️|Jurassic Park|Jurassic World
🐼🥋|Kung Fu Panda
🧸🤠🚀|Toy Story
🏠🎈🎈👴|Up
🐀👨‍🍳|Ratatouille
🧙‍♂️💍🌋|The Lord of the Rings|Lord of the Rings
👦⚡👓|Harry Potter
🐜👨|Ant-Man|Antman
🖤🐆👑|Black Panther
🚗⚡⏰|Back to the Future
🦈🌊😱|Jaws
👽📞🏠|E.T.|ET the Extra Terrestrial
🏎️💨👨‍👩‍👦|Fast and Furious|The Fast and the Furious
💍🎉👰🏾|The Wedding Party|Wedding Party
👑👦🏾🏙️|King of Boys
🤖🌱🚀|Wall-E|WallE
👹🧅🐴|Shrek
🐉🏋️|How to Train Your Dragon
🌹👹📚|Beauty and the Beast
🧞‍♂️🪔🐒|Aladdin
🧜‍♀️🐚🦀|The Little Mermaid|Little Mermaid
👠🎃🕛|Cinderella
🍎👸💤|Snow White|Snow White and the Seven Dwarfs
🐘👂🎪|Dumbo
🌺🌊🐓|Moana
🕯️💀🎸|Coco
😀😢😡🧠|Inside Out
👁️👹🚪|Monsters Inc|Monsters University
🚗⚡🏁|Cars
🦸‍♂️🦸‍♀️👨‍👩‍👧‍👦|The Incredibles|Incredibles
🐝🎬|Bee Movie
🐧🕺|Happy Feet
🦓🦁🦛🦒|Madagascar
🐿️🌰🧊|Ice Age
👨‍🦲🍌💛|Despicable Me|Minions
🐰🦊🚓|Zootopia|Zootropolis
🍫🏭🎩|Charlie and the Chocolate Factory|Willy Wonka|Wonka
🏠👦😱🎄|Home Alone
🤡🎈|It
💊🕶️💻|The Matrix|Matrix
🔨⚡💪|Thor
🛡️⭐🦸‍♂️|Captain America
🤖❤️🦾|Iron Man|Ironman
💚💪😡|Hulk|The Hulk|The Incredible Hulk
🃏🤡🌃|Joker
🦸‍♀️🛡️👸|Wonder Woman
🔱🌊🤴|Aquaman
🌌⚔️🤖|Star Wars
🏴‍☠️🚢🦜|Pirates of the Caribbean
🦍🏙️✈️|King Kong
🥊🏃🥩|Rocky|Creed
🕴️🔫🍸|James Bond|007|Skyfall
🐶🔫🖤|John Wick
🌪️🏠👠🦁|The Wizard of Oz|Wizard of Oz
🍫🏃🪶|Forrest Gump
👨‍🚀🌽🕳️|Interstellar
💤🌀🏙️|Inception
🔵👽🌳|Avatar
🐯🚣|Life of Pi
👻👦👀|The Sixth Sense|Sixth Sense
🤐👂👾|A Quiet Place|Quiet Place
🧛🐺💘|Twilight
🏹🔥👧|The Hunger Games|Hunger Games
🎤🐨🎭|Sing
🏀👽🐰|Space Jam
🦔💨💍|Sonic the Hedgehog|Sonic
🍄👨‍🔧🐢|Super Mario Bros|Mario|The Super Mario Bros Movie
👗👠😈📰|The Devil Wears Prada
🐠🦈🎤|Shark Tale
`,
  Song: `
👶🦈🎵|Baby Shark
🌧️💜|Purple Rain
👁️🐯|Eye of the Tiger
🔥👧|Girl on Fire
⭐⭐✨|Twinkle Twinkle Little Star|Twinkle Twinkle
🌈⬆️|Over the Rainbow|Somewhere Over the Rainbow
💎🌌|Diamonds
🧘🏾⬇️|Calm Down
🔚💥|Last Last
☔☂️|Umbrella
🎆🎇|Firework|Fireworks
🐅🗣️|Roar
💃👑|Dancing Queen
🌍❤️|One Love
😊🎩|Happy
☀️🌻|Sunflower
🚣🚣🌊|Row Row Row Your Boat|Row Your Boat
🕷️🌧️⬆️|Incy Wincy Spider|Itsy Bitsy Spider
👵👨‍🌾🐮|Old MacDonald|Old MacDonald Had a Farm
🚌🛞🔄|The Wheels on the Bus|Wheels on the Bus
🎂🥳🎵|Happy Birthday
🔔🔔🛷|Jingle Bells
🌃🤫🎄|Silent Night
🎄🎁👉👧|All I Want for Christmas Is You|All I Want for Christmas
💛🟡|Yellow
🔥🎱|Great Balls of Fire
🪨🫵|We Will Rock You
🏆🥇👬|We Are the Champions
💪🧍‍♂️🧍|Stand by Me
🌊🏝️🎶|Waka Waka|Waka Waka This Time for Africa
😴🦁🌙|The Lion Sleeps Tonight
🚫👩😭|No Woman No Cry
🐦🐦🐦|Three Little Birds
💔🛣️😴|Boulevard of Broken Dreams
⏰⏰🔁|Time After Time
🍉🍬|Watermelon Sugar
💡🙈|Blinding Lights
🧱🧱➕|Another Brick in the Wall
🌧️🙏🌍|Africa
💰💰💰|Money Money Money|Money
`,
  Place: `
🗼🥐|Paris|Eiffel Tower
🗽🍎|New York|New York City
🏜️🐫🔺|Egypt|Pyramids
🕌🏙️🏜️💰|Dubai
🎡☕🕰️💂|London|England
🍕🛵🏛️|Italy|Rome
🍣🗻🌸|Japan|Tokyo
🧱🐉|China|Great Wall of China
🦘🐨|Australia
⚽🎭🌴|Brazil|Rio
🌉🚤🚦🚗🚗|Lagos
🏛️🪨🟢|Abuja|Aso Rock
🐒⛰️❄️🚡|Obudu|Obudu Cattle Ranch
🪨🏙️🗿|Abeokuta|Olumo Rock
🍁🦫🏒|Canada
🌮🌵👒|Mexico
💃🐂🥘|Spain
🍺🥨🚗|Germany
🌷🚲🧀|Netherlands|Holland|Amsterdam
🍫⌚🏔️|Switzerland
🪆❄️🐻|Russia
🐘🕌🍛|India|Taj Mahal
🦁🏔️🦒|Kenya|Tanzania
💎🦏🍇|South Africa
🍫🌳⭐|Ghana
🏺🕌🐪🌶️|Morocco|Marrakech
🛶🎭🌊|Venice
🎰🎲🌵|Las Vegas|Vegas
🎬⭐🌴|Hollywood|Los Angeles
🏝️🌺🏄|Hawaii
🕋🙏|Mecca|Makkah
🏛️🫒🔱|Greece|Athens
🥝🐑🏔️|New Zealand
🐧🧊🧭|Antarctica|South Pole
🎅🦌❄️|North Pole
🌋🧊♨️|Iceland
🚬☕🎷🚗|Cuba|Havana
🏃🏾☕🦁|Ethiopia
🐊🛶🔺|River Nile|Nile
🏞️💦🌈|Niagara Falls|Waterfall
⛰️🧗❄️🔝|Mount Everest|Everest
🏜️☀️🐪|Sahara Desert|Sahara
✈️🧳🛂|Airport
🏥👩‍⚕️💉|Hospital
🏫📚✏️|School
🍿🎬🪑|Cinema
🛒🥬💵|Market|Supermarket
📚🤫🪑|Library
🏖️🌊🐚|Beach
🦁🐒🎟️|Zoo
⛪🔔🙏|Church
🕌🌙📿|Mosque
🏦💰🔐|Bank
👮🚓🔒|Police Station|Prison
🏋️💪🏃|Gym
💇💈✂️|Barber Shop|Salon|Barbershop
⛽🚗|Petrol Station|Filling Station|Gas Station
🎓🏛️📜|University
🌕👨‍🚀|The Moon|Moon
`,
  Food: `
🍚🍅🔥|Jollof Rice|Jollof
🍢🌶️🥩|Suya
🍠🥣👊|Pounded Yam|Iyan
🥜🍰🍃|Moi Moi|Moin Moin
🍩⚪🟤|Puff Puff
🍌🍳|Fried Plantain|Dodo|Plantain
🍈🍲|Egusi Soup|Egusi
🌶️🐐🥣|Pepper Soup|Goat Pepper Soup
🔥🐟|Grilled Fish|Roasted Fish|Point and Kill
🍚🥥|Coconut Rice
🍚🍳🥕|Fried Rice
🍠🍳|Fried Yam|Yam and Egg
🍠🥘|Yam Porridge|Asaro
🌽🔥|Roasted Corn|Roast Corn
🥖🥚|Egg and Bread|Bread and Egg
🍞🧈|Bread and Butter
🥜🥣|Groundnut Soup|Peanut Soup
🥬🍲|Vegetable Soup|Efo Riro
🍝🍅|Spaghetti|Pasta
🍜⏱️|Noodles|Indomie
🍕🧀|Pizza
🍔🍟|Burger and Fries|Burger and Chips|Burger
🌭🥫|Hot Dog|Hotdog
🥞🍯|Pancakes|Pancake
🧇🍓|Waffles|Waffle
🍦❄️|Ice Cream
🎂🕯️|Birthday Cake|Cake
🍫🍪|Chocolate Cookie|Cookie|Chocolate Biscuit
🍿🎥|Popcorn
🥗🥒🍅|Salad
🍗🔥|Fried Chicken|Grilled Chicken|Roast Chicken
🥪🥓|Sandwich
🌯🥙|Shawarma|Wrap
🍣🐟🍚|Sushi
🌮🌶️|Taco|Tacos
🍤🔥|Fried Shrimp|Fried Prawn|Prawns
🥧🍎|Apple Pie
🥛🥣🌾|Cereal|Cornflakes
🍯🐝|Honey
🥥💧|Coconut Water
🍊🧃|Orange Juice
🍋💧🍬|Lemonade
☕🥛|Coffee|Latte|Tea
🍵🌿|Green Tea|Herbal Tea
🍉|Watermelon
🍍|Pineapple
🥑|Avocado|Pear
🥭|Mango
🍓🥛|Strawberry Milkshake|Milkshake|Strawberry Smoothie
🍳🧅🍅|Egg Sauce|Omelette|Fried Egg
🥩🔥🍖|Barbecue|BBQ|Asun
🐌🌶️|Peppered Snail|Snail
`,
  Word: `
🌧️🎀|Rainbow
☀️👓|Sunglasses
🦶⚽|Football
🍎🥧|Apple Pie
🧈🪰|Butterfly
🌟🐟|Starfish
🔥🚒|Fire Truck|Fire Engine
🔥🪰|Firefly
🏠🛥️|Houseboat
📖🐛|Bookworm
🌙💡|Moonlight
🔑📋|Keyboard
🥞🎂|Pancake
🐴👟|Horseshoe
❄️👨|Snowman
🧠⛈️|Brainstorm
🚪🔔|Doorbell
🐄👦|Cowboy
💧🍈|Watermelon
🌞🌸|Sunflower
👂💍|Earring
🦷🖌️|Toothbrush
🍯🌙|Honeymoon
🥚🌱|Eggplant
🧊🧢|Ice Cap
🛏️🕰️|Bedtime
🌊🐴|Seahorse
🐱🐟|Catfish
🐶🏠|Dog House|Kennel
🍞🥇|Breadwinner
🕐💣|Time Bomb
❤️💔|Heartbreak
👑🐟|Kingfish
🌧️🧥|Raincoat
🌲🍎|Pineapple
🥜🧈|Peanut Butter
⚡🐛|Lightning Bug
🚗🏊|Carpool
🐘🏠|Elephant in the Room
🌧️🐱🐶|Raining Cats and Dogs
🍰🚶|Piece of Cake
🧊🔨|Break the Ice|Ice Breaker
🌕🔵|Once in a Blue Moon|Blue Moon
🐱👜|Cat out of the Bag|Let the Cat out of the Bag
⏰✈️|Time Flies
🤐🔒|Keep a Secret|Zip Your Lips
👂🎶|Play by Ear
🔥⛽|Add Fuel to the Fire
🐦✋|A Bird in the Hand
🌍🔝|Top of the World|On Top of the World
💔🗣️|Heart to Heart
`,
}

export const PUZZLES: Puzzle[] = KINDS.flatMap((kind) =>
  BANK[kind]
    .trim()
    .split('\n')
    .map((line) => {
      const [emojis, answer, ...also] = line.split('|')
      return { kind, emojis, answer, also }
    }),
)
