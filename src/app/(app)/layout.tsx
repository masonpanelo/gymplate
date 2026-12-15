"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { useApp } from "@/components/AppProvider";
import { BottomNav } from "@/components/BottomNav";
import { Spinner } from "@/components/ui";
import { Footer } from "@/components/Footer";

/** Signed-in area: sends visitors to log in, and new users to onboarding until they have a profile. */
export default function AppLayout({ children }: { children: React.ReactNode }) {
  const { ready, user, profile, db } = useApp();
  const router = useRouter();

  useEffect(() => {
    if (!ready) return;
    if (!user) router.replace("/login");
    else if (!profile) router.replace("/onboarding");
  }, [ready, user, profile, router]);

  if (!ready || !user || !profile) return <Spinner />;

  return (
    <div className="mx-auto min-h-dvh max-w-md pb-nav">
      {db.mode === "demo" ? (
        <p className="bg-muted px-4 py-1 text-center text-xs text-muted-foreground">Demo mode: data is saved in this browser only.</p>
      ) : null}
      <main>{children}</main>
      <Footer />
      <BottomNav />
    </div>
  );
}
