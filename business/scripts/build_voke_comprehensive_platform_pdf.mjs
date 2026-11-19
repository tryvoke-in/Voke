import puppeteer from 'puppeteer-core';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const CHROME_PATH = '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome';
const WORKSPACE_ROOT = '/Users/Anurag/Documents/Voke';
const OUTPUT_PDF = path.join(WORKSPACE_ROOT, 'Voke_Comprehensive_Master_Blueprint_B2B_B2C.pdf');
const OUTPUT_HTML = path.join(WORKSPACE_ROOT, 'business', 'decks_and_presentations', 'Voke_Comprehensive_Master_Blueprint_B2B_B2C.html');

const htmlContent = `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8">
  <title>Voke — Complete Platform, Market Architecture & Commercial Blueprint</title>
  <style>
    @import url('https://fonts.googleapis.com/css2?family=Plus+Jakarta+Sans:wght@300;400;500;600;700;800&family=JetBrains+Mono:wght@400;500;600;700&display=swap');

    @page {
      size: A4 portrait;
      margin: 0;
    }

    * {
      box-sizing: border-box;
      margin: 0;
      padding: 0;
      -webkit-print-color-adjust: exact !important;
      print-color-adjust: exact !important;
    }

    body {
      font-family: 'Plus Jakarta Sans', -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif;
      color: #0F172A;
      background: #E2E8F0;
      font-size: 11px;
      line-height: 1.45;
    }

    .page {
      width: 210mm;
      height: 297mm;
      position: relative;
      background: #FFFFFF;
      padding: 16mm 18mm 16mm 18mm;
      box-sizing: border-box;
      overflow: hidden;
      page-break-after: always;
      break-after: page;
      display: flex;
      flex-direction: column;
    }

    /* HEADER */
    .doc-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-bottom: 2px solid #E2E8F0;
      padding-bottom: 8px;
      margin-bottom: 12px;
    }

    .doc-header-left {
      display: flex;
      align-items: center;
      gap: 10px;
    }

    .brand-mark {
      background: linear-gradient(135deg, #4338CA 0%, #6366F1 100%);
      color: #FFFFFF;
      font-weight: 800;
      font-size: 13px;
      letter-spacing: 0.5px;
      padding: 4px 10px;
      border-radius: 6px;
      display: inline-block;
    }

    .brand-text {
      font-size: 10px;
      font-weight: 700;
      letter-spacing: 1px;
      text-transform: uppercase;
      color: #475569;
    }

    .brand-sub {
      font-size: 8.5px;
      color: #94A3B8;
      font-weight: 600;
    }

    .doc-header-right {
      text-align: right;
    }

    .badge-pill {
      background: #EEF2FF;
      color: #4338CA;
      border: 1px solid #C7D2FE;
      font-size: 8px;
      font-weight: 700;
      text-transform: uppercase;
      letter-spacing: 0.6px;
      padding: 3px 8px;
      border-radius: 999px;
      display: inline-block;
    }

    /* FOOTER */
    .doc-footer {
      position: absolute;
      bottom: 10mm;
      left: 18mm;
      right: 18mm;
      display: flex;
      justify-content: space-between;
      align-items: center;
      border-top: 1px solid #E2E8F0;
      padding-top: 6px;
      font-size: 8px;
      color: #94A3B8;
      font-weight: 500;
    }

    .footer-left {
      display: flex;
      gap: 12px;
    }

    .footer-right {
      font-weight: 700;
      color: #64748B;
    }

    /* TYPOGRAPHY */
    h1.hero-title {
      font-size: 20px;
      font-weight: 800;
      color: #0F172A;
      letter-spacing: -0.5px;
      line-height: 1.2;
      margin-bottom: 4px;
    }

    h2.section-heading {
      font-size: 13px;
      font-weight: 800;
      color: #1E293B;
      letter-spacing: -0.2px;
      margin-bottom: 8px;
      display: flex;
      align-items: center;
      gap: 6px;
    }

    h2.section-heading .bullet {
      width: 6px;
      height: 6px;
      border-radius: 50%;
      background: #4F46E5;
      display: inline-block;
    }

    .lead-p {
      font-size: 9.5px;
      color: #475569;
      line-height: 1.45;
      margin-bottom: 10px;
    }

    /* CARDS & CONTAINERS */
    .card {
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 8px;
      padding: 10px 12px;
      margin-bottom: 10px;
    }

    .card-dark {
      background: linear-gradient(135deg, #0F172A 0%, #1E1B4B 100%);
      color: #FFFFFF;
      border: 1px solid #312E81;
      border-radius: 8px;
      padding: 12px 14px;
      margin-bottom: 10px;
    }

    .card-dark h3 {
      font-size: 12px;
      font-weight: 800;
      color: #FFFFFF;
      margin-bottom: 4px;
    }

    .card-dark p {
      font-size: 9.2px;
      color: #C7D2FE;
      line-height: 1.45;
    }

    .card-accent {
      background: #F8FAFC;
      border-left: 3px solid #4F46E5;
      border-radius: 0 6px 6px 0;
      padding: 8px 12px;
      margin-bottom: 10px;
    }

    .card-accent h4 {
      font-size: 10.5px;
      font-weight: 700;
      color: #1E293B;
      margin-bottom: 2px;
    }

    .card-accent p {
      font-size: 9px;
      color: #475569;
      line-height: 1.4;
    }

    /* GRIDS */
    .grid-2 {
      display: grid;
      grid-template-columns: 1fr 1fr;
      gap: 10px;
      margin-bottom: 10px;
    }

    .grid-3 {
      display: grid;
      grid-template-columns: 1fr 1fr 1fr;
      gap: 8px;
      margin-bottom: 10px;
    }

    .grid-4 {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 8px;
      margin-bottom: 10px;
    }

    /* MINI FEATURE CARD */
    .feature-box {
      background: #F8FAFC;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      padding: 8px 10px;
    }

    .feature-box-title {
      font-size: 10px;
      font-weight: 700;
      color: #0F172A;
      margin-bottom: 3px;
      display: flex;
      align-items: center;
      gap: 5px;
    }

    .feature-box-icon {
      font-size: 12px;
    }

    .feature-box-desc {
      font-size: 8.8px;
      color: #475569;
      line-height: 1.38;
    }

    /* TABLES */
    table.data-table {
      width: 100%;
      border-collapse: collapse;
      font-size: 8.8px;
      margin-bottom: 10px;
      background: #FFFFFF;
      border-radius: 6px;
      overflow: hidden;
      border: 1px solid #E2E8F0;
    }

    table.data-table th {
      background: #F1F5F9;
      color: #1E293B;
      font-weight: 700;
      text-align: left;
      padding: 6px 8px;
      border-bottom: 1px solid #CBD5E1;
      font-size: 8.2px;
      text-transform: uppercase;
      letter-spacing: 0.4px;
    }

    table.data-table td {
      padding: 5px 8px;
      border-bottom: 1px solid #E2E8F0;
      color: #334155;
      vertical-align: middle;
    }

    table.data-table tr:last-child td {
      border-bottom: none;
    }

    table.data-table tr:nth-child(even) {
      background: #F8FAFC;
    }

    .tag {
      display: inline-block;
      font-size: 7.5px;
      font-weight: 700;
      padding: 1.5px 5px;
      border-radius: 4px;
      text-transform: uppercase;
    }

    .tag-green { background: #DCFCE7; color: #15803D; }
    .tag-blue { background: #DBEAFE; color: #1E40AF; }
    .tag-purple { background: #F3E8FF; color: #6B21A8; }
    .tag-amber { background: #FEF3C7; color: #92400E; }

    /* STAT CALLOUT */
    .stat-badge {
      display: flex;
      flex-direction: column;
      background: #FFFFFF;
      border: 1px solid #E2E8F0;
      border-radius: 6px;
      padding: 8px;
      text-align: center;
    }

    .stat-number {
      font-size: 16px;
      font-weight: 800;
      color: #4F46E5;
      line-height: 1.1;
    }

    .stat-label {
      font-size: 7.5px;
      font-weight: 600;
      color: #64748B;
      text-transform: uppercase;
      letter-spacing: 0.3px;
      margin-top: 2px;
    }

    .code-pill {
      font-family: 'JetBrains Mono', monospace;
      font-size: 8.5px;
      background: #F1F5F9;
      padding: 1px 4px;
      border-radius: 4px;
      color: #0F172A;
      font-weight: 600;
    }

    .highlight-strip {
      background: linear-gradient(90deg, #EEF2FF 0%, #FAF5FF 100%);
      border: 1px solid #C7D2FE;
      border-radius: 6px;
      padding: 7px 10px;
      margin-bottom: 10px;
      font-size: 8.8px;
      color: #312E81;
      display: flex;
      justify-content: space-between;
      align-items: center;
    }
  </style>
</head>
<body>

  <!-- ========================================== -->
  <!-- PAGE 1: TITLE, IDENTITY & PROBLEM LANDSCAPE -->
  <!-- ========================================== -->
  <div class="page">
    <div class="doc-header">
      <div class="doc-header-left">
        <span class="brand-mark">VOKE</span>
        <div>
          <div class="brand-text">Voke Technologies Inc.</div>
          <div class="brand-sub">Platform Architecture & Market Blueprint</div>
        </div>
      </div>
      <div class="doc-header-right">
        <span class="badge-pill">Master Specification | 2026-2027</span>
      </div>
    </div>

    <div style="margin-bottom: 12px;">
      <h1 class="hero-title">Voke: The AI-Powered Interview Readiness Operating System</h1>
      <p class="lead-p">
        A definitive guide to what Voke is, the systemic hiring failures it resolves, who it is built for, and its comprehensive B2C candidate and B2B institutional market architectures.
      </p>
    </div>

    <!-- EXECUTIVE SUMMARY HERO -->
    <div class="card-dark">
      <h3>Executive Summary & Strategic Vision</h3>
      <p>
        <strong>Vision:</strong> Transform interview preparation into a continuous, measurable, multi-modal feedback loop—making professional career mobility universally accessible regardless of candidate geography or institutional tier.<br>
        <strong>What is Voke:</strong> Voke (<strong>tryvoke.in</strong>) is an end-to-end career readiness and interview simulation platform. It integrates real-time <strong>Video Body Language Evaluation</strong>, <strong>Voice AI Bar-Raiser Coaching</strong>, <strong>Adaptive Role Scenarios</strong>, <strong>Interactive Code IDE Practice</strong>, and <strong>Automated Profile Parsing (GitHub + Resume + LeetCode)</strong>. It delivers institutional-grade interview coaching at a fraction of traditional coaching costs, bridging the massive gap between silent academic knowledge and high-stakes corporate communication.
      </p>
    </div>

    <!-- STATS ROW -->
    <div class="grid-4">
      <div class="stat-badge">
        <span class="stat-number">1.5M</span>
        <span class="stat-label">Graduating Engineers / Year</span>
      </div>
      <div class="stat-badge">
        <span class="stat-number">50.3%</span>
        <span class="stat-label">National Employability Rate</span>
      </div>
      <div class="stat-badge">
        <span class="stat-number">800:1</span>
        <span class="stat-label">TPO Student-Counselor Ratio</span>
      </div>
      <div class="stat-badge">
        <span class="stat-number">&gt;92%</span>
        <span class="stat-label">Gross Margin on Paid Tiers</span>
      </div>
    </div>

    <!-- THE MACRO CRISIS -->
    <h2 class="section-heading"><span class="bullet"></span>The Macro Crisis in Campus Recruitment & Early-Career Hiring</h2>
    <div class="grid-2">
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">⚠️</span> The "Syntax vs. Communication" Paralysis</div>
        <div class="feature-box-desc">
          Engineering students solve hundreds of DSA puzzles in silent code editors. However, over <strong>68% of tech recruiters reject candidates</strong> in live rounds because they cannot verbally articulate thought processes, justify space-time trade-offs, or defend architectural decisions when speaking to an evaluator.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">⏳</span> Severe TPO Bandwidth Bottlenecks</div>
        <div class="feature-box-desc">
          Delivering two 30-minute mock interviews across an 800-student batch requires <strong>600 to 800 evaluator hours</strong>. Training & Placement Cells (TPOs) face impossible 600:1 to 1,000:1 student-to-officer ratios. Over <strong>85% of Tier-2/3 students graduate</strong> without experiencing a structured corporate interview simulation.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">🤖</span> Automated Screening Disconnect</div>
        <div class="feature-box-desc">
          Static online screening tests no longer guarantee competence. Candidates who score perfectly on automated quizzes frequently struggle when asked to verbally explain code logic, leading employers to shift toward conversational evaluation—where uncoached students face immediate disqualification.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">📉</span> Silent Rejection & Zero Diagnostic Telemetry</div>
        <div class="feature-box-desc">
          Eliminated candidates receive identical canned rejection emails with zero feedback on speech velocity, posture, eye contact, filler words, or conceptual structuring. Consequently, students repeat the exact same non-verbal and technical errors across 30+ consecutive company recruitment drives.
        </div>
      </div>
    </div>

    <!-- THREE PILLAR SOLUTION -->
    <h2 class="section-heading"><span class="bullet"></span>The Voke Solution Architecture: Three Strategic Pillars</h2>
    <div class="grid-3">
      <div class="card-accent">
        <h4>1. Candidate Mastery (B2C)</h4>
        <p>Low-stakes, high-frequency multi-modal simulation that converts knowledge into articulated confidence, giving every candidate a personal tier-1 coach on demand 24/7.</p>
      </div>
      <div class="card-accent">
        <h4>2. Institutional Scale (B2B Edu)</h4>
        <p>Empowers universities and placement officers to conduct cohort-wide mock drives, track cohort readiness telemetry, and identify curriculum skill gaps automatically.</p>
      </div>
      <div class="card-accent">
        <h4>3. Talent Assurance (B2B Enterprise)</h4>
        <p>Enables corporate campus recruiters, bootcamps, and staffing agencies to sharpen early-career talent, ensuring job-readiness before high-stakes client submission.</p>
      </div>
    </div>

    <div class="doc-footer">
      <div class="footer-left">
        <span>Voke Technologies Inc.</span>
        <span>•</span>
        <span>tryvoke.in</span>
        <span>•</span>
        <span>Confidential & Proprietary</span>
      </div>
      <div class="footer-right">Page 1 of 7</div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- PAGE 2: COMPREHENSIVE PRODUCT OFFERING     -->
  <!-- ========================================== -->
  <div class="page">
    <div class="doc-header">
      <div class="doc-header-left">
        <span class="brand-mark">VOKE</span>
        <div>
          <div class="brand-text">Product Specification</div>
          <div class="brand-sub">Multi-Modal Simulation & Competency Framework</div>
        </div>
      </div>
      <div class="doc-header-right">
        <span class="badge-pill">Core Product Capabilities</span>
      </div>
    </div>

    <div style="margin-bottom: 10px;">
      <h1 class="hero-title">The Voke Product Engine & Simulation Architecture</h1>
      <p class="lead-p">
        Voke combines six specialized simulation engines to replicate the cognitive pressure, technical rigor, and non-verbal scrutiny of tier-1 corporate interviews.
      </p>
    </div>

    <!-- 6 CORE ENGINES -->
    <div class="grid-2">
      <!-- ENGINE 1 -->
      <div class="card" style="margin-bottom: 6px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 11px;">
          <span>🎥</span> Engine 1: Multi-Modal Video Interview Practice
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Captures candidate interview responses with real-time video and audio evaluation. Analyzes non-verbal composure, facial demeanor, vocal delivery, and structured answer defense.
        </p>
        <ul style="font-size: 8.4px; color: #334155; padding-left: 14px; line-height: 1.4;">
          <li><strong>Body Language Scoring (0-100):</strong> Posture tracking, head orientation, fidget detection, eye-contact stability.</li>
          <li><strong>Delivery & Speech Scoring (0-100):</strong> Pacing (words per minute), filler-word frequency ("um", "like"), vocal variance.</li>
          <li><strong>Content & STAR Structuring:</strong> Situation, Task, Action, Result framework evaluation.</li>
        </ul>
      </div>

      <!-- ENGINE 2 -->
      <div class="card" style="margin-bottom: 6px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 11px;">
          <span>🎙️</span> Engine 2: Real-Time Voice AI "Bar Raiser" Coach
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Dynamic bi-directional conversational voice coach simulating a senior hiring manager. Listens, adapts, politely probes answers, and conducts realistic verbal interviews.
        </p>
        <ul style="font-size: 8.4px; color: #334155; padding-left: 14px; line-height: 1.4;">
          <li><strong>Dynamic Follow-ups:</strong> Challenges candidate claims with edge cases and architectural trade-offs.</li>
          <li><strong>Dual Operating Modes:</strong> Structured Mock Mode (formal scrutiny) and Career Coaching Sandbox.</li>
          <li><strong>Natural Turn-Taking:</strong> Responsive conversational exchange simulating real interview pressure.</li>
        </ul>
      </div>

      <!-- ENGINE 3 -->
      <div class="card" style="margin-bottom: 6px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 11px;">
          <span>💬</span> Engine 3: Adaptive Technical & System Design Interviews
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Multi-question timed assessments dynamically adjusting difficulty based on real-time performance. Replaces generic static questionnaires with deep algorithmic and architectural simulations.
        </p>
        <ul style="font-size: 8.4px; color: #334155; padding-left: 14px; line-height: 1.4;">
          <li><strong>System Design Drills:</strong> Microservices, caching, concurrency, database partitioning trade-offs.</li>
          <li><strong>Live Logic Probing:</strong> Asks candidates to justify chosen data structures before code writing.</li>
          <li><strong>Comprehensive Reports:</strong> Benchmark ratings against industry-standard engineering percentiles.</li>
        </ul>
      </div>

      <!-- ENGINE 4 -->
      <div class="card" style="margin-bottom: 6px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 11px;">
          <span>🔍</span> Engine 4: Contextual Profile & GitHub Intelligence
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Voke parses the user's actual background, eliminating generic questions. It mines resumes, public GitHub repositories, and competitive programming statistics to construct bespoke interview loops.
        </p>
        <ul style="font-size: 8.4px; color: #334155; padding-left: 14px; line-height: 1.4;">
          <li><strong>GitHub Repo Mining:</strong> Evaluates commit depth, dependencies, API architectures, and code modularity.</li>
          <li><strong>Resume ATS Scanner:</strong> Scores readability, action-verb density, and flags unsubstantiated claims.</li>
          <li><strong>Platform Sync:</strong> Ingests LeetCode & Codeforces rankings to calibrate question difficulty.</li>
        </ul>
      </div>

      <!-- ENGINE 5 -->
      <div class="card" style="margin-bottom: 6px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 11px;">
          <span>💻</span> Engine 5: In-Browser Code IDE & 1,800+ Question Bank
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Interactive multi-language coding environment (Python, C++, Java, TypeScript) integrated with an expansive proprietary question bank weighted by real-world company hiring patterns.
        </p>
        <ul style="font-size: 8.4px; color: #334155; padding-left: 14px; line-height: 1.4;">
          <li><strong>30+ Company Kits:</strong> Google, Meta, Amazon, Microsoft, Uber, Netflix, Stripe, Apple, Razorpay.</li>
          <li><strong>Real-Time Code Execution:</strong> Multi-case test-runner measuring execution accuracy and boundary edge cases.</li>
          <li><strong>Curated DSA Sheets:</strong> Topic-wise roadmaps from Two Pointers to Dynamic Programming.</li>
        </ul>
      </div>

      <!-- ENGINE 6 -->
      <div class="card" style="margin-bottom: 6px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 11px;">
          <span>👥</span> Engine 6: Peer-to-Peer Collaborative Mock Network
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          A community matching protocol pairing students and professionals for reciprocal mock interviews using standardized rubrics, structured interviewer question cards, and mutual evaluations.
        </p>
        <ul style="font-size: 8.4px; color: #334155; padding-left: 14px; line-height: 1.4;">
          <li><strong>Role Switching:</strong> Candidates practice both as interviewee and technical interviewer.</li>
          <li><strong>Standardized Rubrics:</strong> Objective criteria preventing subjective or biased grading.</li>
          <li><strong>Community Gamification:</strong> Badges, streaks, campus leaderboards, and weekly challenges.</li>
        </ul>
      </div>
    </div>

    <!-- EVALUATION MATRIX SECTION -->
    <h2 class="section-heading" style="margin-top: 6px;"><span class="bullet"></span>Candidate Evaluation Framework: 4 Core Competency Dimensions</h2>
    <div class="grid-4" style="margin-bottom: 6px;">
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">1. Verbal Reasoning</div>
        <div class="feature-box-desc">
          Clarity of algorithmic explanation, space-time complexity justification, and trade-off defense before code implementation.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">2. Executive Composure</div>
        <div class="feature-box-desc">
          Eye contact stability, facial composure, speech velocity management, and reduction of distracting filler words.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">3. Answer Structuring</div>
        <div class="feature-box-desc">
          Application of the STAR framework (Situation, Task, Action, Result) in behavioral, situational, and leadership rounds.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">4. Technical Defense</div>
        <div class="feature-box-desc">
          Resilience when challenged with unexpected constraints, edge cases, system bottlenecks, and architectural follow-ups.
        </div>
      </div>
    </div>

    <div class="doc-footer">
      <div class="footer-left">
        <span>Voke Technologies Inc.</span>
        <span>•</span>
        <span>tryvoke.in</span>
        <span>•</span>
        <span>Confidential & Proprietary</span>
      </div>
      <div class="footer-right">Page 2 of 7</div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- PAGE 3: WHO IS VOKE MADE FOR? (PERSONAS)   -->
  <!-- ========================================== -->
  <div class="page">
    <div class="doc-header">
      <div class="doc-header-left">
        <span class="brand-mark">VOKE</span>
        <div>
          <div class="brand-text">Audience & Market Segmentation</div>
          <div class="brand-sub">Comprehensive User Persona Matrix</div>
        </div>
      </div>
      <div class="doc-header-right">
        <span class="badge-pill">Target Stakeholders</span>
      </div>
    </div>

    <div style="margin-bottom: 10px;">
      <h1 class="hero-title">Who is Voke Made For? Target Audience Ecosystem</h1>
      <p class="lead-p">
        Voke operates a high-synergy dual ecosystem: serving individual learners directly (B2C) while empowering educational institutions, bootcamps, and hiring enterprises (B2B).
      </p>
    </div>

    <!-- B2C SEGMENTATION -->
    <h2 class="section-heading"><span class="bullet"></span>B2C Candidate Personas (The Learners & Job Seekers)</h2>
    <div class="grid-2" style="margin-bottom: 8px;">
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">🎓</span> Persona 1: Final-Year Engineering Undergrads</div>
        <div class="feature-box-desc">
          <strong>Profile:</strong> 21-23 years old; enrolled in Tier-1, Tier-2, or Tier-3 engineering colleges; facing campus placement drives in 30-90 days.<br>
          <strong>Pain Point:</strong> High anxiety; memorized textbook solutions but freeze during live interviews; zero prior formal interview experience.<br>
          <strong>Voke Value:</strong> Unlimited on-demand company-specific mock interviews; body-language coaching; instant error diagnosis before company rounds.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">💼</span> Persona 2: Career Switchers & Lateral Movers</div>
        <div class="feature-box-desc">
          <strong>Profile:</strong> 25-35 years old; transitioning from non-tech, operations, or testing roles into full-stack development, data science, or PM.<br>
          <strong>Pain Point:</strong> Need to defend capstone projects and bridge resume gaps; high vulnerability to technical deep-dives on claimed skills.<br>
          <strong>Voke Value:</strong> GitHub repository analysis probes code claims; ATS resume optimizer ensures relevance; tailored voice interview drills.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">🚀</span> Persona 3: Experienced Tech Professionals (SWE, PM, SRE)</div>
        <div class="feature-box-desc">
          <strong>Profile:</strong> 24-40 years old; software engineers aiming for top product firms, global capability centers (GCCs), or high-growth tech startups.<br>
          <strong>Pain Point:</strong> High-stakes rounds involving System Design, low-level architecture, and leadership principles.<br>
          <strong>Voke Value:</strong> Hardened System Design simulations; executive voice coach; verified company interview kits with frequency rankings.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title"><span class="feature-box-icon">🌱</span> Persona 4: Pre-Final Year Internship Seekers</div>
        <div class="feature-box-desc">
          <strong>Profile:</strong> 19-21 years old; seeking summer internships, research fellowships, or competitive hackathon project pitch selections.<br>
          <strong>Pain Point:</strong> Unfamiliar with how to explain basic technical complexity and project architectures; lack professional vocabulary.<br>
          <strong>Voke Value:</strong> Low-cost diagnostic mocks; project pitch practice passes; gradual confidence ramp-up in a safe, judgment-free environment.
        </div>
      </div>
    </div>

    <!-- B2B SEGMENTATION -->
    <h2 class="section-heading"><span class="bullet"></span>B2B Organizational Stakeholders (Institutional Buyers & Champions)</h2>
    <div class="grid-3" style="margin-bottom: 8px;">
      <div class="card" style="margin-bottom: 0;">
        <div class="feature-box-title" style="color: #4338CA;">🏛️ College TPOs & Leadership</div>
        <p style="font-size: 8.5px; color: #475569; line-height: 1.38;">
          <strong>Buyer:</strong> Training & Placement Officers, Deans of Career Services.<br>
          <strong>Need:</strong> Provide 500-2,000 students with personalized mock interviews without hiring expensive external panels.<br>
          <strong>Voke Solution:</strong> Turnkey cohort packs, batch readiness gap analytics, accreditation/placement reporting proof.
        </p>
      </div>

      <div class="card" style="margin-bottom: 0;">
        <div class="feature-box-title" style="color: #4338CA;">👨‍💻 Tech Societies & Placement Leads</div>
        <p style="font-size: 8.5px; color: #475569; line-height: 1.38;">
          <strong>Champion:</strong> Student Placement Committees, ACM/IEEE heads, coding clubs.<br>
          <strong>Need:</strong> High-energy, peer-driven preparation sprints with measurable progress.<br>
          <strong>Voke Solution:</strong> Co-branded 14-Day Placement Sprints, exclusive campus pricing, student success rebates.
        </p>
      </div>

      <div class="card" style="margin-bottom: 0;">
        <div class="feature-box-title" style="color: #4338CA;">📚 Coding Bootcamps & EdTech</div>
        <p style="font-size: 8.5px; color: #475569; line-height: 1.38;">
          <strong>Buyer:</strong> Bootcamp Founders, Placement Directors.<br>
          <strong>Need:</strong> Bridge the 75%+ dropout gap; fix the rote-coding mismatch to improve placed-student conversion under ISAs.<br>
          <strong>Voke Solution:</strong> Seamless plug-and-play interview readiness add-on with aggregate cohort dashboards.
        </p>
      </div>
    </div>

    <div class="grid-2">
      <div class="card" style="margin-bottom: 0;">
        <div class="feature-box-title" style="color: #4338CA;">🏢 Enterprise Recruiters & Corporate L&D</div>
        <p style="font-size: 8.5px; color: #475569; line-height: 1.38;">
          <strong>Buyer:</strong> Early-career campus hiring heads, graduate training program managers.<br>
          <strong>Need:</strong> Ensure accepted college hires develop polished communication before client deployment; CSR employability initiatives.<br>
          <strong>Voke Solution:</strong> Pre-boarding rehearsal sandbox, structured corporate communication drills, verified readiness telemetry.
        </p>
      </div>
      <div class="card" style="margin-bottom: 0;">
        <div class="feature-box-title" style="color: #4338CA;">🤝 Staffing Agencies & Placement Consultancies</div>
        <p style="font-size: 8.5px; color: #475569; line-height: 1.38;">
          <strong>Buyer:</strong> Staffing Firm Owners, Senior Technical Recruiters.<br>
          <strong>Need:</strong> Cut recruiter coaching hours; avoid submitting unpolished candidates who get eliminated in Round 1.<br>
          <strong>Voke Solution:</strong> Automated candidate sharpening; fast diagnostic feedback before submitting resumes to enterprise clients.
        </p>
      </div>
    </div>

    <div class="doc-footer">
      <div class="footer-left">
        <span>Voke Technologies Inc.</span>
        <span>•</span>
        <span>tryvoke.in</span>
        <span>•</span>
        <span>Confidential & Proprietary</span>
      </div>
      <div class="footer-right">Page 3 of 7</div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- PAGE 4: B2C COMMERCIAL ARCHITECTURE & UNIT ECON -->
  <!-- ========================================== -->
  <div class="page">
    <div class="doc-header">
      <div class="doc-header-left">
        <span class="brand-mark">VOKE</span>
        <div>
          <div class="brand-text">B2C Commercial Architecture</div>
          <div class="brand-sub">Pricing Strategy, Unit Margins & Master Financial Audit</div>
        </div>
      </div>
      <div class="doc-header-right">
        <span class="badge-pill">B2C Economics</span>
      </div>
    </div>

    <div style="margin-bottom: 8px;">
      <h1 class="hero-title">B2C Market Architecture & Master Financial Model</h1>
      <p class="lead-p">
        Through highly optimized simulation delivery architectures, Voke achieves unprecedented unit economics with over 92% gross margin on paid tiers.
      </p>
    </div>

    <!-- DIRECT DELIVERY COST AUDIT -->
    <h2 class="section-heading"><span class="bullet"></span>Platform Delivery Cost Structure ($1 USD = ₹96.00 INR)</h2>
    <table class="data-table">
      <thead>
        <tr>
          <th>Interview Feature / Unit Type</th>
          <th>Evaluation Scope & Telemetry Delivered</th>
          <th>Platform Direct Delivery Cost (INR)</th>
          <th>USD Equivalent</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>1 Text Interview</strong></td>
          <td>Adaptive Q&A, comprehensive transcript feedback, structure analysis</td>
          <td><strong>₹0.17 INR</strong></td>
          <td>$0.0018 USD</td>
        </tr>
        <tr>
          <td><strong>1 Pro Video Interview (10 mins)</strong></td>
          <td>Full video posture, eye gaze, voice pace, filler words, delivery report</td>
          <td><strong>₹2.72 INR</strong></td>
          <td>$0.0283 USD</td>
        </tr>
        <tr>
          <td><strong>1 Elite Multi-Round Module (4 Rounds)</strong></td>
          <td>4 complete rounds (body language analysis in R1 & HR, IDE code scoring)</td>
          <td><strong>₹6.44 INR</strong></td>
          <td>$0.0670 USD</td>
        </tr>
      </tbody>
    </table>

    <!-- B2C RETAIL TIERS -->
    <h2 class="section-heading"><span class="bullet"></span>B2C Product Tiers & Contribution Margins</h2>
    <div class="grid-3" style="margin-bottom: 10px;">
      <!-- FREE ONBOARDING -->
      <div class="card" style="margin-bottom: 0;">
        <div class="tag tag-amber" style="margin-bottom: 4px;">Free Onboarding Pack</div>
        <div style="font-size: 14px; font-weight: 800; color: #0F172A; margin-bottom: 4px;">₹0 <span style="font-size: 9px; font-weight: 500; color: #64748B;">/ 4 Credits Gift</span></div>
        <ul style="font-size: 8.2px; color: #475569; padding-left: 12px; line-height: 1.35; margin-bottom: 6px;">
          <li>2 Free Text Interview Credits (₹0.34)</li>
          <li>2 Free Pro Video Credits (₹5.44)</li>
          <li>Question Bank & DSA Sheet Access</li>
          <li>Basic Diagnostic Score & Summary</li>
        </ul>
        <div style="border-top: 1px solid #E2E8F0; padding-top: 4px; font-size: 8px; color: #334155;">
          <strong>Total Voke Cost / User:</strong> ₹5.78 INR<br>
          <strong>Strategic Purpose:</strong> Viral activation hook
        </div>
      </div>

      <!-- VOKE PRO -->
      <div class="card" style="margin-bottom: 0; border: 1.5px solid #6366F1;">
        <div class="tag tag-blue" style="margin-bottom: 4px;">Voke Pro (Most Popular)</div>
        <div style="font-size: 14px; font-weight: 800; color: #4338CA; margin-bottom: 4px;">₹399 <span style="font-size: 9px; font-weight: 500; color: #64748B;">Retail Sale</span></div>
        <ul style="font-size: 8.2px; color: #475569; padding-left: 12px; line-height: 1.35; margin-bottom: 6px;">
          <li>4 Pro Video Credits (Voice + Video)</li>
          <li>3 Adaptive Text Credits</li>
          <li>Full Body Language & Speech Telemetry</li>
          <li>Detailed Video Performance Report</li>
        </ul>
        <div style="border-top: 1px solid #E2E8F0; padding-top: 4px; font-size: 8px; color: #334155;">
          <strong>Delivery Cost:</strong> ₹11.39 | <strong>Gateway (2%):</strong> ₹7.98<br>
          <strong style="color: #15803D;">Net Profit: ₹379.63 (95.1% Margin)</strong>
        </div>
      </div>

      <!-- VOKE ELITE -->
      <div class="card" style="margin-bottom: 0; border: 1.5px solid #10B981;">
        <div class="tag tag-green" style="margin-bottom: 4px;">Voke Elite (Power Pack)</div>
        <div style="font-size: 14px; font-weight: 800; color: #047857; margin-bottom: 4px;">₹599 <span style="font-size: 9px; font-weight: 500; color: #64748B;">Retail Sale</span></div>
        <ul style="font-size: 8.2px; color: #475569; padding-left: 12px; line-height: 1.35; margin-bottom: 6px;">
          <li>4 Elite Company Credits (Up to 16 rounds)</li>
          <li>2 Pro Video Credits</li>
          <li>Interactive Code IDE + Live Tests</li>
          <li>Resume ATS Optimizer & GitHub Sync</li>
        </ul>
        <div style="border-top: 1px solid #E2E8F0; padding-top: 4px; font-size: 8px; color: #334155;">
          <strong>Delivery Cost:</strong> ₹31.20 | <strong>Gateway (2%):</strong> ₹11.98<br>
          <strong style="color: #15803D;">Net Profit: ₹555.82 (92.8% Margin)</strong>
        </div>
      </div>
    </div>

    <!-- 4,000 USER MASTER AUDIT TABLE -->
    <h2 class="section-heading"><span class="bullet"></span>Master Financial Projection: 4,000 Registered Users Cohort (10% Paid Conversion)</h2>
    <table class="data-table">
      <thead>
        <tr>
          <th>Revenue / Expense Line Item</th>
          <th>Volume & Calculation Formula</th>
          <th>Financial Impact (INR)</th>
          <th>USD Value</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Voke Pro Retail Revenue</strong></td>
          <td>200 paid users × ₹399.00 retail price</td>
          <td>+₹79,800 INR</td>
          <td>$831.25 USD</td>
        </tr>
        <tr>
          <td><strong>Voke Elite Retail Revenue</strong></td>
          <td>200 paid users × ₹599.00 retail price</td>
          <td>+₹1,19,800 INR</td>
          <td>$1,247.92 USD</td>
        </tr>
        <tr style="background: #EEF2FF; font-weight: 700;">
          <td><strong>TOTAL GROSS REVENUE</strong></td>
          <td><strong>400 Total Paying Customers (10% of 4,000)</strong></td>
          <td><strong>+₹1,99,600 INR</strong></td>
          <td><strong>$2,079.17 USD</strong></td>
        </tr>
        <tr>
          <td>Payment Gateway Fees (Razorpay ~2%)</td>
          <td>2% of collected gross revenue</td>
          <td>-₹3,992 INR</td>
          <td>-$41.58 USD</td>
        </tr>
        <tr>
          <td>Free User Onboarding Delivery Expense</td>
          <td>4,000 free registered users × ₹5.78 delivery cost</td>
          <td>-₹23,120 INR</td>
          <td>-$240.83 USD</td>
        </tr>
        <tr>
          <td>Paid Pro Service Delivery Cost</td>
          <td>200 Pro paying users × ₹11.39 delivery cost</td>
          <td>-₹2,278 INR</td>
          <td>-$23.73 USD</td>
        </tr>
        <tr>
          <td>Paid Elite Service Delivery Cost</td>
          <td>200 Elite paying users × ₹31.20 delivery cost</td>
          <td>-₹6,240 INR</td>
          <td>-$65.00 USD</td>
        </tr>
        <tr style="background: #DCFCE7; font-weight: 800; color: #166534;">
          <td><strong>NET PROFIT (AFTER ALL DIRECT EXPENSES)</strong></td>
          <td><strong>Gross Revenue - Gateway - All Free & Paid Service Delivery</strong></td>
          <td><strong>+₹1,63,970 INR</strong></td>
          <td><strong>$1,708.02 USD</strong></td>
        </tr>
      </tbody>
    </table>

    <div class="highlight-strip">
      <span><strong>Cohort Net Profit Margin: 82.15%</strong></span>
      <span><strong>Break-Even Threshold: 61 Paid Users (Just 1.5% Conversion)</strong></span>
      <span><strong>Target Paid CAC Payback: Immediate (Day 0 Positive)</strong></span>
    </div>

    <div class="doc-footer">
      <div class="footer-left">
        <span>Voke Technologies Inc.</span>
        <span>•</span>
        <span>tryvoke.in</span>
        <span>•</span>
        <span>Confidential & Proprietary</span>
      </div>
      <div class="footer-right">Page 4 of 7</div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- PAGE 5: B2B INSTITUTIONAL ECOSYSTEM (UNIVERSITIES) -->
  <!-- ========================================== -->
  <div class="page">
    <div class="doc-header">
      <div class="doc-header-left">
        <span class="brand-mark">VOKE</span>
        <div>
          <div class="brand-text">B2B Institutional Strategy</div>
          <div class="brand-sub">University Partnerships & Campus Placement Sprints</div>
        </div>
      </div>
      <div class="doc-header-right">
        <span class="badge-pill">Higher Education Model</span>
      </div>
    </div>

    <div style="margin-bottom: 8px;">
      <h1 class="hero-title">The B2B Institutional Ecosystem: Universities & Colleges</h1>
      <p class="lead-p">
        Colleges have urgent placement mandates but lack the counseling bandwidth to conduct individual mock interviews. Voke solves this structural crisis with two flexible institutional models.
      </p>
    </div>

    <!-- WHY UNIVERSITIES ARE FIRST -->
    <div class="card-accent" style="margin-bottom: 8px;">
      <h4>Why Higher Education is Voke's Primary Go-to-Market Vector</h4>
      <p>
        Unlike generic job portals, college placement cells operate under intense deadline pressure (the 30-90 day placement window). By partnering directly with Training & Placement Officers (TPOs) and student placement committees, Voke achieves zero-CAC distribution directly to high-intent, captive student cohorts.
      </p>
    </div>

    <!-- DUAL COMMERCIAL MODELS -->
    <h2 class="section-heading"><span class="bullet"></span>Two Scalable Campus Procurement Models</h2>
    <div class="grid-2" style="margin-bottom: 8px;">
      <!-- MODEL A -->
      <div class="card" style="margin-bottom: 0;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 11px;">
          <span>🏷️</span> Model A: University Referral Program (Zero-Budget Pilot)
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 6px;">
          Designed for rapid deployment without bureaucratic procurement hurdles. The college incurs zero upfront expense; students receive campus discounts, and the college earns a success fund.
        </p>
        <table class="data-table" style="font-size: 8px; margin-bottom: 4px;">
          <thead>
            <tr>
              <th>Campus Plan</th>
              <th>Student Price</th>
              <th>Discount vs Retail</th>
              <th>College Success Fund</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Voke Pro Campus</strong></td>
              <td>₹329 INR</td>
              <td>₹70 Discount</td>
              <td><strong>₹32.90 (10%)</strong></td>
            </tr>
            <tr>
              <td><strong>Voke Elite Campus</strong></td>
              <td>₹519 INR</td>
              <td>₹80 Discount</td>
              <td><strong>₹51.90 (10%)</strong></td>
            </tr>
          </tbody>
        </table>
        <p style="font-size: 8px; color: #64748B;">
          *Incentives are disbursed monthly strictly to registered student placement committees or institutional success funds—never as individual kickbacks.
        </p>
      </div>

      <!-- MODEL B -->
      <div class="card" style="margin-bottom: 0;">
        <div class="feature-box-title" style="color: #047857; font-size: 11px;">
          <span>🏛️</span> Model B: Institution-Funded Bulk Purchase (Direct Enterprise Contract)
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 6px;">
          The university purchases cohort-wide licenses from training budgets to guarantee 100% batch coverage before mass-recruitment and product-company drives.
        </p>
        <table class="data-table" style="font-size: 8px; margin-bottom: 4px;">
          <thead>
            <tr>
              <th>Bulk Placement Pack</th>
              <th>Min. Seats</th>
              <th>Price / Student</th>
              <th>Voke Net Contribution</th>
            </tr>
          </thead>
          <tbody>
            <tr>
              <td><strong>Voke Pro Pack</strong></td>
              <td>100 Seats</td>
              <td>₹299 INR</td>
              <td><strong>₹287.61 / seat</strong></td>
            </tr>
            <tr>
              <td><strong>Voke Elite Pack</strong></td>
              <td>100 Seats</td>
              <td>₹449 INR</td>
              <td><strong>₹417.80 / seat</strong></td>
            </tr>
          </tbody>
        </table>
        <p style="font-size: 8px; color: #64748B;">
          *Terms: 100% upfront prepayment, 90-day placement cycle validity, includes faculty aggregate telemetry portal and onboarding webinar.
        </p>
      </div>
    </div>

    <!-- THE 14-DAY PLACEMENT SPRINT WORKFLOW -->
    <h2 class="section-heading"><span class="bullet"></span>The 14-Day Campus Placement Readiness Sprint Framework</h2>
    <div class="grid-4" style="margin-bottom: 8px;">
      <div class="feature-box">
        <div class="feature-box-title">Day 1: Setup</div>
        <div class="feature-box-desc">
          Deploy named campus landing page (e.g. <code>tryvoke.in/campus/college</code>) and distribute secure batch access codes to registered students.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title">Day 2-3: Masterclass</div>
        <div class="feature-box-desc">
          Conduct a live 30-min kickoff webinar: <em>"Deconstructing Technical Defense, Reasoning Articulation & STAR Method in High-Stakes Rounds."</em>
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title">Day 4-10: Diagnostic</div>
        <div class="feature-box-desc">
          Students complete their Free Diagnostic Mock (1 Text + 1 Video, ₹2.89 Voke cost) to establish starting benchmark scores.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title">Day 11-14: Reporting</div>
        <div class="feature-box-desc">
          Deliver the comprehensive TPO Cohort Gap Report detailing batch weaknesses across speech pace, conceptual reasoning, and body language.
        </div>
      </div>
    </div>

    <!-- WHAT TPO RECEIVES -->
    <h2 class="section-heading"><span class="bullet"></span>What the University Placement Cell Receives</h2>
    <div class="grid-3">
      <div class="card" style="margin-bottom: 0;">
        <strong style="color: #1E293B; font-size: 9.5px;">1. Cohort Telemetry Dashboard</strong>
        <p style="font-size: 8.5px; color: #475569; margin-top: 3px;">
          Live visibility into student participation, average video scores, common filler-word frequencies, and conceptual gaps across branches (CSE, IT, ECE).
        </p>
      </div>
      <div class="card" style="margin-bottom: 0;">
        <strong style="color: #1E293B; font-size: 9.5px;">2. Zero Administrative Burden</strong>
        <p style="font-size: 8.5px; color: #475569; margin-top: 3px;">
          No faculty hours wasted conducting routine preliminary mocks. Voke handles automated evaluation, technical support, and scoring 24/7.
        </p>
      </div>
      <div class="card" style="margin-bottom: 0;">
        <strong style="color: #1E293B; font-size: 9.5px;">3. Accreditation Proof</strong>
        <p style="font-size: 8.5px; color: #475569; margin-top: 3px;">
          Objective, data-backed reports demonstrating institutional employability interventions for NAAC, NIRF, and NBA accreditation audits.
        </p>
      </div>
    </div>

    <div class="doc-footer">
      <div class="footer-left">
        <span>Voke Technologies Inc.</span>
        <span>•</span>
        <span>tryvoke.in</span>
        <span>•</span>
        <span>Confidential & Proprietary</span>
      </div>
      <div class="footer-right">Page 5 of 7</div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- PAGE 6: B2B ENTERPRISE, BOOTCAMPS & EVENTS -->
  <!-- ========================================== -->
  <div class="page">
    <div class="doc-header">
      <div class="doc-header-left">
        <span class="brand-mark">VOKE</span>
        <div>
          <div class="brand-text">B2B Enterprise & Ecosystem</div>
          <div class="brand-sub">Bootcamps, Corporate L&D, Staffing & Event Pipelines</div>
        </div>
      </div>
      <div class="doc-header-right">
        <span class="badge-pill">Commercial Partnerships</span>
      </div>
    </div>

    <div style="margin-bottom: 8px;">
      <h1 class="hero-title">B2B Corporate, Bootcamp & Partner Ecosystems</h1>
      <p class="lead-p">
        Beyond universities, Voke integrates across the early-career value chain—empowering coding bootcamps, enterprise graduate programs, staffing agencies, and competitive tech events.
      </p>
    </div>

    <!-- 4 ENTERPRISE USE CASES -->
    <div class="grid-2" style="margin-bottom: 8px;">
      <!-- BOOTCAMPS -->
      <div class="card" style="margin-bottom: 4px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 10.5px;">
          <span>📚</span> 1. Technical EdTech & Coding Bootcamps
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Bootcamps suffer from high dropouts (75%+) and the "rote-coding" curse where students code well but fail company interviews, hurting Income Share Agreement (ISA) collections.
        </p>
        <ul style="font-size: 8.2px; color: #334155; padding-left: 12px; line-height: 1.35;">
          <li><strong>Turnkey Interview Module:</strong> Embeds Voke's video & voice simulations directly into curriculum.</li>
          <li><strong>Commercial Terms:</strong> 15% revenue share for partner bootcamps or bulk cohort licenses at ₹299/seat.</li>
          <li><strong>Measurable Outcome:</strong> Increases interview-to-offer conversion rate from 35% to over 60%.</li>
        </ul>
      </div>

      <!-- CORPORATE L&D -->
      <div class="card" style="margin-bottom: 4px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 10.5px;">
          <span>🏢</span> 2. Enterprise Campus Hiring & Trainee Onboarding
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          IT services firms, GCCs, and consultancies hire thousands of campus trainees who require communication polishing before being deployed on client billable accounts.
        </p>
        <ul style="font-size: 8.2px; color: #334155; padding-left: 12px; line-height: 1.35;">
          <li><strong>Safe Rehearsal Sandbox:</strong> Trainees practice client-facing technical defense and verbal reasoning.</li>
          <li><strong>Bench Time Reduction:</strong> Accelerates transition from trainee to billable software engineer.</li>
          <li><strong>Corporate CSR Programs:</strong> Companies fund Voke bulk access for rural Tier-3 engineering colleges.</li>
        </ul>
      </div>

      <!-- STAFFING AGENCIES -->
      <div class="card" style="margin-bottom: 4px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 10.5px;">
          <span>🤝</span> 3. Staffing & Recruitment Agencies
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Agency recruiters spend hours coaching candidates on basic interview etiquette, only for candidates to be rejected due to unpolished body language or lack of STAR structuring.
        </p>
        <ul style="font-size: 8.2px; color: #334155; padding-left: 12px; line-height: 1.35;">
          <li><strong>Automated Candidate Sharpening:</strong> Candidates run through 2 mock drills prior to client review.</li>
          <li><strong>Recruiter Bandwidth Savings:</strong> Eliminates manual coaching; delivers candidate readiness report.</li>
          <li><strong>Reduced Drop-offs:</strong> Increases first-round candidate acceptance rates by 2.4x.</li>
        </ul>
      </div>

      <!-- HACKATHONS -->
      <div class="card" style="margin-bottom: 4px;">
        <div class="feature-box-title" style="color: #4338CA; font-size: 10.5px;">
          <span>⚡</span> 4. Hiring Hackathons & Tech Competitions
        </div>
        <p style="font-size: 8.8px; color: #475569; margin-bottom: 4px;">
          Turn hackathon builders into qualified, high-intent placement leads through the specialized <strong>Event Practice Pass</strong>.
        </p>
        <ul style="font-size: 8.2px; color: #334155; padding-left: 12px; line-height: 1.35;">
          <li><strong>Project Pitch Interview:</strong> Participants record explanations of technical trade-offs & architecture.</li>
          <li><strong>Lean Delivery Cost:</strong> ₹2.89 INR per activated student (1 Text + 1 Video mock).</li>
          <li><strong>Conversion Funnel:</strong> Students upgrade to Voke Pro/Elite as campus placement season approaches.</li>
        </ul>
      </div>
    </div>

    <!-- ETHICS & PRIVACY ARCHITECTURE -->
    <h2 class="section-heading"><span class="bullet"></span>Candidate Privacy, Data Protection & Ethical Standards</h2>
    <div class="card-accent" style="margin-bottom: 8px;">
      <h4>Strict Candidate Data Privacy Firewall</h4>
      <p>
        Voke firmly upholds the principle that interview preparation must be a safe, low-stakes rehearsal space. 
        <strong>Voke never determines automated hiring decisions</strong> and <strong>never transmits individual student video recordings, transcripts, or answers to corporate recruiters or college administrators without explicit candidate consent.</strong> 
        Institutional and recruiter dashboards display strictly aggregate cohort telemetry (e.g. participation rates, common conceptual gaps).
      </p>
    </div>

    <!-- SECURITY MATRIX -->
    <table class="data-table">
      <thead>
        <tr>
          <th>Governance Dimension</th>
          <th>Standard & Industry Policy</th>
          <th>Candidate & Enterprise Guarantee</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Regulatory Compliance</strong></td>
          <td>India Digital Personal Data Protection (DPDP) Act & Global Privacy Frameworks</td>
          <td>Explicit data processing consent; right to complete data erasure</td>
        </tr>
        <tr>
          <td><strong>Data Security</strong></td>
          <td>Enterprise-grade banking-standard data encryption for in-transit and stored records</td>
          <td>Zero unencrypted data exposures; full candidate artifact protection</td>
        </tr>
        <tr>
          <td><strong>Access Isolation</strong></td>
          <td>Strict tenant segregation with role-based cryptographic authentication controls</td>
          <td>Individual session data is strictly restricted to the candidate account</td>
        </tr>
      </tbody>
    </table>

    <div class="doc-footer">
      <div class="footer-left">
        <span>Voke Technologies Inc.</span>
        <span>•</span>
        <span>tryvoke.in</span>
        <span>•</span>
        <span>Confidential & Proprietary</span>
      </div>
      <div class="footer-right">Page 6 of 7</div>
    </div>
  </div>

  <!-- ========================================== -->
  <!-- PAGE 7: COMPETITIVE MOAT, ROADMAP & TEAM   -->
  <!-- ========================================== -->
  <div class="page">
    <div class="doc-header">
      <div class="doc-header-left">
        <span class="brand-mark">VOKE</span>
        <div>
          <div class="brand-text">Competitive Strategy & Market Moats</div>
          <div class="brand-sub">Market Comparison, Strategic Moats & Expansion Horizons</div>
        </div>
      </div>
      <div class="doc-header-right">
        <span class="badge-pill">Strategic Horizon</span>
      </div>
    </div>

    <div style="margin-bottom: 8px;">
      <h1 class="hero-title">Competitive Differentiation, Strategic Moats & Roadmap</h1>
      <p class="lead-p">
        How Voke establishes an enduring structural advantage over legacy mock interview tools, and the 36-month execution horizon toward becoming the global standard in interview readiness.
      </p>
    </div>

    <!-- COMPETITIVE MATRIX -->
    <h2 class="section-heading"><span class="bullet"></span>Competitive Landscape Matrix</h2>
    <table class="data-table" style="font-size: 8px; margin-bottom: 8px;">
      <thead>
        <tr>
          <th>Capability / Metric</th>
          <th>Voke (tryvoke.in)</th>
          <th>Interviewing.io</th>
          <th>Big Interview</th>
          <th>Final Round AI</th>
          <th>LeetCode / Pramp</th>
        </tr>
      </thead>
      <tbody>
        <tr>
          <td><strong>Modality</strong></td>
          <td><strong style="color: #15803D;">Video + Voice + Text + IDE</strong></td>
          <td>Audio + Shared Code</td>
          <td>Asynchronous Video</td>
          <td>Voice / Screen Assist</td>
          <td>Code Editor / Text Peer</td>
        </tr>
        <tr>
          <td><strong>Body Language & Speech Analysis</strong></td>
          <td><strong style="color: #15803D;">Yes (Real-time Vision & Voice)</strong></td>
          <td>No (Human coach dependent)</td>
          <td>Basic Eye Contact</td>
          <td>Audio Only</td>
          <td>None</td>
        </tr>
        <tr>
          <td><strong>GitHub & Resume Deep Sync</strong></td>
          <td><strong style="color: #15803D;">Automated Project Mining</strong></td>
          <td>None (Generic questions)</td>
          <td>None</td>
          <td>Resume upload only</td>
          <td>None</td>
        </tr>
        <tr>
          <td><strong>B2B University Model</strong></td>
          <td><strong style="color: #15803D;">Yes (TPO Cohort Telemetry)</strong></td>
          <td>No (Pure B2C)</td>
          <td>Yes (Expensive license)</td>
          <td>No (B2C Only)</td>
          <td>No</td>
        </tr>
        <tr>
          <td><strong>Pricing Accessibility</strong></td>
          <td><strong style="color: #15803D;">₹399 - ₹599 ($4 - $6)</strong></td>
          <td>$150 - $250 / session</td>
          <td>$79 / month</td>
          <td>$49 - $199 / month</td>
          <td>Free / $35 / month</td>
        </tr>
        <tr>
          <td><strong>Unit Economics Gross Margin</strong></td>
          <td><strong style="color: #15803D;">&gt; 92% Gross Margin</strong></td>
          <td>~25% (Human panelist fees)</td>
          <td>High (Static videos)</td>
          <td>Moderate (High overhead)</td>
          <td>N/A</td>
        </tr>
      </tbody>
    </table>

    <!-- 3-PHASE EXECUTION ROADMAP -->
    <h2 class="section-heading"><span class="bullet"></span>3-Phase Strategic Execution Roadmap</h2>
    <div class="grid-3" style="margin-bottom: 8px;">
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">Phase 1: Months 1-6</div>
        <div class="feature-box-desc">
          <strong>Goal:</strong> Product-Market Fit & Campus Validation.<br>
          • Run 14-day pilots across 10 engineering campuses.<br>
          • 5,000 registered users; 500 paid upgrades.<br>
          • Refine multi-modal evaluation rubrics.<br>
          • Establish brand authority via YouTube & LinkedIn.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">Phase 2: Months 7-18</div>
        <div class="feature-box-desc">
          <strong>Goal:</strong> Scale & Institutional Dominance.<br>
          • Expand to 50+ college bulk placement packs.<br>
          • Launch B2B EdTech bootcamp partnerships.<br>
          • 50,000 active users; $2.5M ARR run-rate.<br>
          • Native mobile applications.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">Phase 3: Months 19-36</div>
        <div class="feature-box-desc">
          <strong>Goal:</strong> National Employability Standard.<br>
          • 200,000+ registered candidates; $15M ARR.<br>
          • Global expansion (Southeast Asia, US, UK).<br>
          • Enterprise talent matching & pre-screen standard.<br>
          • Strategic corporate certifications.
        </div>
      </div>
    </div>

    <!-- STRATEGIC MOATS & DEFENSIBILITY -->
    <h2 class="section-heading"><span class="bullet"></span>Core Structural Moats & Sustainable Defensibility</h2>
    <div class="grid-2" style="margin-bottom: 8px;">
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">🏰 1. Multi-Modal Synthesis Advantage</div>
        <div class="feature-box-desc">
          Single unified platform combining video body-language analysis, bi-directional voice coaching, adaptive role questions, and interactive code IDE execution. Legacy players only offer one isolated modality.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">🏛️ 2. Zero-CAC Institutional Campus Network</div>
        <div class="feature-box-desc">
          Direct partnership channel with college Training & Placement Officers (TPOs) and student placement committees delivers captive batches of 500-2,000 students at near-zero acquisition cost.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">💰 3. High-Contribution Unit Economics</div>
        <div class="feature-box-desc">
          Ultra-efficient delivery architecture enables comprehensive multi-round simulation at less than ₹7 per module, securing over 92% gross margins and day-one cashflow positivity.
        </div>
      </div>
      <div class="feature-box">
        <div class="feature-box-title" style="color: #4338CA;">🎯 4. Contextual Profile Intelligence</div>
        <div class="feature-box-desc">
          Dynamic ingestion of candidates' public GitHub code repositories, ATS resumes, and competitive programming stats generates bespoke interview loops tailored specifically to their claims.
        </div>
      </div>
    </div>

    <!-- PLATFORM VERIFICATION & ACCESS -->
    <div class="highlight-strip" style="margin-top: 4px; padding: 8px 12px;">
      <div>
        <strong style="color: #1E293B; font-size: 9.5px;">Institutional Pilot Onboarding:</strong>
        <span style="color: #475569; font-size: 8.8px; margin-left: 4px;">14-day Placement Readiness Sprints available for accredited colleges & enterprise cohorts.</span>
      </div>
      <div style="text-align: right;">
        <span class="code-pill" style="color: #4338CA; font-weight: 700;">https://www.tryvoke.in</span>
      </div>
    </div>

    <!-- FOOTER -->
    <div class="doc-footer">
      <div class="footer-left">
        <span>Voke Technologies Inc.</span>
        <span>•</span>
        <span>tryvoke.in</span>
        <span>•</span>
        <span>Confidential & Proprietary</span>
      </div>
      <div class="footer-right">Page 7 of 7</div>
    </div>
  </div>

</body>
</html>`;

