export type AppPage = "movies" | "seats" | "checkout" | "ticket";

export type SeatTier = "standard" | "prime" | "vip";

export type SeatStatus = "available" | "occupied" | "selected";

export type CameraMode = "overview" | "seat-pov" | "side-profile";

export type ScreenTheme = "scifi" | "cyberpunk" | "coastal" | "heist";

export interface AuditoriumSpec {
  id: string;
  name: string;
  formatLabel: string;
  audioSystem: string;
  projectionSystem: string;
  screenWidth: number;
  screenHeight: number;
  screenCenterY: number;
  screenZ: number;
  screenCurveDepth: number;
  ambientAccent: string;
}

export interface MovieShowtime {
  id: string;
  time: string;
  dateLabel: string;
  auditoriumId: string;
  basePrice: number;
  occupancySeed: number;
  occupancyRate: number;
}

export interface MovieItem {
  id: string;
  title: string;
  tagline: string;
  genre: string;
  duration: string;
  rating: string;
  formatBadge: string;
  posterGradient: string;
  accentColor: string;
  screenTheme: ScreenTheme;
  description: string;
  showtimes: MovieShowtime[];
}

export interface Seat3D {
  id: string; // e.g. "F7"
  row: string; // "A".."J"
  rowIndex: number;
  number: number; // 1..14
  tier: SeatTier;
  price: number;
  status: SeatStatus;
  section: "left" | "center" | "right";
  position: {
    x: number;
    y: number; // floor/riser height at seat
    z: number;
  };
  eyePosition: {
    x: number;
    y: number;
    z: number;
  };
}

export interface SeatViewMetrics {
  seatId: string;
  horizontalFovDeg: number;
  verticalFovDeg: number;
  screenFillPercent: number;
  horizontalOffsetDeg: number; // 0 = dead center
  verticalTiltDeg: number; // positive = looking up
  distanceMeters: number;
  neckComfortScore: number; // 0..100
  acousticsScore: number; // 0..100
  sightlineClearance: number; // 0..100
  overallScore: number; // 0..100
  gradeLabel: string;
  summary: string;
  highlights: string[];
  caution?: string;
}

export interface ConfirmedBooking {
  bookingCode: string;
  movieTitle: string;
  formatLabel: string;
  auditoriumName: string;
  showtime: string;
  dateLabel: string;
  seats: Seat3D[];
  subtotal: number;
  convenienceFee: number;
  total: number;
  bookedAt: string;
}
