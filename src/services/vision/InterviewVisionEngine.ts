/**
 * InterviewVisionEngine
 * Real-time, 100% Client-Side Computer Vision Engine for Technical & Behavioral Interviews.
 * Powered by Google MediaPipe FaceLandmarker WebAssembly + WebGL GPU delegate.
 */

import { FilesetResolver, FaceLandmarker } from '@mediapipe/tasks-vision';
import { 
  VisionConfig, 
  VisionTelemetry, 
  VisionAlert, 
  FinalVisionReport,
  GazeState,
  PostureState,
  FramingStatus,
  LightingStatus 
} from '@/types/vision';
import type { GazeFrame } from '@/services/proctoring/GazeMonitor';

// Must match the @mediapipe/tasks-vision version in package.json.
const MEDIAPIPE_WASM_CDN = "https://cdn.jsdelivr.net/npm/@mediapipe/tasks-vision@1.2.3/wasm";
const MODEL_ASSET_PATH = "https://storage.googleapis.com/mediapipe-models/face_landmarker/face_landmarker/float16/1/face_landmarker.task";

export class InterviewVisionEngine {
  private landmarker: FaceLandmarker | null = null;
  private isInitialized = false;
  private isRunning = false;
  private animFrameId: number | null = null;
  private lastSampleTime = 0;
  private config: Required<VisionConfig>;

  // Dedicated offscreen canvas for luminance & pixel checks
  private offscreenCanvas: HTMLCanvasElement;
  private offscreenCtx: CanvasRenderingContext2D | null;

  // Running History & Buffers for Mathematical Wave Analyzers
  private irisXHistory: Array<{ time: number; x: number }> = [];
  private headPositionHistory: Array<{ time: number; x: number; y: number }> = [];
  private blinkHistory: Array<{ time: number }> = [];
  private stressEventTimestamps: number[] = [];

  // Accumulated Session Metrics
  private sessionStartTime = 0;
  private totalSampleCount = 0;
  private cameraFocusSamples = 0;
  private screenFocusSamples = 0;
  private secondMonitorSeconds = 0;
  private slouchSeconds = 0;
  private fidgetEvents = 0;
  private readingAlerts = 0;
  private faceTouchCount = 0;
  private warmthScoreSum = 0;
  private composureScoreSum = 0;
  private flagsList: Array<{ timestamp: number; type: any; description: string }> = [];

  /** Receives the raw head and eye direction of every frame, including frames without a face. */
  public onGazeFrame: ((frame: GazeFrame) => void) | null = null;

  // Live State Tracking
  private currentYaw = 0;
  private currentPitch = 0;
  private currentRoll = 0;
  private lastAlertTimes: Record<string, number> = {};

  constructor(config?: VisionConfig) {
    this.config = {
      sampleRateFps: config?.sampleRateFps ?? 7,
      enableReadingDetection: config?.enableReadingDetection ?? true,
      enableSecondMonitorAlert: config?.enableSecondMonitorAlert ?? true,
      enablePostureAlerts: config?.enablePostureAlerts ?? true,
      enableLightingCheck: config?.enableLightingCheck ?? true,
      minCameraFocusScore: config?.minCameraFocusScore ?? 0.18,
    };

    this.offscreenCanvas = document.createElement('canvas');
    this.offscreenCanvas.width = 160;
    this.offscreenCanvas.height = 90;
    this.offscreenCtx = this.offscreenCanvas.getContext('2d', { willReadFrequently: true });
  }

