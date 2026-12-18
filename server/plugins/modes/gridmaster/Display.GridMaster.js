/**
 * The custom grid on the grid screen (docs/gridmaster.md, Custom grid). The client's grid scripts
 * draw every tile, number and reward from the cache's DB rows (bingo_grids, action, reward_selection,
 * reward), so a custom grid sends rows of its own as dbRowOverrides, which the client's db ops read
 * before the cache's (GamemodeContentStore). A row sent replaces the cache's whole, so each is the
 * cache row's columns with the file's changes:
 *
 * - the grid row: each tile's (task row, count, points, difficulty), and a new reward_selection
 *   row for each slot whose choices the file gives;
 * - a tile's task row, in place, for its own title (action_name), detail lines
 *   (action_display_desc: heading and line pairs) and icon (action_display_object) or graphic
 *   (action_display_graphic, a sprite);
 * - for each choice of such a slot, a new reward row: the `from` reward's columns, with the
 *   choice's `label` (else its name), `description` and `icon`;
 * - with `endDate: false`, the event row with no end date (event_end -1).
 *
 * New rows take ids from VIRTUAL_ROW_BASE, above the league task list's (300000 + type x 10000).
 * Sent at login and whenever the grid opens; nothing at all without a custom grid.
 *
 * Ours: a tile in gridmaster.json's `partColours` has its pop-up's part lines coloured for the player,
 * each part done in green and each outstanding in red (its task row, sent per player).
 *
 * The tile pop-up's "<points> Points" line is the client script's own text (bingo_redraw_tile_details_content):
 * only the number comes from the rows.
 */
const Common = require("./Common.GridMaster");
const Data = require("./Data.GridMaster");

const VIRTUAL_ROW_BASE = 400000;

/** A cache row's columns as the content data spells them: { "<column id>": [values] }. */
function columnsOf(row) {
  return Object.fromEntries([...(row?.columns ?? new Map()).entries()].map(([id, values]) => [String(id), [...values]]));
}

/** `details` { heading: [lines] } as action_display_desc's (heading, line) pairs, flattened. */
function detailPairs(details) {
  return Object.entries(details).flatMap(([heading, lines]) => [heading, "", ...[].concat(lines).flatMap((line) => ["", String(line)])]);
}

/**
 * The rows that put `grid` on the screen. `cache` is CacheDefinitions (getDbRow, getDbTableId,
 * getDbColumn); null when the grid is the cache's own.
 */
