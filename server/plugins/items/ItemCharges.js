"use strict";

/**
 * "item:charges" { player, item, charges: null }: a charged item's plugin sets `charges` to the
 * count it holds. WeaponCharges asks this for the worn weapon and shows the number on its slot.
 */
const ITEM_CHARGES_EVENT = "item:charges";

/** Answers "item:charges" with count(item) for the items that matches(item) accepts. */
function answerCharges(api, matches, count) {
  api.onCustomEvent?.(ITEM_CHARGES_EVENT, (request) => {
    const item = request?.item;
    if (!item || request.charges != null || !matches(item)) return;
    request.charges = count(item);
  });
}

module.exports = { ITEM_CHARGES_EVENT, answerCharges };