async function generatePDF() {
  console.log('Writing updated non-technical HTML file to:', OUTPUT_HTML);
  fs.writeFileSync(OUTPUT_HTML, htmlContent, 'utf8');

  console.log('Launching Puppeteer with Chrome:', CHROME_PATH);
  const browser = await puppeteer.launch({
    executablePath: CHROME_PATH,
    args: [
      '--no-sandbox',
      '--disable-setuid-sandbox',
      '--disable-dev-shm-usage',
      '--disable-gpu',
      '--font-render-hinting=none',
      '--headless=new'
    ]
  });

  const page = await browser.newPage();
  
  await page.setViewport({
    width: 1200,
    height: 1600,
    deviceScaleFactor: 2
  });

  console.log('Loading updated HTML content...');
  await page.setContent(htmlContent, {
    waitUntil: ['load', 'networkidle0'],
    timeout: 30000
  });

  await page.evaluateHandle('document.fonts.ready');

  console.log('Rendering updated PDF to:', OUTPUT_PDF);
  await page.pdf({
    path: OUTPUT_PDF,
    format: 'A4',
    printBackground: true,
    displayHeaderFooter: false,
    margin: {
      top: '0mm',
      right: '0mm',
      bottom: '0mm',
      left: '0mm'
    },
    preferCSSPageSize: true
  });

  await browser.close();
  console.log('✅ Updated PDF successfully created at:', OUTPUT_PDF);

  const stats = fs.statSync(OUTPUT_PDF);
  console.log(`Generated PDF file size: ${(stats.size / 1024).toFixed(1)} KB`);
}

generatePDF().catch(err => {
  console.error('Error generating PDF:', err);
  process.exit(1);
});
