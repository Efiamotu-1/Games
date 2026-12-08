/**
 * The word bank. Everything here is meant to be drawable. Other spellings or names that
 * should count as right are written after a bar: "aeroplane|airplane|plane". A word must appear only once.
 */
export type Tier = 'easy' | 'medium' | 'hard'

const EASY = `
apple,banana,orange,mango,grapes,pineapple,watermelon,strawberry,cherry,lemon,pear,peach,coconut,carrot,tomato,onion,potato,corn|maize,mushroom,pumpkin,
bread,egg,cheese,cake,cookie|biscuit,donut|doughnut,ice cream,lollipop,sweet|candy,pizza,burger|hamburger,sandwich,hot dog,popcorn,soup,rice,chocolate,pancake,milk,juice,
cat,dog,cow,pig,sheep,goat,horse,donkey,chicken|hen,cock|rooster,duck,bird,fish,frog,snake,spider,ant,bee,butterfly,snail,
mouse|rat,rabbit,lion,tiger,elephant,giraffe,monkey,zebra,bear,fox,deer,whale,shark,crab,turtle|tortoise,owl,penguin,bat,worm,ladybird|ladybug,
sun,moon,star,cloud,rain,snow,rainbow,lightning,fire,water,tree,flower,leaf,grass,mountain,hill,river,sea|ocean,island,rock|stone,
house|home,door,window,roof,stairs,fence,gate,wall,chimney,tent,
bed,chair,table,lamp,clock,mirror,sofa|couch,shelf,pillow,blanket,
cup,mug,plate,bowl,spoon,fork,knife,pot,pan,bottle,glass,kettle,bucket,broom,mop,basket,box,bag,key,lock,
book,pen,pencil,ruler,paper,scissors,envelope|letter,paintbrush,crayon,glue,
hat|cap,shoe,sock,shirt,trousers|pants,dress,skirt,belt,glove,scarf,glasses|spectacles,watch,ring,necklace,crown,boot,
eye,ear,nose,mouth|lips,tooth,tongue,hand,foot,finger,arm,leg,head,hair,heart,beard,moustache|mustache,
baby,boy,girl,man,woman,smile,face,
car,bus,lorry|truck,bicycle|bike,motorcycle|motorbike|okada,boat,ship,train,aeroplane|airplane|plane,rocket,wheel,road,
ball,balloon,kite,doll,drum,bell,whistle,dice|die,teddy bear,yo-yo,
phone|telephone,television|tv,radio,fan,light bulb|bulb,candle,torch|flashlight,camera,computer,umbrella,
ladder,hammer,nail,saw,axe,rope,flag,map,coin,money,gift|present,ghost,robot,snowman,king,queen,
circle,square,triangle,arrow,cross,diamond,spiral,line,bone,feather,nest,web|spider web,shell,seed,root,log,pond,puddle,cave,bridge
`

