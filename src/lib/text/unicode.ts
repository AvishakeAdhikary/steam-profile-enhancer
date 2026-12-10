/**
 * Unicode "font" transforms for Steam names, titles and text.
 * Each style maps A–Z, a–z, 0–9 to mathematical-alphanumeric or other lookalike code points.
 */

export interface UnicodeStyle {
  id: string;
  label: string;
  map: (s: string) => string;
  /** renders as boxes in Steam's font on some systems */
  risky?: boolean;
}

const A = 65, a = 97, Z0 = 48;

/** maps via contiguous blocks with per-char exceptions (holes in the math alphanumeric block) */
function block(upper: number | null, lower: number | null, digit: number | null, exceptions: Record<string, string> = {}) {
  return (s: string) =>
    Array.from(s)
      .map((ch) => {
        if (exceptions[ch]) return exceptions[ch];
        const c = ch.codePointAt(0)!;
        if (upper !== null && c >= A && c <= 90) return String.fromCodePoint(upper + c - A);
        if (lower !== null && c >= a && c <= 122) return String.fromCodePoint(lower + c - a);
        if (digit !== null && c >= Z0 && c <= 57) return String.fromCodePoint(digit + c - Z0);
        return ch;
      })
      .join("");
}

function table(from: string, to: string[]) {
  const m = new Map<string, string>();
  Array.from(from).forEach((ch, i) => to[i] && m.set(ch, to[i]));
  return (s: string) =>
    Array.from(s)
      .map((ch) => m.get(ch) ?? m.get(ch.toLowerCase()) ?? ch)
      .join("");
}

const combine = (mark: string) => (s: string) =>
  Array.from(s)
    .map((ch) => (ch === " " ? ch : ch + mark))
    .join("");

const LOWER = "abcdefghijklmnopqrstuvwxyz";
const SMALL_CAPS = Array.from("ᴀʙᴄᴅᴇꜰɢʜɪᴊᴋʟᴍɴᴏᴘǫʀꜱᴛᴜᴠᴡxʏᴢ");
const SUPER = Array.from("ᵃᵇᶜᵈᵉᶠᵍʰⁱʲᵏˡᵐⁿᵒᵖqʳˢᵗᵘᵛʷˣʸᶻ");
const SUPER_D = Array.from("⁰¹²³⁴⁵⁶⁷⁸⁹");
const SUB = Array.from("ₐbcdₑfgₕᵢⱼₖₗₘₙₒₚqᵣₛₜᵤᵥwₓyz");
const SUB_D = Array.from("₀₁₂₃₄₅₆₇₈₉");
const FLIP_FROM = "abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789.,!?'\"()[]{}<>_&";
const FLIP_TO = Array.from("ɐqɔpǝɟƃɥᴉɾʞlɯuodbɹsʇnʌʍxʎz∀ᗺƆᗡƎℲ⅁HIſꓘ˥WNOԀῸᴚS⊥∩ΛMX⅄Z0ƖᄅƐㄣϛ9ㄥ86˙'¡¿,„)(][}{><‾⅋");
const BUBBLE_U = 0x24b6, BUBBLE_L = 0x24d0;

