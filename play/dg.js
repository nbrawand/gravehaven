'use strict';
// Joins the dungeons to the game. Makes the two names the other files use: Dungeon (every device) and DungeonHost (the hosting device).
const Dungeon = makeDungeon({ W, H, N, G, O, OBJ, MOBS, UNIQ, ITEMS, I, SIZERS, region: () => REG });
const { DungeonHost } = makeDungeonHost({ Host, OPS, MOBS, UNIQ, ITEMS, I, O, W, N, CLASSES, LIVE, weaponLevel, SIZERS }, Dungeon);
