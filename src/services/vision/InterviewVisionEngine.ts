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
  FramingStatus
} from '@/types/vision';
import { usualPose, lookDirection, type GazeFrame } from '@/services/proctoring/GazeMonitor';
import { BodyLanguageAnalyzer } from './BodyLanguageAnalyzer';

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

  private readonly body = new BodyLanguageAnalyzer();
  private recentPoses: GazeFrame[] = [];
  private recentPositions: Array<{ time: number; x: number; y: number }> = [];
  private lighting: 'optimal' | 'backlit' | 'underexposed' = 'optimal';
  private lastLightingCheck = 0;
  private facingFrames = 0;
  private openEyeFrames = 0;

  /** Set while the student writes code, when looking down at the keyboard is normal. */
  public isCoding = false;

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
      enableLightingCheck: config?.enableLightingCheck ?? true,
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

      if (!results || !results.faceLandmarks || results.faceLandmarks.length === 0) {
        // Face not in frame
        const missing = { time: Date.now(), faceVisible: false, yaw: 0, pitch: 0, eyeX: 0, eyeY: 0, blinking: false };
        this.onGazeFrame?.(missing);
        this.body.addFrame({ ...missing, x: 0, y: 0, distance: 0, roll: 0, isCoding: this.isCoding, lighting: this.lighting });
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

      const frame: GazeFrame = {
        time: Date.now(),
        faceVisible: true,
        yaw: this.currentYaw,
        pitch: this.currentPitch,
        eyeX: eyesLeft - eyesRight,
        eyeY: eyesUp - eyeLookDown / 2,
        blinking: eyeBlink,
      };
      this.onGazeFrame?.(frame);

      // ── 3. Lighting & Head Position ──────────────────────────────────────────
      // Light changes slowly, so once a second is enough.
      if (frame.time - this.lastLightingCheck > 1000) {
        this.lastLightingCheck = frame.time;
        this.lighting = this.analyzeLighting(video, landmarks, onAlert);
      }
      if (matrix && matrix.length === 16) {
        this.body.addFrame({
          ...frame,
          x: matrix[12], y: matrix[13], distance: -matrix[14],
          roll: this.currentRoll, isCoding: this.isCoding, lighting: this.lighting,
        });
      }

      // ── 4. Live readings for the developer HUD ───────────────────────────────
      if (!eyeBlink) this.recentPoses = [...this.recentPoses.slice(-200), frame];
      const direction = this.recentPoses.length > 20 ? lookDirection(frame, usualPose(this.recentPoses), this.isCoding) : null;
      if (!eyeBlink) {
        this.openEyeFrames++;
        if (direction === null) this.facingFrames++;
      }
      const gaze: GazeState = direction === null ? 'camera' : 'away';
      const { posture, framing } = this.analyzePostureAndFraming(matrix, onAlert);

      const liveTelemetry: VisionTelemetry = {
        timestamp: frame.time,
        eyeContactPercent: Math.round((this.facingFrames / Math.max(1, this.openEyeFrames)) * 100),
        currentGaze: gaze,
        currentPosture: posture,
        framingStatus: framing,
        lightingStatus: this.lighting,
        isBlinking: eyeBlink,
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

  /** Live hints only. The final report is worked out from the whole session in BodyLanguageAnalyzer. */
  private analyzePostureAndFraming(
    matrix: number[] | undefined,
    onAlert: (alert: VisionAlert) => void
  ): { posture: PostureState; framing: FramingStatus } {
    if (!matrix || matrix.length !== 16) return { posture: 'upright', framing: 'optimal' };
    const distance = -matrix[14];
    let framing: FramingStatus = 'optimal';
    if (distance > 110) {
      framing = 'too_far';
      this.emitDebouncedAlert('TOO_FAR', 'Sitting too far from the camera.', 'low', onAlert);
    } else if (distance < 25) {
      framing = 'too_close';
      this.emitDebouncedAlert('TOO_CLOSE', 'Sitting very close to the camera.', 'low', onAlert);
    }

    const now = Date.now();
    this.recentPositions.push({ time: now, x: matrix[12], y: matrix[13] });
    this.recentPositions = this.recentPositions.filter((p) => now - p.time <= 5000);
    const spread = (values: number[]) => {
      const mean = values.reduce((a, b) => a + b, 0) / values.length;
      return Math.sqrt(values.reduce((sum, v) => sum + (v - mean) ** 2, 0) / values.length);
    };
    const restless = this.recentPositions.length >= 20 &&
      Math.hypot(spread(this.recentPositions.map((p) => p.x)), spread(this.recentPositions.map((p) => p.y))) > 2.5;
    if (restless) this.emitDebouncedAlert('EXCESSIVE_FIDGETING', 'Moving around a lot. Try to sit still.', 'low', onAlert);
    return { posture: restless ? 'fidgeting' : 'upright', framing };
  }

  /**
   * Fast canvas pixel luminance analysis for backlit silhouettes & low-light
   */
  private analyzeLighting(
    video: HTMLVideoElement, 
    landmarks: any[], 
    onAlert: (alert: VisionAlert) => void
  ): 'optimal' | 'backlit' | 'underexposed' {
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

      if (bgLuminance > 3 * faceLuminance && faceLuminance < 45) {
        this.emitDebouncedAlert('BACKLIT_WARNING', 'Backlit silhouette detected. Turn on front light or close rear window.', 'medium', onAlert);
        return 'backlit';
      }

      if (faceLuminance < 25) {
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
    const cooldownMs = 8000;

    if (now - lastTime >= cooldownMs) {
      this.lastAlertTimes[type] = now;
      const alert: VisionAlert = {
        id: `${now}-${type}`,
        type,
        message,
        timestamp: now,
        severity,
      };
      onAlert(alert);
    }
  }

  /** The body language report, or null when there was too little to measure. */
  public getFinalTelemetryReport(): FinalVisionReport | null {
    return this.body.getReport();
  }
}