export const UNICODE_STYLES: UnicodeStyle[] = [
  { id: "plain", label: "Plain", map: (s) => s },
  { id: "bold", label: "𝐁𝐨𝐥𝐝", map: block(0x1d400, 0x1d41a, 0x1d7ce) },
  { id: "italic", label: "𝐼𝑡𝑎𝑙𝑖𝑐", map: block(0x1d434, 0x1d44e, null, { h: "ℎ" }) },
  { id: "bold-italic", label: "𝑩𝒐𝒍𝒅 𝑰𝒕𝒂𝒍𝒊𝒄", map: block(0x1d468, 0x1d482, null) },
  { id: "sans", label: "𝖲𝖺𝗇𝗌", map: block(0x1d5a0, 0x1d5ba, 0x1d7e2) },
  { id: "sans-bold", label: "𝗦𝗮𝗻𝘀 𝗕𝗼𝗹𝗱", map: block(0x1d5d4, 0x1d5ee, 0x1d7ec) },
  { id: "sans-italic", label: "𝘚𝘢𝘯𝘴 𝘐𝘵𝘢𝘭𝘪𝘤", map: block(0x1d608, 0x1d622, null) },
  { id: "sans-bold-italic", label: "𝙎𝙖𝙣𝙨 𝘽𝙤𝙡𝙙 𝙄𝙩", map: block(0x1d63c, 0x1d656, null) },
  {
    id: "script",
    label: "𝒮𝒸𝓇𝒾𝓅𝓉",
    map: block(0x1d49c, 0x1d4b6, null, { B: "ℬ", E: "ℰ", F: "ℱ", H: "ℋ", I: "ℐ", L: "ℒ", M: "ℳ", R: "ℛ", e: "ℯ", g: "ℊ", o: "ℴ" }),
  },
  { id: "bold-script", label: "𝓑𝓸𝓵𝓭 𝓢𝓬𝓻𝓲𝓹𝓽", map: block(0x1d4d0, 0x1d4ea, null) },
  { id: "fraktur", label: "𝔉𝔯𝔞𝔨𝔱𝔲𝔯", map: block(0x1d504, 0x1d51e, null, { C: "ℭ", H: "ℌ", I: "ℑ", R: "ℜ", Z: "ℨ" }) },
  { id: "bold-fraktur", label: "𝕭𝖔𝖑𝖉 𝕱𝖗𝖆𝖐", map: block(0x1d56c, 0x1d586, null) },
  { id: "double", label: "𝔻𝕠𝕦𝕓𝕝𝕖", map: block(0x1d538, 0x1d552, 0x1d7d8, { C: "ℂ", H: "ℍ", N: "ℕ", P: "ℙ", Q: "ℚ", R: "ℝ", Z: "ℤ" }) },
  { id: "mono", label: "𝙼𝚘𝚗𝚘", map: block(0x1d670, 0x1d68a, 0x1d7f6) },
  { id: "fullwidth", label: "Ｗｉｄｅ", map: (s) => Array.from(s).map((ch) => { const c = ch.codePointAt(0)!; return c >= 33 && c <= 126 ? String.fromCodePoint(c + 0xfee0) : ch === " " ? "　" : ch; }).join("") },
  { id: "smallcaps", label: "Sᴍᴀʟʟ ᴄᴀᴘs", map: table(LOWER, SMALL_CAPS) },
  { id: "super", label: "ˢᵘᵖᵉʳ", map: (s) => table(LOWER + "0123456789", [...SUPER, ...SUPER_D])(s) },
  { id: "sub", label: "ₛᵤb", map: (s) => table(LOWER + "0123456789", [...SUB, ...SUB_D])(s), risky: true },
  { id: "bubble", label: "Ⓑⓤⓑⓑⓛⓔ", map: block(BUBBLE_U, BUBBLE_L, null, { "0": "⓪", "1": "①", "2": "②", "3": "③", "4": "④", "5": "⑤", "6": "⑥", "7": "⑦", "8": "⑧", "9": "⑨" }) },
  { id: "bubble-dark", label: "🅑🅤🅑🅑🅛🅔", map: (s) => block(0x1f150, 0x1f150, null)(s.toUpperCase()), risky: true },
  { id: "square", label: "🅂🅀🅄🄰🅁🄴", map: (s) => block(0x1f130, 0x1f130, null)(s.toUpperCase()), risky: true },
  { id: "square-dark", label: "🆂🆀🆄🅰🆁🅴", map: (s) => block(0x1f170, 0x1f170, null)(s.toUpperCase()), risky: true },
  { id: "paren", label: "⒫⒜⒭⒠⒩", map: block(0x1f110, 0x249c, null), risky: true },
  { id: "upside", label: "uʍop ǝpısdn", map: (s) => Array.from(table(FLIP_FROM, FLIP_TO)(s)).reverse().join("") },
  { id: "mirror", label: "ɿoɿɿim", map: (s) => Array.from(s).reverse().join("") },
  { id: "strike", label: "S̶t̶r̶i̶k̶e̶", map: combine("̶") },
  { id: "slash", label: "S̸l̸a̸s̸h̸", map: combine("̸") },
  { id: "underline", label: "U̲n̲d̲e̲r̲", map: combine("̲") },
  { id: "double-under", label: "D̳o̳u̳b̳l̳e̳", map: combine("̳") },
  { id: "overline", label: "O̅v̅e̅r̅", map: combine("̅") },
  { id: "tilde", label: "T̃ĩl̃d̃ẽ", map: combine("̃") },
  { id: "dots", label: "D̤o̤t̤s̤", map: combine("̤") },
  { id: "hearts", label: "H♥e♥a♥r♥t", map: (s) => Array.from(s).join("♥") },
  { id: "spaced", label: "S p a c e d", map: (s) => Array.from(s).join(" ") },
  { id: "greek", label: "Λєѕтнєтιc", map: table("abcdefghijklmnopqrstuvwxyz", Array.from("αв¢∂єƒgнιנкℓмησρqяѕтυνωχуz")) },
  { id: "currency", label: "₵Ʉ₦₳", map: table("abcdefghijklmnopqrstuvwxyz", Array.from("₳฿₵ĐɆ₣₲ⱧłJ₭Ⱡ₥₦Ø₱QⱤ₴₮ɄV₩ӾɎⱫ")) },
  { id: "runic", label: "ᚱᚢᚾᛁᚲ", map: table("abcdefghijklmnopqrstuvwxyz", Array.from("ᚨᛒᚲᛞᛖᚠᚷᚺᛁᛃᚲᛚᛗᚾᛟᛈᛩᚱᛋᛏᚢᚡᚹᛪᛃᛉ")), risky: true },
  { id: "cyrillic", label: "Сўяїllіс", map: table("abcdefghijklmnopqrstuvwxyz", Array.from("абсdёfgнїjкlмиорqгѕтцvшхуz")) },
  { id: "asian", label: "丹乃匚刀", map: table("abcdefghijklmnopqrstuvwxyz", Array.from("卂乃匚刀乇下厶卄工丁长乚从𠘨口尸㔿尺丂丅凵リ山乂丫乙")), risky: true },
];

