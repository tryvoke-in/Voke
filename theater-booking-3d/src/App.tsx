import { useMemo, useState } from "react";
import { AUDITORIUMS, MOVIES, generateAuditoriumSeats } from "./data/movies";
import { MoviesPage } from "./pages/MoviesPage";
import { SeatSelectionPage } from "./pages/SeatSelectionPage";
import { CheckoutPage } from "./pages/CheckoutPage";
import { TicketPage } from "./pages/TicketPage";
import {
  AppPage,
  CameraMode,
  ConfirmedBooking,
  MovieItem,
  MovieShowtime,
  Seat3D,
} from "./types/theater";

export function App() {
  const [page, setPage] = useState<AppPage>("movies");
  const [selectedMovie, setSelectedMovie] = useState<MovieItem>(MOVIES[0]);
  const [selectedShowtime, setSelectedShowtime] = useState<MovieShowtime>(
    MOVIES[0].showtimes[1] ?? MOVIES[0].showtimes[0]
  );
  const [selectedSeatIds, setSelectedSeatIds] = useState<string[]>([]);
  const [previewSeatId, setPreviewSeatId] = useState<string | null>(null);
  const [seatCameraMode, setSeatCameraMode] = useState<CameraMode>("overview");
  const [bookedSeatIdsByShowtime, setBookedSeatIdsByShowtime] = useState<
    Record<string, string[]>
  >({});
  const [lastBooking, setLastBooking] = useState<ConfirmedBooking | null>(null);

  const auditorium = useMemo(
    () => AUDITORIUMS[selectedShowtime.auditoriumId] ?? AUDITORIUMS.imax,
    [selectedShowtime.auditoriumId]
  );

  const seats: Seat3D[] = useMemo(() => {
    const generated = generateAuditoriumSeats(
      selectedShowtime.basePrice,
      selectedShowtime.occupancySeed,
      selectedShowtime.occupancyRate
    );
    const bookedForShow = new Set(bookedSeatIdsByShowtime[selectedShowtime.id] ?? []);
    if (bookedForShow.size === 0) return generated;
    return generated.map((s) =>
      bookedForShow.has(s.id) ? { ...s, status: "occupied" } : s
    );
  }, [selectedShowtime, bookedSeatIdsByShowtime]);

  const selectedSeats = useMemo(
    () => seats.filter((s) => selectedSeatIds.includes(s.id)),
    [seats, selectedSeatIds]
  );

  const handleSelectShowtime = (movie: MovieItem, showtime: MovieShowtime) => {
    setSelectedMovie(movie);
    setSelectedShowtime(showtime);
    setSelectedSeatIds([]);
    setPreviewSeatId(null);
    setSeatCameraMode("overview");
    setPage("seats");
  };

  const handleCompleteBooking = (booking: ConfirmedBooking) => {
    setLastBooking(booking);
    setBookedSeatIdsByShowtime((prev) => ({
      ...prev,
      [selectedShowtime.id]: [
        ...(prev[selectedShowtime.id] ?? []),
        ...booking.seats.map((s) => s.id),
      ],
    }));
    setSelectedSeatIds([]);
    setPage("ticket");
  };

  const handlePreviewBookedSeatIn3D = (seat: Seat3D) => {
    setPreviewSeatId(seat.id);
    setSeatCameraMode("seat-pov");
    setPage("seats");
  };

  if (page === "movies") {
    return (
      <MoviesPage
        onSelectShowtime={handleSelectShowtime}
        lastBooking={lastBooking}
        onOpenLastTicket={() => setPage("ticket")}
      />
    );
  }

  if (page === "checkout") {
    return (
      <CheckoutPage
        movie={selectedMovie}
        showtime={selectedShowtime}
        auditorium={auditorium}
        selectedSeats={selectedSeats}
        onBackToSeats={() => setPage("seats")}
        onCompleteBooking={handleCompleteBooking}
      />
    );
  }

  if (page === "ticket" && lastBooking) {
    return (
      <TicketPage
        booking={lastBooking}
        onPreviewSeatIn3D={handlePreviewBookedSeatIn3D}
        onBackToMovies={() => setPage("movies")}
      />
    );
  }

  return (
    <SeatSelectionPage
      movie={selectedMovie}
      showtime={selectedShowtime}
      auditorium={auditorium}
      seats={seats}
      selectedSeatIds={selectedSeatIds}
      initialPreviewSeatId={previewSeatId}
      initialCameraMode={seatCameraMode}
      onChangeSelectedSeatIds={setSelectedSeatIds}
      onBackToMovies={() => setPage("movies")}
      onProceedToCheckout={() => setPage("checkout")}
    />
  );
}

export default App;
