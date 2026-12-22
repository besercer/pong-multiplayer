// ─── Shared Random Name Generator ─────────────────────────────
// Used for anonymous player names and auto-generated room names.

const ADJECTIVES = [
  "Swift", "Brave", "Cosmic", "Dark", "Epic", "Fierce", "Golden", "Hidden",
  "Iron", "Jade", "Keen", "Lucky", "Mystic", "Noble", "Omega", "Prime",
  "Rapid", "Silent", "Thunder", "Ultra", "Vivid", "Wild", "Xenon", "Zero",
];

const NOUNS = [
  "Ace", "Bolt", "Comet", "Dash", "Echo", "Falcon", "Ghost", "Hawk",
  "Ion", "Jet", "Knight", "Lynx", "Meteor", "Ninja", "Orbit", "Phoenix",
  "Raven", "Shadow", "Tiger", "Viper", "Wolf", "Zenith", "Blaze", "Storm",
];

function pick<T>(arr: readonly T[]): T {
  return arr[Math.floor(Math.random() * arr.length)];
}

export function generateGuestName(): string {
  const num = Math.floor(Math.random() * 100);
  return `${pick(ADJECTIVES)}${pick(NOUNS)}${num}`;
}

export function generateRoomName(): string {
  const num = Math.floor(Math.random() * 100);
  return `${pick(ADJECTIVES)} ${pick(NOUNS)} ${num}`;
}
