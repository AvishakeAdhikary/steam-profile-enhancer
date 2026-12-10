/**
 * Ready-made BBCode for the Custom Info Box and About Me. Steam BBCode has no colours, so "themes"
 * are emoji/symbol palettes that read as colour.
 */

export interface Palette {
  id: string;
  label: string;
  block: string;
  dot: string;
  heart: string;
  star: string;
  line: string;
}

export const PALETTES: Palette[] = [
  { id: "red", label: "Red", block: "🟥", dot: "🔴", heart: "❤️", star: "✦", line: "━" },
  { id: "orange", label: "Orange", block: "🟧", dot: "🟠", heart: "🧡", star: "✧", line: "━" },
  { id: "yellow", label: "Yellow", block: "🟨", dot: "🟡", heart: "💛", star: "★", line: "─" },
  { id: "green", label: "Green", block: "🟩", dot: "🟢", heart: "💚", star: "✦", line: "━" },
  { id: "blue", label: "Blue", block: "🟦", dot: "🔵", heart: "💙", star: "✧", line: "─" },
  { id: "purple", label: "Purple", block: "🟪", dot: "🟣", heart: "💜", star: "✦", line: "━" },
  { id: "black", label: "Black", block: "⬛", dot: "⚫", heart: "🖤", star: "✶", line: "▬" },
  { id: "white", label: "White", block: "⬜", dot: "⚪", heart: "🤍", star: "✧", line: "─" },
  { id: "brown", label: "Brown", block: "🟫", dot: "🟤", heart: "🤎", star: "✦", line: "━" },
  { id: "mono", label: "Mono (no emoji)", block: "■", dot: "•", heart: "♥", star: "*", line: "─" },
];

export interface Fields {
  name: string;
  tagline: string;
  country: string;
  age: string;
  games: string;
  discord: string;
  youtube: string;
  twitch: string;
  quote: string;
}

export const DEFAULT_FIELDS: Fields = {
  name: "your_name",
  tagline: "just here for the achievements",
  country: "Earth",
  age: "21",
  games: "Counter-Strike 2, Elden Ring, Hades II",
  discord: "yourname",
  youtube: "https://youtube.com/@you",
  twitch: "https://twitch.tv/you",
  quote: "Stay a while and listen.",
};

const rep = (s: string, n: number) => Array(Math.max(0, n)).fill(s).join("");

export interface Template {
  id: string;
  label: string;
  title: (f: Fields, p: Palette) => string;
  body: (f: Fields, p: Palette) => string;
}

