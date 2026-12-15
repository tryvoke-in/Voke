import React, { useCallback, useEffect, useMemo, useState } from "react";
import {
  ArrowDown,
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Compass,
  Crosshair,
  Eye,
  Layers,
  Map as MapIcon,
  Moon,
  RotateCcw,
  Sun,
  X,
} from "lucide-react";
import { TheaterCanvas } from "../components/TheaterCanvas";
import { SeatMiniMap } from "../components/SeatMiniMap";
import { AuditoriumSpec, CameraMode, MovieItem, MovieShowtime, Seat3D } from "../types/theater";
import { computeSeatViewMetrics, findBestContiguousSeats } from "../utils/viewAnalytics";

interface SeatSelectionPageProps {
  movie: MovieItem;
  showtime: MovieShowtime;
  auditorium: AuditoriumSpec;
  seats: Seat3D[];
  selectedSeatIds: string[];
  initialPreviewSeatId: string | null;
  initialCameraMode: CameraMode;
  onChangeSelectedSeatIds: React.Dispatch<React.SetStateAction<string[]>>;
  onBackToMovies: () => void;
  onProceedToCheckout: () => void;
}

export const SeatSelectionPage: React.FC<SeatSelectionPageProps> = ({
  movie,
  showtime,
  auditorium,
  seats,
  selectedSeatIds,
  initialPreviewSeatId,
  initialCameraMode,
  onChangeSelectedSeatIds,
  onBackToMovies,
  onProceedToCheckout,
}) => {
  const [previewSeatId, setPreviewSeatId] = useState<string | null>(initialPreviewSeatId);
  const [hoveredSeat, setHoveredSeat] = useState<Seat3D | null>(null);
  const [cameraMode, setCameraMode] = useState<CameraMode>(initialCameraMode);
  const [lightsDimmed, setLightsDimmed] = useState<boolean>(true);
  const [povFov, setPovFov] = useState<number>(60);
  const [resetGazeNonce, setResetGazeNonce] = useState<number>(0);
  const [showMiniMap, setShowMiniMap] = useState<boolean>(false);

  useEffect(() => {
    if (initialPreviewSeatId) {
      setPreviewSeatId(initialPreviewSeatId);
    } else {
      const best = findBestContiguousSeats(seats, auditorium, 1);
      setPreviewSeatId(best[0]?.id ?? seats[Math.floor(seats.length / 2)]?.id ?? null);
    }
  }, [showtime.id]);

  const previewSeat = useMemo(
    () => seats.find((s) => s.id === previewSeatId) ?? null,
    [seats, previewSeatId]
  );

  const inspectSeat = useMemo(() => {
    if (hoveredSeat && cameraMode !== "seat-pov") return hoveredSeat;
    return previewSeat;
  }, [hoveredSeat, previewSeat, cameraMode]);

  const inspectMetrics = useMemo(
    () => (inspectSeat ? computeSeatViewMetrics(inspectSeat, auditorium) : null),
    [inspectSeat, auditorium]
  );

  const selectedSeats = useMemo(
    () => seats.filter((s) => selectedSeatIds.includes(s.id)),
    [seats, selectedSeatIds]
  );

  const handleToggleSeatSelection = useCallback(
    (seat: Seat3D) => {
      if (seat.status === "occupied") return;
      setPreviewSeatId(seat.id);
      onChangeSelectedSeatIds((prev) => {
        if (prev.includes(seat.id)) return prev.filter((id) => id !== seat.id);
        if (prev.length >= 8) return prev;
        return [...prev, seat.id];
      });
    },
    [onChangeSelectedSeatIds]
  );

  const handleEnterSeatPov = useCallback((seat: Seat3D) => {
    setPreviewSeatId(seat.id);
    setCameraMode("seat-pov");
  }, []);

  const handleAutoPickBest = (partySize: number) => {
    const best = findBestContiguousSeats(seats, auditorium, partySize);
    if (best.length === 0) return;
    onChangeSelectedSeatIds(best.map((s) => s.id));
    const middle = best[Math.floor(best.length / 2)];
    setPreviewSeatId(middle.id);
    setCameraMode("seat-pov");
  };

  const stepToAdjacentSeat = useCallback(
    (dRow: number, dCol: number) => {
      if (!previewSeat) return;
      const rows = Array.from(new Set(seats.map((s) => s.row)));
      const curRowIdx = rows.indexOf(previewSeat.row);
      const nextRowIdx = Math.max(0, Math.min(rows.length - 1, curRowIdx + dRow));
      const targetRow = rows[nextRowIdx];
      const rowSeats = seats
        .filter((s) => s.row === targetRow)
        .sort((a, b) => a.number - b.number);

      if (dRow !== 0) {
        let closest = rowSeats[0];
        let minDiff = Infinity;
        rowSeats.forEach((candidate) => {
          const diff = Math.abs(candidate.position.x - previewSeat.position.x);
          if (diff < minDiff) {
            minDiff = diff;
            closest = candidate;
          }
        });
        if (closest) setPreviewSeatId(closest.id);
      } else {
        const curIdxInRow = rowSeats.findIndex((s) => s.id === previewSeat.id);
        const nextIdx = Math.max(0, Math.min(rowSeats.length - 1, curIdxInRow + dCol));
        if (rowSeats[nextIdx]) setPreviewSeatId(rowSeats[nextIdx].id);
      }
    },
    [previewSeat, seats]
  );

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === "ArrowLeft") {
        e.preventDefault();
        stepToAdjacentSeat(0, -1);
      } else if (e.key === "ArrowRight") {
        e.preventDefault();
        stepToAdjacentSeat(0, 1);
      } else if (e.key === "ArrowUp") {
        e.preventDefault();
        stepToAdjacentSeat(-1, 0);
      } else if (e.key === "ArrowDown") {
        e.preventDefault();
        stepToAdjacentSeat(1, 0);
      } else if (e.key === "Escape" && cameraMode !== "overview") {
        setCameraMode("overview");
      }
    };
    window.addEventListener("keydown", onKeyDown);
    return () => window.removeEventListener("keydown", onKeyDown);
  }, [stepToAdjacentSeat, cameraMode]);

  const subtotal = selectedSeats.reduce((sum, s) => sum + s.price, 0);

  return (
    <div className="page-enter flex h-screen w-screen flex-col overflow-hidden bg-[#09090b] text-zinc-100">
      {/* MINIMAL TOP BAR */}
      <header className="flex shrink-0 items-center justify-between gap-3 border-b border-white/[0.06] bg-[#09090b] px-4 py-2.5 md:px-5">
        <div className="flex items-center gap-3 min-w-0">
          <button
            type="button"
            onClick={onBackToMovies}
            aria-label="Back to Movies"
            className="flex items-center gap-1 rounded-lg border border-white/10 bg-zinc-900 px-2.5 py-1.5 text-xs text-zinc-300 hover:text-white transition"
          >
            <ArrowLeft className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Movies</span>
          </button>

          <div className="truncate">
            <span className="font-serif text-lg text-white">{movie.title}</span>
            <span className="hidden md:inline ml-2 text-xs text-zinc-500">
              {showtime.time} · {auditorium.formatLabel}
            </span>
          </div>
        </div>

        {/* Mode Switcher */}
        <div className="flex items-center gap-1 rounded-xl border border-white/10 bg-zinc-900/90 p-1">
          <button
            type="button"
            onClick={() => setCameraMode("overview")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              cameraMode === "overview"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Compass className="h-3.5 w-3.5" />
            Hall
          </button>
          <button
            type="button"
            onClick={() => setCameraMode("seat-pov")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              cameraMode === "seat-pov"
                ? "bg-[#d4a853] text-zinc-950 font-semibold"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Eye className="h-3.5 w-3.5" />
            Seat View{previewSeat ? ` · ${previewSeat.id}` : ""}
          </button>
          <button
            type="button"
            onClick={() => setCameraMode("side-profile")}
            className={`flex items-center gap-1.5 rounded-lg px-2.5 py-1 text-xs font-medium transition ${
              cameraMode === "side-profile"
                ? "bg-zinc-100 text-zinc-950"
                : "text-zinc-400 hover:text-white"
            }`}
          >
            <Layers className="h-3.5 w-3.5" />
            Sightlines
          </button>
        </div>

        <button
          type="button"
          onClick={() => setShowMiniMap((v) => !v)}
          className={`flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
            showMiniMap
              ? "border-[#d4a853] bg-[#d4a853]/15 text-[#e7c47a]"
              : "border-white/10 bg-zinc-900 text-zinc-300 hover:text-white"
          }`}
        >
          <MapIcon className="h-3.5 w-3.5" />
          <span className="hidden sm:inline">Map</span>
        </button>
      </header>

      {/* MAIN VIEWPORT + SLIM SIDEBAR */}
      <div className="relative flex min-h-0 flex-1 overflow-hidden">
        <div className="relative min-w-0 flex-1">
          <TheaterCanvas
            auditorium={auditorium}
            movie={movie}
            seats={seats}
            selectedSeatIds={selectedSeatIds}
            previewSeatId={previewSeatId}
            cameraMode={cameraMode}
            lightsDimmed={lightsDimmed}
            showCalibrationGrid={false}
            povFov={povFov}
            resetGazeNonce={resetGazeNonce}
            onPovFovChange={setPovFov}
            onSelectSeat={handleToggleSeatSelection}
            onEnterSeatPov={handleEnterSeatPov}
            onHoverSeatChange={setHoveredSeat}
          />

          {showMiniMap && (
            <div className="page-enter absolute left-4 top-4 z-30">
              <SeatMiniMap
                seats={seats}
                selectedSeatIds={selectedSeatIds}
                previewSeatId={previewSeatId}
                onSelectSeat={handleToggleSeatSelection}
                onPreviewSeat={(s) => setPreviewSeatId(s.id)}
                onClose={() => setShowMiniMap(false)}
              />
            </div>
          )}

          {/* Minimal Bottom Floating Pill */}
          <div className="pointer-events-none absolute inset-x-0 bottom-4 z-20 flex justify-center px-3">
            <div className="pointer-events-auto flex items-center gap-1.5 rounded-xl border border-white/10 bg-[#111114]/90 px-2.5 py-1.5 shadow-xl backdrop-blur-md">
              {previewSeat && (
                <div className="flex items-center gap-0.5 border-r border-white/10 pr-2">
                  <span className="px-1.5 font-mono text-xs font-semibold text-[#e7c47a]">
                    {previewSeat.id}
                  </span>
                  <button
                    type="button"
                    title="Left"
                    onClick={() => stepToAdjacentSeat(0, -1)}
                    className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                  >
                    <ArrowLeft className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Forward"
                    onClick={() => stepToAdjacentSeat(-1, 0)}
                    className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                  >
                    <ArrowUp className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Back"
                    onClick={() => stepToAdjacentSeat(1, 0)}
                    className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                  >
                    <ArrowDown className="h-3.5 w-3.5" />
                  </button>
                  <button
                    type="button"
                    title="Right"
                    onClick={() => stepToAdjacentSeat(0, 1)}
                    className="rounded-md p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
                  >
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              )}

              <button
                type="button"
                onClick={() => setLightsDimmed((v) => !v)}
                className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-300 hover:bg-white/10 transition"
              >
                {lightsDimmed ? (
                  <Moon className="h-3.5 w-3.5 text-[#d4a853]" />
                ) : (
                  <Sun className="h-3.5 w-3.5 text-[#d4a853]" />
                )}
                <span>Lights</span>
              </button>

              {cameraMode === "seat-pov" && (
                <>
                  <button
                    type="button"
                    title="Center gaze"
                    onClick={() => setResetGazeNonce((n) => n + 1)}
                    className="rounded-lg p-1.5 text-zinc-300 hover:bg-white/10 transition"
                  >
                    <Crosshair className="h-3.5 w-3.5" />
                  </button>

                  {previewSeat && previewSeat.status !== "occupied" && (
                    <button
                      type="button"
                      onClick={() => handleToggleSeatSelection(previewSeat)}
                      className={`rounded-lg px-2.5 py-1 text-xs font-medium transition ${
                        selectedSeatIds.includes(previewSeat.id)
                          ? "bg-zinc-800 text-[#e7c47a] border border-[#d4a853]/40"
                          : "bg-[#d4a853] text-zinc-950 font-semibold"
                      }`}
                    >
                      {selectedSeatIds.includes(previewSeat.id)
                        ? "Selected"
                        : `Select · $${previewSeat.price}`}
                    </button>
                  )}
                </>
              )}

              {cameraMode !== "overview" && (
                <button
                  type="button"
                  onClick={() => setCameraMode("overview")}
                  className="flex items-center gap-1 rounded-lg px-2 py-1 text-xs text-zinc-300 hover:bg-white/10 transition"
                >
                  <RotateCcw className="h-3.5 w-3.5" />
                  Exit
                </button>
              )}
            </div>
          </div>
        </div>

        {/* SLIM, QUIET RIGHT SIDEBAR */}
        <aside className="flex w-[252px] shrink-0 flex-col justify-between border-l border-white/[0.06] bg-[#0d0d10] p-4 overflow-y-auto">
          <div className="space-y-5">
            {/* Best Seats Quick Pick */}
            <div>
              <div className="mb-2 text-[11px] text-zinc-500">Best seats</div>
              <div className="grid grid-cols-4 gap-1.5">
                {[1, 2, 3, 4].map((n) => (
                  <button
                    key={n}
                    type="button"
                    onClick={() => handleAutoPickBest(n)}
                    className="rounded-lg border border-white/10 bg-zinc-900 py-1.5 font-mono text-xs text-zinc-300 hover:border-[#d4a853] hover:text-white transition"
                  >
                    {n}
                  </button>
                ))}
              </div>
            </div>

            {/* Active Seat Card */}
            {inspectSeat && inspectMetrics && (
              <div className="rounded-xl border border-white/[0.07] bg-[#141418] p-3.5 space-y-3">
                <div className="flex items-baseline justify-between">
                  <div>
                    <span className="font-mono text-sm font-semibold text-[#e7c47a]">
                      {inspectSeat.id}
                    </span>
                    <span className="ml-2 text-xs text-zinc-400 capitalize">
                      {inspectSeat.tier}
                    </span>
                  </div>
                  <span className="font-mono text-xs text-zinc-200">${inspectSeat.price}</span>
                </div>

                <div className="text-[11px] text-zinc-400">
                  {inspectMetrics.overallScore}/100 view · {inspectMetrics.distanceMeters}m from screen
                </div>

                <div className="flex gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleEnterSeatPov(inspectSeat)}
                    className={`flex-1 flex items-center justify-center gap-1.5 rounded-lg py-1.5 text-xs font-medium transition ${
                      cameraMode === "seat-pov" && previewSeatId === inspectSeat.id
                        ? "bg-zinc-800 text-[#e7c47a] border border-[#d4a853]/40"
                        : "bg-zinc-100 text-zinc-950 hover:bg-white"
                    }`}
                  >
                    <Eye className="h-3.5 w-3.5" />
                    {cameraMode === "seat-pov" && previewSeatId === inspectSeat.id
                      ? "In Seat"
                      : "Sit Here"}
                  </button>

                  {inspectSeat.status !== "occupied" && (
                    <button
                      type="button"
                      onClick={() => handleToggleSeatSelection(inspectSeat)}
                      className={`rounded-lg border px-2.5 py-1.5 text-xs font-medium transition ${
                        selectedSeatIds.includes(inspectSeat.id)
                          ? "border-[#d4a853] bg-[#d4a853]/15 text-[#e7c47a]"
                          : "border-white/15 bg-zinc-900 text-zinc-200 hover:bg-zinc-800"
                      }`}
                    >
                      {selectedSeatIds.includes(inspectSeat.id) ? "✓" : "Add"}
                    </button>
                  )}
                </div>
              </div>
            )}

            {/* Selected Seat Pills */}
            {selectedSeats.length > 0 && (
              <div className="space-y-2">
                <div className="flex items-center justify-between text-[11px] text-zinc-500">
                  <span>Tickets ({selectedSeats.length})</span>
                  <button
                    type="button"
                    onClick={() => onChangeSelectedSeatIds([])}
                    className="hover:text-zinc-200 transition"
                  >
                    Clear
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {selectedSeats.map((s) => (
                    <div
                      key={s.id}
                      className="inline-flex items-center gap-1 rounded-lg border border-white/10 bg-zinc-900 px-2 py-1 text-xs"
                    >
                      <button
                        type="button"
                        onClick={() => handleEnterSeatPov(s)}
                        className="font-mono text-zinc-100 hover:text-[#e7c47a] transition"
                      >
                        {s.id}
                      </button>
                      <span className="text-[10px] text-zinc-500">${s.price}</span>
                      <button
                        type="button"
                        onClick={() => handleToggleSeatSelection(s)}
                        aria-label={`Remove ${s.id}`}
                        className="text-zinc-500 hover:text-white transition"
                      >
                        <X className="h-3 w-3" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          <button
            type="button"
            disabled={selectedSeats.length === 0}
            onClick={onProceedToCheckout}
            className="mt-4 w-full rounded-xl bg-[#d4a853] px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-[#e1b868] transition disabled:cursor-not-allowed disabled:opacity-35"
          >
            {selectedSeats.length > 0
              ? `Checkout · $${subtotal}`
              : "Select seats"}
          </button>
        </aside>
      </div>
    </div>
  );
};
