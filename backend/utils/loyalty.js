/**
 * Loyalty Tier Utility — CloudBake
 * Centralised tier logic used by auth routes, order routes, and admin.
 *
 * Thresholds (keeping existing):
 *   Bronze   :    0 – 499
 *   Silver   :  500 – 1 499
 *   Gold     : 1 500 – 2 999
 *   Platinum : 3 000+
 */

function getTierFromPoints(points) {
    if (points >= 3000) return 'Platinum';
    if (points >= 1500) return 'Gold';
    if (points >= 500)  return 'Silver';
    return 'Bronze';
}

function pointsToNextTier(points) {
    if (points < 500)  return { next: 'Silver',   needed: 500  - points };
    if (points < 1500) return { next: 'Gold',     needed: 1500 - points };
    if (points < 3000) return { next: 'Platinum', needed: 3000 - points };
    return null; // already Platinum
}

module.exports = { getTierFromPoints, pointsToNextTier };
