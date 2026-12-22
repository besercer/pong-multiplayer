import type { MapTheme } from "@/types/game";

/**
 * Map themes with their preview thumbnails (`/themes/[value].png`) and
 * i18n label keys (namespace `lobby.create`). Shared by the create-room
 * dialog and the landing page arena wall.
 */
export const THEME_PREVIEWS: { value: MapTheme; labelKey: string }[] = [
  { value: "classic", labelKey: "themeClassic" },
  { value: "tennis", labelKey: "themeTennis" },
  { value: "hockey", labelKey: "themeHockey" },
  { value: "table-tennis", labelKey: "themeTableTennis" },
  { value: "playground", labelKey: "themePlayground" },
  { value: "party", labelKey: "themeParty" },
  { value: "space", labelKey: "themeSpace" },
];
