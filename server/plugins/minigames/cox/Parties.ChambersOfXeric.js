"use strict";

/**
 * Raiding parties. Ours, not live's: a party is made straight from the recruiting board and
 * holds its own members, with no chat-channel. Whoever makes it leads it; others join it from
 * the board (an advertised party) and leave it from its page. A leader who leaves hands the
 * party to another member (a raider inside first), or else disbands it.
 *
 * Not on the Wiki (to check against a capture): the board lists 40; the preferred size, combat
 * level and skill total are only shown, never enforced; Challenge Mode is a party setting that
 * can't change once the party is inside.
 * rsprox captures 820, 843 and 3389: the party also has a scale (a number of players to scale the
 * raid by, 0 for none) and a map layout (Small, Large or Full; Challenge Mode is always Full).
 * The maker's last scale and layout are remembered for their next party.
 */

const Shared = require("./Shared.ChambersOfXeric");

const parties = new Map();
const advertised = [];

const nameOf = (player) => String(player.getUsername()).toLowerCase();

class Party {
  constructor(leader) {
    this.leader = leader.getUsername();
    this.key = nameOf(leader);
    /** Members by lowercase name: the player as last seen (a login puts the new one in). */
    this.roster = new Map([[this.key, leader]]);
    this.created = Shared.cycle();
    this.preferredSize = 0;
    this.preferredCombat = 0;
    this.preferredTotal = 0;
    this.scaling = Number(leader.getAttribute(Shared.ATTR.LAST_SCALING)) || 0;
    this.layoutPool = Number(leader.getAttribute(Shared.ATTR.LAST_LAYOUT)) || Shared.LAYOUT_POOL.SMALL;
    this.challenge = false;
    this.raid = null;
  }

  /** The layout the raid will generate: Challenge Mode's is always the full one. */
  get layout() {
    return this.challenge ? Shared.LAYOUT_POOL.FULL : this.layoutPool;
  }

  isLeader(player) {
    return this.leader.toLowerCase() === player.getUsername().toLowerCase();
  }

  has(player) {
    return !!player && this.roster.has(nameOf(player));
  }

  /** The members online. */
  members() {
    return [...this.roster.values()].filter((member) => member.isRegistered?.() !== false);
  }

  isAdvertised() {
    return advertised.includes(this);
  }

  /** The party can't be changed once its raid has been built. */
  isLocked() {
    return !!this.raid?.map;
  }
}

function partyOf(player) {
  if (!player) return null;
  for (const party of parties.values()) if (party.has(player)) return party;
  return null;
}

/** A party by its maker's name. */
function partyByKey(key) {
  return parties.get(String(key).toLowerCase()) ?? null;
}

/** A new party led by `player`, or the one they are already in. */
function create(player) {
  const existing = partyOf(player);
  if (existing) return existing;
  const party = new Party(player);
  parties.set(party.key, party);
  return party;
}

/** Into the party; false if they are in another one. */
function join(party, player) {
  const current = partyOf(player);
  if (current && current !== party) return false;
  party.roster.set(nameOf(player), player);
  return true;
}

/** Out of the party; a leader's goes to another member, or the party disbands. */
function leave(party, player) {
  if (!party.has(player)) return;
  const leading = party.isLeader(player);
  party.roster.delete(nameOf(player));
  if (leading && !appointLeader(party, player)) disband(party);
}

/** A member logging back in is the one the party knows. */
function relink(player) {
  partyOf(player)?.roster.set(nameOf(player), player);
}

function advertise(party) {
  if (party.isAdvertised()) return true;
  if (advertised.length >= Shared.BOARD_ROWS) return false;
  advertised.push(party);
  return true;
}

function delist(party) {
  const index = advertised.indexOf(party);
  if (index >= 0) advertised.splice(index, 1);
}

function disband(party) {
  delist(party);
  if (parties.get(party.key) === party) parties.delete(party.key);
  party.raid?.destroy("disbanded");
  party.raid = null;
}

/**
 * Hands the party to another member when its leader leaves: a raider still inside first, else
 * anyone online in it; false if there is no one.
 */
function appointLeader(party, leaving) {
  const raiders = party.raid ? [...party.raid.players] : [];
  const best = [...raiders, ...party.members()].find((player) => player !== leaving && party.has(player));
  if (!best) return false;
  party.leader = best.getUsername();
  for (const player of party.raid?.players ?? []) {
    Shared.raidMessage(player, player === best ? "You are the new party leader." : `${Shared.displayName(best)} is your new party leader.`);
  }
  if (!party.raid) for (const player of party.members()) if (Shared.onMount(player)) Shared.raidMessage(player, player === best ? "You are the new party leader." : `${Shared.displayName(best)} is your new party leader.`);
  party.raid?.refreshTabs();
  return true;
}

function all() {
  return [...parties.values()];
}

function listed() {
  return [...advertised];
}

function clear() {
  parties.clear();
  advertised.length = 0;
}

module.exports = { Party, partyOf, partyByKey, create, join, leave, relink, advertise, delist, disband, appointLeader, all, listed, clear };
