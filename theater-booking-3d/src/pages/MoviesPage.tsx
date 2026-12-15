import React, { useState } from "react";
import { ArrowRight, Ticket } from "lucide-react";
import { AUDITORIUMS, MOVIES } from "../data/movies";
import { ConfirmedBooking, MovieItem, MovieShowtime } from "../types/theater";

interface MoviesPageProps {
  onSelectShowtime: (movie: MovieItem, showtime: MovieShowtime) => void;
  lastBooking: ConfirmedBooking | null;
  onOpenLastTicket: () => void;
}

const POSTER_ART: Record<string, { bg: string; accent: string; caption: string }> = {
  scifi: {
    bg: "radial-gradient(circle at 50% 115%, rgba(56,189,248,0.24), rgba(15,23,42,0.95) 55%, #09090b 100%)",
    accent: "#7dd3fc",
    caption: "IMAX LASER",
  },
  cyberpunk: {
    bg: "linear-gradient(165deg, rgba(212,168,83,0.2) 0%, rgba(24,24,27,0.96) 58%, #09090b 100%)",
    accent: "#d4a853",
    caption: "DOLBY ATMOS",
  },
  coastal: {
    bg: "radial-gradient(circle at 60% 25%, rgba(251,146,60,0.22), rgba(24,24,27,0.94) 60%, #09090b 100%)",
    accent: "#fdba74",
    caption: "VELVET LUXE",
  },
  heist: {
    bg: "linear-gradient(155deg, rgba(52,211,153,0.16) 0%, rgba(17,24,39,0.96) 55%, #09090b 100%)",
    accent: "#6ee7b7",
    caption: "IMAX LASER",
  },
};

export const MoviesPage: React.FC<MoviesPageProps> = ({
  onSelectShowtime,
  lastBooking,
  onOpenLastTicket,
}) => {
  const [selectedDay, setSelectedDay] = useState<"Today" | "Tomorrow">("Today");
  const featured = MOVIES[0];

  return (
    <div className="page-enter min-h-screen bg-[#09090b] text-zinc-100">
      <header className="border-b border-white/[0.06] bg-[#09090b]/90 backdrop-blur-md sticky top-0 z-20">
        <div className="mx-auto flex max-w-5xl items-center justify-between px-6 py-4">
          <span className="font-serif text-2xl tracking-tight text-white">Lumina</span>

          <div className="flex items-center gap-3">
            <div className="inline-flex rounded-lg border border-white/10 bg-zinc-900/70 p-0.5 text-xs">
              {(["Today", "Tomorrow"] as const).map((day) => (
                <button
                  key={day}
                  type="button"
                  onClick={() => setSelectedDay(day)}
                  className={`rounded-md px-3 py-1 font-medium transition ${
                    selectedDay === day
                      ? "bg-zinc-100 text-zinc-950"
                      : "text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  {day}
                </button>
              ))}
            </div>

            {lastBooking && (
              <button
                type="button"
                onClick={onOpenLastTicket}
                className="flex items-center gap-1.5 rounded-lg border border-[#d4a853]/40 bg-[#d4a853]/10 px-3 py-1.5 text-xs font-medium text-[#e7c47a] hover:bg-[#d4a853]/20 transition"
              >
                <Ticket className="h-3.5 w-3.5" />
                {lastBooking.seats.map((s) => s.id).join(", ")}
              </button>
            )}
          </div>
        </div>
      </header>

      <main className="mx-auto max-w-5xl px-6 py-9 space-y-10">
        {/* Featured Hero */}
        <section
          className="rounded-2xl border border-white/[0.08] p-7 md:p-10"
          style={{ background: POSTER_ART[featured.screenTheme].bg }}
        >
          <div className="space-y-3">
            <div className="font-mono text-[11px] uppercase tracking-[0.16em] text-zinc-400">
              <span className="text-[#d4a853]">{featured.formatBadge}</span>
              <span className="mx-2 text-zinc-600">·</span>
              <span>{featured.duration}</span>
              <span className="mx-2 text-zinc-600">·</span>
              <span>{featured.rating}</span>
            </div>

            <h1 className="font-serif text-4xl sm:text-5xl tracking-tight text-white">
              Orbital Horizon
            </h1>

            <div className="pt-2 flex flex-wrap items-center gap-2.5">
              {featured.showtimes.map((st) => (
                <button
                  key={st.id}
                  type="button"
                  onClick={() => onSelectShowtime(featured, { ...st, dateLabel: selectedDay })}
                  className="group flex items-center gap-2.5 rounded-xl border border-white/15 bg-zinc-950/75 px-4 py-2 text-left hover:border-[#d4a853] hover:bg-zinc-900 transition"
                >
                  <span className="font-mono text-sm font-medium text-white">{st.time}</span>
                  <span className="font-mono text-xs text-zinc-400">${st.basePrice}+</span>
                  <ArrowRight className="h-3.5 w-3.5 text-zinc-500 group-hover:text-[#d4a853] group-hover:translate-x-0.5 transition" />
                </button>
              ))}
            </div>
          </div>
        </section>

        {/* Clean 2-Column Grid */}
        <section className="grid grid-cols-1 gap-5 md:grid-cols-2">
          {MOVIES.map((movie) => {
            const art = POSTER_ART[movie.screenTheme];
            return (
              <article
                key={movie.id}
                className="flex flex-col justify-between rounded-2xl border border-white/[0.07] bg-[#111114] p-5 transition hover:border-white/20"
              >
                <div>
                  <div
                    className="mb-4 flex h-24 items-end justify-between rounded-xl border border-white/[0.05] p-3.5"
                    style={{ background: art.bg }}
                  >
                    <span
                      className="font-mono text-[10px] uppercase tracking-[0.18em]"
                      style={{ color: art.accent }}
                    >
                      {art.caption}
                    </span>
                    <span className="font-mono text-[10px] text-zinc-400">{movie.rating}</span>
                  </div>

                  <div className="flex items-baseline justify-between gap-2">
                    <h2 className="font-serif text-2xl text-white tracking-tight">
                      {movie.title}
                    </h2>
                    <span className="text-xs text-zinc-500 shrink-0">
                      {movie.genre} · {movie.duration}
                    </span>
                  </div>
                </div>

                <div className="mt-5 flex flex-wrap gap-2 border-t border-white/[0.06] pt-4">
                  {movie.showtimes.map((st) => {
                    const aud = AUDITORIUMS[st.auditoriumId];
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() =>
                          onSelectShowtime(movie, { ...st, dateLabel: selectedDay })
                        }
                        className="flex items-center gap-2 rounded-lg border border-white/10 bg-zinc-900 px-3 py-1.5 hover:border-[#d4a853] hover:bg-zinc-800 transition"
                      >
                        <span className="font-mono text-xs font-medium text-zinc-100">
                          {st.time}
                        </span>
                        <span className="text-[10px] text-zinc-500">
                          {aud.id.toUpperCase()} · ${st.basePrice}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </article>
            );
          })}
        </section>
      </main>
    </div>
  );
};
