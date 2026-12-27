import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/integrations/supabase/client";

export interface Person { id: string; name: string; host: boolean; stream: MediaStream | null; sharing?: boolean }
export interface ChatMessage { id: string; name: string; text: string }
/** `rev` goes up with every change, so an older copy never replaces a newer one. */
export interface SharedCode { text: string; language: string; rev: number }

const PART_MS = 30_000;
const VIDEO_PART_MS = 120_000;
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
 * A video call between the candidate and up to five interviewers, browser to browser
 * (every pair is connected directly). Supabase Realtime only passes the
 * connection details, on a channel named after the booking's secret room ID.
 * With `sendNotes`, this side's own microphone is also sent out in short parts.
 */
export function useInterviewCall(
  roomId: string | null,
  isHost: boolean,
  myName: string,
  joined: boolean,
  sendNotes: ((audio: string, mime: string, ageMs: number) => Promise<unknown>) | null,
  saveVideo: ((part: Blob, mime: string) => Promise<unknown>) | null = null,
) {
  const [ended, setEnded] = useState(false);
  const channelRef = useRef<ReturnType<typeof supabase.channel> | null>(null);
  const video = useRef(saveVideo);
  video.current = saveVideo;
  // Parts are uploaded one after another, so their numbers follow the order they were recorded in.
  const uploads = useRef(Promise.resolve());
  const [pending, setPending] = useState(0);
  const [lostParts, setLostParts] = useState(0);
  const [local, setLocal] = useState<MediaStream | null>(null);
  const [people, setPeople] = useState<Person[]>([]);
  const [error, setError] = useState("");
  const [messages, setMessages] = useState<ChatMessage[]>([]);
  const chat = useRef<ChatMessage[]>([]);
  const addChat = useCallback((added: ChatMessage[]) => {
    const fresh = added.filter((m) => m?.id && !chat.current.some((old) => old.id === m.id));
    if (fresh.length) setMessages(chat.current = [...chat.current, ...fresh].slice(-300));
  }, []);
  const [code, setCodeState] = useState<SharedCode>({ text: "", language: "python", rev: 0 });
  const codeRef = useRef(code);
  const applyCode = useCallback((next: SharedCode) => setCodeState(codeRef.current = next), []);
  const [sharing, setSharing] = useState(false);
  const screen = useRef<MediaStreamTrack | null>(null);
  const peersRef = useRef(new Map<string, { pc: RTCPeerConnection }>());
  const emitRef = useRef<((kind: string, data?: unknown) => unknown) | null>(null);
  const [muted, setMuted] = useState(false);
  const [cameraOff, setCameraOff] = useState(false);
  const send = useRef(sendNotes);
  send.current = sendNotes;

  useEffect(() => {
    if (!joined) return;
    setEnded(false);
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
    const me = crypto.randomUUID();
    const peers = new Map<string, { pc: RTCPeerConnection; waiting: RTCIceCandidateInit[] }>();
    peersRef.current = peers;
    const channel = supabase.channel(`interview-${roomId}`);
    channelRef.current = channel;
    const emit = (kind: string, to?: string, data?: unknown) =>
      channel.send({ type: "broadcast", event: "signal", payload: { from: me, to, kind, data, name: myName, host: isHost, sharing: !!screen.current } });
    emitRef.current = (kind, data) => emit(kind, undefined, data);

    const update = (id: string, change: Partial<Person> | null) =>
      setPeople((list) => {
        if (!change) return list.filter((p) => p.id !== id);
        const old = list.find((p) => p.id === id);
        const next = { id, name: "", host: false, stream: null, ...old, ...change };
        return old ? list.map((p) => (p.id === id ? next : p)) : [...list, next];
      });

    const drop = (id: string) => {
      peers.get(id)?.pc.close();
      peers.delete(id);
      update(id, null);
    };

    const connect = (id: string) => {
      peers.get(id)?.pc.close();
      const pc = new RTCPeerConnection({ iceServers: [{ urls: ["stun:stun.l.google.com:19302", "stun:stun.cloudflare.com:3478"] }] });
      const peer = { pc, waiting: [] as RTCIceCandidateInit[] };
      peers.set(id, peer);
      // Someone who joins while a screen is shared gets the screen straight away.
      local.getTracks().forEach((t) => pc.addTrack(t.kind === "video" && screen.current ? screen.current : t, local));
      pc.onicecandidate = (e) => e.candidate && emit("ice", id, e.candidate.toJSON());
      pc.ontrack = (e) => update(id, { stream: e.streams[0] });
      pc.onconnectionstatechange = () => {
        if (peers.get(id)?.pc !== pc) return;
        if (pc.connectionState === "failed") setError("Video could not connect to someone on this network. Try another network or use the meeting link.");
        if (pc.connectionState === "connected") setError("");
        if (pc.connectionState === "failed" || pc.connectionState === "closed") drop(id);
        // A tab that vanished without saying goodbye is removed unless it comes back.
        if (pc.connectionState === "disconnected") {
          setTimeout(() => peers.get(id)?.pc === pc && pc.connectionState === "disconnected" && drop(id), 8000);
        }
      };
      return peer;
    };

    const handle = async ({ from, to, kind, data, name, host, sharing: theirs }: any) => {
      if (from === me || (to && to !== me)) return;
      if (kind === "end") return void (!isHost && setEnded(true));
      if (kind === "bye") return drop(from);
      if (kind === "share") return void (peers.has(from) && update(from, { sharing: !!theirs }));
      if (kind === "chat") return addChat([{ id: String(data?.id), name: String(name), text: String(data?.text).slice(0, 2000) }]);
      if (kind === "code" || kind === "state") {
        const next = kind === "code" ? data : data?.code;
        if (next?.rev > codeRef.current.rev) applyCode({ text: String(next.text), language: String(next.language), rev: Number(next.rev) });
        if (kind === "state" && Array.isArray(data?.chat)) addChat(data.chat);
        return;
      }
      // Whoever was already in the room calls the newcomer, so only one side makes an offer.
      if (kind === "hello") {
        const { pc } = connect(from);
        update(from, { name, host, stream: null, sharing: !!theirs });
        if (chat.current.length || codeRef.current.rev) emit("state", from, { chat: chat.current.slice(-100), code: codeRef.current });
        await pc.setLocalDescription(await pc.createOffer());
        return void emit("offer", from, pc.localDescription?.toJSON());
      }
      let peer = peers.get(from);
      if (kind === "offer") {
        peer = connect(from);
        update(from, { name, host, stream: null, sharing: !!theirs });
        await peer.pc.setRemoteDescription(data);
        await peer.pc.setLocalDescription(await peer.pc.createAnswer());
        emit("answer", from, peer.pc.localDescription?.toJSON());
      } else if (kind === "answer" && peer) {
        await peer.pc.setRemoteDescription(data);
      } else if (kind === "ice" && peer) {
        if (peer.pc.remoteDescription) await peer.pc.addIceCandidate(data);
        else peer.waiting.push(data);
        return;
      }
      for (const candidate of peer?.waiting.splice(0) || []) await peer!.pc.addIceCandidate(candidate);
    };

    // Messages are handled one at a time so an ICE candidate never overtakes its offer.
    let queue = Promise.resolve();
    channel
      .on("broadcast", { event: "signal" }, ({ payload }) => {
        queue = queue.then(() => handle(payload)).catch((e) => console.warn("[call]", e));
      })
      .subscribe((status) => {
        if (status === "SUBSCRIBED") emit("hello");
      });

    const leaving = () => emit("bye");
    window.addEventListener("pagehide", leaving);

    return () => {
      window.removeEventListener("pagehide", leaving);
      emit("bye");
      peers.forEach(({ pc }) => pc.close());
      peers.clear();
      emitRef.current = null;
      setPeople([]);
      supabase.removeChannel(channel);
    };
  }, [local, roomId, isHost, myName]);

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

  // The candidate's browser records their camera with both voices mixed in.
  // Only while an interviewer is in the room, so waiting time is neither stored nor analysed.
  const recordOn = !!saveVideo && people.some((p) => p.host);
  const mix = useRef<{ context: AudioContext; out: MediaStreamAudioDestinationNode } | null>(null);
  useEffect(() => {
    if (!local || !recordOn) return;
    const mime = ["video/webm;codecs=vp8,opus", "video/webm", "video/mp4"].find((m) => MediaRecorder.isTypeSupported(m));
    if (!mime) return;
    const type = mime.split(";")[0];
    const context = new AudioContext();
    const out = context.createMediaStreamDestination();
    context.createMediaStreamSource(local).connect(out);
    context.resume();
    mix.current = { context, out };
    const stream = new MediaStream([...local.getVideoTracks(), ...out.stream.getAudioTracks()]);
    let recorder: MediaRecorder;
    let stopped = false;
    const record = () => {
      const parts: Blob[] = [];
      recorder = new MediaRecorder(stream, { mimeType: mime, videoBitsPerSecond: 350_000, audioBitsPerSecond: 48_000 });
      recorder.ondataavailable = (e) => parts.push(e.data);
      recorder.onstop = () => {
        if (!stopped) record();
        const blob = new Blob(parts, { type });
        if (blob.size < 20_000) return;
        setPending((n) => n + 1);
        uploads.current = uploads.current.then(async () => {
          for (let attempt = 0; attempt < 3; attempt++) {
            try {
              await video.current?.(blob, type);
              return;
            } catch (e) {
              console.warn("[recording]", (e as Error).message);
              await new Promise((r) => setTimeout(r, 3000 * (attempt + 1)));
            }
          }
          setLostParts((n) => n + 1);
        }).finally(() => setPending((n) => n - 1));
      };
      recorder.start();
    };
    record();
    const rotate = setInterval(() => recorder.state === "recording" && recorder.stop(), VIDEO_PART_MS);
    return () => {
      stopped = true;
      clearInterval(rotate);
      if (recorder.state === "recording") recorder.stop();
      mix.current = null;
      context.close();
    };
  }, [local, recordOn]);

  useEffect(() => {
    const target = mix.current;
    if (!target) return;
    const sources = people
      .filter((p) => p.stream?.getAudioTracks().length)
      .map((p) => {
        const source = target.context.createMediaStreamSource(p.stream!);
        source.connect(target.out);
        return source;
      });
    return () => sources.forEach((source) => source.disconnect());
  }, [people, recordOn, local]);

  /** Interviewer only: closes the call on the candidate's side too, so the last part is saved. */
  const end = useCallback(() => {
    channelRef.current?.send({ type: "broadcast", event: "signal", payload: { from: "host", kind: "end", host: true } });
  }, []);

  const toggle = useCallback((kind: "audio" | "video") => {
    const track = local?.getTracks().find((t) => t.kind === kind);
    if (!track) return;
    track.enabled = !track.enabled;
    (kind === "audio" ? setMuted : setCameraOff)(!track.enabled);
  }, [local]);

  /** Fills the editor with what was saved, unless someone has already typed. */
  const loadCode = useCallback((text: string, language: string) => {
    if (!codeRef.current.rev && !codeRef.current.text) applyCode({ text, language, rev: 0 });
  }, [applyCode]);

  const codeTimer = useRef<ReturnType<typeof setTimeout>>();
  const changeCode = useCallback((text: string, language: string) => {
    applyCode({ text: text.slice(0, 50_000), language, rev: codeRef.current.rev + 1 });
    clearTimeout(codeTimer.current);
    codeTimer.current = setTimeout(() => emitRef.current?.("code", codeRef.current), 250);
  }, [applyCode]);

  const sendChat = useCallback((text: string) => {
    const message = { id: crypto.randomUUID(), name: myName, text };
    addChat([message]);
    emitRef.current?.("chat", message);
  }, [addChat, myName]);

  /** Swaps the camera for the screen in every open connection, so nobody has to reconnect. */
  const showTrack = useCallback((track: MediaStreamTrack | null) => {
    screen.current = track;
    setSharing(!!track);
    const next = track || local?.getVideoTracks()[0] || null;
    peersRef.current.forEach(({ pc }) => pc.getSenders().find((s) => s.track?.kind === "video")?.replaceTrack(next).catch((e) => console.warn("[share]", e)));
    emitRef.current?.("share");
  }, [local]);

  const toggleShare = useCallback(async () => {
    if (screen.current) {
      screen.current.stop();
      return showTrack(null);
    }
    try {
      const [track] = (await navigator.mediaDevices.getDisplayMedia({ video: { frameRate: 10 } })).getVideoTracks();
      // The browser's own "Stop sharing" button.
      track.onended = () => screen.current === track && showTrack(null);
      showTrack(track);
    } catch (e) {
      if ((e as Error).name !== "NotAllowedError") setError("Your screen could not be shared. Try another browser.");
    }
  }, [showTrack]);
  useEffect(() => {
    if (local) return;
    screen.current?.stop();
    screen.current = null;
    setSharing(false);
  }, [local]);

  // Closing the page now would lose video, so the browser asks first.
  const unsaved = pending > 0 || (!!local && recordOn);
  useEffect(() => {
    if (!unsaved) return;
    const warn = (e: BeforeUnloadEvent) => e.preventDefault();
    window.addEventListener("beforeunload", warn);
    return () => window.removeEventListener("beforeunload", warn);
  }, [unsaved]);

  return { messages, sendChat, code, changeCode, loadCode, sharing, toggleShare, pending, lostParts, local, people, error, muted, cameraOff, toggle, ended, end };
}
