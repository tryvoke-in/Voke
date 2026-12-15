import { AuditoriumSpec, MovieItem, Seat3D, SeatTier } from "../types/theater";

export const AUDITORIUMS: Record<string, AuditoriumSpec> = {
  imax: {
    id: "imax",
    name: "Hall 01 • Lumina IMAX Laser",
    formatLabel: "IMAX 4K Dual Laser",
    audioSystem: "12-Channel Precision Spatial",
    projectionSystem: "Dual 4K Laser 1.90:1",
    screenWidth: 17.8,
    screenHeight: 8.6,
    screenCenterY: 5.5,
    screenZ: -15.6,
    screenCurveDepth: 1.45,
    ambientAccent: "#38bdf8",
  },
  dolby: {
    id: "dolby",
    name: "Hall 02 • Dolby Atmos Signature",
    formatLabel: "Dolby Vision + Atmos",
    audioSystem: "64-Speaker Overhead Atmos",
    projectionSystem: "Dolby Dual Laser HDR",
    screenWidth: 15.6,
    screenHeight: 7.0,
    screenCenterY: 5.0,
    screenZ: -15.6,
    screenCurveDepth: 0.65,
    ambientAccent: "#f59e0b",
  },
  luxe: {
    id: "luxe",
    name: "Hall 03 • Velvet Luxe Suite",
    formatLabel: "Luxe 4K Laser",
    audioSystem: "DTS:X Immersive Array",
    projectionSystem: "4K RGB Laser",
    screenWidth: 14.2,
    screenHeight: 6.3,
    screenCenterY: 4.7,
    screenZ: -15.6,
    screenCurveDepth: 0.3,
    ambientAccent: "#a855f7",
  },
};

export const MOVIES: MovieItem[] = [
  {
    id: "orbital-horizon",
    title: "ORBITAL HORIZON",
    tagline: "Beyond the event horizon, silence has a sound.",
    genre: "Sci-Fi Epic",
    duration: "2h 38m",
    rating: "PG-13",
    formatBadge: "IMAX LASER",
    posterGradient: "from-sky-500/30 via-indigo-900/50 to-slate-950",
    accentColor: "#38bdf8",
    screenTheme: "scifi",
    description:
      "Filmed natively for 1.90:1 laser projection. Deep starfields, orbital station dockings, and sweeping planetary horizons reward mid-center immersion.",
    showtimes: [
      {
        id: "oh-1630",
        time: "4:30 PM",
        dateLabel: "Today",
        auditoriumId: "imax",
        basePrice: 16,
        occupancySeed: 101,
        occupancyRate: 0.34,
      },
      {
        id: "oh-1945",
        time: "7:45 PM",
        dateLabel: "Today",
        auditoriumId: "imax",
        basePrice: 19,
        occupancySeed: 204,
        occupancyRate: 0.56,
      },
      {
        id: "oh-2230",
        time: "10:30 PM",
        dateLabel: "Today",
        auditoriumId: "dolby",
        basePrice: 18,
        occupancySeed: 309,
        occupancyRate: 0.28,
      },
    ],
  },
  {
    id: "neon-requiem",
    title: "NEON REQUIEM",
    tagline: "Every memory in Neo-Veridia has a price.",
    genre: "Cyberpunk Noir",
    duration: "2h 14m",
    rating: "R",
    formatBadge: "DOLBY ATMOS",
    posterGradient: "from-amber-500/30 via-rose-900/40 to-slate-950",
    accentColor: "#f59e0b",
    screenTheme: "cyberpunk",
    description:
      "Rain-slicked monorails, holographic skylines, and sub-bass synth scores engineered for overhead Atmos speaker tracking.",
    showtimes: [
      {
        id: "nr-1800",
        time: "6:00 PM",
        dateLabel: "Today",
        auditoriumId: "dolby",
        basePrice: 17,
        occupancySeed: 412,
        occupancyRate: 0.42,
      },
      {
        id: "nr-2100",
        time: "9:00 PM",
        dateLabel: "Today",
        auditoriumId: "dolby",
        basePrice: 20,
        occupancySeed: 518,
        occupancyRate: 0.62,
      },
    ],
  },
  {
    id: "solstice-symphony",
    title: "SOLSTICE SYMPHONY",
    tagline: "One summer along the Amalfi cliffs changed everything.",
    genre: "Drama • Musical",
    duration: "2h 05m",
    rating: "PG",
    formatBadge: "VELVET LUXE",
    posterGradient: "from-orange-500/30 via-purple-900/40 to-slate-950",
    accentColor: "#fb923c",
    screenTheme: "coastal",
    description:
      "Warm golden-hour cinematography and live orchestral mixing designed for intimate sightlines and plush VIP recliners.",
    showtimes: [
      {
        id: "ss-1715",
        time: "5:15 PM",
        dateLabel: "Today",
        auditoriumId: "luxe",
        basePrice: 15,
        occupancySeed: 622,
        occupancyRate: 0.31,
      },
      {
        id: "ss-2015",
        time: "8:15 PM",
        dateLabel: "Today",
        auditoriumId: "luxe",
        basePrice: 17,
        occupancySeed: 731,
        occupancyRate: 0.48,
      },
    ],
  },
  {
    id: "quantum-vault",
    title: "THE QUANTUM VAULT",
    tagline: "Sixty seconds before the clock resets.",
    genre: "Action Thriller",
    duration: "2h 21m",
    rating: "PG-13",
    formatBadge: "IMAX LASER",
    posterGradient: "from-emerald-500/30 via-teal-900/40 to-slate-950",
    accentColor: "#10b981",
    screenTheme: "heist",
    description:
      "Precision architectural set-pieces and razor-sharp laser vault sequences where wide peripheral screen fill puts you inside the heist.",
    showtimes: [
      {
        id: "qv-1845",
        time: "6:45 PM",
        dateLabel: "Today",
        auditoriumId: "imax",
        basePrice: 18,
        occupancySeed: 845,
        occupancyRate: 0.45,
      },
      {
        id: "qv-2145",
        time: "9:45 PM",
        dateLabel: "Today",
        auditoriumId: "luxe",
        basePrice: 17,
        occupancySeed: 952,
        occupancyRate: 0.37,
      },
    ],
  },
];

