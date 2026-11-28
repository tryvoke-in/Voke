/**
 * Vision & Non-Verbal Telemetry Type Definitions
 * Used across Pro Interview, Elite Prep, College Assessment, and Peer Interview
 */

export type GazeState = 'camera' | 'screen' | 'away' | 'second_monitor' | 'reading';
export type FramingStatus = 'optimal' | 'too_close' | 'too_far';
export type LightingStatus = 'optimal' | 'backlit' | 'underexposed' | 'glare';
export type PostureState = 'upright' | 'slouching' | 'leaning' | 'fidgeting';

export type VisionAlertType = 
  | 'READING_DETECTED'
  | 'SECOND_MONITOR_GAZE'
  | 'SUSPICIOUS_FREEZE'
  | 'SLOUCHING'
  | 'EXCESSIVE_FIDGETING'
  | 'BACKLIT_WARNING'
  | 'LOW_LIGHT_WARNING'
  | 'FACE_TOUCHING'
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
  facialWarmthScore: number;        // 0 - 100 (smile / composure)
  composureScore: number;           // 0 - 100 (stress resilience)
  isBlinking: boolean;
  isReadingDetected: boolean;
  isSecondMonitorGaze: boolean;
  isFidgeting: boolean;
  headYawDegrees: number;           // Left/Right rotation
  headPitchDegrees: number;         // Up/Down tilt
  headRollDegrees: number;          // Head tilt
}

export interface FinalVisionReport {
  overallNonVerbalScore: number;    // 0 - 100
  eyeContactScore: number;          // 0 - 100
  composureScore: number;           // 0 - 100
  postureScore: number;             // 0 - 100
  integrityScore: number;           // 0 - 100
  
  // Specific event aggregates
  eyeContactPercentage: number;
  readingPatternAlerts: number;
  secondMonitorGazeSeconds: number;
  slouchDurationSeconds: number;
  fidgetEventsCount: number;
  faceTouchingCount: number;
  stressReactionCount: number;
  lightingQuality: LightingStatus;
  framingQuality: FramingStatus;
  
  // Qualitative feedback tags for the recruiter/student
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
  enableReadingDetection?: boolean;   // Saccadic eye tracking (default: true)
  enableSecondMonitorAlert?: boolean; // Head yaw > 22 deg (default: true)
  enablePostureAlerts?: boolean;      // Slouch & fidget check (default: true)
  enableLightingCheck?: boolean;      // Silhouette check (default: true)
  minCameraFocusScore?: number;       // Default threshold: 0.15
}
