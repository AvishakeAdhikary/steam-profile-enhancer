/* SPE Uploader: constants shared by the background, Steam content script and popup (plain script). */
/* eslint-disable @typescript-eslint/no-unused-vars -- SPE is a global read by the other extension scripts */
var SPE = {
  /** Steam's browser upload page (Artwork). Workshop and screenshot uploads use the same form with different hidden values. */
  UPLOAD_URL: "https://steamcommunity.com/sharedfiles/edititem/767/3/",
  APP_URL: "https://avishakeadhikary.github.io/steam-profile-enhancer/",
  /** hidden form values per upload mode (from the long-standing community console tricks) */
  MODES: {
    artwork: { label: "Artwork", fields: {} },
    "artwork-long": { label: "Artwork (long)", fields: { image_width: "1000", image_height: "1" } },
    workshop: { label: "Workshop item", fields: { consumer_app_id: "480", file_type: "0", visibility: "0" }, locked: true },
    screenshot: { label: "Screenshot", fields: { file_type: "5", image_width: "1000", image_height: "1" }, locked: true },
  },
  /** reported since 2 Dec 2026: Steam sets the item type on its server, so these hidden values are ignored */
  LOCK_NOTE: "Since 2 December 2026 Steam saves files from this page as Artwork, whatever type SPE asks for. This file will land as Artwork, not in a Workshop or Screenshot showcase.",
};
