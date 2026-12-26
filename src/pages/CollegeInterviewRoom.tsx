import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams, useSearchParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { VokeLoader } from "@/components/ui/VokeLoader";
import InterviewReport from "@/components/college/InterviewReport";
import { useInterviewCall } from "@/hooks/useInterviewCall";
import { formatSlot, roomCalls, type RoomInfo } from "@/services/interviewService";

function Video({ stream, muted, label }: { stream: MediaStream | null; muted?: boolean; label: string }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <figure className="relative aspect-video overflow-hidden rounded-xl bg-black">
      <video ref={ref} autoPlay playsInline muted={muted} className="h-full w-full object-cover" />
      <figcaption className="absolute bottom-2 left-2 rounded bg-black/60 px-2 py-0.5 text-xs text-white">
        {stream ? label : `Waiting for ${label}`}
      </figcaption>
    </figure>
  );
}

export default function CollegeInterviewRoom() {
  const { slotId = "" } = useParams();
  const [params] = useSearchParams();
  const { pathname, search } = useLocation();
  const hostKey = params.get("key") || undefined;
  const calls = useMemo(() => roomCalls(slotId, hostKey), [slotId, hostKey]);
  const [info, setInfo] = useState<RoomInfo | null>(null);
  const [error, setError] = useState("");
  const [joined, setJoined] = useState(false);
  const [notes, setNotes] = useState("");
  const notesLoaded = useRef(false);

  const load = useCallback(() =>
    calls.info().then((d) => {
      setInfo(d);
      setError("");
      if (!notesLoaded.current) {
        notesLoaded.current = true;
        setNotes(d.privateNotes || "");
      }
    }).catch((e) => setError(e.message)), [calls]);

  useEffect(() => {
    load();
    const timer = setInterval(load, 15000);
    return () => clearInterval(timer);
  }, [load]);

  const call = useInterviewCall(info?.roomId ?? null, !!info?.isHost, joined && !!info?.open, info?.notes ? calls.audio : null);

  if (!info) {
    if (!error) return <VokeLoader message="Opening interview..." />;
    return (
      <main className="mx-auto max-w-md space-y-3 p-6 text-center text-sm">
        <p className="text-destructive">{error}</p>
        <Button asChild size="sm"><Link to={`/auth?redirect=${encodeURIComponent(pathname + search)}`}>Sign in</Link></Button>
      </main>
    );
  }

  const consent = (allow: boolean) =>
    calls.consent(allow).then(load).catch((e) => toast.error(e.message));
  const other = info.isHost ? info.studentName : info.interviewerName;

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold">{info.role} interview · {info.collegeName}</h1>
        <p className="text-sm text-muted-foreground">
          {formatSlot(info.startsAt)} · {info.durationMin} minutes · {info.studentName} with {info.interviewerName}
        </p>
      </header>

      {!info.isHost && info.open && (
        <label className="flex items-start gap-2 rounded-xl border p-3 text-sm">
          <input type="checkbox" className="mt-1" checked={info.notes} onChange={(e) => consent(e.target.checked)} />
          <span>
            I allow AI notes: what is said is turned into text to help write my interview report. Video and audio are not saved.
            You can join without ticking this.
          </span>
        </label>
      )}
      {info.isHost && info.open && (
        <p className="text-sm text-muted-foreground">
          AI notes: {info.notes ? "on (the candidate allowed it)" : "off until the candidate allows it"}
        </p>
      )}

      {info.open && !joined && <Button onClick={() => setJoined(true)}>Join video call</Button>}
      {!info.open && Date.parse(info.startsAt) > Date.now() && (
        <p className="rounded-xl border p-3 text-sm">The room opens 10 minutes before the interview.</p>
      )}

      {joined && info.open && (
        <section className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            <Video stream={call.remote} label={other} />
            <Video stream={call.local} muted label="You" />
          </div>
          {call.error && <p className="text-sm text-destructive">{call.error}</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => call.toggle("audio")}>{call.muted ? "Unmute" : "Mute"}</Button>
            <Button size="sm" variant="outline" onClick={() => call.toggle("video")}>{call.cameraOff ? "Camera on" : "Camera off"}</Button>
            <Button size="sm" variant="destructive" onClick={() => setJoined(false)}>Leave</Button>
          </div>
        </section>
      )}

      {info.meetingLink && (
        <p className="text-sm">
          Video not working? <a className="underline" href={info.meetingLink} target="_blank" rel="noreferrer">Use the backup meeting link</a>
        </p>
      )}

      {info.isHost && (
        <section className="space-y-3">
          <label className="block space-y-1 text-sm font-medium">
            Your private notes (the candidate never sees these)
            <Textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={4} />
          </label>
          <InterviewReport info={info} calls={calls} notes={notes} onChange={load} />
        </section>
      )}

      {info.result && (
        <section className="space-y-2 rounded-xl border p-4 text-sm">
          <h2 className="text-base font-semibold">
            Your feedback · {info.result.decision === "select" ? "Selected" : info.result.decision === "hold" ? "On hold" : "Not selected"}
          </h2>
          <p>{info.result.summary}</p>
          {info.result.strengths.length > 0 && <><h3 className="font-medium">What went well</h3>
            <ul className="list-disc pl-5">{info.result.strengths.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
          {info.result.improvements.length > 0 && <><h3 className="font-medium">How to improve</h3>
            <ul className="list-disc pl-5">{info.result.improvements.map((s, i) => <li key={i}>{s}</li>)}</ul></>}
        </section>
      )}
    </main>
  );
}
