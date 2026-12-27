import React, { useEffect, useState } from "react";
import { ArrowRight, FileText, Loader2, Maximize, MessageCircle, Mic, Video, VideoOff } from "lucide-react";
import { cn } from "@/lib/utils";
import { CameraOff } from "./CallParts";

interface CallLobbyProps {
  name: string;
  videoRef: React.RefObject<HTMLVideoElement>;
  stream: MediaStream | null;
  isCameraOn: boolean;
  hasCameraPermission: boolean;
  onToggleCamera: () => void;
  onRequestCamera: () => void;
  onStart: () => void;
}

const BARS = 14;

/** Shows that the microphone is picking up sound. */
const MicMeter: React.FC<{ stream: MediaStream }> = ({ stream }) => {
  const [level, setLevel] = useState(0);

  useEffect(() => {
    if (!stream.getAudioTracks().length) return;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    analyser.fftSize = 512;
    const source = context.createMediaStreamSource(stream);
    source.connect(analyser);
    const samples = new Uint8Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getByteTimeDomainData(samples);
      const energy = samples.reduce((sum, v) => sum + ((v - 128) / 128) ** 2, 0) / samples.length;
      setLevel(Math.min(1, Math.sqrt(energy) * 6));
    }, 80);
    return () => {
      clearInterval(timer);
      source.disconnect();
      void context.close();
    };
  }, [stream]);

  return (
    <div className="flex items-center gap-2.5 rounded-full bg-[#07100D]/75 px-3.5 py-2 text-xs font-medium text-white backdrop-blur-md">
      <Mic className="h-4 w-4 shrink-0" />
      <span className="hidden sm:inline">Say something to test your mic</span>
      <span aria-hidden className="flex items-center gap-[3px]">
        {Array.from({ length: BARS }, (_, i) => (
          <span
            key={i}
            className={cn("h-3 w-[3px] rounded-full transition-colors duration-100", i < Math.round(level * BARS) ? "bg-[#6EE7B7]" : "bg-white/25")}
          />
        ))}
      </span>
    </div>
  );
};

const NOTES = [
  { icon: MessageCircle, text: "Speak naturally. Your answer sends itself when you stop talking." },
  { icon: FileText, text: "Questions are based on your resume and projects." },
  { icon: Maximize, text: "The call opens full screen. Leaving the tab is recorded." },
];

/** The screen before the call: check your camera and mic, then join. */
export const CallLobby: React.FC<CallLobbyProps> = ({
  name,
  videoRef,
  stream,
  isCameraOn,
  hasCameraPermission,
  onToggleCamera,
  onRequestCamera,
  onStart,
}) => {
  const [starting, setStarting] = useState(false);
  const showVideo = hasCameraPermission && isCameraOn;

  const start = async () => {
    setStarting(true);
    try {
      await onStart();
    } finally {
      setStarting(false);
    }
  };

  return (
    <div className="mx-auto grid w-full max-w-6xl flex-1 items-center gap-8 px-4 pb-10 pt-2 sm:px-6 lg:grid-cols-[1.45fr_1fr] lg:gap-14">
      <div className="relative aspect-[4/3] w-full overflow-hidden rounded-3xl bg-[#1C2B26] shadow-[0_24px_60px_-20px_rgba(20,30,20,0.45)] sm:aspect-[16/11]">
        <video
          ref={videoRef}
          autoPlay
          playsInline
          muted
          className={cn("h-full w-full -scale-x-100 object-cover", !showVideo && "invisible")}
        />
        {!showVideo && (
          <CameraOff name={name}>
            <p className="max-w-xs text-sm text-white/75">
              {hasCameraPermission ? "Your camera is off." : "Allow your camera and microphone to join the interview."}
            </p>
            {!hasCameraPermission && (
              <button
                type="button"
                onClick={onRequestCamera}
                className="h-10 cursor-pointer rounded-xl bg-white px-5 text-sm font-semibold text-[#12241D] outline-none transition-colors hover:bg-white/90 focus-visible:ring-4 focus-visible:ring-white/40"
              >
                Turn on camera and mic
              </button>
            )}
          </CameraOff>
        )}
        {hasCameraPermission && (
          <div className="absolute inset-x-4 bottom-4 flex items-center justify-between gap-3">
            {stream && <MicMeter stream={stream} />}
            <button
              type="button"
              onClick={onToggleCamera}
              aria-label={isCameraOn ? "Turn camera off" : "Turn camera on"}
              className={cn(
                "ml-auto flex h-11 w-11 cursor-pointer items-center justify-center rounded-full text-white outline-none backdrop-blur-md transition-colors focus-visible:ring-4 focus-visible:ring-white/50",
                isCameraOn ? "bg-[#07100D]/75 hover:bg-[#07100D]" : "bg-[#D93A2F] hover:bg-[#BD2D23]"
              )}
            >
              {isCameraOn ? <Video className="h-5 w-5" /> : <VideoOff className="h-5 w-5" />}
            </button>
          </div>
        )}
      </div>

      <div>
        <h1 className="text-balance text-3xl font-bold leading-tight tracking-tight text-foreground sm:text-4xl">
          Your interviewer is ready
        </h1>
        <p className="mt-2 text-pretty text-base text-muted-foreground">Check how you look and sound, then join the call.</p>

        <ul className="mt-8 space-y-4">
          {NOTES.map(({ icon: Icon, text }) => (
            <li key={text} className="flex items-start gap-3 text-[15px] leading-relaxed text-muted-foreground">
              <Icon className="mt-0.5 h-[18px] w-[18px] shrink-0 text-[#0F6B38] dark:text-emerald-400" />
              {text}
            </li>
          ))}
        </ul>

        <button
          type="button"
          onClick={start}
          disabled={starting}
          className="group mt-8 flex h-14 w-full cursor-pointer items-center justify-center gap-2.5 rounded-2xl bg-[#0F6B38] text-base font-semibold text-white outline-none transition-colors hover:bg-[#0B572D] focus-visible:ring-2 focus-visible:ring-[#0F6B38] focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:cursor-wait disabled:opacity-80 dark:focus-visible:ring-emerald-400"
        >
          {starting ? (
            <>
              <Loader2 className="h-5 w-5 animate-spin" /> Joining
            </>
          ) : (
            <>
              Join interview
              <ArrowRight className="h-5 w-5 transition-transform duration-200 group-hover:translate-x-1" />
            </>
          )}
        </button>
      </div>
    </div>
  );
};
