// Sheet geometry and tuning constants. World units are metres; x runs across
// the sheet, y runs from the hack (delivery end) toward the house.
export const SHEET = {
  halfWidth: 2.375, // 4.75 m sheet
  hackY: 2.0,
  nearHogY: 8.4,
  farHogY: 23.4,
  teeY: 30.0,
  backY: 32.9,
  houseR: 1.83, // 12-foot ring
  stoneR: 0.145,
};
export const TEAMS = [
  { id: 0, name: 'Amber', short: 'AMB', color: '#f5a623', dark: '#b97a10', light: '#ffd27a' },
  { id: 1, name: 'Crimson', short: 'CRI', color: '#e5484d', dark: '#a52a2e', light: '#ff9a9d' },
];
export const PHYSICS = {
  friction: 0.26, // m/s^2 deceleration on pebbled ice
  curl: 0.012, // base lateral acceleration from rotation
  restitution: 0.93,
  stopSpeed: 0.012,
  sweepFriction: 0.62, // friction multiplier while sweeping
  sweepCurl: 0.50, // curl multiplier while sweeping
};
export const POWER = { min: 2.6, max: 7.6 }; // release speed range, m/s
export const STONES_PER_END = 8;
export const FGZ_STONES = 5; // five-rock free guard zone
