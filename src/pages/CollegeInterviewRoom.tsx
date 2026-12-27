import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useLocation, useParams } from "react-router-dom";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Textarea } from "@/components/ui/textarea";
import { VokeLoader } from "@/components/ui/VokeLoader";
import CandidateProfile from "@/components/college/CandidateProfile";
import InterviewTimer from "@/components/college/InterviewTimer";
import InterviewTools from "@/components/college/InterviewTools";
import MyScores from "@/components/college/MyScores";
import DeviceCheck from "@/components/college/DeviceCheck";
import InterviewReport from "@/components/college/InterviewReport";
import { useInterviewCall } from "@/hooks/useInterviewCall";
import { formatSlot, roomCalls, type RoomInfo } from "@/services/interviewService";

function Video({ stream, muted, label, screen }: { stream: MediaStream | null; muted?: boolean; label: string; screen?: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <figure className={`relative aspect-video overflow-hidden rounded-xl bg-black ${screen ? "md:col-span-2" : ""}`}>
      <video ref={ref} autoPlay playsInline muted={muted} className={`h-full w-full ${screen ? "object-contain" : "object-cover"}`} />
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
        savedNotes.current = d.privateNotes || "";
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
    if (call.ended || info?.ended) setJoined(false);
  }, [call.ended, info?.ended]);
  useEffect(() => {
    if (call.ended) load();
  }, [call.ended, load]);

  const { loadCode, changeCode, code } = call;
  const savedCode = useRef<string | null>(null);
  useEffect(() => {
    if (!info || savedCode.current !== null) return;
    savedCode.current = info.code || "";
    loadCode(info.code || "", info.codeLanguage || "python");
  }, [info, loadCode]);
  // Whoever typed last saves it; the others already have the same text on screen.
  const typed = useRef(false);
  const writeCode = useCallback((text: string, language: string) => {
    typed.current = true;
    changeCode(text, language);
  }, [changeCode]);
  useEffect(() => {
    if (!typed.current) return;
    const timer = setTimeout(() => {
      typed.current = false;
      calls.code(code.text, code.language).catch((e) => toast.error(`Code not saved: ${e.message}`));
    }, 3000);
    return () => clearTimeout(timer);
  }, [code, calls]);
  const chat = (text: string) => {
    call.sendChat(text);
    calls.chat(text).catch((e) => console.warn("[chat]", e.message));
  };

  // Notes save themselves a moment after the interviewer stops typing.
  const savedNotes = useRef("");
  const isHost = !!info?.isHost;
  useEffect(() => {
    if (!isHost || !notesLoaded.current || notes === savedNotes.current) return;
    const timer = setTimeout(() => {
      calls.note(notes).then(() => { savedNotes.current = notes; }).catch((e) => toast.error(`Notes not saved: ${e.message}`));
    }, 2000);
    return () => clearTimeout(timer);
  }, [notes, isHost, calls]);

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

  // The server starts the report by itself once the last part of the recording has had time to arrive.
  const endInterview = async (reopen = false) => {
    if (!reopen && !window.confirm("End the interview for everyone?")) return;
    try {
      await calls.end(reopen);
      if (!reopen) {
        call.end();
        setJoined(false);
      }
      await load();
    } catch (e) {
      toast.error((e as Error).message);
    }
  };
  const past = Date.now() > Date.parse(info.startsAt) + info.durationMin * 60_000;
  const over = info.ended || (past && !info.open);

  return (
    <main className="mx-auto max-w-5xl space-y-4 p-4 sm:p-6">
      <header>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <h1 className="text-xl font-bold">{info.role} interview · {info.collegeName}</h1>
          {info.open && <InterviewTimer startsAt={info.startsAt} durationMin={info.durationMin} />}
        </div>
        <p className="text-sm text-muted-foreground">
          {formatSlot(info.startsAt)} · {info.durationMin} minutes · {info.studentName} with {info.interviewerName}
        </p>
      </header>

      {info.isHost && <CandidateProfile calls={calls} />}

      {info.open && !joined && (
        <p className="rounded-xl border p-3 text-sm">
          This interview is recorded, and its video and sound are analysed by AI to write a report.
          {!info.isHost && " By joining you agree to this."}
        </p>
      )}

      {!over && !joined && <DeviceCheck />}
      {info.open && !joined && <Button onClick={join}>Join video call</Button>}

      {over && !info.isHost && !info.result && (
        <p className="rounded-xl border p-4 text-sm">
          <b>{info.notes ? "Interview ended. Thank you!" : "This interview is over."}</b><br />
          {info.notes
            ? "Your interviewer is preparing your feedback. It will appear on this page and on your Voke dashboard."
            : "It looks like you did not join. Please contact your college."}
        </p>
      )}
      {info.ended && info.isHost && !info.report && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-xl border p-4 text-sm">
          <p><b>Interview ended.</b> The report starts by itself in about two minutes. You can close this page.</p>
          {info.analysis !== "running" && <Button size="sm" variant="ghost" onClick={() => endInterview(true)}>Ended by mistake? Reopen</Button>}
        </div>
      )}
      {!joined && call.pending > 0 && (
        <p role="status" className="rounded-xl border border-primary/40 bg-primary/5 p-3 text-sm font-medium">
          Saving your recording. Please keep this page open...
        </p>
      )}
      {call.lostParts > 0 && (
        <p role="alert" className="text-sm text-destructive">Part of the recording could not be saved because of the connection.</p>
      )}
      {!info.open && Date.parse(info.startsAt) > Date.now() && (
        <p className="rounded-xl border p-3 text-sm">The room opens 10 minutes before the interview.</p>
      )}

      {joined && info.open && (
        <section className="space-y-3">
          <div className="grid gap-3 md:grid-cols-2">
            {call.people.map((p) => (
              <Video key={p.id} stream={p.stream} screen={p.sharing} label={`${p.name}${p.host ? " (interviewer)" : ""}${p.sharing ? " · sharing screen" : ""}`} />
            ))}
            <Video stream={call.local} muted label="You" />
          </div>
          {!call.people.length && <p className="text-sm text-muted-foreground">Waiting for others to join...</p>}
          {call.error && <p className="text-sm text-destructive">{call.error}</p>}
          {call.sharing && <p className="text-sm font-medium text-primary">Others now see your screen instead of your camera.</p>}
          <div className="flex flex-wrap gap-2">
            <Button size="sm" variant="outline" onClick={() => call.toggle("audio")}>{call.muted ? "Unmute" : "Mute"}</Button>
            <Button size="sm" variant="outline" onClick={() => call.toggle("video")}>{call.cameraOff ? "Camera on" : "Camera off"}</Button>
            {!!navigator.mediaDevices?.getDisplayMedia && (
              <Button size="sm" variant={call.sharing ? "default" : "outline"} onClick={call.toggleShare}>{call.sharing ? "Stop sharing" : "Share screen"}</Button>
            )}
            <Button size="sm" variant="destructive" onClick={() => setJoined(false)}>Leave</Button>
            {info.isHost && <Button size="sm" onClick={() => endInterview()}>End interview and make report</Button>}
          </div>
          <InterviewTools messages={call.messages} onChat={chat} code={code} onCode={writeCode} />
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
          {!joined && !!info.code?.trim() && (
            <details className="rounded-xl border p-4 text-sm">
              <summary className="cursor-pointer font-medium">Code written in the interview ({info.codeLanguage})</summary>
              <pre className="mt-2 overflow-x-auto whitespace-pre text-xs">{info.code}</pre>
            </details>
          )}
          <MyScores info={info} calls={calls} onChange={load} />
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
