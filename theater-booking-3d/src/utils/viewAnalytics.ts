import { AuditoriumSpec, Seat3D, SeatViewMetrics } from "../types/theater";

const RAD_TO_DEG = 180 / Math.PI;

export function computeSeatViewMetrics(
  seat: Seat3D,
  spec: AuditoriumSpec
): SeatViewMetrics {
  const ex = seat.eyePosition.x;
  const ey = seat.eyePosition.y;
  const ez = seat.eyePosition.z;

  const dx = 0 - ex;
  const dy = spec.screenCenterY - ey;
  const dz = spec.screenZ - ez; // negative (screen is in -Z)

  const horizontalDist = Math.hypot(dx, dz);
  const distanceMeters = Math.hypot(dx, dy, dz);

  // Angle from screen normal (0 deg = dead center)
  const horizontalOffsetDeg = Math.abs(Math.atan2(dx, Math.abs(dz)) * RAD_TO_DEG);

  // Vertical neck tilt (positive = tilting head up toward screen center)
  const verticalTiltDeg = Math.atan2(dy, horizontalDist) * RAD_TO_DEG;

  // Horizontal FOV subtended by left and right screen edges from viewer eye
  const halfW = spec.screenWidth / 2;
  const edgeZ = spec.screenZ + spec.screenCurveDepth; // curved edges curve slightly toward audience
  const leftVecX = -halfW - ex;
  const rightVecX = halfW - ex;
  const edgeVecZ = edgeZ - ez;

  const dotH = leftVecX * rightVecX + edgeVecZ * edgeVecZ;
  const magL = Math.hypot(leftVecX, edgeVecZ);
  const magR = Math.hypot(rightVecX, edgeVecZ);
  const cosH = Math.max(-1, Math.min(1, dotH / (magL * magR)));
  const horizontalFovDeg = Math.acos(cosH) * RAD_TO_DEG;

  // Vertical FOV subtended by top and bottom edges of screen
  const topY = spec.screenCenterY + spec.screenHeight / 2 - ey;
  const botY = spec.screenCenterY - spec.screenHeight / 2 - ey;
  const centerDz = spec.screenZ - ez;
  const dotV = topY * botY + centerDz * centerDz;
  const magT = Math.hypot(topY, centerDz);
  const magB = Math.hypot(botY, centerDz);
  const cosV = Math.max(-1, Math.min(1, dotV / (magT * magB)));
  const verticalFovDeg = Math.acos(cosV) * RAD_TO_DEG;

  // Perceived screen fill relative to typical ~95 deg natural seated attention cone
  const screenFillPercent = Math.min(
    99,
    Math.max(22, Math.round((horizontalFovDeg / 68) * 100))
  );

  // Neck comfort score: SMPTE ideal vertical gaze is <= 15 deg up (sweet spot -2..+12 deg)
  const excessTilt = Math.max(0, verticalTiltDeg - 13);
  const neckComfortScore = Math.max(
    32,
    Math.min(100, Math.round(100 - excessTilt * 3.8))
  );

  // Horizontal alignment score (penalizes steep side-angle distortion)
  const anglePenalty = Math.max(0, horizontalOffsetDeg - 4) * 1.45;

  // Immersion FOV ideal window (THX/SMPTE target ~38°–52°)
  const fovIdealDist =
    horizontalFovDeg < 34
      ? (34 - horizontalFovDeg) * 1.6
      : horizontalFovDeg > 56
      ? (horizontalFovDeg - 56) * 1.9
      : 0;

  // Acoustics sweet spot: centered ~60% back in the room
  const idealAudioZ = -1.2;
  const audioDist = Math.hypot(ex * 1.15, (ez - idealAudioZ) * 0.75);
  const acousticsScore = Math.max(
    58,
    Math.min(100, Math.round(100 - audioDist * 3.1))
  );

  // Sightline clearance based on progressive stadium rake
  const sightlineClearance =
    seat.rowIndex === 0
      ? 100
      : Math.min(100, Math.max(82, Math.round(90 + seat.rowIndex * 1.2)));

  const rawOverall =
    100 - anglePenalty - fovIdealDist - excessTilt * 1.65 - (100 - acousticsScore) * 0.22;
  const overallScore = Math.max(48, Math.min(99, Math.round(rawOverall)));

  let gradeLabel = "Great View";
  if (overallScore >= 93) gradeLabel = "Director's Sweet Spot";
  else if (overallScore >= 86) gradeLabel = "Prime Immersion";
  else if (overallScore >= 76) gradeLabel = "Balanced View";
  else if (seat.rowIndex <= 1) gradeLabel = "Front-Row Intense";
  else gradeLabel = "Side Perspective";

  const highlights: string[] = [];
  if (horizontalOffsetDeg <= 6) highlights.push("Dead-center axis");
  else if (horizontalOffsetDeg <= 16) highlights.push("Mild off-axis angle");

  if (horizontalFovDeg >= 38 && horizontalFovDeg <= 54) {
    highlights.push("THX-ideal field of view");
  } else if (horizontalFovDeg > 54) {
    highlights.push("Ultra-wide peripheral fill");
  } else {
    highlights.push("Full-frame easy scanning");
  }

  if (seat.tier === "vip") {
    highlights.push("Power recliner & extra pitch");
  } else if (acousticsScore >= 90) {
    highlights.push("Spatial audio sweet spot");
  } else {
    highlights.push("Clear stadium sightline");
  }

  let caution: string | undefined;
  if (verticalTiltDeg > 19) {
    caution = `Looking ${Math.round(verticalTiltDeg)}° upward — front row intensity`;
  } else if (horizontalOffsetDeg > 22) {
    caution = `${Math.round(horizontalOffsetDeg)}° side angle — slight screen perspective skew`;
  }

  const summary =
    overallScore >= 92
      ? "Reference-grade sightlines with balanced horizon framing and zero neck strain."
      : overallScore >= 82
      ? "Crisp full-screen framing with comfortable viewing elevation and strong stereo focus."
      : seat.rowIndex <= 1
      ? "Extreme close-up scale that fills your entire peripheral vision."
      : "Clean unobstructed view of the full canvas from an angled vantage point.";

  return {
    seatId: seat.id,
    horizontalFovDeg: Number(horizontalFovDeg.toFixed(1)),
    verticalFovDeg: Number(verticalFovDeg.toFixed(1)),
    screenFillPercent,
    horizontalOffsetDeg: Number(horizontalOffsetDeg.toFixed(1)),
    verticalTiltDeg: Number(verticalTiltDeg.toFixed(1)),
    distanceMeters: Number(distanceMeters.toFixed(1)),
    neckComfortScore,
    acousticsScore,
    sightlineClearance,
    overallScore,
    gradeLabel,
    summary,
    highlights,
    caution,
  };
}