const MEDIUM = `
avocado,pawpaw|papaya,guava,plantain,yam,cassava,sugarcane,groundnut|peanut,pepper,cucumber,cabbage,lettuce,broccoli,garlic,ginger,okra|okro,eggplant|aubergine|garden egg,sweet potato,peas,beans,
jollof rice,fried rice,puff puff,chin chin,suya,meat pie,pounded yam,moi moi,akara,noodles,spaghetti,salad,sausage,drumstick,honey,butter,salt,tea,coffee,smoothie,
crocodile|alligator,hippo|hippopotamus,rhino|rhinoceros,camel,kangaroo,koala,panda,gorilla,chimpanzee,leopard,cheetah,hyena,wolf,squirrel,hedgehog,porcupine,eagle,vulture,parrot,
peacock,ostrich,flamingo,swan,turkey,pigeon|dove,woodpecker,hummingbird,pelican,toucan,octopus,jellyfish,starfish,seahorse,dolphin,lobster,shrimp|prawn,squid,stingray,swordfish,
lizard,gecko,chameleon,scorpion,centipede,millipede,mosquito,fly|housefly,cockroach,grasshopper,dragonfly,caterpillar,termite,snout,antlers,paw,claw,tail,wing,beak,
volcano,waterfall,desert,forest|jungle,beach,wave,iceberg,tornado,earthquake,flood,sunset,planet,comet,galaxy,eclipse,fog|mist,icicle,cactus,palm tree,bamboo,
church,mosque,school,hospital,market,bank,hotel,library,museum,factory,farm,zoo,stadium,airport,castle,palace,hut,skyscraper,lighthouse,windmill,
pyramid,igloo,well,fountain,statue,tower,tunnel,roundabout,traffic light,zebra crossing,street light,signpost,bus stop,petrol station|gas station|filling station,playground,swimming pool,garden,balcony,fireplace,elevator|lift,
refrigerator|fridge,freezer,cooker|stove,oven,microwave,blender,toaster,iron,washing machine,sewing machine,generator,air conditioner|ac,vacuum cleaner|hoover,hair dryer,remote control|remote,plug,socket,battery,extension cord,solar panel,
laptop,tablet,keyboard,computer mouse,printer,speaker,headphones,earphones|earbuds,microphone,charger,game controller|joystick|gamepad,satellite,antenna,flash drive|usb,calculator,video camera,projector,drone,smartwatch,router|wifi,
toothbrush,toothpaste,soap,towel,sponge,comb,razor,bathtub,shower,toilet,sink,tap|faucet,tissue|toilet paper,lipstick,perfume,nail clipper,mortar and pestle|mortar,grinding stone,sieve,ladle,
frying pan,cutting board|chopping board,rolling pin,whisk,grater,tray,jug,flask|thermos,straw,chopsticks,bottle opener,can opener,matches|matchstick,lantern,charcoal,firewood,hanger,peg|clothes peg,needle,thread,
screwdriver,spanner|wrench,pliers,drill,shovel|spade,rake,hoe,cutlass|machete,wheelbarrow,watering can,hose,paint roller,tape measure,nut and bolt|bolt,chain,magnet,hook,anchor,pulley,gear|cog,
backpack,suitcase|luggage,handbag|purse,wallet,sunglasses,helmet,tie,bow tie,jacket|coat,sweater|jumper,hoodie,swimsuit,pyjamas|pajamas,sandals,slippers|flip flops,high heels,earring,bracelet,button,zip|zipper,
agbada,gele,head wrap|headtie,apron,uniform,mask,wig,walking stick,crutches,wheelchair,
taxi|cab,ambulance,fire engine|fire truck,police car,tractor,bulldozer,excavator,crane,keke|tricycle|keke napep,danfo,canoe,speedboat,submarine,helicopter,hot air balloon,parachute,skateboard,scooter,roller skates,sledge|sled,
football|soccer ball,basketball,tennis racket|racket,table tennis|ping pong,volleyball,golf,baseball bat,boxing gloves,goalpost,trophy,medal,referee,skipping rope,swing,slide,seesaw,trampoline,chess,playing cards|cards,puzzle|jigsaw,
guitar,piano,violin,trumpet,flute,saxophone,xylophone,talking drum,tambourine,harp,
doctor,nurse,teacher,farmer,chef|cook,police officer|policeman|police,soldier,firefighter|fireman,pilot,sailor,pirate,clown,magician,wizard,witch,ninja,cowboy,astronaut,tailor,barber,
mermaid,dragon,unicorn,vampire,zombie,alien,monster,angel,fairy,superhero,
treasure chest|treasure,sword,shield,bow and arrow,spear,magic wand|wand,throne,cauldron,crystal ball,genie lamp|magic lamp,
skeleton,skull,brain,lungs,muscle,thumb,elbow,knee,fingerprint,footprint,
birthday cake,wedding ring,graduation cap,christmas tree,fireworks,confetti,mailbox|post box,newspaper,calendar,certificate,
globe,compass,hourglass|sand timer,telescope,microscope,magnifying glass,binoculars,thermometer,stethoscope,syringe|injection,
bandage|plaster,pill|medicine|drug,dustbin|trash can|bin,fire extinguisher,stop sign,price tag,receipt,piggy bank,safe,handcuffs
`

