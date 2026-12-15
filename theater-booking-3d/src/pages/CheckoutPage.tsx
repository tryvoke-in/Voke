import React, { useState } from "react";
import { ArrowLeft, CreditCard, Smartphone } from "lucide-react";
import { AuditoriumSpec, ConfirmedBooking, MovieItem, MovieShowtime, Seat3D } from "../types/theater";

interface CheckoutPageProps {
  movie: MovieItem;
  showtime: MovieShowtime;
  auditorium: AuditoriumSpec;
  selectedSeats: Seat3D[];
  onBackToSeats: () => void;
  onCompleteBooking: (booking: ConfirmedBooking) => void;
}

export const CheckoutPage: React.FC<CheckoutPageProps> = ({
  movie,
  showtime,
  auditorium,
  selectedSeats,
  onBackToSeats,
  onCompleteBooking,
}) => {
  const [guestName, setGuestName] = useState("Alex Mercer");
  const [guestEmail, setGuestEmail] = useState("alex@luminacinema.com");
  const [paymentMethod, setPaymentMethod] = useState<"card" | "wallet">("card");
  const [cardLast4, setCardLast4] = useState("4242 8810 1920 4092");
  const [cardExpiry, setCardExpiry] = useState("08 / 29");
  const [cardCvc, setCardCvc] = useState("842");

  const subtotal = selectedSeats.reduce((sum, s) => sum + s.price, 0);
  const convenienceFee = Number((selectedSeats.length * 1.5).toFixed(2));
  const total = Number((subtotal + convenienceFee).toFixed(2));

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const code = `LUM-${Math.random().toString(36).substring(2, 6).toUpperCase()}-${Math.floor(
      1000 + Math.random() * 9000
    )}`;
    onCompleteBooking({
      bookingCode: code,
      movieTitle: movie.title,
      formatLabel: auditorium.formatLabel,
      auditoriumName: auditorium.name,
      showtime: showtime.time,
      dateLabel: showtime.dateLabel,
      seats: selectedSeats,
      subtotal,
      convenienceFee,
      total,
      bookedAt: new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" }),
    });
  };

  return (
    <div className="page-enter min-h-screen bg-[#09090b] text-zinc-100">
      <header className="border-b border-white/[0.06]">
        <div className="mx-auto flex max-w-3xl items-center justify-between px-6 py-4">
          <button
            type="button"
            onClick={onBackToSeats}
            className="flex items-center gap-1.5 text-xs font-medium text-zinc-400 hover:text-white transition"
          >
            <ArrowLeft className="h-4 w-4" />
            Seats
          </button>
          <span className="font-serif text-lg text-white">Checkout</span>
          <div className="w-12" />
        </div>
      </header>

      <main className="mx-auto max-w-3xl px-6 py-10">
        <form onSubmit={handleSubmit} className="grid grid-cols-1 gap-6 md:grid-cols-12">
          <div className="space-y-5 md:col-span-7">
            <section className="rounded-2xl border border-white/[0.07] bg-[#111114] p-5 space-y-3.5">
              <div className="text-xs font-medium text-zinc-400">Guest</div>
              <input
                type="text"
                required
                placeholder="Full Name"
                value={guestName}
                onChange={(e) => setGuestName(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#d4a853]"
              />
              <input
                type="email"
                required
                placeholder="Email"
                value={guestEmail}
                onChange={(e) => setGuestEmail(e.target.value)}
                className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 text-sm text-white outline-none focus:border-[#d4a853]"
              />
            </section>

            <section className="rounded-2xl border border-white/[0.07] bg-[#111114] p-5 space-y-3.5">
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setPaymentMethod("card")}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-medium transition ${
                    paymentMethod === "card"
                      ? "border-[#d4a853] bg-[#d4a853]/10 text-[#e7c47a]"
                      : "border-white/10 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <CreditCard className="h-3.5 w-3.5" />
                  Card
                </button>
                <button
                  type="button"
                  onClick={() => setPaymentMethod("wallet")}
                  className={`flex items-center justify-center gap-2 rounded-xl border py-2 text-xs font-medium transition ${
                    paymentMethod === "wallet"
                      ? "border-[#d4a853] bg-[#d4a853]/10 text-[#e7c47a]"
                      : "border-white/10 bg-zinc-950 text-zinc-400 hover:text-zinc-200"
                  }`}
                >
                  <Smartphone className="h-3.5 w-3.5" />
                  Express Pay
                </button>
              </div>

              {paymentMethod === "card" && (
                <div className="space-y-2.5">
                  <input
                    type="text"
                    required
                    placeholder="Card Number"
                    value={cardLast4}
                    onChange={(e) => setCardLast4(e.target.value)}
                    className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-[#d4a853]"
                  />
                  <div className="grid grid-cols-2 gap-2.5">
                    <input
                      type="text"
                      required
                      placeholder="MM / YY"
                      value={cardExpiry}
                      onChange={(e) => setCardExpiry(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-[#d4a853]"
                    />
                    <input
                      type="text"
                      required
                      placeholder="CVC"
                      value={cardCvc}
                      onChange={(e) => setCardCvc(e.target.value)}
                      className="w-full rounded-xl border border-white/10 bg-zinc-950 px-3.5 py-2.5 font-mono text-sm text-white outline-none focus:border-[#d4a853]"
                    />
                  </div>
                </div>
              )}
            </section>
          </div>

          <aside className="md:col-span-5">
            <div className="rounded-2xl border border-white/[0.07] bg-[#111114] p-5 space-y-4">
              <div>
                <h2 className="font-serif text-xl text-white">{movie.title}</h2>
                <p className="mt-0.5 text-xs text-zinc-400">
                  {showtime.dateLabel}, {showtime.time} · {auditorium.formatLabel}
                </p>
              </div>

              <div className="border-t border-white/[0.06] pt-3 space-y-1.5">
                {selectedSeats.map((s) => (
                  <div key={s.id} className="flex justify-between text-xs">
                    <span className="font-mono text-zinc-200">{s.id}</span>
                    <span className="font-mono text-zinc-400">${s.price.toFixed(2)}</span>
                  </div>
                ))}
                <div className="flex justify-between text-xs text-zinc-500 pt-1">
                  <span>Fee</span>
                  <span className="font-mono">${convenienceFee.toFixed(2)}</span>
                </div>
              </div>

              <div className="flex justify-between border-t border-white/[0.06] pt-3 text-sm font-semibold text-white">
                <span>Total</span>
                <span className="font-mono text-[#e7c47a]">${total.toFixed(2)}</span>
              </div>

              <button
                type="submit"
                className="w-full rounded-xl bg-[#d4a853] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-zinc-950 hover:bg-[#e1b868] transition"
              >
                Pay ${total.toFixed(2)}
              </button>
            </div>
          </aside>
        </form>
      </main>
    </div>
  );
};