export function findBestContiguousSeats(
  seats: Seat3D[],
  spec: AuditoriumSpec,
  count: number
): Seat3D[] {
  const byRow = new Map<string, Seat3D[]>();
  seats.forEach((s) => {
    const arr = byRow.get(s.row) ?? [];
    arr.push(s);
    byRow.set(s.row, arr);
  });

  let bestGroup: Seat3D[] = [];
  let bestAvgScore = -1;

  byRow.forEach((rowSeats) => {
    const sorted = [...rowSeats].sort((a, b) => a.number - b.number);
    for (let i = 0; i <= sorted.length - count; i++) {
      const slice = sorted.slice(i, i + count);
      const allAvailable = slice.every((s) => s.status !== "occupied");
      const sameSection = slice.every((s) => s.section === slice[0].section);
      const consecutiveNums = slice.every(
        (s, idx) => idx === 0 || s.number === slice[idx - 1].number + 1
      );
      if (!allAvailable || !sameSection || !consecutiveNums) continue;

      const avg =
        slice.reduce((acc, s) => acc + computeSeatViewMetrics(s, spec).overallScore, 0) /
        count;
      if (avg > bestAvgScore) {
        bestAvgScore = avg;
        bestGroup = slice;
      }
    }
  });

  return bestGroup;
}
