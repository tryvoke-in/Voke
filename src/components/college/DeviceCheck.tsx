import { useEffect, useRef, useState } from "react";
import { Button } from "@/components/ui/button";

const REASONS: Record<string, string> = {
  NotAllowedError: "Your browser is blocking the camera or microphone. Click the camera icon in the address bar, allow both, then test again.",
  NotFoundError: "No camera or microphone was found. Plug one in, then test again.",
  NotReadableError: "Another app is using your camera or microphone. Close it, then test again.",
};

/** Lets someone see themselves and check that their microphone picks them up, before joining. */
export default function DeviceCheck() {
  const [stream, setStream] = useState<MediaStream | null>(null);
  const [error, setError] = useState("");
  const [level, setLevel] = useState(0);
  const [heard, setHeard] = useState(false);
  const video = useRef<HTMLVideoElement>(null);
  const mounted = useRef(true);

  useEffect(() => {
    mounted.current = true;
    return () => { mounted.current = false; };
  }, []);

  const start = async () => {
    setError("");
    setHeard(false);
    try {
      const media = await navigator.mediaDevices.getUserMedia({ video: true, audio: true });
      if (mounted.current) setStream(media);
      else media.getTracks().forEach((t) => t.stop());
    } catch (e) {
      setError(REASONS[(e as Error).name] || "The camera and microphone could not start. Try another browser.");
    }
  };

  useEffect(() => {
    if (!stream) return;
    if (video.current) video.current.srcObject = stream;
    const context = new AudioContext();
    const analyser = context.createAnalyser();
    context.createMediaStreamSource(stream).connect(analyser);
    const samples = new Float32Array(analyser.fftSize);
    const timer = setInterval(() => {
      analyser.getFloatTimeDomainData(samples);
      const peak = samples.reduce((max, v) => Math.max(max, Math.abs(v)), 0);
      setLevel(Math.min(100, Math.round(peak * 250)));
      if (peak > 0.05) setHeard(true);
    }, 100);
    return () => {
      clearInterval(timer);
      context.close();
      stream.getTracks().forEach((t) => t.stop());
    };
  }, [stream]);

  return (
    <section className="space-y-3 rounded-xl border p-4 text-sm">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-semibold">Check your camera and microphone</h2>
        {stream
          ? <Button size="sm" variant="outline" onClick={() => setStream(null)}>Stop test</Button>
          : <Button size="sm" variant="outline" onClick={start}>Start test</Button>}
      </div>
      {error && <p role="alert" className="text-destructive">{error}</p>}
      {stream && (
        <div className="grid gap-3 sm:grid-cols-2">
          <video ref={video} autoPlay playsInline muted className="aspect-video w-full rounded-lg bg-black object-cover" />
          <div className="space-y-2">
            <p>Say something. The bar should move.</p>
            <div className="h-3 overflow-hidden rounded-full bg-muted">
              <div className="h-full bg-primary transition-[width]" style={{ width: `${level}%` }} />
            </div>
            <p className={heard ? "font-medium text-primary" : "text-muted-foreground"}>
              {heard ? "Microphone works." : "We have not heard you yet."}
            </p>
            <p className="text-muted-foreground">If you can see yourself, your camera works.</p>
          </div>
        </div>
      )}
    </section>
  );
}
