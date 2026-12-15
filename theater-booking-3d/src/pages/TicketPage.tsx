import React from "react";
import { ArrowLeft, CheckCircle2, Eye, QrCode } from "lucide-react";
import { ConfirmedBooking, Seat3D } from "../types/theater";

interface TicketPageProps {
  booking: ConfirmedBooking;
  onPreviewSeatIn3D: (seat: Seat3D) => void;
  onBackToMovies: () => void;
}

export const TicketPage: React.FC<TicketPageProps> = ({
  booking,
  onPreviewSeatIn3D,
  onBackToMovies,
}) => {
  return (
    <div className="page-enter min-h-screen bg-[#09090b] text-zinc-100 flex flex-col">
      <header className="border-b border-white/[0.06]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <button
            type="button"
            onClick={onBackToMovies}
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Movies
          </button>
          <span className="font-mono text-xs text-zinc-500">{booking.bookingCode}</span>
        </div>
      </header>

      <main className="flex-1 flex items-center justify-center px-6 py-12">
        <div className="w-full max-w-sm space-y-5">
          <div className="flex items-center gap-2.5">
            <CheckCircle2 className="h-5 w-5 text-[#d4a853]" />
            <h1 className="font-serif text-2xl text-white">Confirmed</h1>
          </div>

          <div className="overflow-hidden rounded-2xl border border-white/10 bg-[#111114] p-5 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div>
                <div className="font-mono text-[10px] uppercase tracking-[0.16em] text-[#d4a853]">
                  {booking.formatLabel}
                </div>
                <h2 className="mt-1 font-serif text-2xl text-white">{booking.movieTitle}</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {booking.dateLabel} · {booking.showtime}
                </p>
              </div>
              <div className="rounded-lg bg-white p-1.5 text-zinc-950 shrink-0">
                <QrCode className="h-12 w-12" />
              </div>
            </div>

            <div className="flex items-center justify-between border-t border-dashed border-white/10 pt-3.5 text-xs">
              <div>
                <span className="text-zinc-500">Seats </span>
                <span className="font-mono font-semibold text-[#e7c47a]">
                  {booking.seats.map((s) => s.id).join(", ")}
                </span>
              </div>
              <span className="font-mono text-zinc-300">${booking.total.toFixed(2)}</span>
            </div>
          </div>

          <div className="flex gap-2.5">
            {booking.seats[0] && (
              <button
                type="button"
                onClick={() => onPreviewSeatIn3D(booking.seats[0])}
                className="flex flex-1 items-center justify-center gap-1.5 rounded-xl bg-[#d4a853] px-4 py-2.5 text-xs font-semibold text-zinc-950 hover:bg-[#e1b868] transition"
              >
                <Eye className="h-3.5 w-3.5" />
                View Seat {booking.seats[0].id}
              </button>
            )}
            <button
              type="button"
              onClick={onBackToMovies}
              className="rounded-xl border border-white/10 bg-zinc-900 px-4 py-2.5 text-xs font-medium text-zinc-200 hover:bg-zinc-800 transition"
            >
              Done
            </button>
          </div>
        </div>
      </main>
    </div>
  );
};
