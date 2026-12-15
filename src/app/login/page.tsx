"use client";

import { useEffect, useState } from "react";
import { useRouter } from "next/navigation";
import { Dumbbell } from "lucide-react";
import { useApp } from "@/components/AppProvider";
import { Button, ErrorText, Field, Segmented } from "@/components/ui";
import { Footer } from "@/components/Footer";

export default function LoginPage() {
  const { db, user, refresh, ready } = useApp();
  const router = useRouter();
  const [mode, setMode] = useState<"login" | "signup">("login");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [info, setInfo] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (ready && user) router.replace("/");
  }, [ready, user, router]);

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setError(null);
    setInfo(null);
    if (!email.includes("@")) return setError("Enter a valid email address.");
    if (password.length < 6) return setError("Password must be at least 6 characters.");
    setBusy(true);
    try {
      if (mode === "signup") {
        const r = await db.signUp(email.trim(), password);
        if (r.needsConfirm) {
          setInfo("Check your email to confirm your account, then log in.");
          setMode("login");
          return;
        }
      } else {
        await db.signIn(email.trim(), password);
      }
      await refresh();
      router.replace("/");
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <main className="mx-auto flex min-h-dvh max-w-md flex-col justify-center px-5 py-10">
      <div className="mb-8 flex items-center gap-3">
        <span className="flex size-14 items-center justify-center rounded-2xl bg-primary text-on-primary">
          <Dumbbell className="size-8" aria-hidden />
        </span>
        <div>
          <h1 className="text-5xl font-bold uppercase leading-none">GymPlate</h1>
          <p className="text-muted-foreground">Nutrition tracking built for lifters</p>
        </div>
      </div>

      <Segmented
        label="Account"
        value={mode}
        onChange={(v) => {
          setMode(v);
          setError(null);
        }}
        options={[
          { value: "login", label: "Log in" },
          { value: "signup", label: "Sign up" },
        ]}
      />

      <form onSubmit={submit} className="mt-5 flex flex-col gap-4" noValidate>
        <Field label="Email" type="email" autoComplete="email" inputMode="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Field
          label="Password"
          type="password"
          autoComplete={mode === "signup" ? "new-password" : "current-password"}
          value={password}
          onChange={(e) => setPassword(e.target.value)}
          hint={mode === "signup" ? "At least 6 characters." : undefined}
          required
        />
        <ErrorText>{error}</ErrorText>
        {info ? (
          <p role="status" className="rounded-xl border border-accent/50 bg-accent/10 px-3 py-2 text-sm text-accent">
            {info}
          </p>
        ) : null}
        <Button type="submit" loading={busy} className="mt-1 text-lg">
          {mode === "login" ? "Log in" : "Create account"}
        </Button>
      </form>
      {db.mode === "demo" ? (
        <p className="mt-6 text-center text-sm text-muted-foreground">Demo mode: accounts and data are stored in this browser only.</p>
      ) : null}
      <Footer />
    </main>
  );
}
