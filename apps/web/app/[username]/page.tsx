import { notFound } from "next/navigation";
import { getPublicProfile } from "../public-profile-data";
import CountdownProfile from "./profile";
export const dynamic = "force-dynamic";
export async function generateMetadata({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params,
    profile = await getPublicProfile(username);
  const title = profile
    ? `${profile.name || profile.username} · Moments to keep`
    : "Routine Builder";
  return {
    title,
    description: "Public moments shared with you, from Routine Builder.",
    openGraph: {
      title,
      images: [{ url: `/api/og/${username}`, width: 1200, height: 630 }],
    },
  };
}
export default async function Page({
  params,
}: {
  params: Promise<{ username: string }>;
}) {
  const { username } = await params,
    profile = await getPublicProfile(username);
  if (!profile) notFound();
  return <CountdownProfile profile={profile} initialNow={new Date().toISOString()} />;
}
