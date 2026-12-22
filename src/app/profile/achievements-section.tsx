"use client";

import { useEffect, useState } from "react";
import { useTranslations, useLocale } from "next-intl";
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card";

// ─── Types ───────────────────────────────────────────────────

interface AchievementEntry {
  id: string;
  icon: string;
  unlockedAt: string | null;
}

interface AchievementsResponse {
  data: AchievementEntry[];
  meta: { total: number; unlocked: number };
}

// ─── Component ───────────────────────────────────────────────

export function AchievementsSection() {
  const t = useTranslations("achievements");
  const locale = useLocale();
  const [achievements, setAchievements] = useState<AchievementEntry[]>([]);
  const [unlockedCount, setUnlockedCount] = useState(0);

  useEffect(() => {
    let cancelled = false;
    fetch("/api/profile/achievements")
      .then((res) => (res.ok ? res.json() : null))
      .then((json: AchievementsResponse | null) => {
        if (!json || cancelled) return;
        setAchievements(json.data);
        setUnlockedCount(json.meta.unlocked);
      })
      .catch(() => {
        // Section simply stays empty on fetch errors
      });
    return () => {
      cancelled = true;
    };
  }, []);

  if (achievements.length === 0) return null;

  return (
    <Card className="mb-8 border-primary/20">
      <CardHeader>
        <CardTitle className="flex items-baseline justify-between gap-2">
          <span>{t("sectionTitle")}</span>
          <span className="text-xs font-normal text-muted-foreground">
            {t("unlockedCount", { unlocked: unlockedCount, total: achievements.length })}
          </span>
        </CardTitle>
      </CardHeader>
      <CardContent>
        <ul className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {achievements.map((achievement) => {
            const unlocked = achievement.unlockedAt !== null;
            const stateLabel = unlocked
              ? t("unlockedLabel", {
                  date: new Date(achievement.unlockedAt!).toLocaleDateString(locale),
                })
              : t("lockedLabel");
            return (
              <li
                key={achievement.id}
                className={`rounded-lg border p-3 transition-colors ${
                  unlocked
                    ? "border-primary/30 bg-primary/5"
                    : "border-border/50 bg-muted/20 opacity-60"
                }`}
                aria-label={`${t(`${achievement.id}.name`)} — ${stateLabel}`}
              >
                <div className="mb-1 text-2xl" aria-hidden="true">
                  {unlocked ? achievement.icon : "🔒"}
                </div>
                <p className={`text-sm font-medium ${unlocked ? "" : "text-muted-foreground"}`}>
                  {t(`${achievement.id}.name`)}
                </p>
                <p className="text-xs text-muted-foreground">
                  {t(`${achievement.id}.description`)}
                </p>
                {unlocked && (
                  <p className="mt-1 text-[10px] text-primary/70">{stateLabel}</p>
                )}
              </li>
            );
          })}
        </ul>
      </CardContent>
    </Card>
  );
}
