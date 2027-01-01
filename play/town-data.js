'use strict';
// MattBox towns: everything written. Townsfolk, their houses, shelves and prices, quests and lines of speech.
// Loads after game.js and before town.js, on every device, so the host can send small numbers and each screen finds the words here.
// The only global this file makes is TOWN. Every name, place and line here is original to MattBox.
const TOWN = (() => {
  // The first town carries the game's name, which game.js keeps in one place (GAME_NAME). Nothing here spells it out.
  const NAME = typeof GAME_NAME === 'string' && GAME_NAME ? GAME_NAME : 'the first town';
  // ---- items 100 to 119 belong to the town ----
  item(100, 'coin', 'Grave silver', { stack: 999, coin: 1, note: 'Coin of the old kingdom. Merchants still take it.' });
  item(101, 'vigil', 'Vigil fire', { stack: 1, place: O.LANTERN, vigil: 1, note: 'Set it down far from ' + NAME + ' to found a homestead.' });
  item(102, 'letter', 'Sealed letter', { stack: 9, quest: 1, note: 'Carry it to the one it is meant for.' });
  item(103, 'bread', 'Black bread', { food: 16, stack: 20 });
  rec('vigil', 1, 1, [['stone', 12], ['log', 4], ['coal', 3]]);
  // The campfire founds the first town in a world that starts with no town (founding.js). Made by hand, from what lies about.
  item(104, 'hearth', 'Campfire', { stack: 1, place: O.LANTERN, hearth: 1, note: 'Set it down where the town should stand. There is only ever one.' });
  rec('hearth', 1, 0, [['log', 3], ['stick', 4], ['pebble', 2]]);
  // The bed is game.js's item (34). Its recipe is added here so that it is the last in RECIPES: a recipe is asked for by its place
  // in the list, and a page and a host of different versions must agree on every place they both know. Add later recipes below it.
  if (I.bed2) rec('bed2', 1, 1, [['plank', 8], ['cloth', 6]]);

  // ---- the numbers that set the pace. Seconds are seconds of play; a day is DAY (600) of them ----
  const T = {
    R: 15,            // a vigil fire claims this many tiles around it
    FAR: 26,          // nearest a homestead may stand to the first town's fire
    APART: 38,        // and to another vigil fire
    RUIN: 19, COURT: 26, MOUTH: 9, // room left around ruins and around the Hollow King's court, so neither ends up inside a claim; and around a dungeon mouth
    LAND: .7,         // share of the claim that must be open ground: not water, and nothing that cannot be cleared
    MAX: 3,           // homesteads in one world
    FIRST: 45,        // the provisioner follows this soon after the fire is lit
    GAP: [300, 720],  // shortest and longest wait between settlers. The more renown to spare, the shorter.
    GAPK: 8,          // seconds off the wait for each point of renown to spare
    GROW: .15,        // and each soul already living there makes the next wait this much longer
    STEP: 1.1,        // seconds for a villager to set one tile of a building
    WALK: 2.3, FOLLOW: 5.6, // villager walking speed, and the speed of someone being led home (faster than any player, so they keep up)
    TALK: 3.6,        // how close you stand to speak
    POP: [0, 3, 6, 9], // folk needed for homestead, hamlet, village, town
    TIER: ['Homestead', 'Hamlet', 'Village', 'Town'],
    BUY: 1.25, SELL: .25, KEEN: .45, MEAN: .2, // prices against an item's worth: buying, selling, selling to a specialist, selling to the pedlar
    COIN: .3,         // chance a monster drops grave silver for each player near
    WATCH: 1.5        // seconds between shots from a warden's watch
  };

  // ---- what makes a homestead worth settling: things players build inside the claim ----
  // [what, renown each, most it can give, how to say it]
  const COMFORT = [
    ['floor', .5, 18, 'Lay plank floor'], ['bed', 4, 12, 'Set out bedrolls'], ['light', 2.5, 10, 'Light braziers'],
    ['chest', 2, 6, 'Place chests'], ['bench', 3, 3, 'Build a workbench'], ['forge', 4, 4, 'Build a forge'],
    ['wall', .25, 5, 'Raise walls'], ['door', 2, 2, 'Hang a door']
  ];
  // renown from deeds, on top of comfort: each soul living there, each ruin coffer opened, the King's fall. Quests add their own.
  const DEED = { pop: 2, ruin: 2, ruins: 12, king: 15 };

  // ---- houses. The last row is the yard in front, and the door is in the row above it. Villagers build these tile by tile. ----
  // # wall  . floor  D door  W window  b bed  k forge  n workbench  L brazier  , flagstone  g gravestone  p pillar
  const BUILD = {
    stall:     { m: 0, t: ['#####', '#b.n#', '#...#', '##D##', '  ,  '] },
    hovel:     { m: 0, t: ['####', '#b.#', '#D##', ' ,  '] },
    cabin:     { m: 0, t: ['#####', '#b..#', '#...#', '#D#W#', ' ,   '] },
    smithy:    { m: 1, t: ['#######', '#k.n.b#', '#.....#', '#W#D#W#', ' L ,   '] },
    herbary:   { m: 0, t: ['#W#W#', '#b..#', '#...#', '##D##', '  ,L '] },
    inn:       { m: 0, t: ['###W###', '#b.b.b#', '#.....#', '#W#D#W#', ' L , L '] },
    watch:     { m: 1, t: ['#####', '#b.b#', '#...#', '##D##', 'L , L'] },
    chandlery: { m: 0, t: ['####', '#b.#', '#..#', '#D#W', ' ,L '] },
    runehall:  { m: 1, t: ['p#W#p', '#b.k#', '#...#', '##D##', 'p , p'] },
    chapel:    { m: 1, t: ['g ### g', '###b###', '#.....#', '#W#D#W#', ' L , L '] }
  };
  const WALLS = [O.WOODWALL, O.STONEWALL, O.BRICKWALL];
  // palisade first; stone once the place is a village; brick for its stone halls once it is a town
  const wallFor = (b, tier) => WALLS[tier >= 3 && b.m >= 1 ? 2 : tier >= 2 ? Math.max(b.m, 1) : b.m];

  // ---- shelves: [item, how many, town size needed, 1 = always stocked] ----
  // Potions and food are always on the shelf, at the full number. Everything else is drawn again at random whenever a
  // player falls: which lines are out (`show` of them for each town size, or about three quarters), how many of each,
  // and for arms what power they carry. Lines marked 1 are always out, in a random number. Shelves refill at dawn.
  const tools = t => ['axe', 'pick', 'shovel'].map(k => [t + '_' + k, 1, t === 'flint' ? 0 : t === 'iron' ? 0 : 3]);
  const arms = (tier, size) => ['blade', 'sceptre', 'staff', 'bow', 'helm', 'armor', 'boots'].map(k => [k + tier, 1, size]);

  // ---- townsfolk, in the order they come. renown: what the homestead must be worth before they will settle. ----
  const ROLES = [
    { key: 'provisioner', title: 'Provisioner', names: ['Tobin Fenn', 'Marta Quill', 'Ludo Carrow'], renown: 0, bld: 'stall',
      shop: [...tools('flint'), ['bed', 1, 0], ['lantern', 3, 0], ['chest', 2, 0, 1], ['cloth', 6, 0], ['fibre', 12, 0], ['stick', 12, 0], ['door', 2, 1], ['fence', 12, 1], ['helm1', 1, 0], ['boots1', 1, 0]],
      hi: ['I followed your smoke for two days. I hope there is a roof here.', 'Everything on my cart is for sale.', '{town} is growing. That is good for business.'] },
    { key: 'woodcutter', title: 'Woodcutter', names: ['Bram Alder', 'Wynn Tolliver', 'Hesk Rowan'], renown: 8, bld: 'hovel',
      shop: [['log', 20, 0, 1], ['plank', 24, 0], ['stick', 20, 0], ['acorn', 6, 0], ['fence', 10, 0], ['door', 1, 0], ['flint_axe', 1, 0], ['iron_axe', 1, 2], ['bow1', 1, 0], ['staff1', 1, 0], ['bow2', 1, 2], ['staff2', 1, 2]],
      hi: ['The wood is stacked and dry. Buy what you need.', 'I sell timber, planks, bows and staves.', 'Plant an acorn for every oak you cut down.'] },
    { key: 'smith', title: 'Blacksmith', names: ['Dunstan Coalbrook', 'Sigrun Vey', 'Orla Brandt'], renown: 20, bld: 'smithy', keen: ['ore', 'bar', 'coal'], keenGear: 1,
      shop: [['bar', 6, 0, 1], ...tools('iron'), ...arms(2, 0), ...arms(3, 2), ...tools('runed'), ...arms(4, 3)], show: [6, 7, 9, 11], svc: ['repair'],
      hi: ['Bring me a worn tool and I’ll mend it.', 'I pay well for ore, bars and coal.', 'The forge is warm. You’re welcome to stand by it.'] },
    { key: 'forager', title: 'Forager', names: ['Nettle Ames', 'Pim Hollowell', 'Sorrel Wick'], renown: 28, bld: 'cabin', keen: ['berry'],
      shop: [['berry', 12, 0], ['bread', 6, 0], ['petal', 3, 0], ['acorn', 4, 0], ['fibre', 10, 0], ['cloth', 4, 0]],
      hi: ['Redberries grow by day. Moonpetal opens at night.', 'I know every hedge between here and the ruins.', 'Hungry? I have bread.'] },
    { key: 'apothecary', title: 'Apothecary', names: ['Corvin Asche', 'Mother Linnet', 'Isaura Fell'], renown: 38, bld: 'herbary', keen: ['petal', 'hpot', 'mpot'],
      shop: [['hpot', 8, 0], ['mpot', 8, 0]],
      hi: ['Red potions heal you. Blue potions give back mana.', 'Bring me moonpetal. I pay more for it than anyone.', 'You look tired. A red potion would help.'] },
    { key: 'quarrier', title: 'Quarrier', names: ['Hobb Slate', 'Yrsa Kell', 'Tam Greywether'], renown: 48, bld: 'hovel',
      shop: [['stone', 30, 0, 1], ['clay', 12, 0], ['sand', 12, 0], ['coal', 6, 0], ['flint_pick', 1, 0], ['flint_shovel', 1, 0], ['iron_pick', 1, 2]],
      hi: ['Stone doesn’t rot and doesn’t burn.', 'I dig stone, clay and sand out of the crags.', 'Building in stone at last? Good. It lasts longer than wood.'] },
    { key: 'innkeeper', title: 'Innkeeper', names: ['Maud Kettering', 'Jory Pellam', 'Ansel Rook'], renown: 58, bld: 'inn',
      shop: [['bread', 12, 0], ['hpot', 3, 0], ['mpot', 3, 0], ['bed', 1, 0], ['lantern', 2, 0], ['cloth', 4, 0]],
      hi: ['Three beds, clean straw. Sleep here, and you’ll wake here if you die.', 'There is stew, and there is bread.', 'Travellers tell me things. Sometimes that means work for you.'] },
    { key: 'warden', title: 'Warden', names: ['Captain Ilse Dorn', 'Captain Harl Brask', 'Captain Neve Calder'], renown: 70, bld: 'watch',
      hi: ['My watch guards the town. Outside it, you guard yourself.', 'Nothing dead gets into {town} while my watch stands.', 'There is always work for someone who can fight.'] },
    { key: 'chandler', title: 'Chandler', names: ['Tamsin Wicke', 'Odo Lanthorn', 'Perrin Soot'], renown: 82, bld: 'chandlery',
      shop: [['lantern', 8, 0, 1], ['coal', 12, 0], ['glass', 8, 0], ['window', 4, 0], ['sand', 8, 0]],
      hi: ['A lit road is a safe road.', 'I sell lanterns, coal and glass.', 'I light a new brazier every morning.'] },
    { key: 'runewright', title: 'Runewright', names: ['Ezren Vale', 'Sabine Oul', 'Lucan Thrice'], rescue: 1, bld: 'runehall', keen: ['glim'], keenGear: 1,
      shop: [['glim', 6, 0, 1], ['ring1', 1, 0], ['amulet1', 1, 0], ['ring1', 1, 2], ['amulet1', 1, 2], ['sceptre3', 1, 0], ['staff3', 1, 0]], show: [3, 3, 4, 5], minQ: 1, svc: ['reforge', 'seal'],
      hi: ['Rune shards hold power. I know how to use it.', 'Bring me a magic item and I can change its powers.', 'You saved my life. My prices stay the same.'] },
    { key: 'gravekeeper', title: 'Gravekeeper', names: ['Brother Calloway', 'Sister Verity', 'Old Ferrand'], renown: 100, bld: 'chapel',
      hi: ['I bury what you kill. Some of it doesn’t stay buried.', 'Every grave here has a name. I’m learning them.', 'The Hollow King was a man once. Now the dead serve him.'] },
    // The first town, the old town where everyone starts. These three never move and the first town never grows.
    // Ceckard Dain gives the first quests and keeps the old stories (LORE below). His key is still 'reeve', the first name of his trade: quests are tied to it.
    { key: 'reeve', title: 'Lorekeeper', names: ['Ceckard Dain'], fixed: [1, 2],
      hi: ['Welcome to ' + NAME + '. The dead can’t rise near this fire. That is why people live here.', 'One fire protects one town. The land needs more fires.', 'I keep the old stories. Ask me, and I’ll tell you one.'],
      hi2: ['You lit this fire, so this is your town. Keep it burning.', 'People will come when they see the fire. Build them somewhere to live.', 'I keep the old stories. Ask me, and I’ll tell you one.'] }, // hi2: what they say in a town the players lit themselves
    { key: 'pedlar', title: 'Pedlar', names: ['Old Brannoch'], fixed: [-2, 2], mean: 1,
      shop: [...tools('flint').map(e => [...e, 1]), ['hpot', 3, 0], ['mpot', 2, 0], ['bread', 4, 0], ['cloth', 4, 0], ['fibre', 8, 0], ['stick', 8, 0], ['lantern', 1, 0], ...arms(1, 0)], show: [4],
      hi: ['I buy anything, but I pay very little.', 'I sell flint tools, cloth and bread.', 'I don’t ask where you found it. I’ll still buy it.'],
      hi2: ['I saw your smoke from the old road. Smoke means buyers.', 'A new town needs flint tools. I have them.', 'I buy anything, but I pay very little.'] },
    { key: 'keeper', title: 'Keeper of the rest house', names: ['Sister Ysolde'], fixed: [-1, -2],
      hi: ['Rest here. The beds are old, but they are beds.', 'I keep letters for people who have left. Sometimes I need one carried.', 'You look tired. Sit by the fire a while.'],
      hi2: ['A bed and a door. It is a small rest house, but it is one.', 'I look after tired travellers. Now I have a place to do it.', 'You look tired. Sit by the fire a while.'] }
  ];
  const ROLE = {}; ROLES.forEach((r, i) => { r.i = i; ROLE[r.key] = i; });
  const NAMES = ['Thornwick', 'Gallowmere', 'Ashenholt', 'Dunmourn', 'Cinderwatch', 'Hollowfen', 'Mournstead', 'Greywick', 'Emberhold', 'Blackfen', 'Lanternrest', 'Wraithmoor', 'Vesperfall', 'Coldharrow'];

  // ---- what things are worth, in grave silver. Anything missing here is worth nothing and cannot be sold. ----
  const VAL = { stick: 1, pebble: 1, fibre: 1, berry: 1, acorn: 1, log: 2, plank: 1, stone: 2, coal: 3, ore: 4, bar: 14, glim: 25, sand: 1, clay: 2, soil: 1,
    glass: 4, cloth: 4, hpot: 12, mpot: 14, petal: 3, woodwall: 1, stonewall: 2, brickwall: 5, window: 5, door: 4, fence: 1, lantern: 12, chest: 9,
    bench: 7, kiln: 22, bed: 16, floor: 1, path: 1, bread: 6, vigil: 40 };
  const TOOLV = [6, 50, 140], GEARV = [8, 40, 110, 240], SLOTV = [1.2, .9, 1.3, .9, 3, 3], QV = [1, 1.6, 3, 8];
  function value(s) { // of one of whatever is in the slot
    const it = ITEMS[s[0]];
    if (it.gear) { const m = s[3] || [0, 1, 0, []]; return Math.round(GEARV[it.tier - 1] * SLOTV[it.slot] * QV[m[0]] * (1 + .02 * m[1])); }
    if (it.tool) return Math.max(1, Math.round(TOOLV[it.tier - 1] * (s[2] || it.dur) / it.dur));
    return VAL[it.key] || 0;
  }
  const buyPrice = s => Math.max(1, Math.ceil(value(s) * T.BUY));
  function sellRate(role, s) {
    const it = ITEMS[s[0]];
    if (role.mean) return T.MEAN;
    return (role.keen && role.keen.includes(it.key)) || (role.keenGear && it.gear) ? T.KEEN : T.SELL;
  }
  const sellPrice = (role, s, n) => Math.floor(value(s) * n * sellRate(role, s));
  const repairCost = s => { const it = ITEMS[s[0]]; return Math.max(1, Math.ceil(TOOLV[it.tier - 1] * .4 * (1 - s[2] / it.dur))); };
  const reforgeCost = s => { const m = s[3]; return [(15 + 6 * m[1]) * (m[0] > 1 ? 3 : 1), m[0] > 1 ? 3 : 1]; }; // [silver, rune shards]
  const sealPrice = lvl => 60 + 34 * lvl; // a sealed reliquary: unknown gear with power in it
  const staple = key => { const it = ITEMS[I[key]]; return !!(it.food || it.pot); }; // what never leaves the shelf: potions and food
  const slotOf = key => { const it = ITEMS[I[key]]; return it.gear ? [it.id, 1, 0, [0, 1, 0, []]] : it.dur ? [it.id, 1, it.dur] : [it.id, 1]; };

  // ---- quests. One list; a quest's number in it is what devices send each other, so only ever add to the end. ----
  // by: who gives it. kind: found, kill, hunt, fetch, ruins, king, build, letter, rescue.
  // story quests happen once in a world. The rest come back, with new particulars, the dawn after they are done.
  // pre: story (a story quest that must be done), home (some homestead must exist), pop / tier (of the giver's homestead, or the largest one for the first town).
  // pay: silver; xp is a share of the level each player is working through; renown goes to the town (to every homestead when the first town gives it); gear is the least quality of a reward item.
  const QUESTS = [
    { key: 'dead', by: 'reeve', story: 1, kind: 'kill', mob: 0, n: [6, 6], title: 'The dead at the door', silver: 20, xp: .5,
      ask: 'Rotwalkers come to the fence every night. Kill {n} of them.',
      wait: '{left} more. They are easy to find at night.', done: 'It’s quieter already. Take this silver.' },
    { key: 'found', by: 'reeve', story: 1, kind: 'found', title: 'A fire of your own', silver: 40, xp: .5,
      ask: NAME + ' is one small town. The land needs more fires. Make a vigil fire at a workbench from stone, timber and coal. Carry it far from here and set it down on open ground. People will come to it.',
      wait: 'Go further out. A new fire must be far from ours.', done: 'I saw the new fire from the wall. Well done.' },
    { key: 'stones', by: 'reeve', story: 1, kind: 'ruins', n: [2, 2], pre: { story: 'found' }, title: 'What the old stones keep', silver: 60, xp: .6, renown: 6,
      ask: 'Each ruin out in the wild has a coffer. Open {n} of them, or kill what guards them.',
      wait: '{left} more. Every ruin has guards.', done: 'Good. The old kingdom still has things we can use.' },
    { key: 'scholar', by: 'reeve', story: 1, kind: 'rescue', role: 'runewright', pre: { pop: 4 }, title: 'The lost scholar', silver: 80, xp: .8, renown: 8,
      ask: 'A runewright went out to read the old stones and hasn’t come back. Find them at the ruin to the {dir}, speak to them, and walk them to {home}. They won’t make it alone.',
      wait: 'The ruin is to the {dir}. Keep the runewright close on the way back.', done: 'I thought I would die out there. Thank you.' },
    { key: 'cull', by: 'reeve', kind: 'kill', mob: 'live', n: [8, 12], title: 'Thin them out', silver: 18, xp: .2,
      ask: 'There are too many {mob}s on the roads again. Kill {n}.', wait: '{left} more.', done: 'The roads are safer. Thank you.' },
    { key: 'letter', by: 'keeper', kind: 'letter', to: 'provisioner', pre: { pop: 1 }, title: 'Word for the new fire', silver: 18, xp: .15, renown: 2,
      ask: 'This letter is for {name}, out at {home}. Please carry it there.', wait: 'The letter is for {name} at {home}.', done: 'A letter from ' + NAME + '? I thought they had forgotten me.' },
    { key: 'roof', by: 'provisioner', story: 1, kind: 'build', goal: { floor: 12, bed: 1, light: 2 }, title: 'Four walls and a floor', silver: 30, xp: .4, renown: 6,
      ask: 'A fire is not a home yet. Lay twelve plank floors, set out a bedroll and light two braziers near the vigil fire. People want to see where they would sleep.',
      wait: 'Twelve floors, one bedroll, two braziers. Then people will come.', done: 'Now it looks like a home. People will hear about it.' },
    { key: 'stock', by: 'provisioner', kind: 'fetch', items: [['fibre', 10], ['stick', 12], ['cloth', 4]], title: 'Shelves to fill', silver: 14, xp: .12, renown: 2,
      ask: 'I’m short of {item}. Bring me {n}.', wait: 'I still need {n} {item}.', done: 'That will do nicely.' },
    { key: 'timber', by: 'woodcutter', kind: 'fetch', items: [['log', 12]], title: 'Green wood', silver: 20, xp: .12, renown: 2,
      ask: 'A storm ruined my wood. Bring me {n} timber.', wait: '{n} timber, when you have it.', done: 'Good straight wood. Thank you.' },
    { key: 'bellows', by: 'smith', story: 1, kind: 'fetch', items: [['bar', 6]], title: 'Iron for the bellows', silver: 60, xp: .5, renown: 8,
      ask: 'My bellows are falling apart. Bring me {n} iron bars and I can fix the forge.', wait: '{n} iron bars. Smelt them from ore and coal at any forge.', done: 'Hear that? The forge is working again.' },
    { key: 'ore', by: 'smith', kind: 'fetch', items: [['ore', 10], ['coal', 10]], title: 'Feed the forge', silver: 34, xp: .15, renown: 2,
      ask: 'The forge uses more than I can dig. Bring {n} {item}.', wait: '{n} {item}.', done: 'Good. It will be steel by tonight.' },
    { key: 'harvest', by: 'forager', kind: 'fetch', items: [['petal', 5], ['berry', 12]], title: 'Before the frost', silver: 16, xp: .12, renown: 2,
      ask: 'My basket is empty and my knees are old. Bring {n} {item}.', wait: '{n} {item}, when you find them.', done: 'Thank you. Take this for your trouble.' },
    { key: 'simples', by: 'apothecary', story: 1, kind: 'fetch', items: [['petal', 8]], title: 'The red and the blue', silver: 50, xp: .5, renown: 8,
      ask: 'I can’t make potions for a whole town with empty shelves. Bring me {n} moonpetal. It opens at night, in long grass.', wait: '{n} moonpetal.', done: 'Good. Now I can make potions for everyone.' },
    { key: 'dressed', by: 'quarrier', kind: 'fetch', items: [['stone', 20]], title: 'Dressed stone', silver: 26, xp: .12, renown: 2,
      ask: 'The town wants walls and I have two hands. Bring {n} stone.', wait: '{n} stone.', done: 'That is enough for a wall. Thank you.' },
    { key: 'rumour', by: 'innkeeper', kind: 'ruins', n: [1, 1], title: 'What travellers say', silver: 40, xp: .25, renown: 3,
      ask: 'A traveller saw lights moving in a ruin. Go there. Open its coffer, or kill what guards it.', wait: 'Any ruin will do.', done: 'Thank you. I’ll tell the traveller.' },
    { key: 'reply', by: 'innkeeper', kind: 'letter', to: 'keeper', title: 'Word for the old fire', silver: 18, xp: .15, renown: 2,
      ask: 'A guest left this letter for {name} in ' + NAME + ' and never came back. Will you carry it?', wait: 'The letter is for {name} in ' + NAME + '.', done: 'Thank you. I’ll keep it with the others.' },
    { key: 'hunt', by: 'warden', kind: 'hunt', title: 'A name on the board', silver: 55, xp: .35, renown: 4, gear: 1,
      ask: 'A strong monster is leading a pack to the {dir} of {town}. Kill it.', wait: 'It is to the {dir}. It will attack when you get close.', done: 'Good. I’ll cross it off the board.' },
    { key: 'watchfires', by: 'warden', story: 1, kind: 'build', goal: { light: 4 }, title: 'Light the roads', silver: 50, xp: .4, renown: 8,
      ask: 'My watch can’t shoot what it can’t see. Set four braziers of your own around {town}.', wait: 'Four braziers, anywhere near the vigil fire.', done: 'Good. Now we can see them coming.' },
    { key: 'patrol', by: 'warden', kind: 'kill', mob: -1, n: [15, 20], title: 'Blood on the road', silver: 36, xp: .25, renown: 3,
      ask: 'Walk the roads for me. Kill {n} monsters.', wait: '{left} more.', done: 'Good work.' },
    { key: 'coalrun', by: 'chandler', kind: 'fetch', items: [['coal', 10], ['glass', 6]], title: 'Fuel for the lamps', silver: 30, xp: .12, renown: 2,
      ask: 'The lamps need fuel. Bring {n} {item}.', wait: '{n} {item}.', done: 'That keeps the roads lit for another week.' },
    { key: 'shards', by: 'runewright', kind: 'fetch', items: [['glim', 4]], title: 'Humming stones', silver: 90, xp: .2, renown: 3,
      ask: 'I need {n} rune shards.', wait: '{n} rune shards.', done: 'These are good ones. Thank you.' },
    { key: 'seals', by: 'runewright', story: 1, kind: 'ruins', n: [3, 3], title: 'The sealed doors', silver: 120, xp: .8, renown: 10, gear: 2,
      ask: 'The ruin where you found me was one of many, and I read only one wall. Clear {n} more ruins so I can read the rest.', wait: '{left} more ruins.', done: 'Now I can read all of it. It tells how the King made his deal. I’ll write it down.' },
    { key: 'king', by: 'gravekeeper', story: 1, kind: 'king', title: 'The King beneath the dusk', silver: 200, xp: 1, renown: 15, gear: 2,
      ask: 'The Hollow King has his court far out, where the land ends. He is the reason the dead here can’t rest. Kill him.',
      wait: 'His court is where the land ends.', done: 'Thank you. I hope the dead can rest now.' },
    { key: 'again', by: 'gravekeeper', kind: 'king', pre: { story: 'king' }, title: 'He does not stay dead', silver: 110, xp: .4, renown: 4, gear: 1,
      ask: 'The King is back in his court. I’m sorry. Kill the Hollow King again.', wait: 'He is in his court, as before.', done: 'Thank you. He never stays dead for long.' },
    // dungeons, offered only when the dungeon part is loaded. d is the dungeon's number there.
    { key: 'vaults', by: 'innkeeper', story: 1, kind: 'delve', d: 0, pre: { dungeon: 1 }, title: 'Down into the weeping', silver: 120, xp: .8, renown: 8, gear: 2,
      ask: 'A guest of mine went down into the Weeping Vaults and never came back. Go to the bottom and kill its master.', wait: 'The Weeping Vaults. Go all the way down.', done: 'So he isn’t coming back. Thank you for going.' },
    { key: 'cinder', by: 'warden', story: 1, kind: 'delve', d: 1, pre: { dungeon: 1 }, title: 'The fire under the hill', silver: 160, xp: .9, renown: 10, gear: 2,
      ask: 'Smoke is rising from Cinderdeep. Go to the bottom and kill its master before the fire reaches {town}.', wait: 'Cinderdeep. Its master is at the bottom.', done: 'The smoke is thinner. Thank you.' },
    { key: 'choir', by: 'gravekeeper', story: 1, kind: 'delve', d: 2, pre: { dungeon: 1 }, title: 'A hymn with no stars', silver: 220, xp: 1, renown: 12, gear: 2,
      ask: 'At night I hear singing from the Starless Choir. Go down and kill the one who leads it.', wait: 'The Starless Choir. Follow the singing down.', done: 'It’s quiet at last. Thank you.' }
  ];
  // The founding of the first town, in a world that starts with no town. auto: nobody offers these and nobody takes them back;
  // founding.js starts them and finishes them. They stay at the end of the list so every older quest keeps its number.
  QUESTS.push(
    { key: 'first', by: 'reeve', story: 1, auto: 1, kind: 'first', title: 'A fire against the dark', silver: 15, xp: .2,
      ask: 'There is no town here yet. Gather timber, sticks and flint, and make a campfire.',
      wait: 'Make a campfire by hand and set it down where the town should stand.', done: 'The fire is lit. This place is ' + NAME + ' now. Someone will see the smoke.' },
    { key: 'workshop', by: 'reeve', story: 1, auto: 1, kind: 'bring', from: 'reeve', goal: { bench: 1, chest: 1 }, title: 'Somewhere to work', silver: 20, xp: .2,
      ask: 'I am Ceckard Dain. I walked nine days to reach this fire. It is the first new fire in thirty years. It is only a camp so far. Set a workbench and a chest beside it, and we can begin.',
      wait: 'Ceckard Dain asks for a workbench and a chest near the fire.', done: 'A place to work and a place to keep things. That is a good start.' },
    { key: 'resthouse', by: 'reeve', story: 1, auto: 1, kind: 'bring', who: 'keeper', goal: { bed: 1, door: 1 }, title: 'Somewhere to rest', silver: 20, xp: .2,
      ask: 'The dead come at night. Hang a door and lay a bedroll behind it. Then someone who looks after tired travellers will come.',
      wait: 'Set a bedroll and a door near the fire, and Sister Ysolde will come.', done: 'Sister Ysolde has come to ' + NAME + '. Travellers have somewhere to rest.' });
  // from: who asks for it, once they have come. Unlike who (above), it brings nobody: it is done when the things stand there.

  // The act's own line of quests, in a world of kind 4 (act.js starts and finishes them; nobody offers them and they cannot be put down).
  // n: which town's quest giver asks, 1 to 4 in the order the towns are founded. what: bell (hold the town's one night), seal (the master of
  // the region's dungeon), next (found the next town), road (side: join this town to the one before), king. back: it is handed in to the
  // giver, by coming near them. give: what the giver hands over when it starts. Added at the end, so every older quest keeps its number.
  const actQ = (key, by, n, what, title, silver, xp, wait, done, more) => QUESTS.push({ key, by, n, what, story: 1, auto: 1, kind: 'act', title, silver, xp, ask: wait, wait, done, ...more });
  actQ('a1bell', 'reeve', 1, 'bell', 'Hold the night', 40, .5, 'Build defences near the fire of {town}. Then ring the bell at the church. The dead come that night. Keep them away from the fire. Be warned: once the bell is rung, you must protect the camp through the night.', 'It’s still burning. They can’t put it out now. {town} is safe, and people will come to live here.', { ask: 'The King will send his dead to put this fire out. Ring the bell when you’re ready, and they’ll come that night. Don’t let it go out. Build defences near the fire first. The bell is in the church. Be warned: once the bell is rung, you must protect the camp through the night.', back: 1 });
  actQ('a1next', 'reeve', 1, 'next', 'A fire in the Hills', 50, .5, 'Carry the vigil fire to the Hills, {dir} of {town}. Set it down on open ground.', 'You brought a safe fire to the Hills? Then we can stop hiding. I’m the captain of the watch here.', { ask: 'This fire only protects this town. Take some of it to the Hills. Here is a vigil fire, lit from ours. Go {dir} and set it down on open ground.', give: [['vigil', 1], ['way', 2]] });
  actQ('a2bell', 'warden', 2, 'bell', 'The watch on the Hills', 70, .5, 'Build defences near the fire of {town}. Then ring the bell at the church and hold the night. The dead are stronger here than in the Forest. Be warned: once the bell is rung, you must protect the camp through the night.', 'The fire held. The Hills are safe. A blacksmith has been hiding near here, and will come now.', { ask: 'The dead will come for this fire too, and they are stronger here than in the Forest. Build defences near the fire. Then ring the bell at the church, and hold the night. Be warned: once the bell is rung, you must protect the camp through the night.', back: 1 });
  actQ('a2seal', 'warden', 2, 'seal', 'The first servant', 120, .8, 'Go down into the Weeping Vaults, {dir} of {town}. Kill Abbot Morrow at the bottom and bring back his seal.', 'That is the first seal. Two servants are left.', { ask: 'Three servants guard the King. Each one holds a seal, and you need all three to reach him. The first is Abbot Morrow. He is at the bottom of the Weeping Vaults, {dir} of {town}. Kill him and bring back his seal. Take these with you.', back: 1, gear: 2, give: [['way', 3], ['hpot', 4]] });
  actQ('a2next', 'warden', 2, 'next', 'A fire in the Marsh', 80, .5, 'Carry the vigil fire to the Marsh, {dir} of {town}. Set it down on firm ground.', 'A safe fire, here? I’ve walked this marsh alone for years. I know every path. I’ll help you.', { ask: 'The second servant is in the Marsh, and the Marsh has no fire. Here is a vigil fire. Carry it {dir} and set it down on firm ground.', give: [['vigil', 1]] });
  actQ('a2road', 'warden', 2, 'road', 'The road home', 60, .4, 'Set road beacons from {town} toward the town in the Forest, each within 15 steps of the last one. When the road is finished you can travel from fire to fire.', 'The road is open. You can travel between the two fires now.', { ask: 'The walk back to the Forest is long. Set road beacons from {town} toward the town in the Forest. Each beacon must be within 15 steps of the last one. A road builds itself between them.', side: 1 });
  actQ('a3bell', 'forager', 3, 'bell', 'A night in the Marsh', 100, .5, 'Build defences all around the fire of {town}. Then ring the bell at the church and hold the night. The dead come out of the water here. Be warned: once the bell is rung, you must protect the camp through the night.', 'The fire is still burning. The Marsh has a safe town. An apothecary I know will come now.', { ask: 'Here the dead come out of the water, so they can come from any side. Build defences all around the fire. Then ring the bell at the church, and hold the night. Be warned: once the bell is rung, you must protect the camp through the night.', back: 1 });
  actQ('a3seal', 'forager', 3, 'seal', 'The second servant', 170, .9, 'Go down into Cinderdeep, {dir} of {town}. Kill the Kilnmother and bring back her seal.', 'Two seals. One servant is left, in the Barrows.', { ask: 'The second servant is the Kilnmother. She is in Cinderdeep, a burning mine {dir} of {town}. Kill her and bring back her seal.', back: 1, gear: 2, give: [['way', 3]] });
  actQ('a3next', 'forager', 3, 'next', 'A fire in the Barrows', 110, .5, 'Carry the vigil fire to the Barrows, {dir} of {town}. Set it down well away from the King’s court.', 'A fire in the Barrows. I never thought I’d see one. I am Sister Ysolde. I look after these graves.', { ask: 'The last servant and the King are both in the Barrows. It is the King’s own burial ground. Here is a vigil fire. Carry it {dir}, and set it down well away from his court.', give: [['vigil', 1]] });
  actQ('a3road', 'forager', 3, 'road', 'A road through the reeds', 80, .4, 'Set road beacons from {town} toward the town in the Hills, each within 15 steps of the last one. The road can cross narrow water.', 'The road to the Hills is open. You can keep your feet dry now.', { ask: 'Set road beacons from {town} toward the town in the Hills. Each beacon must be within 15 steps of the last one. The road can cross narrow water.', side: 1 });
  actQ('a4bell', 'keeper', 4, 'bell', 'The longest night', 140, .5, 'Build defences near the fire of {town}. Then ring the bell at the church and hold the night. This is the hardest night of all. Be warned: once the bell is rung, you must protect the camp through the night.', 'The fire held. There is a safe town beside the King’s court now.', { ask: 'Everything buried here serves the King, and all of it will come. This will be the hardest night. Build every defence you can. Then ring the bell at the church. Be warned: once the bell is rung, you must protect the camp through the night.', back: 1 });
  actQ('a4seal', 'keeper', 4, 'seal', 'The last servant', 230, 1, 'Go down into the Starless Choir, {dir} of {town}. Kill Vesper and bring back the seal.', 'Three seals. Now you can reach the King.', { ask: 'The last servant is Vesper, who leads the Starless Choir. It is {dir} of {town}. Kill Vesper and bring back the seal.', back: 1, gear: 2, give: [['way', 3]] });
  actQ('a4king', 'keeper', 4, 'king', 'The Hollow King', 300, 1, 'Carry the three seals to the stone in the King’s court, {dir} of {town}, and touch it. Bring everyone.', 'The King is dead. I thought the graves would be quiet tonight. They are not.', { ask: 'You have all three seals. Carry them to the stone in the King’s court, {dir} of {town}. Touch the stone, and he has to come out and fight. Bring everyone.', gear: 2 });
  actQ('a4road', 'keeper', 4, 'road', 'The last road', 100, .4, 'Set road beacons from {town} toward the town in the Marsh, each within 15 steps of the last one.', 'Four fires on one road. Thank you.', { ask: 'Set road beacons from {town} toward the town in the Marsh. Each beacon must be within 15 steps of the last one.', side: 1 });
  // what 'church': build the town's church beside its fire. Asked before the bell, which hangs in it.
  actQ('a1church', 'reeve', 1, 'church', 'A church by the fire', 30, .4, 'Make a Church by hand, under Craft. Set it down 3 to 5 steps from the fire of {town}, on clear ground three steps wide.', 'Good. {town} has a church again. Its bell is yours to ring.', { ask: 'Build a church and ring its bell. People will know they’re safe here. But the dead will hear it too. You make a Church by hand, under Craft, from timber, sticks, stone and heartwood. Set it down 3 to 5 steps from the fire, on clear ground.', back: 1 });
  actQ('a2church', 'warden', 2, 'church', 'A church in the Hills', 50, .4, 'Make a Church by hand, under Craft. Set it down 3 to 5 steps from the fire of {town}, on clear ground three steps wide.', 'A church in the Hills. When that bell rings, everyone hiding up here will hear it.', { ask: 'Every safe town had a church. Its bell tells people they can come out of hiding. Here we build with stone, timber and bluestone. Make a Church by hand, under Craft, and set it down 3 to 5 steps from the fire, on clear ground.', back: 1 });
  actQ('a3church', 'forager', 3, 'church', 'A church in the Marsh', 70, .4, 'Make a Church by hand, under Craft. Set it down 3 to 5 steps from the fire of {town}, on clear ground three steps wide.', 'It isn’t pretty, but it has a bell. People in the Marsh will hear it.', { ask: 'There is no good stone here. We build with reeds and mud: fibre, clay, a little timber and mirebloom. Make a Church by hand, under Craft, and set it down 3 to 5 steps from the fire, on clear ground.', back: 1 });
  actQ('a4church', 'keeper', 4, 'church', 'A church in the Barrows', 90, .4, 'Make a Church by hand, under Craft. Set it down 3 to 5 steps from the fire of {town}, on clear ground three steps wide.', 'A church in the King’s own burial ground. He will hate that bell.', { ask: 'All we have here is old grave stone. The dead won’t mind. You need stone, timber and gravesalt. Make a Church by hand, under Craft, and set it down 3 to 5 steps from the fire, on clear ground.', back: 1 });

  // ---- the old stories: what the lore keeper tells whoever asks. Only words, so they live on the screens and the host knows nothing of them. ----
  const LORE = [
    { by: 'reeve', title: 'The fires', text: 'Every town in the old kingdom kept one fire burning, day and night. The dead can’t rise near a fire like that. When the fires went out, the towns were lost, one after another.' },
    { by: 'reeve', title: 'The Hollow King', text: 'He was a good king, but he was afraid to die. He made a deal to live forever. The price was that nobody in his kingdom stays dead. He still rules from his court far out in the wild, and the dead serve him.' },
    { by: 'reeve', title: 'The old stones', text: 'The ruins were the King’s counting houses. His clerks locked the silver in coffers and stayed to guard them. They are dead now, and they still guard them. Kill the guards and the coffer is yours.' },
    { by: 'reeve', title: 'The Weeping Vaults', text: 'The kingdom buried its dead in the Weeping Vaults. Abbot Morrow promised to watch over them until they were at peace. Then the dead began to rise, and none of them could rest. The Abbot is still down there.' },
    { by: 'reeve', title: 'Cinderdeep', text: 'Cinderdeep is an old mine under a burning hill. The Kilnmother ran its furnaces. When the coal ran out, she kept them burning anyway. It is hot down there. Wear good armour and keep moving.' },
    { by: 'reeve', title: 'The Starless Choir', text: 'The singers of the Choir sang at every burial in the kingdom. When the dead began to rise, they kept singing. They are dead now too, and they still sing. Vesper leads them.' },
    { by: 'reeve', title: 'Rune shards', text: 'The old masons cut words of power into stone. A rune shard is a piece of that stone, and the power is still in it. A runewright can use shards to change the powers of a weapon or armour.' }
  ];
  // In a world of kind 4 the quest givers tell the story of the act instead, a part at a time. held: how many towns must have held their night
  // before a part is told. end: only once the King has fallen. A blank line in a text starts a new paragraph.
  const TALES = [
    { by: 'reeve', title: 'Where you are standing', held: 1, text: 'You’re standing on Gravehaven. I grew up here, back when it was the first safe town in the kingdom.\n\nThirty years ago its fire went out, and the dead rose that same night. We lost the whole town, and by now there’s nothing left of it but grass.\n\nBut a little of the old fire must have kept burning deep under the ground, because your campfire woke it up. That’s why the dead can’t rise here.' },
    { by: 'reeve', title: 'The Hollow King', text: 'The King was so afraid of dying that he made a deal: he would live forever, and in return nobody in his kingdom would ever stay dead.\n\nHe got exactly what he asked for. He’s still alive, in his court out in the Barrows, and everyone who dies in this land gets up again and serves him.\n\nThat’s why people call him the Hollow King.' },
    { by: 'reeve', title: 'The safe fires', text: 'Most fires do nothing against the dead, but a few are different. The dead can’t rise anywhere near a safe fire.\n\nThey can still walk up to one, though. The ones that rose somewhere else come to put it out, and the King sends them, because safe fires are the only thing that keeps his dead in the ground.\n\nI’ve lit a hundred fires hoping to find one like this, and yours is the first safe fire anyone has seen in thirty years.' },
    { by: 'reeve', title: 'The church bell', text: 'In the old kingdom, every town with a safe fire built a church, and its bell told everyone who heard it that the living were safe there and the dead could rest. People called a town like that a grave haven. This one was the first, so the name stuck.\n\nA new fire is weak, and the dead will come for it sooner or later. Ringing the bell brings them that same night, so you get to pick a night when your defences are ready.\n\nIf the fire is still burning in the morning, it’s too strong to put out and the town is never attacked again. The dead only go for the fire, never the church, and if you fall in this region with no bed laid, you’ll wake up beside the church.' },
    { by: 'reeve', title: 'Who hears the bell', text: 'The dead aren’t the only ones who hear the bell.\n\nThere are people who have been hiding out in the wild for thirty years, and they hear it too. They wait to see whether the fire lasts the night.\n\nWhen it does, they know the town is safe, and they come to live in it.' },
    { by: 'reeve', title: 'Carrying the fire', held: 1, text: 'One fire only protects one place, and past its light the dead still rise.\n\nSo we carry it. A vigil fire lit from this one is a safe fire too, and you can take one to the Hills, then the Marsh, then the Barrows. Each new town will need its own church and its own night.\n\nThe last fire will burn in the Barrows, right beside the King’s court, and from there you can reach him.' },
    { by: 'warden', title: 'The three servants', text: 'Three servants guard the King, and each of them holds a seal. Nobody gets to the King without all three.\n\nThe first is Abbot Morrow, down in the Weeping Vaults here in the Hills. The second is the Kilnmother, in Cinderdeep in the Marsh, and the third is Vesper, in the Starless Choir out in the Barrows.\n\nKill a servant and the seal is yours. Once you carry all three to the stone in the King’s court, he has to come out and fight.' },
    { by: 'warden', title: 'The Weeping Vaults', text: 'The kingdom buried its dead in the Weeping Vaults, and Abbot Morrow promised to watch over them until they were at peace.\n\nThen the King made his deal and none of them could rest. The Abbot is still down there, only now he serves the King.' },
    { by: 'forager', title: 'Cinderdeep', text: 'Cinderdeep is an old mine under a burning hill. The Kilnmother ran its furnaces, and when the coal ran out she kept them burning anyway.\n\nIt’s hot down there and the floor itself burns, so wear good armour and don’t stand still.' },
    { by: 'forager', title: 'The Marsh', text: 'All this was farmland once. When the towns were lost there was nobody left to keep the ditches clear, and the water came back.\n\nThe dead lie under that water now, and they can come up anywhere, so keep an eye on every side.' },
    { by: 'keeper', title: 'The Barrows', text: 'The kings of this land were buried here for hundreds of years, with their people beside them.\n\nNow everything buried here serves the Hollow King, and his court is close by. That’s why the night here is the hardest of all.' },
    { by: 'keeper', title: 'The Starless Choir', text: 'The singers of the Choir sang at every burial in the kingdom, and when the dead began to rise they just kept singing.\n\nThey’re dead now too, and still they sing. Vesper leads them, and holds the last seal.' }
  ];
  // What the two people of each act town say when spoken to: camp (before the town has held its night), town (after), end (once the King has fallen).
  const ACTSAY = {
    reeve: { camp: ['I’ve lit a hundred fires, and the dead rose beside every one. Not beside yours. Do you know where you’re standing? This is Gravehaven. You found it.\n\nNobody who dies in this kingdom stays dead for long. The dead can’t rise near the old fires, so that’s where people built their towns, and Gravehaven was the first of them. Thirty years ago its fire went out, and we lost the town that same night.\n\nA little of that fire must have kept burning under the ground, because your campfire woke it up.'],
      town: ['The fire is safe now. Nothing can put it out.', 'Three more regions need a fire. Each new fire is lit from this one.', 'Ask me about the old days. I’ll tell you what I know.'],
      end: ['We all thought the dead would rest once the King was gone. You killed him, and that same night they rose anyway. Now something is knocking behind his stone.\n\nThe King is dead. So who is still waking them?'] },
    woodcutter: { town: ['I heard the bell from the woods, so I came. I can make your defences stronger.', 'Bring me heartwood. Every arrow post, stone thrower and stake will hit harder.'] },
    warden: { camp: ['So the fire is real. My watch has hidden in these hills for thirty years. We’ll help you keep it burning.'],
      town: ['The Hills are safe. My watch can sleep at night now.', 'Three servants guard the King. Each one holds a seal. Ask me about them.'],
      end: ['They say the King is dead. So why did my watch see the dead walking last night?'] },
    smith: { town: ['I heard the bell. A town that held its night needs a smith.', 'Bring me bluestone, and I’ll temper your weapon or your armour.'] },
    forager: { camp: ['I saw your fire from across the water. I know every path in this marsh. Let me help.'],
      town: ['The Marsh is safe near the fire. Away from it, watch the water.', 'Mirebloom grows only here. The apothecary makes potions from it.'],
      end: ['They say the King is dead. The dead in the water haven’t heard.'] },
    pedlar: { town: ['I heard the bell. I make potions, and nobody else here can.', 'Bring me mirebloom. Two flowers make three potions.'] },
    keeper: { camp: ['This is the King’s burial ground. Everyone buried here serves him. I’ve waited a long time for a fire.'],
      town: ['The graves near the fire are quiet now. Thank you.', 'The King’s court is close. Don’t go there alone.'],
      end: ['The King is dead. But I heard the graves open again last night. I don’t understand it.'] },
    runewright: { town: ['I heard the bell. I carve power into weapons and armour.', 'Bring me gravesalt, and something to carve.'] }
  };
  const QUEST = {}; QUESTS.forEach((q, i) => { q.i = i; QUEST[q.key] = i; });

  // ---- words for the screens ----
  const DIRS = ['east', 'south-east', 'south', 'south-west', 'west', 'north-west', 'north', 'north-east'];
  const dirWord = (x0, y0, x1, y1) => DIRS[Math.round(Math.atan2(y1 - y0, x1 - x0) / (Math.PI / 4) + 8) % 8];
  // Fill the blanks in a line. v is what the screen knows: { n, left, mob, item, town, home, name, dir }
  const fill = (s, v) => s.replace(/\{(\w+)\}/g, (m, k) => v && v[k] !== undefined ? v[k] : '');
  // What a town still wants before the next settler, for the town sheet. code comes from the host.
  const WANT = { soon: 'People have heard of this place. Someone will come soon.', renown: 'People are not sure of this place yet. Make it more of a home, or do a quest for someone.',
    room: 'There is nowhere left to build near the fire. Clear some ground.', deed: 'Someone out there is waiting to be found. Ask in ' + NAME + '.', full: 'Everyone who was coming has come.' };
  const SAY = { lost: 'You’re alive! I had given up hope. Lead the way and I’ll stay close.', follow: 'I’m right behind you. Don’t walk too fast.', busy: 'Let me get a roof over my head first. Then we can talk.' };
  const itemNote = id => (ITEMS[id] && ITEMS[id].note) || '';

  return { NAME, T, COMFORT, DEED, BUILD, WALLS, wallFor, ROLES, ROLE, NAMES, VAL, value, buyPrice, sellRate, sellPrice, repairCost, reforgeCost, sealPrice, slotOf, staple,
    QUESTS, QUEST, LORE, TALES, ACTSAY, DIRS, dirWord, fill, WANT, SAY, itemNote };
})();
if (typeof module !== 'undefined') module.exports = TOWN;
