import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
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
  const { pathname, search } = useLocation();
  const calls = useMemo(() => roomCalls(slotId), [slotId]);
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

  const recording = !!info?.notes && !info.isHost;
  const call = useInterviewCall(
    info?.roomId ?? null, !!info?.isHost, info?.myName || "", joined && !!info?.open,
    info?.notes ? calls.audio : null, recording ? calls.saveVideo : null,
  );
  useEffect(() => {
    if (call.ended) setJoined(false);
  }, [call.ended]);

  if (!info) {
    if (!error) return <VokeLoader message="Opening interview..." />;
    return (
      <main className="mx-auto max-w-md space-y-3 p-6 text-center text-sm">
        <p className="text-destructive">{error}</p>
        <Button asChild size="sm"><Link to={`/auth?redirect=${encodeURIComponent(pathname + search)}`}>Sign in</Link></Button>
      </main>
    );
  }

  // Joining is the candidate's agreement to the notice above the button.
  const join = async () => {
    try {
      if (!info.isHost) await calls.consent(true);
      setJoined(true);
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };

  const endInterview = () => {
    call.end();
    setJoined(false);
    toast.info("Waiting for the recording to finish uploading...");
    // The candidate's last part needs a moment to arrive before the AI starts watching.
    setTimeout(() => calls.analyse(notes).then(load).catch((e) => toast.error(e.message)), 30000);
  };

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <header>
        <h1 className="text-xl font-bold">{info.role} interview · {info.collegeName}</h1>
        <p className="text-sm text-muted-foreground">
          {formatSlot(info.startsAt)} · {info.durationMin} minutes · {info.studentName} with {info.interviewerName}
        </p>
      </header>

      {info.open && !joined && (
        <p className="rounded-xl border p-3 text-sm">
          This interview is recorded, and its video and sound are analysed by AI to write a report.
          {!info.isHost && " By joining you agree to this."}
        </p>
      )}

      {info.open && !joined && <Button onClick={join}>Join video call</Button>}
      {!info.open && Date.parse(info.startsAt) > Date.now() && (
        <p className="rounded-xl border p-3 text-sm">The room opens 10 minutes before the interview.</p>
      )}

      {joined && info.open && (
        <section className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            {call.people.map((p) => (
              <Video key={p.id} stream={p.stream} label={`${p.name}${p.host ? " (interviewer)" : ""}`} />
            ))}
            <Video stream={call.local} muted label="You" />
          </div>
          {!call.people.length && <p className="text-sm text-muted-foreground">Waiting for others to join...</p>}
          {call.error && <p className="text-sm text-destructive">{call.error}</p>}
          <div className="flex gap-2">
            <Button size="sm" variant="outline" onClick={() => call.toggle("audio")}>{call.muted ? "Unmute" : "Mute"}</Button>
            <Button size="sm" variant="outline" onClick={() => call.toggle("video")}>{call.cameraOff ? "Camera on" : "Camera off"}</Button>
            <Button size="sm" variant="destructive" onClick={() => setJoined(false)}>Leave</Button>
            {info.isHost && <Button size="sm" onClick={endInterview}>End interview and make report</Button>}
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
          {!!info.otherNotes?.length && info.otherNotes.map((n) => (
            <p key={n.author} className="rounded-lg border p-2 text-sm"><b>{n.author}:</b> {n.text}</p>
          ))}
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
