"use client";

import { useState } from "react";
import { Volume2, VolumeX, Music, ChevronUp, ChevronDown } from "lucide-react";
import { useTranslations } from "next-intl";
import { useAudio } from "@/lib/audio";
import { Button } from "@/components/ui/button";

export function AudioControls() {
  const { muted, volume, musicVolume, toggleMute, setVolume, setMusicVolume } = useAudio();
  const [expanded, setExpanded] = useState(false);
  const t = useTranslations("game.audio");

  return (
    <div className="fixed bottom-4 right-4 z-50 flex flex-col items-end gap-1">
      {/* Expanded panel */}
      {expanded && (
        <div className="flex flex-col gap-3 rounded-lg border bg-card/95 p-3 shadow-lg backdrop-blur-sm">
          {/* SFX Volume */}
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Volume2 className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="w-8">{t("sfx")}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(volume * 100)}
              onChange={(e) => setVolume(Number(e.target.value) / 100)}
              className="h-1.5 w-24 cursor-pointer appearance-none rounded-full bg-muted accent-primary"
              aria-label={t("sfxVolume")}
            />
            <span className="w-8 text-right font-mono tabular-nums">{Math.round(volume * 100)}</span>
          </label>
          {/* Music Volume */}
          <label className="flex items-center gap-2 text-xs text-muted-foreground">
            <Music className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="w-8">{t("music")}</span>
            <input
              type="range"
              min={0}
              max={100}
              value={Math.round(musicVolume * 100)}
              onChange={(e) => setMusicVolume(Number(e.target.value) / 100)}
              className="h-1.5 w-24 cursor-pointer appearance-none rounded-full bg-muted accent-primary"
              aria-label={t("musicVolume")}
            />
            <span className="w-8 text-right font-mono tabular-nums">{Math.round(musicVolume * 100)}</span>
          </label>
        </div>
      )}

      {/* Main buttons */}
      <div className="flex items-center gap-1">
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full bg-card/80 shadow backdrop-blur-sm"
          onClick={() => setExpanded(!expanded)}
          aria-label={expanded ? t("collapse") : t("expand")}
        >
          {expanded ? (
            <ChevronDown className="h-4 w-4" aria-hidden="true" />
          ) : (
            <ChevronUp className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
        <Button
          variant="ghost"
          size="icon"
          className="h-8 w-8 rounded-full bg-card/80 shadow backdrop-blur-sm"
          onClick={toggleMute}
          aria-label={muted ? t("unmute") : t("mute")}
        >
          {muted ? (
            <VolumeX className="h-4 w-4" aria-hidden="true" />
          ) : (
            <Volume2 className="h-4 w-4" aria-hidden="true" />
          )}
        </Button>
      </div>
    </div>
  );
}
