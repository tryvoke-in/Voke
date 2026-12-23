import React, { useEffect, useState } from "react";
import { Download, ExternalLink, RotateCcw, Video, AlertTriangle } from "lucide-react";
import { Button } from "@/components/ui/button";

interface RecordedVideoPlayerProps {
  videoUrl: string;
  title?: string;
  maxHeightClass?: string;
  subtitle?: string;
}

/**
 * Reusable HTML5 video player for Supabase-hosted candidate recordings with
 * key-based remounting on candidate switch, codec/network error recovery, and
 * direct open/download fallbacks.
 */
export const RecordedVideoPlayer: React.FC<RecordedVideoPlayerProps> = ({
  videoUrl,
  title = "Recorded Candidate Interview Video",
  maxHeightClass = "max-h-72",
  subtitle,
}) => {
  const [hasError, setHasError] = useState(false);
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    setHasError(false);
    setReloadKey(0);
  }, [videoUrl]);

  return (
    <div className="p-3.5 rounded-xl bg-muted/40 dark:bg-muted/20 border border-border space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
        <div className="flex items-center gap-2 min-w-0">
          <Video className="w-4 h-4 text-voke-500 shrink-0" />
          <span className="font-semibold text-foreground truncate">{title}</span>
          {subtitle && (
            <span className="text-[10px] tabular-nums text-emerald-600 dark:text-emerald-400 hidden sm:inline">
              {subtitle}
            </span>
          )}
        </div>
        <div className="flex items-center gap-3 shrink-0">
          <a
            href={videoUrl}
            download
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-medium text-muted-foreground hover:text-foreground inline-flex items-center gap-1"
          >
            <Download className="w-3 h-3" />
            Download
          </a>
          <a
            href={videoUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="text-[11px] font-medium text-voke-600 dark:text-voke-400 hover:underline inline-flex items-center gap-1"
          >
            Open Video URL <ExternalLink className="w-3 h-3" />
          </a>
        </div>
      </div>

      {hasError ? (
        <div className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-xs space-y-3">
          <div className="flex items-start gap-2 text-amber-800 dark:text-amber-300">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
            <div>
              <p className="font-semibold">Unable to stream this recording inline in your current browser.</p>
              <p className="text-muted-foreground mt-0.5">
                Use <strong>Open Video URL</strong> or <strong>Download</strong> above to play the recorded WebM file directly.
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => {
                setHasError(false);
                setReloadKey((k) => k + 1);
              }}
              className="h-7 text-xs gap-1"
            >
              <RotateCcw className="w-3 h-3" />
              Retry Player
            </Button>
            <a
              href={videoUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 text-xs font-semibold text-voke-600 dark:text-voke-400 hover:underline px-2"
            >
              Open Video URL <ExternalLink className="w-3 h-3" />
            </a>
          </div>
        </div>
      ) : (
        <video
          key={`${videoUrl}-${reloadKey}`}
          src={videoUrl}
          controls
          playsInline
          preload="metadata"
          onError={() => setHasError(true)}
          className={`w-full rounded-lg border border-border bg-black aspect-video object-contain ${maxHeightClass}`}
        />
      )}
    </div>
  );
};
