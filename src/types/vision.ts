/**
 * Vision & Non-Verbal Telemetry Type Definitions
 * Used across Pro Interview, Elite Prep, College Assessment, and Peer Interview
 */

export type GazeState = 'camera' | 'away';
export type FramingStatus = 'optimal' | 'too_close' | 'too_far';
export type LightingStatus = 'optimal' | 'backlit' | 'underexposed' | 'glare';
export type PostureState = 'upright' | 'fidgeting';

export type VisionAlertType = 
  | 'EXCESSIVE_FIDGETING'
  | 'BACKLIT_WARNING'
  | 'LOW_LIGHT_WARNING'
  | 'TOO_CLOSE'
  | 'TOO_FAR';

export interface VisionAlert {
  id: string;
  type: VisionAlertType;
  message: string;
  timestamp: number;
  severity: 'low' | 'medium' | 'high';
}

export interface VisionTelemetry {
  timestamp: number;
  eyeContactPercent: number;        // 0 - 100
  currentGaze: GazeState;
  currentPosture: PostureState;
  framingStatus: FramingStatus;
  lightingStatus: LightingStatus;
  isBlinking: boolean;
  isFidgeting: boolean;
  headYawDegrees: number;           // Left/Right rotation
  headPitchDegrees: number;         // Up/Down tilt
  headRollDegrees: number;          // Head tilt
}

export interface FinalVisionReport {
  /** 2 = measured against the student's own normal position. Older reports have no version. */
  version?: 2;
  overallNonVerbalScore: number;    // 0 - 100
  /** How long the student's face could be measured. */
  measuredSeconds?: number;
  inFramePercentage?: number;

  eyeContactPercentage: number;     // Share of time facing the screen
  eyeContactScore: number;          // 0 - 100
  lookAwayCount?: number;           // Looks away of 1.5 seconds or more
  longestLookAwaySeconds?: number;

  postureScore: number;             // 0 - 100
  slouchDurationSeconds: number;
  headTiltSeconds?: number;

  steadinessScore?: number;         // 0 - 100
  fidgetEventsCount: number;

  lightingQuality: LightingStatus;
  framingQuality: FramingStatus;
  strengths: string[];
  areasOfImprovement: string[];
  flags: Array<{
    timestamp: number;
    type: VisionAlertType;
    description: string;
  }>;
}

export interface VisionConfig {
  sampleRateFps?: number;             // Target FPS (default: 7)
  enableLightingCheck?: boolean;      // Silhouette check (default: true)
}