export const INFOBOX_TEMPLATES: Template[] = [
  {
    id: "banner",
    label: "Banner",
    title: (f, p) => `${p.star} ${f.name} ${p.star}`,
    body: (f, p) => `${rep(p.block, 14)}\n[h1]${f.name}[/h1]\n[i]${f.tagline}[/i]\n${rep(p.block, 14)}`,
  },
  {
    id: "card",
    label: "Player card",
    title: () => "PLAYER CARD",
    body: (f, p) => `[h2]${p.dot} ${f.name}[/h2]\n[b]from[/b] ${f.country}  ${p.line}  [b]age[/b] ${f.age}\n[b]playing[/b] ${f.games}\n[hr][/hr]\n[i]“${f.quote}”[/i]`,
  },
  {
    id: "socials",
    label: "Socials",
    title: (_f, p) => `${p.heart} find me`,
    body: (f, p) => `[list]\n[*]${p.dot} [b]Discord[/b]  ${f.discord}\n[*]${p.dot} [b]YouTube[/b]  [url=${f.youtube}]${f.youtube.replace(/^https?:\/\//, "")}[/url]\n[*]${p.dot} [b]Twitch[/b]  [url=${f.twitch}]${f.twitch.replace(/^https?:\/\//, "")}[/url]\n[/list]`,
  },
  {
    id: "rules",
    label: "Friend rules",
    title: () => "before you add me",
    body: (_f, p) => `[olist]\n[*]comment first ${p.heart}\n[*]no trade bots\n[*]no level-up spam\n[*]be nice[/olist]\n[spoiler]bribes accepted in cards[/spoiler]`,
  },
  {
    id: "quote",
    label: "Quote",
    title: () => " ",
    body: (f, p) => `${rep(p.line, 30)}\n[quote=${f.name}]${f.quote}[/quote]\n${rep(p.line, 30)}`,
  },
  {
    id: "stats",
    label: "Stats",
    title: () => "STATS",
    body: (f, p) => `${p.block} [b]Main[/b]  ${f.games.split(",")[0]}\n${p.block} [b]Region[/b]  ${f.country}\n${p.block} [b]Mood[/b]  ${f.tagline}\n${p.block} [b]Status[/b]  probably in a lobby`,
  },
  {
    id: "now",
    label: "Now playing",
    title: (_f, p) => `${p.dot} NOW PLAYING`,
    body: (f, p) => `[h3]${f.games.split(",")[0].trim()}[/h3]\n${rep(p.block, 8)}${rep("⬛", 2)}  [b]80%[/b] complete\n[i]next:[/i] ${f.games.split(",").slice(1).join(" ·") || "who knows"}`,
  },
  {
    id: "divider",
    label: "Divider stack",
    title: () => " ",
    body: (f, p) => `${p.star}${rep(p.line, 12)}${p.star}${rep(p.line, 12)}${p.star}\n[h2]${f.name}[/h2]\n${p.star}${rep(p.line, 12)}${p.star}${rep(p.line, 12)}${p.star}`,
  },
  {
    id: "minimal",
    label: "Minimal",
    title: (f) => f.name.toLowerCase(),
    body: (f) => `${f.tagline}.\n${f.country.toLowerCase()} · ${f.age}`,
  },
  {
    id: "checklist",
    label: "Checklist",
    title: () => "goals",
    body: (_f, p) => `[list]\n[*]${p.block} 100% a game\n[*]⬛ reach level 100\n[*]${p.block} make this profile look good\n[*]⬛ touch grass\n[/list]`,
  },
  {
    id: "faq",
    label: "FAQ",
    title: () => "FAQ",
    body: (f) => `[b]Q: can I add you?[/b]\nA: if you comment first.\n\n[b]Q: what do you play?[/b]\nA: ${f.games}.\n\n[b]Q: why is this profile like this?[/b]\nA: [spoiler]too many points.[/spoiler]`,
  },
  {
    id: "wide",
    label: "Wide blocks",
    title: () => " ",
    body: (f, p) => `${rep(p.block, 20)}\n${p.block}${rep("⬛", 18)}${p.block}\n${p.block}${rep("⬛", 6)}[b] ${f.name.toUpperCase()} [/b]${rep("⬛", 6)}${p.block}\n${p.block}${rep("⬛", 18)}${p.block}\n${rep(p.block, 20)}`,
  },
];

export const ABOUT_TEMPLATES: Template[] = [
  { id: "classic", label: "Classic", title: () => "", body: (f) => `[h1]hi, I'm ${f.name}[/h1]\n${f.tagline}\n\n[b]Playing:[/b] ${f.games}\n[b]Discord:[/b] ${f.discord}` },
  { id: "terminal", label: "Terminal", title: () => "", body: (f) => `[code]> whoami\n${f.name}\n> location\n${f.country}\n> status\n${f.tagline}[/code]` },
  { id: "quote", label: "Quote", title: () => "", body: (f) => `[quote=${f.name}]${f.quote}[/quote]` },
  { id: "list", label: "Bullet list", title: () => "", body: (f, p) => `[list]\n[*]${p.dot} ${f.age} · ${f.country}\n[*]${p.dot} ${f.games}\n[*]${p.dot} ${f.tagline}\n[/list]` },
  { id: "blocks", label: "Colour blocks", title: () => "", body: (f, p) => `${rep(p.block, 10)}\n[b]${f.name}[/b] · ${f.tagline}\n${rep(p.block, 10)}` },
  { id: "links", label: "Links only", title: () => "", body: (f) => `[url=${f.youtube}]YouTube[/url] · [url=${f.twitch}]Twitch[/url] · Discord: ${f.discord}` },
  { id: "minimal", label: "Minimal", title: () => "", body: (f) => `${f.tagline}` },
  { id: "spoiler", label: "Hidden message", title: () => "", body: (f) => `nothing to see here.\n[spoiler]${f.quote}[/spoiler]` },
];
