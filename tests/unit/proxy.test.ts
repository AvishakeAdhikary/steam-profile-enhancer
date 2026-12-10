import { describe, expect, it } from "vitest";
import { normalizeProfileUrl, parseProfileHtml, parseShop, ProfileError } from "@/lib/steam/profile-parse";
import { parseProfileHtml as workerParse } from "../../proxy/worker";

// Made-up profile in the shape of Steam's 2026 markup (avatar frame + avatar <picture>, counts, static background).
const PAGE = `<!DOCTYPE html><html><head><link rel="canonical" href="https://steamcommunity.com/id/spe_test/"></head>
<body class="flat_page profile_page has_profile_background responsive_page" style="background-image: url( 'https://shared.fastly.steamstatic.com/community_assets/images/items/123/bg.jpg' );">
<script>g_rgProfileData = {"url":"https:\\/\\/steamcommunity.com\\/id\\/spe_test\\/","steamid":"76561190000000001","personaname":"SPE &amp; co"};</script>
<div class="playerAvatar profile_header_size online" data-miniprofile="1">
  <div class="playerAvatarAutoSizeInner">
    <div class="profile_avatar_frame">
      <picture>
        <source media="(prefers-reduced-motion: reduce)" srcset="https://shared.fastly.steamstatic.com/community_assets/images/items/570/frame_still.png"></source>
        <source srcset="https://shared.fastly.steamstatic.com/community_assets/images/items/570/frame.png"></source>
        <img src="https://shared.fastly.steamstatic.com/community_assets/images/items/570/frame.png">
      </picture>
    </div>
    <picture>
      <source media="(prefers-reduced-motion: reduce)" srcset="https://avatars.fastly.steamstatic.com/abc_full.jpg"></source>
      <img srcset="https://avatars.fastly.steamstatic.com/abc_full.gif" >
    </picture>
  </div>
</div>
<div class="profile_header_centered_col">
  <span class="actual_persona_name">SPE &amp; co</span>
  <div class="header_real_name ellipsis"> <bdi>Tester</bdi></div>
  <div class="profile_summary">Hello<br>world &quot;quoted&quot;</div>
</div>
<div class="friendPlayerLevel lvl_40"><span class="friendPlayerLevelNum">42</span></div>
<a href="#"><span class="count_link_label">Badges</span>&nbsp;
  <span class="profile_count_link_total"> 1,204 </span></a>
<a href="#"><span class="count_link_label">Games</span>&nbsp;
  <span class="profile_count_link_total"> 310 </span></a>
</body></html>`;

const EXPECTED = {
  url: "https://steamcommunity.com/id/spe_test",
  steamid: "76561190000000001",
  name: "SPE & co",
  realName: "Tester",
  level: 42,
  avatar: "https://avatars.fastly.steamstatic.com/abc_full.gif",
  frame: "https://shared.fastly.steamstatic.com/community_assets/images/items/570/frame.png",
  background: { kind: "image", url: "https://shared.fastly.steamstatic.com/community_assets/images/items/123/bg.jpg" },
  summary: 'Hello\nworld "quoted"',
  badgeCount: 1204,
  gameCount: 310,
};

describe("profile parsing", () => {
  it("reads name, level, avatar, frame, background, summary and counts", () => {
    expect(parseProfileHtml(PAGE)).toEqual(EXPECTED);
  });
  it("the proxy Worker reads it the same way", () => {
    expect(workerParse(PAGE)).toEqual(EXPECTED);
  });
  it("explains private profiles and wrong pages", () => {
    expect(() => parseProfileHtml('<div class="playerAvatarAutoSizeInner"></div><div class="profile_private_info">This profile is private.</div>')).toThrow(/private/);
    expect(() => parseProfileHtml("<html><body>Google</body></html>")).toThrow(ProfileError);
  });
  it("accepts names, IDs and links", () => {
    expect(normalizeProfileUrl("gabelogannewell")).toBe("https://steamcommunity.com/id/gabelogannewell");
    expect(normalizeProfileUrl("76561197960287930")).toBe("https://steamcommunity.com/profiles/76561197960287930");
    expect(normalizeProfileUrl("steamcommunity.com/id/x_y/?l=english")).toBe("https://steamcommunity.com/id/x_y");
    expect(normalizeProfileUrl("https://steamcommunity.com/profiles/76561197960287930/badges/")).toBe("https://steamcommunity.com/profiles/76561197960287930");
    expect(() => normalizeProfileUrl("https://example.com/id/x")).toThrow(ProfileError);
  });
});

describe("points shop", () => {
  it("builds CDN links that actually exist (shared.fastly…/community_assets)", () => {
    const r = parseShop({ response: { definitions: [{ appid: 7, defid: 9, point_cost: "500", community_item_data: { item_title: "Night", item_image_large: "a.jpg", item_movie_webm: "a.webm" } }], next_cursor: "c", total_count: 1 } });
    expect(r.items[0]).toMatchObject({ id: "7_9", name: "Night", cost: 500, animated: true, image: "https://shared.fastly.steamstatic.com/community_assets/images/items/7/a.jpg" });
    expect(r.next).toBe("c");
    expect(parseShop({ response: { definitions: [] } }, "animated").items).toEqual([]);
  });
});
