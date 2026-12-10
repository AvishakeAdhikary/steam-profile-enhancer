"use client";
import { useState } from "react";
import Link from "next/link";
import { useProfile } from "@/store/profile";
import { POINTS, SHOWCASES, levelColor, showcasePointCost, showcaseSlotsForLevel, totalXpForLevel, xpForNextLevel } from "@/lib/steam/specs";
import { Field, NumberInput, PageHeader, Panel, Slider } from "@/components/ui";
import { cn } from "@/lib/cn";

function LevelBadge({ level }: { level: number }) {
  return (
    <span className="inline-flex h-8 min-w-8 items-center justify-center rounded-full border-2 px-1 text-sm text-white" style={{ borderColor: levelColor(level) }}>
      {level}
    </span>
  );
}

const usd = (n: number) => "$" + n.toFixed(2);

export function PlannerTool() {
  const p = useProfile();
  const [cur, setCur] = useState(p.level);
  const [target, setTarget] = useState(Math.max(p.level + 10, 10));
  const [setPrice, setSetPrice] = useState(0.45);
  const xp = Math.max(0, totalXpForLevel(target) - totalXpForLevel(cur));
  const sets = Math.ceil(xp / 100);
  const slotsNow = showcaseSlotsForLevel(cur);
  const slotsThen = showcaseSlotsForLevel(target);
  const levelSlotsUsed = p.showcases.filter((s) => !s.extraSlot).length;
  const pts = p.showcases.reduce((n, s) => n + showcasePointCost(s.tier, s.extraSlot), 0);

  const mediaFull = p.showcases
    .filter((s) => SHOWCASES[s.kind].media)
    .every((s) => s.images.filter(Boolean).length >= (s.kind === "workshop" ? s.tier * 5 : s.kind === "featured" || s.kind === "guide" ? 1 : 2));
  const checks: [string, boolean, number][] = [
    ["avatar set", !!p.avatar, 10],
    ["avatar frame", !!p.frame, 8],
    ["background", !!p.background, 12],
    ["summary written", p.summary.trim().length > 0 && p.summary !== "No information given.", 6],
    ["at least one media showcase", p.showcases.some((s) => SHOWCASES[s.kind].media && s.images.some(Boolean)), 14],
    ["workshop showcase at tier 2+", p.showcases.some((s) => s.kind === "workshop" && s.tier > 1), 10],
    ["two or more showcases", p.showcases.length >= 2, 10],
    ["custom info box", p.showcases.some((s) => s.kind === "infobox" && (s.text ?? "").length > 0), 8],
    ["level 10+ (first slot)", p.level >= 10, 8],
    ["level 50+", p.level >= 50, 6],
    ["every media slot filled", p.showcases.length > 0 && mediaFull, 8],
  ];
  const score = checks.reduce((n, [, ok, w]) => n + (ok ? w : 0), 0);
  const max = checks.reduce((n, [, , w]) => n + w, 0);

  return (
    <div>
      <PageHeader n="03.2" title="Level & Points Planner" prompt="what your next showcase will cost" />
      <div className="grid gap-4 lg:grid-cols-3">
        <Panel n="01" title="level & xp">
          <div className="space-y-3">
            <div className="grid grid-cols-2 gap-2">
              <Field label="current level">
                <NumberInput value={cur} min={0} max={5000} onChange={(v) => setCur(Math.round(v))} />
              </Field>
              <Field label="target level">
                <NumberInput value={target} min={0} max={5000} onChange={(v) => setTarget(Math.round(v))} />
              </Field>
            </div>
            <div className="flex items-center gap-3">
              <LevelBadge level={cur} />
              <span className="text-subtle">→</span>
              <LevelBadge level={target} />
            </div>
            <dl className="grid grid-cols-[1fr_auto] gap-y-1 text-[13px]">
              <dt className="text-subtle">xp needed</dt>
              <dd className="text-right tabular-nums">{xp.toLocaleString()}</dd>
              <dt className="text-subtle">xp per level now</dt>
              <dd className="text-right tabular-nums">{xpForNextLevel(cur)}</dd>
              <dt className="text-subtle">badge crafts (100 xp each)</dt>
              <dd className="text-right tabular-nums">{sets.toLocaleString()}</dd>
              <dt className="text-subtle">≈ cost at card-set price</dt>
              <dd className="text-right tabular-nums">{usd(sets * setPrice)}</dd>
            </dl>
            <Slider label="avg. price of a full card set" value={setPrice} min={0.1} max={3} step={0.01} onChange={setSetPrice} format={usd} />
          </div>
        </Panel>
        <Panel n="02" title="showcase slots">
          <div className="space-y-3 text-[13px]">
            <p>
              Level <b>{cur}</b> unlocks <b>{slotsNow}</b> slot{slotsNow === 1 ? "" : "s"}; level <b>{target}</b> unlocks <b>{slotsThen}</b>.
            </p>
            <div className="flex flex-wrap gap-1">
              {Array.from({ length: Math.min(30, Math.max(slotsThen, levelSlotsUsed)) }, (_, i) => (
                <span
                  key={i}
                  className={cn("h-6 w-6 rounded border text-center text-[10px] leading-6", i < levelSlotsUsed ? "border-signal bg-signal-faint" : i < slotsNow ? "border-border-strong" : "border-dashed border-border text-subtle")}
                >
                  {i + 1}
                </span>
              ))}
            </div>
            <p className="text-[11px] text-subtle">
              The first slot opens at level 10, then one more every 10 levels. Extra slots cost {POINTS.extraShowcaseSlot.toLocaleString()} points each in the Points Shop.
            </p>
          </div>
        </Panel>
        <Panel n="03" title="points for your layout">
          <div className="space-y-2 text-[13px]">
            {!p.showcases.length && (
              <p className="text-subtle">
                No showcases in your{" "}
                <Link className="underline" href="/preview/">
                  profile preview
                </Link>{" "}
                yet.
              </p>
            )}
            {p.showcases.map((s) => (
              <div key={s.id} className="flex justify-between">
                <span>
                  {SHOWCASES[s.kind].label} {s.label ?? ""}
                  {s.tier > 1 ? ` · tier ${s.tier}` : ""}
                  {s.extraSlot ? " · extra slot" : ""}
                </span>
                <span className="tabular-nums">{showcasePointCost(s.tier, s.extraSlot).toLocaleString()}</span>
              </div>
            ))}
            <div className="flex justify-between border-t border-border pt-2 font-bold">
              <span>total</span>
              <span className="tabular-nums">{pts.toLocaleString()} pts</span>
            </div>
            <p className="text-[11px] text-subtle">
              Steam gives {POINTS.pointsPerDollar} points per $1 spent (≈ {usd(pts / POINTS.pointsPerDollar)} of purchases). Profile backgrounds cost about {POINTS.staticBackground}–{POINTS.animatedBackground} points.
            </p>
          </div>
        </Panel>
        <Panel n="04" title="profile score" className="lg:col-span-3">
          <div className="grid gap-4 md:grid-cols-[200px_1fr]">
            <div className="flex flex-col items-center justify-center">
              <div className="text-glow text-5xl font-bold text-signal">{Math.round((score / max) * 100)}</div>
              <div className="font-hud text-[10px] uppercase tracking-widest text-subtle">out of 100</div>
            </div>
            <ul className="grid gap-1 sm:grid-cols-2">
              {checks.map(([label, ok]) => (
                <li key={label} className={cn("flex items-center gap-2 text-[13px]", ok ? "text-foreground" : "text-subtle")}>
                  <span className={ok ? "text-success" : "text-subtle"}>{ok ? "✓" : "○"}</span>
                  {label}
                </li>
              ))}
            </ul>
          </div>
        </Panel>
      </div>
    </div>
  );
}
