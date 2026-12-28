import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useParams } from "react-router-dom";
import { toast } from "sonner";
import { LogOut, Mic, MicOff, MonitorUp, MonitorX, PhoneOff, Video as Camera, VideoOff, type LucideIcon } from "lucide-react";
import WrongAccount from "@/components/college/WrongAccount";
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

function Video({ stream, muted, label, screen, off, className = "" }: {
  stream: MediaStream | null; muted?: boolean; label: string; screen?: boolean; off?: boolean; className?: string;
}) {
  const ref = useRef<HTMLVideoElement>(null);
  useEffect(() => {
    if (ref.current) ref.current.srcObject = stream;
  }, [stream]);
  return (
    <figure className={`relative overflow-hidden rounded-xl bg-neutral-800 ring-1 ring-white/10 ${className}`}>
      <video ref={ref} autoPlay playsInline muted={muted} className={`h-full w-full ${screen ? "object-contain" : "object-cover"}`} />
      {(!stream || off) && (
        <div className="absolute inset-0 flex items-center justify-center bg-neutral-800">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-voke-500 text-xl font-semibold uppercase text-white">{label[0]}</span>
        </div>
      )}
      <figcaption className="absolute bottom-2 left-2 max-w-[90%] truncate rounded-md bg-black/60 px-2 py-0.5 text-xs text-white">
        {stream ? label : `Connecting ${label}...`}
      </figcaption>
    </figure>
  );
}

/** A round button in the call bar, with its name under it on wider screens. */
function CallButton({ icon: Icon, label, onClick, tone = "" }: { icon: LucideIcon; label: string; onClick: () => void; tone?: string }) {
  return (
    <button type="button" aria-label={label} title={label} onClick={onClick} className="group flex w-14 flex-col items-center gap-1 text-[11px] text-neutral-300 focus-visible:outline-none sm:w-[74px]">
      <span className={`flex h-11 w-11 items-center justify-center rounded-full transition-colors group-focus-visible:ring-2 group-focus-visible:ring-white ${tone || "bg-white/10 text-white hover:bg-white/20"}`}>
        <Icon className="h-5 w-5" />
      </span>
      <span className="hidden whitespace-nowrap sm:block">{label.split(" and ")[0]}</span>
    </button>
  );
}
const RED = "bg-red-600 text-white hover:bg-red-500";

export default function CollegeInterviewRoom() {
  const { slotId = "" } = useParams();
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
    recording ? calls.saveVideo : null,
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
    return <WrongAccount message={error} onRetry={load} />;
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
    <main className="mx-auto max-w-6xl space-y-4 p-4 sm:p-6">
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
          <p><b>Interview ended.</b> The report is usually ready in a few minutes. You can close this page.</p>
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
          <div className="overflow-hidden rounded-2xl bg-neutral-950 shadow-xl">
            <div className="relative p-2 sm:p-3">
              <div className={`grid min-h-[56vh] gap-2 sm:gap-3 ${call.people.some((p) => p.sharing) ? "" : "auto-rows-fr"} ${call.people.length > 1 ? "sm:grid-cols-2" : ""}`}>
                {call.people.map((p) => (
                  <Video key={p.id} stream={p.stream} screen={p.sharing} className={p.sharing ? "order-first h-[56vh] sm:col-span-2" : call.people.some((o) => o.sharing) ? "h-36" : "min-h-48"}
                    label={`${p.name}${p.host ? " (interviewer)" : ""}${p.sharing ? " · sharing screen" : ""}`} />
                ))}
                {!call.people.length && (
                  <div className="flex flex-col items-center justify-center gap-3 rounded-xl bg-neutral-900 p-6 text-center text-neutral-300">
                    <span className="h-3 w-3 animate-pulse rounded-full bg-voke-400" />
                    <p className="text-lg font-medium text-white">Waiting for others to join...</p>
                    <p className="text-sm">You are in the room. Keep this page open.</p>
                  </div>
                )}
              </div>
              <Video stream={call.local} muted off={call.cameraOff && !call.sharing} label={call.muted ? "You · muted" : "You"}
                className="!absolute bottom-5 right-5 z-10 aspect-video w-28 shadow-2xl sm:w-52" />
              <span className="absolute left-5 top-5 z-10 flex items-center gap-1.5 rounded-full bg-black/60 px-2.5 py-1 text-xs font-medium text-white">
                <span className="h-2 w-2 animate-pulse rounded-full bg-red-500" />Recorded
              </span>
            </div>
            {call.sharing && <p className="bg-voke-500/20 px-4 py-2 text-center text-sm text-white">Others now see your screen instead of your camera.</p>}
            {call.error && <p role="alert" className="bg-red-500/20 px-4 py-2 text-center text-sm text-red-200">{call.error}</p>}
            <div className="flex flex-wrap items-start justify-center gap-1 border-t border-white/10 px-2 py-3 sm:gap-2">
              <CallButton icon={call.muted ? MicOff : Mic} label={call.muted ? "Unmute" : "Mute"} tone={call.muted ? RED : ""} onClick={() => call.toggle("audio")} />
              <CallButton icon={call.cameraOff ? VideoOff : Camera} label={call.cameraOff ? "Camera on" : "Camera off"} tone={call.cameraOff ? RED : ""} onClick={() => call.toggle("video")} />
              {!!navigator.mediaDevices?.getDisplayMedia && (
                <CallButton icon={call.sharing ? MonitorX : MonitorUp} label={call.sharing ? "Stop sharing" : "Share screen"} tone={call.sharing ? "bg-voke-500 text-white" : ""} onClick={call.toggleShare} />
              )}
              <CallButton icon={LogOut} label="Leave" tone={info.isHost ? "" : RED} onClick={() => setJoined(false)} />
              {info.isHost && <CallButton icon={PhoneOff} label="End interview and make report" tone={RED} onClick={() => endInterview()} />}
            </div>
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