export const STYLE_BY_ID = Object.fromEntries(UNICODE_STYLES.map((s) => [s.id, s]));

/** Decorative frames: `{}` is replaced by the text. */
export const DECOR_FRAMES: string[] = [
  "{}",
  "★ {} ★",
  "☆ {} ☆",
  "✦ {} ✦",
  "✧･ﾟ {} ﾟ･✧",
  "꧁ {} ꧂",
  "꧁༺ {} ༻꧂",
  "『 {} 』",
  "「 {} 」",
  "【 {} 】",
  "〖 {} 〗",
  "《 {} 》",
  "▄︻デ {} ══━一",
  "»» {} ««",
  "•°• {} •°•",
  "◥ {} ◤",
  "▓▒░ {} ░▒▓",
  "░ {} ░",
  "⫷ {} ⫸",
  "ミ★ {} ★彡",
  "✿ {} ✿",
  "❀ {} ❀",
  "♡ {} ♡",
  "♛ {} ♛",
  "☾ {} ☽",
  "⚡ {} ⚡",
  "☠ {} ☠",
  "⛧ {} ⛧",
  "†{}†",
  "—͟͟͞͞ {}",
  "◤✞ {} ✞◥",
  "⟦ {} ⟧",
  "[ {} ]",
  "| {} |",
  "x_{}_x",
  "-={}=-",
];

export function decorate(text: string, frame: string): string {
  return frame.replace("{}", text);
}

/** Characters Steam renders as blank (useful for invisible names/titles and padding). */
export const BLANKS = {
  braille: "⠀", // ⠀ Braille Pattern Blank: survives trimming in most Steam fields
  hangulFiller: "ㅤ",
  figure: " ",
  em: " ",
  thin: " ",
  zeroWidth: "​",
} as const;

/** Grapheme-ish length: Steam counts UTF-16 code units for its limits. */
export function steamLength(s: string): number {
  return s.length;
}

export function codePointLength(s: string): number {
  return Array.from(s).length;
}
