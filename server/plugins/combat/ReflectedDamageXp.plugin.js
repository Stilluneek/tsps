/**
 * Ours (world option): recoil, thorns and other damage reflected onto a monster pay combat XP
 * as if the reflecting player's own attack had dealt it, to the style they are set to. Off as in
 * OSRS, where reflected damage gives no XP (Wiki: Ring of recoil).
 *
 * The rates follow CombatFactory.rewardExp: 4 XP per damage split over the style's skills
 * (melee, ranged), Magic 2 (defensive casting: Magic 1.33 and Defence 1), and Hitpoints 1.33,
 * each scaled by the monster's own combat XP multiplier.
 */
const CONFIG = "ReflectedDamageXp:enabled";

let core = null;
let pluginApi = null;

const enabled = () => pluginApi?.getPluginConfig?.(CONFIG, false) === true;

/** [skill, xp] pairs for `damage` reflected by `player` onto `target`. */
function rewards(player, target, damage) {
  const { CombatFactory, CombatType, Skill } = core;
  const perDamage = 4 * (target.getAsNpc().getCombatXpMultiplier?.() ?? 1);
  const type = CombatFactory.getMethod(player)?.type?.() ?? CombatType.MELEE;
  const styleSkills = player.getFightType().getStyle().skill(type);
  const out = [[Skill.HITPOINTS, (damage * perDamage) / 3]];
  if (type === CombatType.MAGIC) {
    if (styleSkills.includes(Skill.DEFENCE.getIndex())) {
      out.push([Skill.MAGIC, (damage * perDamage) / 3], [Skill.DEFENCE, (damage * perDamage) / 4]);
    } else {
      out.push([Skill.MAGIC, (damage * perDamage) / 2]);
    }
    return out;
  }
  for (const index of styleSkills) {
    const skill = Skill.values()[index];
    if (skill) out.push([skill, (damage * perDamage) / styleSkills.length]);
  }
  return out;
}

function reflected({ target, source, taken }) {
  if (!enabled() || !(taken > 0) || !source?.isPlayer?.() || !target?.isNpc?.()) return;
  const player = source.getAsPlayer();
  for (const [skill, xp] of rewards(player, target, taken)) player.getSkillManager().addExperience(skill, xp, true);
}

module.exports = {
  name: "ReflectedDamageXp",
  description: "Recoil, thorns and other reflected damage on monsters give combat XP for the attack style you are set to.",
  config: {
    [CONFIG]: {
      type: "boolean", label: "Reflected damage gives combat XP", default: false,
      help: "Off as in OSRS. On: damage your ring of recoil, thorns or vengeance deals to a monster gives Hitpoints XP and XP for your current attack style, at the rates your own hits give.",
    },
  },
  register(api) {
    core = api.core;
    pluginApi = api;
    api.onCustomEvent("combat:reflected-damage", reflected);
  },
  _test: { rewards, reflected },
};
