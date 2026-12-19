export const APP_NAME = "alwanXskillacademy";
export const APP_TAGLINE = "Learn a new skill, one lesson a day.";

/** "Alwan" means colours. Every course gets its own, picked from its id so it never changes. */
export const PIGMENTS = [
  { bg: "#0f5257", fg: "#f2b53a" }, // petrol + saffron
  { bg: "#c9452b", fg: "#ffd9a0" }, // vermilion + apricot
  { bg: "#2746a6", fg: "#8fd3f4" }, // cobalt + sky
  { bg: "#e0a020", fg: "#5a2a12" }, // saffron + umber
  { bg: "#7a2e57", fg: "#f7a7b5" }, // plum + rose
  { bg: "#2f6b3c", fg: "#cfe38a" }, // leaf + lime
];
export function pigmentIndex(id: string) {
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return h % PIGMENTS.length;
}
