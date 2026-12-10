# SPE proxy (optional)

SPE works fully without this. The proxy only adds features that need a server, because Steam pages and CDNs don't send CORS headers:

| Endpoint | Used by |
|---|---|
| `GET /health` | Settings → proxy test |
| `GET /profile?url=` | Profile Preview → import from Steam |
| `GET /points-shop?q=&type=static\|animated&cursor=` | Backgrounds browser |
| `GET /media?url=` | Loading Steam CDN images/videos (backgrounds, avatars, frames) |
| `GET /steam-api?path=…` | Achievement word planner (needs `STEAM_API_KEY`) |

`/media` only fetches `https://` URLs on Steam hosts (plus any you add in `MEDIA_HOSTS`), up to 200 MB. `/steam-api` only allows a fixed list of read-only Steam Web API methods, and your key never leaves the Worker.

## Deploy without a command line

Open SPE's **Connect to Steam** page (`/connect/`, option C). It walks through making a free Cloudflare account, creating a Worker, and pasting `spe-proxy.js` (this Worker compiled to plain JavaScript by `scripts/pack-proxy.mjs`, with CORS defaulting to the SPE site) into the dashboard editor.

## Deploy with wrangler

```sh
cd proxy
npx wrangler login
npx wrangler deploy            # prints https://spe-proxy.<account>.workers.dev
# optional, for the achievement word planner:
npx wrangler secret put STEAM_API_KEY   # https://steamcommunity.com/dev/apikey
```

Then paste the Worker URL into SPE → Settings → Proxy URL and press **test**.

Set `ALLOWED_ORIGINS` in `wrangler.toml` to your site's origin (for example `https://<you>.github.io`) so other sites can't use your Worker.

## Local

```sh
npx wrangler dev   # http://localhost:8787
```
