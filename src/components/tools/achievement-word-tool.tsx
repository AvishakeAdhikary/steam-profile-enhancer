"use client";
import { useRef, useState } from "react";
import Link from "next/link";
import { createStore, get as idbGet, set as idbSet } from "idb-keyval";
import { steamApi } from "@/lib/proxy";
import { letterOf } from "@/lib/steam/achievements";
import { useSettings } from "@/store/settings";
import { Button, Field, PageHeader, Panel, Progress, TextInput, Toggle } from "@/components/ui";
import { toast } from "@/store/toasts";
import { cn } from "@/lib/cn";

/** One achievement that reads as a single letter or digit. */
interface LetterAch {
  ch: string;
  appid: number;
  game: string;
  api: string;
  name: string;
  icon: string;
  achieved: boolean;
}

const SLOTS = 7;
const cache = typeof indexedDB !== "undefined" ? createStore("spe-ach", "kv") : undefined;
const DAY = 86400000;

async function cached<T>(key: string, ttl: number, fn: () => Promise<T>): Promise<T> {
  if (cache) {
    const hit = await idbGet<{ t: number; v: T }>(key, cache);
    if (hit && Date.now() - hit.t < ttl) return hit.v;
  }
  const v = await fn();
  if (cache) await idbSet(key, { t: Date.now(), v }, cache);
  return v;
}

