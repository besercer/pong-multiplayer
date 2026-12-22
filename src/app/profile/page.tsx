import type { Metadata } from "next";
import { auth } from "@/lib/auth";
import { ProfileClient } from "./profile-client";
import { ProfileAuthGuard } from "./profile-auth-guard";

export const metadata: Metadata = {
  title: "Profile",
  robots: { index: false },
};

export default async function ProfilePage() {
  const session = await auth();

  if (!session?.user) {
    return <ProfileAuthGuard />;
  }

  return <ProfileClient />;
}
