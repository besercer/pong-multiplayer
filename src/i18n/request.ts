import { getRequestConfig } from "next-intl/server";
import { cookies, headers } from "next/headers";
import { locales, type Locale } from "./config";

export default getRequestConfig(async () => {
  const cookieStore = await cookies();
  const localeCookie = cookieStore.get("locale")?.value;

  // 1. Cookie preference
  if (localeCookie && locales.includes(localeCookie as Locale)) {
    return {
      locale: localeCookie,
      messages: (await import(`../messages/${localeCookie}.json`)).default,
    };
  }

  // 2. Accept-Language header
  const headerStore = await headers();
  const acceptLang = headerStore.get("accept-language") ?? "";
  const browserLocale = acceptLang.startsWith("de") ? "de" : "en";

  return {
    locale: browserLocale,
    messages: (await import(`../messages/${browserLocale}.json`)).default,
  };
});