const HARD = `
birthday party,wedding,funeral,concert,carnival,circus,picnic,camping,parade,election,graduation,sleepover,traffic jam|hold up,queue|line up,market day,blackout|power cut|nepa took light,harvest,sunrise,thunderstorm,rainy season,
swimming,running,jumping,dancing,singing,sleeping,snoring,sneezing,crying,laughing,yawning,whispering,shouting,reading,writing,painting,cooking,frying,fishing,hunting,
climbing,diving,surfing,skiing,boxing,wrestling,cycling,juggling,sweeping,mopping,washing,ironing,sewing,knitting,planting,digging,driving,parking,flying,sailing,
praying,clapping,waving,kneeling,hugging,kissing,fighting,arguing,hiding,searching,bargaining|haggling,shopping,paying,begging,hawking,braiding hair|plaiting,shaving,brushing teeth,taking a selfie|selfie,blowing candles,
walking the dog,flying a kite,riding a horse,building a sandcastle|sandcastle,climbing a tree,fetching water,pounding yam,changing a tyre|flat tyre,missing the bus,stuck in the rain,burnt food,broken heart,black eye,sunburn,toothache,headache,stomach ache,fever,hiccups,nightmare,
happy,sad,angry,scared|afraid,surprised,tired,bored,shy,proud,jealous,confused,excited,hungry,thirsty,cold,hot,sick|ill,lonely,nervous,sleepy,
love,peace,friendship,family,dream,idea,luck,secret,silence,noise,time,speed,gravity,electricity,shadow,reflection,echo,wind,smoke,steam,
night,morning,summer,winter,weekend,holiday|vacation,history,future,music,science,mathematics|maths|math,art,sport,war,freedom,justice,poverty,wealth,health,danger,
tall,short,heavy,light,fast,slow,loud,quiet,empty,full,old,young,dirty,clean,wet,dry,broken,upside down,invisible,tiny,
shooting star,full moon,half moon,solar system,black hole,space station,flying saucer|ufo,time machine,haunted house,tree house,
sinking ship,message in a bottle,buried treasure,desert island,secret door,spiral staircase,drawbridge,scarecrow,totem pole,weather vane,
dinosaur,mammoth,phoenix,werewolf,cyclops,centaur,yeti|bigfoot,sphinx,kraken,grim reaper,
president,judge,lawyer,mechanic,carpenter,electrician,plumber,photographer,journalist,security guard,
bus conductor|conductor,street hawker|hawker,shoemaker|cobbler,blacksmith,fisherman,hunter,thief|robber,spy,detective,lifeguard,
eiffel tower,statue of liberty,great wall|great wall of china,big ben,mount everest|everest,zuma rock,olumo rock,third mainland bridge,taj mahal,leaning tower of pisa|tower of pisa,
password,internet,email,video call,download,charging,low battery,no signal|no network,loading,volume
`

function parse(list: string): { word: string; also: string[] }[] {
  return list
    .split(',')
    .map((entry) => entry.trim())
    .filter(Boolean)
    .map((entry) => {
      const [word, ...also] = entry.split('|')
      return { word, also }
    })
}

const BANK: Record<Tier, { word: string; also: string[] }[]> = { easy: parse(EASY), medium: parse(MEDIUM), hard: parse(HARD) }
export const TIERS: Tier[] = ['easy', 'medium', 'hard']

const ALSO = new Map(TIERS.flatMap((t) => BANK[t].map((e) => [e.word, e.also] as const)))

/** Every answer that counts for a word. */
export function answersFor(word: string): string[] {
  return [word, ...(ALSO.get(word) ?? [])]
}

/** A random word from a tier that isn't in `used`, or any from the tier once they have all been used. */
export function pickWord(tier: Tier, used: ReadonlySet<string>): string {
  const fresh = BANK[tier].filter((e) => !used.has(e.word))
  const pool = fresh.length > 0 ? fresh : BANK[tier]
  return pool[Math.floor(Math.random() * pool.length)].word
}

/** The artist's choice: one easy, one medium and one hard word. */
export function pickChoices(used: string[]): string[] {
  const seen = new Set(used)
  return TIERS.map((tier) => pickWord(tier, seen))
}

const RECENT_KEY = 'party-arcade-quickdraw-recent'
/** Enough to keep many games fresh, small enough to travel with the room's data. */
const RECENT_MAX = 300

/** Words this browser has offered lately, so the next game starts somewhere new. */
export function recentWords(): string[] {
  try {
    const saved: unknown = JSON.parse(localStorage.getItem(RECENT_KEY) ?? '[]')
    return Array.isArray(saved) ? saved.filter((w): w is string => typeof w === 'string') : []
  } catch {
    return []
  }
}

export function rememberWords(words: string[]): void {
  try {
    const next = [...recentWords().filter((w) => !words.includes(w)), ...words].slice(-RECENT_MAX)
    localStorage.setItem(RECENT_KEY, JSON.stringify(next))
  } catch {
    // Storage blocked: words may repeat sooner.
  }
}