function contentRows(grid, cache) {
  if (!grid.custom) return [];
  const table = (name) => {
    const id = cache.getDbTableId(name);
    if (id === null) throw new Error(`Grid Master: the cache has no DB table ${name}`);
    return id;
  };
  const column = (tableId, name) => {
    const id = cache.getDbColumn(tableId, name);
    if (id === null) throw new Error(`Grid Master: DB table ${tableId} has no column ${name}`);
    return String(id);
  };
  const rows = [];
  let next = VIRTUAL_ROW_BASE;

  const rewardTable = table("reward");
  const selectionTable = table("reward_selection");
  const selections = new Map();
  for (const slot of grid.customSlots) {
    const rewardIds = grid.slots[slot].map((reward) => {
      const columns = reward.id === null ? {} : columnsOf(cache.getDbRow(reward.id));
      columns[column(rewardTable, "name")] = [reward.label ?? reward.name];
      if (reward.description) columns[column(rewardTable, "desc")] = [reward.description];
      if (reward.icon !== undefined) {
        columns[column(rewardTable, "display_object")] = [reward.icon];
        delete columns[column(rewardTable, "display_graphic")];
      }
      const rowId = next++;
      rows.push({ rowId, tableId: rewardTable, columns });
      return rowId;
    });
    const rowId = next++;
    rows.push({ rowId, tableId: selectionTable, columns: { [column(selectionTable, "reward")]: rewardIds } });
    selections.set(slot, rowId);
  }

  const actionTable = table("action");
  for (const tile of grid.tiles) {
    if (!tile.display) continue;
    const columns = columnsOf(cache.getDbRow(tile.action));
    const { title, details, icon, graphic } = tile.display;
    if (title !== undefined) columns[column(actionTable, "action_name")] = [title];
    if (details !== undefined) {
      columns[column(actionTable, "action_display_desc")] = detailPairs(details);
      // The lines given are the whole description: no items or NPCs drawn from the task's columns.
      columns[column(actionTable, "action_display_show_derived_desc")] = [0];
    }
    if (icon !== undefined) {
      columns[column(actionTable, "action_display_object")] = [icon];
      delete columns[column(actionTable, "action_display_graphic")];
    }
    if (graphic !== undefined) {
      columns[column(actionTable, "action_display_graphic")] = [graphic];
      delete columns[column(actionTable, "action_display_object")];
    }
    rows.push({ rowId: tile.action, tableId: actionTable, columns });
  }

  if (grid.hideEndDate) {
    // event_end -1: the Event Details panel leaves its End Date line out (bingo_redraw_info_content).
    const eventTable = table("bingo_events");
    const columns = columnsOf(cache.getDbRow(grid.eventRow));
    columns[column(eventTable, "event_end")] = [-1];
    rows.push({ rowId: grid.eventRow, tableId: eventTable, columns });
  }

  const gridTable = table("bingo_grids");
  const gridColumns = columnsOf(cache.getDbRow(grid.gridRow));
  gridColumns[column(gridTable, "challenge")] = grid.tiles.flatMap((tile) => [tile.action, tile.count, tile.points, tile.difficulty]);
  const selectionColumn = column(gridTable, "reward_selection");
  const original = gridColumns[selectionColumn] ?? [];
  gridColumns[selectionColumn] = original.map((id, slot) => selections.get(slot) ?? id);
  rows.push({ rowId: grid.gridRow, tableId: gridTable, columns: gridColumns });
  return rows;
}

let cached = null;
let grid = null;

/** The task rows of `partColours`' tiles, coloured by `player`'s parts done (a bit each). */
function partRows(player, cache, base, board = (grid ??= Data.load(cache)), ask = (query) => Common.api.emitCustomEvent("gridmaster:tiles", query)) {
  const { done, outstanding, tiles } = Common.DATA.partColours ?? {};
  if (!tiles) return [];
  const query = { player, complete: [], parts: {} };
  ask(query);
  const actionTable = cache.getDbTableId("action");
  const rows = [];
  for (const tile of board.tiles) {
    const config = tiles[String(tile.action)];
    if (!config) continue;
    const complete = query.complete.includes(tile.id);
    const mask = Number(query.parts[tile.id] ?? 0);
    const lines = config.parts.map((name, bit) => `<col=${complete || mask & (1 << bit) ? done : outstanding}>${name}</col>`);
    const own = base.find((row) => row.rowId === tile.action);
    const columns = own ? { ...own.columns } : columnsOf(cache.getDbRow(tile.action));
    columns[String(cache.getDbColumn(actionTable, "action_display_desc"))] = detailPairs({ ...config.details, [config.heading]: lines });
    columns[String(cache.getDbColumn(actionTable, "action_display_show_derived_desc"))] = [0];
    rows.push({ rowId: tile.action, tableId: actionTable, columns });
  }
  return rows;
}

function send(player) {
  if (!Common.isPlaying(player)) return;
  const { CacheDefinitions } = Common.core;
  cached ??= contentRows(Data.load(CacheDefinitions), CacheDefinitions);
  const parts = partRows(player, CacheDefinitions, cached);
  const rows = [...cached.filter((row) => !parts.some((part) => part.rowId === row.rowId)), ...parts];
  if (rows.length === 0) return;
  player.getPacketSender().sendContentData("gridmaster", [{ key: "dbRowOverrides", rows }]);
}

function login({ player }) {
  send(player);
}

function opening({ player }) {
  send(player);
}

module.exports = function attach(api) {
  api.onPlayerLogin(login);
  api.onCustomEvent("gridmaster:opening", opening);
};

Object.assign(module.exports, { contentRows, detailPairs, partRows, VIRTUAL_ROW_BASE });
