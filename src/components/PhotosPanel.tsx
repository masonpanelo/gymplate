"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import imageCompression from "browser-image-compression";
import { Camera, Trash2 } from "lucide-react";
import { useApp, useProfile } from "./AppProvider";
import { Button, Card, Empty, ErrorText, Field, IconButton, Segmented, SelectField, Spinner, cx } from "./ui";
import { totals, weightTrend } from "@/lib/calc";
import { addDays, shortDate, today } from "@/lib/dates";
import type { FoodLog, Phase, Photo, WeighIn } from "@/lib/types";

type Pose = Photo["pose"];
const PHASE_NAME = { bulk: "Bulk", cut: "Cut", maintain: "Maintain" } as const;

/** Progress photos by phase (advancement): upload, browse by phase, compare two dates with weight and intake context. */
export function PhotosPanel() {
  const { db } = useApp();
  const profile = useProfile();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [phases, setPhases] = useState<Phase[]>([]);
  const [urls, setUrls] = useState<Record<string, string>>({});
  const [weighIns, setWeighIns] = useState<WeighIn[]>([]);
  const [loading, setLoading] = useState(true);
  const [pose, setPose] = useState<Pose>("front");
  const [date, setDate] = useState(today());
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [view, setView] = useState<"compare" | "all">("compare");
  const [a, setA] = useState<string>("");
  const [b, setB] = useState<string>("");

  const load = useCallback(async () => {
    const [p, ph, w] = await Promise.all([
      db.list<Photo>("photos", { order: ["taken_on", "asc"] }),
      db.list<Phase>("phases", { order: ["start_date", "asc"] }),
      db.list<WeighIn>("weigh_ins", { order: ["weigh_date", "asc"] }),
    ]);
    setPhotos(p);
    setPhases(ph);
    setWeighIns(w);
    const u: Record<string, string> = {};
    await Promise.all(p.map(async (x) => (u[x.id] = await db.photoUrl(x.storage_path).catch(() => ""))));
    setUrls(u);
    setLoading(false);
  }, [db]);
  useEffect(() => {
    load();
  }, [load]);

  const posePhotos = photos.filter((p) => p.pose === pose);
  useEffect(() => {
    setA(posePhotos[0]?.id ?? "");
    setB(posePhotos.at(-1)?.id ?? "");
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [pose, photos]);

  const phaseFor = (d: string) => [...phases].reverse().find((p) => p.start_date <= d && (!p.end_date || p.end_date >= d)) ?? null;

  async function upload(e: React.FormEvent) {
    e.preventDefault();
    if (!file) return setError("Choose a photo first.");
    if (!file.type.startsWith("image/")) return setError("That file isn't an image.");
    setBusy(true);
    setError(null);
    try {
      // Compress in the browser to ≤ 1 MB / 1600 px before upload (keeps us well inside Supabase's free storage).
      const small = await imageCompression(file, { maxSizeMB: 1, maxWidthOrHeight: 1600, fileType: "image/jpeg", useWebWorker: true });
      const path = await db.uploadPhoto(small, profile.userId);
      await db.insert<Photo>("photos", { taken_on: date, pose, phase_id: phaseFor(date)?.id ?? null, storage_path: path });
      setFile(null);
      (document.getElementById("photo-file") as HTMLInputElement | null)?.form?.reset();
      await load();
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setBusy(false);
    }
  }

  async function remove(p: Photo) {
    await db.deletePhoto(p.storage_path);
    await db.remove("photos", p.id);
    load();
  }

  if (loading) return <Spinner />;

  const pa = posePhotos.find((p) => p.id === a);
  const pb = posePhotos.find((p) => p.id === b);

  return (
    <div className="flex flex-col gap-4">
      <Segmented
        label="Pose"
        value={pose}
        onChange={setPose}
        options={[
          { value: "front", label: "Front" },
          { value: "side", label: "Side" },
          { value: "back", label: "Back" },
        ]}
      />

      {posePhotos.length >= 2 ? (
        <Segmented
          label="View"
          value={view}
          onChange={setView}
          options={[
            { value: "compare", label: "Compare" },
            { value: "all", label: "By phase" },
          ]}
        />
      ) : null}

      {posePhotos.length === 0 ? (
        <Empty icon={<Camera className="size-10" />} title={`No ${pose} photos yet`} body="Take photos in the same spot and lighting every 2–4 weeks. GymPlate pairs each one with your trend weight and average intake." />
      ) : view === "compare" && posePhotos.length >= 2 ? (
        <Card>
          <div className="grid grid-cols-2 gap-3">
            {[
              { id: a, set: setA, photo: pa, label: "Before" },
              { id: b, set: setB, photo: pb, label: "After" },
            ].map(({ id, set, photo, label }) => (
              <div key={label} className="flex flex-col gap-2">
                <SelectField label={label} value={id} onChange={(e) => set(e.target.value)} options={posePhotos.map((p) => ({ value: p.id, label: shortDate(p.taken_on) }))} />
                {photo ? <PhotoImg url={urls[photo.id]} alt={`${pose} progress photo from ${shortDate(photo.taken_on)}`} /> : null}
                {photo ? <PhotoStats photo={photo} weighIns={weighIns} phase={phases.find((p) => p.id === photo.phase_id) ?? null} /> : null}
              </div>
            ))}
          </div>
          {pa && pb ? <CompareSummary a={pa} b={pb} weighIns={weighIns} /> : null}
        </Card>
      ) : (
        groupByPhase(posePhotos, phases).map(({ phase, items }) => (
          <Card key={phase?.id ?? "none"}>
            <h2 className="mb-2 text-xl font-bold uppercase">
              {phase ? `${PHASE_NAME[phase.type]} · from ${shortDate(phase.start_date)}${phase.end_date ? ` to ${shortDate(phase.end_date)}` : ""}` : "No phase"}
            </h2>
            <ul className="grid grid-cols-3 gap-2">
              {items.map((p) => (
                <li key={p.id} className="relative">
                  <PhotoImg url={urls[p.id]} alt={`${pose} photo from ${shortDate(p.taken_on)}`} />
                  <div className="mt-1 flex items-center justify-between">
                    <span className="text-xs text-muted-foreground">{shortDate(p.taken_on)}</span>
                    <IconButton label={`Delete photo from ${shortDate(p.taken_on)}`} className="size-9" onClick={() => remove(p)}>
                      <Trash2 className="size-4" aria-hidden />
                    </IconButton>
                  </div>
                </li>
              ))}
            </ul>
          </Card>
        ))
      )}

      <Card>
        <h2 className="mb-2 text-2xl font-bold uppercase">Add photo</h2>
        <form onSubmit={upload} className="flex flex-col gap-3" noValidate>
          <div>
            <label htmlFor="photo-file" className="mb-1 block text-sm font-medium text-muted-foreground">
              Photo ({pose})
            </label>
            <input
              id="photo-file"
              type="file"
              accept="image/*"
              onChange={(e) => setFile(e.target.files?.[0] ?? null)}
              className="block w-full cursor-pointer rounded-xl border border-border bg-surface text-sm file:mr-3 file:min-h-11 file:cursor-pointer file:border-0 file:bg-muted file:px-4 file:font-semibold file:text-foreground"
            />
          </div>
          <Field label="Date taken" type="date" max={today()} value={date} onChange={(e) => setDate(e.target.value)} hint={phaseFor(date) ? `Filed under your ${PHASE_NAME[phaseFor(date)!.type].toLowerCase()} phase` : undefined} />
          <ErrorText>{error}</ErrorText>
          <Button type="submit" loading={busy}>
            <Camera className="size-5" aria-hidden /> Upload {pose} photo
          </Button>
          <p className="text-xs text-muted-foreground">Photos are compressed to under 1 MB and stored privately. Only you can see them.</p>
        </form>
      </Card>
    </div>
  );
}

function PhotoImg({ url, alt }: { url?: string; alt: string }) {
  return (
    <div className="aspect-[3/4] overflow-hidden rounded-xl bg-muted">
      {/* eslint-disable-next-line @next/next/no-img-element */}
      {url ? <img src={url} alt={alt} loading="lazy" className="size-full object-cover" /> : null}
    </div>
  );
}

function trendOn(weighIns: WeighIn[], d: string) {
  const t = weightTrend(weighIns.filter((w) => w.weigh_date <= d));
  return t.at(-1)?.trend ?? null;
}

function PhotoStats({ photo, weighIns, phase }: { photo: Photo; weighIns: WeighIn[]; phase: Phase | null }) {
  const tw = trendOn(weighIns, photo.taken_on);
  return (
    <p className="tabular text-sm text-muted-foreground">
      {tw ? `${tw} lb trend` : "No weight"}
      {phase ? ` · ${PHASE_NAME[phase.type]}` : ""}
    </p>
  );
}

function CompareSummary({ a, b, weighIns }: { a: Photo; b: Photo; weighIns: WeighIn[] }) {
  const { db } = useApp();
  const [avg, setAvg] = useState<number | null>(null);
  const [from, to] = a.taken_on <= b.taken_on ? [a.taken_on, b.taken_on] : [b.taken_on, a.taken_on];
  useEffect(() => {
    if (from === to) return setAvg(null);
    db.list<FoodLog>("food_logs", { gte: ["log_date", from], lte: ["log_date", addDays(to, -1)] }).then((logs) => {
      const days = new Set(logs.map((l) => l.log_date)).size;
      setAvg(days ? Math.round(totals(logs).calories / days) : null);
    });
  }, [db, from, to]);
  const wa = trendOn(weighIns, from);
  const wb = trendOn(weighIns, to);
  const days = useMemo(() => Math.round((new Date(to).getTime() - new Date(from).getTime()) / 86400000), [from, to]);
  if (from === to) return null;
  const change = wa !== null && wb !== null ? Math.round((wb - wa) * 10) / 10 : null;
  return (
    <div className="mt-3 grid grid-cols-3 gap-2 rounded-xl bg-background p-3 text-center">
      <div>
        <p className="tabular font-heading text-2xl font-bold">{days}</p>
        <p className="text-xs text-muted-foreground">days apart</p>
      </div>
      <div>
        <p className={cx("tabular font-heading text-2xl font-bold")}>{change === null ? "—" : `${change > 0 ? "+" : ""}${change}`}</p>
        <p className="text-xs text-muted-foreground">lb trend change</p>
      </div>
      <div>
        <p className="tabular font-heading text-2xl font-bold">{avg?.toLocaleString() ?? "—"}</p>
        <p className="text-xs text-muted-foreground">avg kcal/day</p>
      </div>
    </div>
  );
}

function groupByPhase(photos: Photo[], phases: Phase[]) {
  const groups = new Map<string, { phase: Phase | null; items: Photo[] }>();
  for (const p of photos) {
    const ph = phases.find((x) => x.id === p.phase_id) ?? null;
    const k = ph?.id ?? "none";
    if (!groups.has(k)) groups.set(k, { phase: ph, items: [] });
    groups.get(k)!.items.push(p);
  }
  return [...groups.values()].reverse();
}
