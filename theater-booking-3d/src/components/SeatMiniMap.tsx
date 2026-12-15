import React from "react";
import { X } from "lucide-react";
import { Seat3D } from "../types/theater";

interface SeatMiniMapProps {
  seats: Seat3D[];
  selectedSeatIds: string[];
  previewSeatId: string | null;
  onSelectSeat: (seat: Seat3D) => void;
  onPreviewSeat: (seat: Seat3D) => void;
  onClose?: () => void;
}

export const SeatMiniMap: React.FC<SeatMiniMapProps> = ({
  seats,
  selectedSeatIds,
  previewSeatId,
  onSelectSeat,
  onPreviewSeat,
  onClose,
}) => {
  const selectedSet = new Set(selectedSeatIds);
  const rows: { label: string; seats: Seat3D[] }[] = [];
  const rowMap = new Map<string, Seat3D[]>();
  seats.forEach((s) => {
    const arr = rowMap.get(s.row) ?? [];
    arr.push(s);
    rowMap.set(s.row, arr);
  });
  rowMap.forEach((rowSeats, label) => {
    rows.push({
      label,
      seats: [...rowSeats].sort((a, b) => a.number - b.number),
    });
  });

  return (
    <div className="w-[340px] rounded-2xl border border-white/10 bg-[#111114] p-4 shadow-2xl">
      <div className="mb-3 flex items-center justify-between">
        <span className="text-xs font-medium text-white">Seat Map</span>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-zinc-400 hover:bg-white/10 hover:text-white transition"
          >
            <X className="h-4 w-4" />
          </button>
        )}
      </div>

      {/* Screen */}
      <div className="mb-4 flex flex-col items-center">
        <div className="h-1 w-4/5 rounded-full bg-zinc-400/70" />
        <span className="mt-1.5 font-mono text-[9px] uppercase tracking-[0.22em] text-zinc-500">
          Screen
        </span>
      </div>

      {/* Grid */}
      <div className="space-y-1.5">
        {rows.map(({ label, seats: rowSeats }) => {
          const isVipRow = rowSeats[0]?.tier === "vip";
          return (
            <div key={label} className="flex items-center gap-1.5">
              <span className="w-3.5 text-center font-mono text-[10px] text-zinc-500">
                {label}
              </span>
              <div className="flex flex-1 items-center justify-center gap-[3px]">
                {rowSeats.map((seat, idx) => {
                  const prev = rowSeats[idx - 1];
                  const hasAisleBefore = prev && prev.section !== seat.section;
                  const isSelected = selectedSet.has(seat.id);
                  const isPreview = previewSeatId === seat.id;
                  const isOccupied = seat.status === "occupied";

                  let cls =
                    "bg-zinc-800 hover:bg-zinc-700 text-zinc-300 border-zinc-700/70";
                  if (isOccupied) {
                    cls = "bg-zinc-950 text-zinc-700 border-zinc-900 cursor-not-allowed";
                  } else if (isSelected) {
                    cls = "bg-[#d4a853] text-zinc-950 border-[#e7c47a] font-semibold";
                  } else if (seat.tier === "vip") {
                    cls = "bg-[#4c2334] hover:bg-[#6a3048] text-amber-100 border-[#c29648]/40";
                  } else if (seat.tier === "prime") {
                    cls = "bg-[#273b5e] hover:bg-[#35507d] text-zinc-100 border-slate-500/40";
                  }

                  return (
                    <React.Fragment key={seat.id}>
                      {hasAisleBefore && <div className="w-2" />}
                      <button
                        type="button"
                        disabled={isOccupied}
                        title={`${seat.id} • ${seat.tier} • $${seat.price}`}
                        onClick={() => {
                          onPreviewSeat(seat);
                          onSelectSeat(seat);
                        }}
                        className={`flex items-center justify-center rounded-[4px] border text-[9px] font-mono transition ${
                          isVipRow ? "h-4.5 w-5" : "h-4 w-4"
                        } ${cls} ${
                          isPreview ? "ring-1 ring-white ring-offset-1 ring-offset-[#111114]" : ""
                        }`}
                      >
                        {seat.number}
                      </button>
                    </React.Fragment>
                  );
                })}
              </div>
              <span className="w-3.5 text-center font-mono text-[10px] text-zinc-500">
                {label}
              </span>
            </div>
          );
        })}
      </div>

      {/* Minimal Legend */}
      <div className="mt-4 flex flex-wrap items-center justify-between gap-2 border-t border-white/[0.07] pt-3 text-[10px] text-zinc-400">
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-zinc-800 border border-zinc-600" /> Standard
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#273b5e]" /> Prime
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#4c2334]" /> VIP
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-[#d4a853]" /> Selected
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-sm bg-zinc-950 border border-zinc-800" /> Taken
        </span>
      </div>
    </div>
  );
};
