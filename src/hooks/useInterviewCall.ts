import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

const PART_MS = 30_000;
/** Quieter than this for a whole part means nobody spoke; Whisper invents words for silence. */
const SPEECH_LEVEL = 0.02;

const toBase64 = (blob: Blob) =>
  new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result).split(",")[1] || "");
    reader.onerror = () => reject(reader.error);
    reader.readAsDataURL(blob);
  });

/**
 * A two-person video call, browser to browser. Supabase Realtime only passes the
 * connection details, on a channel named after the booking's secret room ID.
 * With `sendNotes`, this side's own microphone is also sent out in short parts.
 */
export function useInterviewCall(
  roomId: string | null,
  isHost: boolean,
  joined: boolean,
  sendNotes: ((audio: string, mime: string, ageMs: number) => Promise<unknown>) | null,
) {
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [remote, setRemote] = useState<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const send = useRef(sendNotes);
  send.current = sendNotes;

  useEffect(() => {
    if (!joined) return;
    let stream: MediaStream | null = null;
    let stopped = false;
    navigator.mediaDevices.getUserMedia({ video: true, audio: { echoCancellation: true, noiseSuppression: true } })
      .then((s) => {
        if (stopped) return s.getTracks().forEach((t) => t.stop());
        stream = s;
        setLocal(s);
      })
      .catch(() => setError("Allow your camera and microphone, then reload the page."));
    return () => {
      stopped = true;
      stream?.getTracks().forEach((t) => t.stop());
      setLocal(null);
    };
  }, [joined]);

  useEffect(() => {
    if (!local || !roomId) return;
    let peer: RTCPeerConnection | null = null;
    let waiting: RTCIceCandidateInit[] = [];
    const me = isHost ? "host" : "guest";
    const channel = supabase.channel(`interview-${roomId}`);
    const emit = (kind: string, data?: unknown) =>
      channel.send({ type: "broadcast", event: "signal", payload: { from: me, kind, data } });

    const connect = () => {
      peer?.close();
      waiting = [];
      const pc = new RTCPeerConnection({ iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] });
      local.getTracks().forEach((t) => pc.addTrack(t, local));
      pc.onicecandidate = (e) => e.candidate && emit("ice", e.candidate.toJSON());
      pc.ontrack = (e) => setRemote(e.streams[0]);
      pc.onconnectionstatechange = () => {
        if (pc !== peer) return;
        if (pc.connectionState === "failed") setError("The video could not connect on this network. Try another network or use the meeting link.");
        if (pc.connectionState === "connected") setError("");
        if (["disconnected", "closed", "failed"].includes(pc.connectionState)) setRemote(null);
      };
      return (peer = pc);
    };

    const handle = async (from: string, kind: string, data: any) => {
      if (from === me) return;
      if (kind === "host-here" && !isHost) return void emit("ready");
      if (kind === "ready" && isHost) {
        const pc = connect();
        await pc.setLocalDescription(await pc.createOffer());
        return void emit("offer", pc.localDescription?.toJSON());
      }
      if (kind === "offer" && !isHost) {
        const pc = connect();
        await pc.setRemoteDescription(data);
        await pc.setLocalDescription(await pc.createAnswer());
        emit("answer", pc.localDescription?.toJSON());
      } else if (kind === "answer" && isHost && peer) {
        await peer.setRemoteDescription(data);
      } else if (kind === "ice") {
        if (peer?.remoteDescription) await peer.addIceCandidate(data);
        else waiting.push(data);
        return;
      } else if (kind === "bye") {
        setRemote(null);
        return;
      }
      for (const candidate of waiting.splice(0)) await peer?.addIceCandidate(candidate);
    };

    // Messages are handled one at a time so an ICE candidate never overtakes its offer.
    let queue = Promise.resolve();
    channel
      .on("broadcast", { event: "signal" }, ({ payload }) => {
        queue = queue.then(() => handle(payload.from, payload.kind, payload.data)).catch((e) => console.warn("[call]", e));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") emit(isHost ? "host-here" : "ready");
      });

    return () => {
      emit("bye");
      peer?.close();
      setRemote(null);
      supabase.removeChannel(channel);
    };
  }, [local, roomId, isHost]);

  const notesOn = !!sendNotes;
  useEffect(() => {
    if (!local || !notesOn) return;
    const audio = new MediaStream(local.getAudioTracks());
    const mime = ["audio/webm", "audio/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(audio).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    let loudest = 0;
    const meter = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      for (const v of samples) loudest = Math.max(loudest, Math.abs(v));
    }, 200);

    let recorder: MediaRecorder;
    let stopped = false;
    const record = () => {
      const started = Date.now();
      const parts: Blob[] = [];
      loudest = 0;
      recorder = new MediaRecorder(audio, { mimeType: mime, audioBitsPerSecond: 32_000 });
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = () => {
        const spoke = loudest > SPEECH_LEVEL;
        if (!stopped) record();
        if (spoke) {
          toBase64(new Blob(parts, { type: mime }))
            .then((data) => send.current?.(data, mime, Date.now() - started))
            .catch((e) => console.warn("[notes]", e.message));
        }
      };
      recorder.start();
    };
    context.resume();
    record();
    const rotate = setInterval(() => recorder.state === "recording" && recorder.stop(), PART_MS);
    return () => {
      stopped = true;
      clearInterval(rotate);
      clearInterval(meter);
      if (recorder.state === "recording") recorder.stop();
      context.close();
    };
  }, [local, notesOn]);

  const toggle = useCallback((kind: "audio" | "video") => {
    const track = local?.getTracks().find((t) => t.kind === kind);
    if (!track) return;
    track.enabled = !track.enabled;
    (kind === "audio" ? setMuted : setCameraOff)(!track.enabled);
  }, [local]);

  return { local, remote, error, muted, cameraOff, toggle };
}
