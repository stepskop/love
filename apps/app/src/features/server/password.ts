import { getRandomBytes } from 'expo-crypto';

/** 512 words, so each one adds 9 bits. Easy to read out and to type. */
export const WORDS = `
acorn actor album alley almond amber anchor angle ankle anthem apple apricot apron armor arrow artist aspen atlas attic autumn avenue bacon
badge bagel baker bamboo bandage banjo barley barrel basil basket beach beacon beaver bench berry bicycle birch biscuit bishop blanket
blazer blender blossom board bonnet border bottle boulder branch brass bread breeze brick bridge broom brush bucket budget bundle burger
butter button cabbage cabin cable cactus camel camera candle candy canoe canvas canyon caravan carbon cardigan carpet carrot cashew castle
cattle cedar celery cello cement cereal chain chair chalk channel chapel cheese cherry chess chest chicken chimney cider cinema circle
circus citrus clay clock cloud clover coast cobalt cobbler cocoa coconut coffee collar comet compass copper coral cork corner cottage cotton
couch cradle crane crater crayon cream creek cricket crown crystal cumin cupcake curtain cushion cycle daisy dancer decade degree delta
denim desert dinner doctor dolphin donkey dough dragon dragonfly drawer dream drill drum dune eagle earth easel easter echo eclipse elbow
ember emerald engine envelope espresso evening evergreen fabric falcon family farmer faucet feather fender fennel ferry festival fiddle
field figure filter finch finger flame flamingo flask flavor fleece flight flint flower flute forest fossil fountain frame freckle friend
frost galaxy gallery garage garden garland garlic gazelle gecko ginger glacier glass glider globe glove goblet goose granite grape gravel
gravy guitar gutter hammer hammock hamster handle harbor harvest hazel hedgehog helmet heron hollow honey horizon hornet horse hotel hunter
hurdle iceberg igloo insect island ivory jacket jaguar jasmine jelly jersey jigsaw jungle juniper kayak kettle kiosk kitchen kitten koala
ladder lagoon lantern laptop lasagna laurel lavender lawn leather legend lemon lentil letter lettuce lilac limestone linen lizard lobby
lobster locket lotus lumber lunar machine magnet magpie mango mantle maple marble margin marigold market marsh meadow medal melon mentor
merlin meteor mint mirror mitten model monkey morning mosaic motor mountain muffin mural museum mustang mustard napkin nature nectar needle
nettle nickel noodle north notebook nugget nutmeg oasis ocean olive onion opera orange orbit orchard orchid organ osprey otter oven oyster
paddle palace panda panel paper parade parcel parrot pasta pastry patio peach peanut pebble pelican pencil penguin pepper piano pickle
picnic pigeon pillow pilot pine pirate pistachio pizza planet plaster plate plum pocket poem pony poplar poppy porch postcard potato pottery
prairie pretzel prism pumpkin puppet puzzle quartz quilt rabbit raccoon radar radio raisin ranch raven recipe reef ribbon river robin rocket
rooster rope rose rudder saddle sailor salad salmon sandal satin sauce scarf school scooter season shadow shelf shell shovel silver singer
sketch slipper smoke snail socket sofa spark sparrow spice spider spinach sponge spoon spring spruce square squash stable station statue
steam stone storm stream street summer summit sunset swallow sweater table tablet tailor tango teapot temple tennis theater thimble thunder
ticket tiger timber toast tomato topaz torch tower tractor trail train travel treasure trumpet tulip tunnel turkey turnip turtle twig valley
vanilla velvet village vinegar violet violin volcano voyage waffle wagon walnut walrus water wheat wheel whisker willow window winter wizard
wolf wool yellow yogurt zebra zipper
`
  .trim()
  .split(/\s+/);

/** Four words with dashes, such as "maple-orbit-candle-river". */
export function suggestPassword(random: (count: number) => Uint8Array = getRandomBytes): string {
  const bytes = random(8);
  return [0, 2, 4, 6].map((at) => WORDS[(bytes[at]! * 256 + bytes[at + 1]!) % WORDS.length]).join('-');
}