  /**
   * Initializes MediaPipe FaceLandmarker with GPU delegate
   */
  public async initialize(): Promise<void> {
    if (this.isInitialized && this.landmarker) return;

    try {
      console.log('[InterviewVisionEngine] Initializing MediaPipe WASM...');
      const filesetResolver = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);
      
      this.landmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
        baseOptions: {
          modelAssetPath: MODEL_ASSET_PATH,
          delegate: "GPU",
        },
        outputFaceBlendshapes: true,
        outputFacialTransformationMatrixes: true,
        runningMode: "VIDEO",
        numFaces: 1,
      });

      this.isInitialized = true;
      console.log('[InterviewVisionEngine] FaceLandmarker initialized successfully.');
    } catch (err) {
      console.error('[InterviewVisionEngine] Failed to initialize MediaPipe:', err);
      // Fallback: try CPU delegate if WebGL/GPU failed
      try {
        const filesetResolver = await FilesetResolver.forVisionTasks(MEDIAPIPE_WASM_CDN);
        this.landmarker = await FaceLandmarker.createFromOptions(filesetResolver, {
          baseOptions: {
            modelAssetPath: MODEL_ASSET_PATH,
            delegate: "CPU",
          },
          outputFaceBlendshapes: true,
          outputFacialTransformationMatrixes: true,
          runningMode: "VIDEO",
          numFaces: 1,
        });
        this.isInitialized = true;
        console.log('[InterviewVisionEngine] FaceLandmarker initialized on CPU fallback.');
      } catch (cpuErr) {
        console.error('[InterviewVisionEngine] Fatal error initializing vision engine:', cpuErr);
        throw cpuErr;
      }
    }
  }

  /**
   * Starts real-time processing loop on an HTMLVideoElement
   */
  public start(
    video: HTMLVideoElement,
    onTelemetry: (telemetry: VisionTelemetry) => void,
    onAlert: (alert: VisionAlert) => void
  ): void {
    if (!this.isInitialized || !this.landmarker) {
      console.warn('[InterviewVisionEngine] Engine not initialized yet.');
      return;
    }

    if (this.isRunning) return;
    this.isRunning = true;
    this.sessionStartTime = Date.now();

    const sampleIntervalMs = 1000 / this.config.sampleRateFps;

    const loop = (timestamp: number) => {
      if (!this.isRunning) return;

      if (video.readyState >= HTMLMediaElement.HAVE_CURRENT_DATA) {
        const now = performance.now();
        if (now - this.lastSampleTime >= sampleIntervalMs) {
          this.lastSampleTime = now;
          this.processFrame(video, timestamp, onTelemetry, onAlert);
        }
      }

      this.animFrameId = requestAnimationFrame(loop);
    };

    this.animFrameId = requestAnimationFrame(loop);
    console.log(`[InterviewVisionEngine] Vision processing loop started at ${this.config.sampleRateFps} FPS.`);
  }

  /**
   * Stops the vision loop
   */
  public stop(): void {
    this.isRunning = false;
    if (this.animFrameId) {
      cancelAnimationFrame(this.animFrameId);
      this.animFrameId = null;
    }
    console.log('[InterviewVisionEngine] Vision processing loop stopped.');
  }

  /**
   * Frame-by-frame analysis core
   */
  private processFrame(
    video: HTMLVideoElement,
    timestamp: number,
    onTelemetry: (telemetry: VisionTelemetry) => void,
    onAlert: (alert: VisionAlert) => void
  ): void {
    if (!this.landmarker) return;

    try {
      const results = this.landmarker.detectForVideo(video, timestamp);
      this.totalSampleCount++;

      if (!results || !results.faceLandmarks || results.faceLandmarks.length === 0) {
        // Face not in frame
        this.onGazeFrame?.({ time: Date.now(), faceVisible: false, yaw: 0, pitch: 0, eyeX: 0, eyeY: 0, blinking: false });
        return;
      }

      const landmarks = results.faceLandmarks[0];
      const blendshapes = results.faceBlendshapes?.[0]?.categories || [];
      const matrix = results.facialTransformationMatrixes?.[0]?.data;

      const bsMap = new Map<string, number>();
      for (const bs of blendshapes) {
        bsMap.set(bs.categoryName, bs.score);
      }

      // ── 1. Head Pose Euler Angles (Pitch, Yaw, Roll) ─────────────────────────
      this.extractHeadPose(matrix, landmarks);

      // ── 2. Eye Gaze & Focus State ────────────────────────────────────────────
      const eyeLookDown = (bsMap.get('eyeLookDownLeft') || 0) + (bsMap.get('eyeLookDownRight') || 0);
      const eyesLeft = ((bsMap.get('eyeLookOutLeft') || 0) + (bsMap.get('eyeLookInRight') || 0)) / 2;
      const eyesRight = ((bsMap.get('eyeLookInLeft') || 0) + (bsMap.get('eyeLookOutRight') || 0)) / 2;
      const eyesUp = ((bsMap.get('eyeLookUpLeft') || 0) + (bsMap.get('eyeLookUpRight') || 0)) / 2;
      const eyeBlink = ((bsMap.get('eyeBlinkLeft') || 0) + (bsMap.get('eyeBlinkRight') || 0)) / 2 > 0.55;

      this.onGazeFrame?.({
        time: Date.now(),
        faceVisible: true,
        yaw: this.currentYaw,
        pitch: this.currentPitch,
        eyeX: eyesLeft - eyesRight,
        eyeY: eyesUp - eyeLookDown / 2,
        blinking: eyeBlink,
      });

      let gaze: GazeState = 'camera';
      const absYaw = Math.abs(this.currentYaw);

      if (absYaw > 22) {
        gaze = 'second_monitor';
        this.secondMonitorSeconds += (1 / this.config.sampleRateFps);
        this.emitDebouncedAlert(
          'SECOND_MONITOR_GAZE',
          'Looking away at a secondary screen or monitor.',
          'medium',
          onAlert
        );
      } else if (eyeLookDown > 0.40 || this.currentPitch < -16) {
        gaze = 'screen';
        this.screenFocusSamples++;
      } else if (eyeLookDown < 0.22 && absYaw < 12 && Math.abs(this.currentPitch) < 14) {
        gaze = 'camera';
        this.cameraFocusSamples++;
      } else {
        gaze = 'away';
      }

      // Saccadic Reading Detector
      const isReading = this.detectSaccadicReading(landmarks, onAlert);
      if (isReading) {
        gaze = 'reading';
      }

      // ── 3. Posture & Framing ─────────────────────────────────────────────────
      const { posture, framing } = this.analyzePostureAndFraming(landmarks, onAlert);
      if (posture === 'slouching') {
        this.slouchSeconds += (1 / this.config.sampleRateFps);
      }

      // ── 4. Facial Expressions & Micro-Reactions ──────────────────────────────
      const smile = Math.max(bsMap.get('mouthSmileLeft') || 0, bsMap.get('mouthSmileRight') || 0);
      const frown = Math.max(bsMap.get('browDownLeft') || 0, bsMap.get('browDownRight') || 0);
      const lipBite = (bsMap.get('mouthRollUpper') || 0) + (bsMap.get('mouthRollLower') || 0);
      const panicBrow = bsMap.get('browInnerUp') || 0;

      const isStressed = (frown > 0.45 && lipBite > 0.30) || (panicBrow > 0.50 && lipBite > 0.25);
      if (isStressed) {
        this.stressEventTimestamps.push(Date.now());
      }

      const facialWarmth = Math.round(Math.min(100, Math.max(0, smile * 100)));
      const composure = Math.round(Math.max(10, 100 - (frown * 50) - (lipBite * 40)));
      this.warmthScoreSum += facialWarmth;
      this.composureScoreSum += composure;

      // ── 5. Lighting & Silhouette Analysis ────────────────────────────────────
      const lighting = this.analyzeLighting(video, landmarks, onAlert);

      // ── 6. Live Telemetry Metric Generation ──────────────────────────────────
      const liveEyeContactPercent = this.totalSampleCount > 0 
        ? Math.round((this.cameraFocusSamples / this.totalSampleCount) * 100)
        : 85;

      const liveTelemetry: VisionTelemetry = {
        timestamp: Date.now(),
        eyeContactPercent: Math.min(100, Math.max(0, liveEyeContactPercent)),
        currentGaze: gaze,
        currentPosture: posture,
        framingStatus: framing,
        lightingStatus: lighting,
        facialWarmthScore: facialWarmth,
        composureScore: composure,
        isBlinking: eyeBlink,
        isReadingDetected: isReading,
        isSecondMonitorGaze: gaze === 'second_monitor',
        isFidgeting: posture === 'fidgeting',
        headYawDegrees: Math.round(this.currentYaw),
        headPitchDegrees: Math.round(this.currentPitch),
        headRollDegrees: Math.round(this.currentRoll),
      };

      onTelemetry(liveTelemetry);
    } catch (err) {
      // Non-fatal frame processing error
      console.warn('[InterviewVisionEngine] Frame error:', err);
    }
  }

  /**
   * Saccadic Waveform Analyzer: Detects line-by-line reading off screen / ChatGPT
   */
  private detectSaccadicReading(landmarks: any[], onAlert: (alert: VisionAlert) => void): boolean {
    if (!this.config.enableReadingDetection) return false;

    // Landmark 468 = Left Iris Center, Landmark 473 = Right Iris Center
    const leftIris = landmarks[468] || landmarks[473];
    if (!leftIris) return false;

    const now = Date.now();
    this.irisXHistory.push({ time: now, x: leftIris.x });

    // Keep 4-second rolling window
    this.irisXHistory = this.irisXHistory.filter(pt => now - pt.time <= 4000);
    if (this.irisXHistory.length < 15) return false;

    // Check for sawtooth regression jumps (jump back to left: dx < -0.04 within 150ms)
    let leftwardJumps = 0;
    for (let i = 1; i < this.irisXHistory.length; i++) {
      const dt = this.irisXHistory[i].time - this.irisXHistory[i - 1].time;
      const dx = this.irisXHistory[i].x - this.irisXHistory[i - 1].x;
      if (dt <= 180 && dx < -0.035) {
        leftwardJumps++;
      }
    }

    if (leftwardJumps >= 3) {
      this.readingAlerts++;
      this.emitDebouncedAlert(
        'READING_DETECTED',
        'Line-by-line reading pattern detected (possible notes or external screen).',
        'high',
        onAlert
      );
      return true;
    }

    return false;
  }

  /**
   * Analyzes posture, slouching, distance framing, and fidgeting variance
   */
  private analyzePostureAndFraming(
    landmarks: any[], 
    onAlert: (alert: VisionAlert) => void
  ): { posture: PostureState; framing: FramingStatus } {
    let minX = 1, maxX = 0, minY = 1, maxY = 0;
    for (const lm of landmarks) {
      if (lm.x < minX) minX = lm.x;
      if (lm.x > maxX) maxX = lm.x;
      if (lm.y < minY) minY = lm.y;
      if (lm.y > maxY) maxY = lm.y;
    }

    const faceWidth = maxX - minX;
    const faceHeight = maxY - minY;
    const faceArea = faceWidth * faceHeight;
    const faceCenterY = (minY + maxY) / 2;
    const faceCenterX = (minX + maxX) / 2;

    // 1. Framing
    let framing: FramingStatus = 'optimal';
    if (faceArea < 0.05) {
      framing = 'too_far';
      this.emitDebouncedAlert('TOO_FAR', 'Sitting too far from camera. Adjust for chest-up framing.', 'low', onAlert);
    } else if (faceArea > 0.30) {
      framing = 'too_close';
      this.emitDebouncedAlert('TOO_CLOSE', 'Camera too close. Step back slightly.', 'low', onAlert);
    }

    // 2. Slouching (Nose/chin center too low in frame)
    let posture: PostureState = 'upright';
    if (faceCenterY > 0.65) {
      posture = 'slouching';
      this.emitDebouncedAlert('SLOUCHING', 'Slouching detected. Sit upright to project confidence.', 'low', onAlert);
    }

    // 3. Fidgeting Variance (Rolling 5-second window)
    const now = Date.now();
    this.headPositionHistory.push({ time: now, x: faceCenterX, y: faceCenterY });
    this.headPositionHistory = this.headPositionHistory.filter(p => now - p.time <= 5000);

    if (this.headPositionHistory.length >= 20) {
      const avgX = this.headPositionHistory.reduce((s, p) => s + p.x, 0) / this.headPositionHistory.length;
      const avgY = this.headPositionHistory.reduce((s, p) => s + p.y, 0) / this.headPositionHistory.length;
      const variance = this.headPositionHistory.reduce((s, p) => s + Math.hypot(p.x - avgX, p.y - avgY), 0) / this.headPositionHistory.length;

      if (variance > 0.048) {
        posture = 'fidgeting';
        this.fidgetEvents++;
        this.emitDebouncedAlert('EXCESSIVE_FIDGETING', 'Fidgeting or chair-rocking detected. Maintain a steady posture.', 'low', onAlert);
      }
    }

    return { posture, framing };
  }

  /**
   * Fast canvas pixel luminance analysis for backlit silhouettes & low-light
   */
  private analyzeLighting(
    video: HTMLVideoElement, 
    landmarks: any[], 
    onAlert: (alert: VisionAlert) => void
  ): LightingStatus {
    if (!this.config.enableLightingCheck || !this.offscreenCtx) return 'optimal';

    try {
      this.offscreenCtx.drawImage(video, 0, 0, 160, 90);
      const nose = landmarks[1]; // Center of face
      if (!nose) return 'optimal';

      // Sample face center luminance (10x10 patch)
      const faceX = Math.floor(nose.x * 160);
      const faceY = Math.floor(nose.y * 90);
      const faceData = this.offscreenCtx.getImageData(Math.max(0, faceX - 5), Math.max(0, faceY - 5), 10, 10).data;
      
      let faceLumSum = 0;
      for (let i = 0; i < faceData.length; i += 4) {
        faceLumSum += (0.299 * faceData[i] + 0.587 * faceData[i + 1] + 0.114 * faceData[i + 2]);
      }
      const faceLuminance = faceLumSum / (faceData.length / 4);

      // Sample top-background luminance (corners)
      const bgData = this.offscreenCtx.getImageData(5, 5, 15, 10).data;
      let bgLumSum = 0;
      for (let i = 0; i < bgData.length; i += 4) {
        bgLumSum += (0.299 * bgData[i] + 0.587 * bgData[i + 1] + 0.114 * bgData[i + 2]);
      }
      const bgLuminance = bgLumSum / (bgData.length / 4);

      if (bgLuminance > 2.2 * faceLuminance && faceLuminance < 60) {
        this.emitDebouncedAlert('BACKLIT_WARNING', 'Backlit silhouette detected. Turn on front light or close rear window.', 'medium', onAlert);
        return 'backlit';
      }

      if (faceLuminance < 35) {
        this.emitDebouncedAlert('LOW_LIGHT_WARNING', 'Low room lighting. Face is too dark to read expressions.', 'low', onAlert);
        return 'underexposed';
      }

      return 'optimal';
    } catch {
      return 'optimal';
    }
  }

  /**
   * Helper: Extracts Euler Angles (Yaw, Pitch, Roll) from Facial Transformation Matrix
   */
  private extractHeadPose(matrix: number[] | undefined, landmarks: any[]): void {
    if (matrix && matrix.length === 16) {
      // Rotation matrix (stored column by column) to Euler angles.
      // Yaw is positive to the person's left; pitch is positive looking up.
      const r00 = matrix[0], r10 = matrix[1], r20 = matrix[2];
      const r21 = matrix[6], r22 = matrix[10];

      this.currentYaw = Math.atan2(-r20, Math.hypot(r00, r10)) * (180 / Math.PI);
      this.currentPitch = -Math.atan2(r21, r22) * (180 / Math.PI);
      this.currentRoll = Math.atan2(r10, r00) * (180 / Math.PI);
    } else {
      // Landmark heuristic fallback: Nose (1), Left Ear (234), Right Ear (454)
      const nose = landmarks[1];
      const leftCheek = landmarks[234];
      const rightCheek = landmarks[454];
      if (nose && leftCheek && rightCheek) {
        const midX = (leftCheek.x + rightCheek.x) / 2;
        this.currentYaw = (nose.x - midX) * 120;
        this.currentPitch = (nose.y - 0.5) * 60;
      }
    }
  }

  /**
   * Debounced alert emitter (prevents spamming alerts)
   */
  private emitDebouncedAlert(
    type: any, 
    message: string, 
    severity: 'low' | 'medium' | 'high', 
    onAlert: (alert: VisionAlert) => void
  ): void {
    const now = Date.now();
    const lastTime = this.lastAlertTimes[type] || 0;
    const cooldownMs = type === 'READING_DETECTED' ? 12000 : 8000;

    if (now - lastTime >= cooldownMs) {
      this.lastAlertTimes[type] = now;
      const alert: VisionAlert = {
        id: `${now}-${type}`,
        type,
        message,
        timestamp: now,
        severity,
      };
      this.flagsList.push({ timestamp: now, type, description: message });
      onAlert(alert);
    }
  }

  /**
   * Compiles the comprehensive Final Non-Verbal Telemetry Report
   */
  public getFinalTelemetryReport(): FinalVisionReport {
    const totalSamples = Math.max(1, this.totalSampleCount);
    const eyeContactPercent = Math.min(100, Math.round((this.cameraFocusSamples / totalSamples) * 100));
    const avgWarmth = Math.round(this.warmthScoreSum / totalSamples);
    const avgComposure = Math.round(this.composureScoreSum / totalSamples);

    // Calculate deductions for integrity
    let integrityScore = 100;
    integrityScore -= (this.readingAlerts * 15);
    integrityScore -= Math.round(Math.min(30, this.secondMonitorSeconds * 1.5));
    integrityScore = Math.max(20, integrityScore);

    // Posture score
    const postureScore = Math.max(30, 100 - Math.round(this.slouchSeconds * 1.2) - (this.fidgetEvents * 5));

    // Weighted Overall Score
    const overallScore = Math.round(
      (eyeContactPercent * 0.35) + 
      (integrityScore * 0.30) + 
      (avgComposure * 0.20) + 
      (postureScore * 0.15)
    );

    const strengths: string[] = [];
    const improvements: string[] = [];

    if (eyeContactPercent >= 75) {
      strengths.push(`Excellent camera presence with ${eyeContactPercent}% direct eye contact.`);
    } else {
      improvements.push(`Improve camera eye contact (currently ${eyeContactPercent}%). Look directly at the webcam lens.`);
    }

    if (this.readingAlerts === 0 && this.secondMonitorSeconds < 4) {
      strengths.push("High answer integrity: Spoke naturally without reliance on external screens or notes.");
    } else {
      improvements.push("Avoid glancing sideways or reading line-by-line off secondary monitors while explaining technical answers.");
    }

    if (postureScore >= 80) {
      strengths.push("Strong executive presence with steady, upright posture throughout the session.");
    } else {
      improvements.push("Maintain an upright sitting posture; avoid slouching back or rocking the chair.");
    }

    return {
      overallNonVerbalScore: overallScore,
      eyeContactScore: eyeContactPercent,
      composureScore: avgComposure,
      postureScore,
      integrityScore,
      eyeContactPercentage: eyeContactPercent,
      readingPatternAlerts: this.readingAlerts,
      secondMonitorGazeSeconds: Math.round(this.secondMonitorSeconds),
      slouchDurationSeconds: Math.round(this.slouchSeconds),
      fidgetEventsCount: this.fidgetEvents,
      faceTouchingCount: this.faceTouchCount,
      stressReactionCount: this.stressEventTimestamps.length,
      lightingQuality: 'optimal',
      framingQuality: 'optimal',
      strengths,
      areasOfImprovement: improvements,
      flags: this.flagsList,
    };
  }
}