// Deterministic pseudo-random generator for consistent seat occupancy per showtime
function seededRandom(seed: number): () => number {
  let s = seed % 2147483647;
  if (s <= 0) s += 2147483646;
  return () => {
    s = (s * 16807) % 2147483647;
    return (s - 1) / 2147483646;
  };
}

const ROW_LABELS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"];

export function generateAuditoriumSeats(
  basePrice: number,
  occupancySeed: number,
  occupancyRate: number
): Seat3D[] {
  const rand = seededRandom(occupancySeed);
  const seats: Seat3D[] = [];

  // Realistic stepped riser heights & Z positions
  // Front floor starts at z = -8.2; cross-aisle gap after row D
  let currentZ = -8.4;
  let currentY = 0.22;

  ROW_LABELS.forEach((rowLabel, rowIndex) => {
    const isVipRow = rowIndex >= 8; // Rows I & J are VIP Recliners
    const isPrimeRow = rowIndex >= 4 && rowIndex <= 7; // Rows E..H are Prime Center / Tier

    if (rowIndex > 0) {
      const pitch = isVipRow ? 1.92 : 1.55;
      const crossAisleExtra = rowIndex === 4 ? 0.95 : 0; // Walk aisle between D and E
      currentZ += pitch + crossAisleExtra;

      // Progressive stadium rake (steeper toward the rear so heads never block screen)
      const riserStep = rowIndex <= 2 ? 0.24 : rowIndex <= 5 ? 0.36 : 0.44;
      currentY += riserStep;
    }

    // Standard & Prime rows have 14 seats: Left [1..3], Center [4..11], Right [12..14]
    // VIP rows have 10 wider luxury recliners: Left [1..2], Center [3..8], Right [9..10]
    const totalSeatsInRow = isVipRow ? 10 : 14;
    const seatSpacing = isVipRow ? 1.24 : 0.92;
    const aisleGap = 1.05;

    for (let idx = 0; idx < totalSeatsInRow; idx++) {
      const seatNumber = idx + 1;

      let section: "left" | "center" | "right" = "center";
      let xOffset = 0;

      if (isVipRow) {
        // 1..2 left, 3..8 center, 9..10 right
        const centeredIdx = idx - (totalSeatsInRow - 1) / 2;
        xOffset = centeredIdx * seatSpacing;
        if (seatNumber <= 2) {
          section = "left";
          xOffset -= aisleGap;
        } else if (seatNumber >= 9) {
          section = "right";
          xOffset += aisleGap;
        }
      } else {
        // 1..3 left, 4..11 center, 12..14 right
        const centeredIdx = idx - (totalSeatsInRow - 1) / 2;
        xOffset = centeredIdx * seatSpacing;
        if (seatNumber <= 3) {
          section = "left";
          xOffset -= aisleGap;
        } else if (seatNumber >= 12) {
          section = "right";
          xOffset += aisleGap;
        }
      }

      // Slight ergonomic curve on outer wing seats so they angle subtly inward
      const tier: SeatTier = isVipRow
        ? "vip"
        : isPrimeRow && section === "center"
        ? "prime"
        : rowIndex >= 3 && rowIndex <= 7 && section === "center"
        ? "prime"
        : "standard";

      const tierDelta = tier === "vip" ? 9 : tier === "prime" ? 4 : 0;
      const price = basePrice + tierDelta;

      // Realistic occupancy weighting: center prime seats fill faster than far front/edges
      const centerWeight = section === "center" ? 1.35 : 0.65;
      const rowWeight = rowIndex <= 1 ? 0.35 : rowIndex >= 4 && rowIndex <= 8 ? 1.25 : 0.9;
      const probability = Math.min(0.88, occupancyRate * centerWeight * rowWeight);
      const isOccupied = rand() < probability;

      // Seated eye height: slightly higher in upright seats, relaxed recline in VIP
      const eyeOffsetY = isVipRow ? 1.12 : 1.18;

      seats.push({
        id: `${rowLabel}${seatNumber}`,
        row: rowLabel,
        rowIndex,
        number: seatNumber,
        tier,
        price,
        status: isOccupied ? "occupied" : "available",
        section,
        position: {
          x: Number(xOffset.toFixed(3)),
          y: Number(currentY.toFixed(3)),
          z: Number(currentZ.toFixed(3)),
        },
        eyePosition: {
          x: Number(xOffset.toFixed(3)),
          y: Number((currentY + eyeOffsetY).toFixed(3)),
          z: Number((currentZ - 0.12).toFixed(3)),
        },
      });
    }
  });

  // Group adjacent pairs for realism: avoid isolated single empty center seats if desired,
  // but keep at least a great mix of available seats so users can always test sweet spots.
  return seats;
}