async function resolveId(proxy: string, input: string): Promise<string> {
  const s = input.trim();
  const id = /(?:profiles\/)?(7656\d{13})/.exec(s)?.[1];
  if (id) return id;
  const vanity = /id\/([^/?#]+)/.exec(s)?.[1] ?? s;
  const r = await steamApi<{ response: { steamid?: string; success: number } }>(proxy, "ISteamUser/ResolveVanityURL/v1", { vanityurl: vanity });
  if (r.response.success !== 1 || !r.response.steamid) throw new Error("Profile not found");
  return r.response.steamid;
}

export function AchievementWordTool() {
  const proxy = useSettings((s) => s.proxyUrl);
  const [profile, setProfile] = useState("");
  const [word, setWord] = useState("STEAM");
  const [onlyUnlocked, setOnlyUnlocked] = useState(true);
  const [found, setFound] = useState<LetterAch[]>([]);
  const [prog, setProg] = useState<{ s: string; p: number } | null>(null);
  const [pickIdx, setPickIdx] = useState<Record<number, string>>({});
  const stop = useRef(false);

  const scan = async () => {
    stop.current = false;
    setFound([]);
    try {
      setProg({ s: "resolving profile…", p: 0 });
      const sid = await resolveId(proxy, profile);
      const owned = await cached(`owned:${sid}`, DAY, () =>
        steamApi<{ response: { games?: { appid: number; name: string; playtime_forever: number }[] } }>(proxy, "IPlayerService/GetOwnedGames/v1", { steamid: sid, include_appinfo: "1", include_played_free_games: "1" }),
      );
      const games = (owned.response.games ?? []).filter((g) => !onlyUnlocked || g.playtime_forever > 0);
      if (!games.length) throw new Error("No games visible: the profile's game details may be private.");
      const out: LetterAch[] = [];
      let done = 0;
      const queue = [...games];
      const worker = async () => {
        while (queue.length && !stop.current) {
          const g = queue.shift()!;
          try {
            const schema = await cached(`schema:${g.appid}`, 7 * DAY, () =>
              steamApi<{ game?: { availableGameStats?: { achievements?: { name: string; displayName: string; icon: string; icongray: string }[] } } }>(proxy, "ISteamUserStats/GetSchemaForGame/v2", { appid: String(g.appid), l: "english" }),
            );
            const letters = (schema.game?.availableGameStats?.achievements ?? []).map((a) => ({ a, ch: letterOf(a.displayName) })).filter((x) => x.ch);
            if (letters.length) {
              let achieved = new Set<string>();
              try {
                const pa = await cached(`player:${sid}:${g.appid}`, DAY, () =>
                  steamApi<{ playerstats: { achievements?: { apiname: string; achieved: number }[] } }>(proxy, "ISteamUserStats/GetPlayerAchievements/v1", { steamid: sid, appid: String(g.appid) }),
                );
                achieved = new Set((pa.playerstats.achievements ?? []).filter((x) => x.achieved).map((x) => x.apiname));
              } catch {
                /* private stats */
              }
              for (const { a, ch } of letters) {
                const ok = achieved.has(a.name);
                if (onlyUnlocked && !ok) continue;
                out.push({ ch: ch!, appid: g.appid, game: g.name, api: a.name, name: a.displayName, icon: ok ? a.icon : a.icongray, achieved: ok });
              }
              setFound([...out]);
            }
          } catch {
            /* game without stats */
          }
          done++;
          setProg({ s: `scanning ${done}/${games.length} · ${g.name}`, p: done / games.length });
        }
      };
      await Promise.all(Array.from({ length: 4 }, worker));
      toast.success(`${out.length} letter achievements found`);
    } catch (e) {
      toast.error((e as Error).message);
    } finally {
      setProg(null);
    }
  };

  const chars = word.toUpperCase().replace(/[^A-Z0-9 ]/g, "").slice(0, SLOTS).split("");
  const byChar = (c: string) => found.filter((f) => f.ch === c);
  const chosen = chars.map((c, i) => (c === " " ? null : (found.find((f) => `${f.appid}:${f.api}` === pickIdx[i]) ?? byChar(c)[0] ?? null)));

  if (!proxy)
    return (
      <div>
        <PageHeader n="04.7" title="Achievement Word" prompt="spell a word with achievement icons" />
        <Panel n="!" title="proxy + Steam API key needed">
          <p className="text-sm text-muted-foreground">
            This tool reads your games and achievements through the Steam Web API, which needs a key that must stay on a server. Set up your own free Cloudflare proxy (about 5 minutes, no command line) and add a Steam API key to it: follow option C on{" "}
            <Link href="/connect/" className="text-signal-soft underline">
              connect to Steam
            </Link>
            , including its &ldquo;achievement word planner&rdquo; step.
          </p>
        </Panel>
      </div>
    );

  return (
    <div>
      <PageHeader n="04.7" title="Achievement Word" prompt="spell a word with achievement icons (experimental)" />
      <div className="grid gap-4 xl:grid-cols-[360px_minmax(0,1fr)]">
        <div className="space-y-4">
          <Panel n="01" title="source">
            <div className="space-y-3">
              <Field label="your profile" hint="link, vanity name or SteamID64">
                <TextInput value={profile} placeholder="steamcommunity.com/id/…" onChange={(e) => setProfile(e.target.value)} />
              </Field>
              <Field label="word" hint={`${chars.length}/${SLOTS}`}>
                <TextInput value={word} maxLength={SLOTS} onChange={(e) => setWord(e.target.value)} />
              </Field>
              <Toggle label="only achievements I've unlocked" checked={onlyUnlocked} onChange={setOnlyUnlocked} />
              <div className="flex gap-2">
                <Button variant="primary" disabled={!profile || !!prog} onClick={scan}>
                  scan my games
                </Button>
                {prog && (
                  <Button variant="ghost" onClick={() => (stop.current = true)}>
                    stop
                  </Button>
                )}
              </div>
              {prog && <Progress value={prog.p} label={prog.s} />}
              <p className="text-[11px] leading-relaxed text-subtle">Finds achievements named after a single letter or digit (alphabet games and similar) in the games you own. Results are cached on this device for a day. The profile&apos;s game details must be public.</p>
            </div>
          </Panel>
        </div>
        <div className="min-w-0 space-y-4">
          <Panel n="02" title="achievement showcase preview">
            <div className="rounded bg-[#1b2838]/80 p-3">
              <div className="flex gap-1.5">
                {Array.from({ length: SLOTS }, (_, i) => {
                  const a = chosen[i];
                  return (
                    <div key={i} className={cn("flex h-16 w-16 items-center justify-center overflow-hidden rounded-sm bg-black/40", chars[i] && !a && chars[i] !== " " && "ring-1 ring-destructive")} title={a ? `${a.name} · ${a.game}` : chars[i] ? `no "${chars[i]}" found` : ""}>
                      {a ? (
                        // eslint-disable-next-line @next/next/no-img-element
                        <img src={a.icon} alt={a.name} className="h-full w-full" />
                      ) : (
                        <span className="font-hud text-xl text-subtle">{chars[i] ?? ""}</span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>
            {chosen.some(Boolean) && (
              <ol className="mt-3 space-y-0.5 text-xs text-muted-foreground">
                {chosen.map((a, i) => a && <li key={i}>{`${i + 1}. ${a.name}: ${a.game}${a.achieved ? "" : " (locked)"}`}</li>)}
              </ol>
            )}
          </Panel>
          <Panel n="03" title="pick per letter">
            <div className="space-y-3">
              {chars.map((c, i) =>
                c === " " ? null : (
                  <div key={i}>
                    <div className="mb-1 font-hud text-[10px] text-subtle">
                      {String(i + 1).padStart(2, "0")} · {c} · {byChar(c).length} found
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {byChar(c).map((a) => {
                        const id = `${a.appid}:${a.api}`;
                        const sel = chosen[i] && `${chosen[i]!.appid}:${chosen[i]!.api}` === id;
                        return (
                          <button key={id} onClick={() => setPickIdx((p) => ({ ...p, [i]: id }))} title={`${a.name} · ${a.game}`} className={cn("h-10 w-10 overflow-hidden rounded-sm border", sel ? "border-signal" : "border-transparent opacity-80 hover:opacity-100")}>
                            {/* eslint-disable-next-line @next/next/no-img-element */}
                            <img src={a.icon} alt="" className="h-full w-full" />
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ),
              )}
            </div>
          </Panel>
        </div>
      </div>
    </div>
  );
}
