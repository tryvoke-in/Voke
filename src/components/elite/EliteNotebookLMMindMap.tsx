import React, { useState, useRef, useEffect } from 'react';
import { useNavigate } from 'react-router-dom';
import { toast } from 'sonner';
import {
  INTERVIEW_TYPES, ELITE_ROLES, TOP_COMPANIES, DIFFICULTY_LEVELS,
  InterviewTypeItem, RoleItem, CompanyItem, DifficultyItem, InterviewRoundDef, getInterviewRounds
} from '@/data/eliteInterviewData';
import { CompanyRoleProgress, computeFinalRecommendation } from '@/utils/eliteInterviewStorage';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
  Plus, Minus, Maximize2, RefreshCw, RotateCcw, Lock, Play, CheckCircle2, XCircle, HelpCircle,
  Target, FileText, ChevronRight, Zap, GraduationCap, Building, Code, ShieldCheck, ZoomIn, ZoomOut, Briefcase, Award, LogOut,
  Flame, Sliders, Gauge, Layout, Server, Layers, Sparkles
} from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ThemeToggle } from '@/components/ThemeToggle';

interface EliteNotebookLMMindMapProps {
  selectedType: InterviewTypeItem | null;
  selectedCompany: CompanyItem | null;
  selectedRole: RoleItem | null;
  selectedDifficulty: DifficultyItem | null;
  rounds: InterviewRoundDef[];
  progress: CompanyRoleProgress | null;
  onSelectType: (type: InterviewTypeItem) => void;
  onSelectCompany: (company: CompanyItem) => void;
  onSelectRole: (role: RoleItem) => void;
  onSelectDifficulty: (difficulty: DifficultyItem) => void;
  onStartRound: (round: InterviewRoundDef) => void;
  onResetSelection: () => void;
  onNavigateDashboard: () => void;
}

const TRACK_ICONS: Record<string, React.ReactNode> = {
  GraduationCap: <GraduationCap className="w-5 h-5" />,
  Briefcase: <Briefcase className="w-5 h-5" />,
  Award: <Award className="w-5 h-5" />
};

export const EliteNotebookLMMindMap: React.FC<EliteNotebookLMMindMapProps> = ({
  selectedType,
  selectedCompany,
  selectedRole,
  selectedDifficulty,
  rounds,
  progress,
  onSelectType,
  onSelectCompany,
  onSelectRole,
  onSelectDifficulty,
  onStartRound,
  onResetSelection,
  onNavigateDashboard
}) => {
  const navigate = useNavigate();
  const canvasRef = useRef<HTMLDivElement>(null);

  // Zoom & Scale control (Defaults to 1.0 = 100% on initial load)
  const [zoomLevel, setZoomLevel] = useState<number>(1.0);
  const [isDevUnlocked, setIsDevUnlocked] = useState<boolean>(() => {
    try {
      return localStorage.getItem('voke_dev_unlock_all_rounds') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    const handleDevUnlockChange = () => {
      try {
        setIsDevUnlocked(localStorage.getItem('voke_dev_unlock_all_rounds') === 'true');
      } catch {}
    };
    window.addEventListener('voke-dev-unlock-change', handleDevUnlockChange);
    window.addEventListener('storage', handleDevUnlockChange);
    return () => {
      window.removeEventListener('voke-dev-unlock-change', handleDevUnlockChange);
      window.removeEventListener('storage', handleDevUnlockChange);
    };
  }, []);

  const handleZoomIn = () => setZoomLevel(prev => Math.min(prev + 0.1, 1.25));
  const handleZoomOut = () => setZoomLevel(prev => Math.max(prev - 0.1, 0.5));
  const handleResetZoom = () => setZoomLevel(1.0);

  // Click & Drag Canvas Pan Navigation
  const [isPanning, setIsPanning] = useState(false);
  const panStartRef = useRef<{ x: number; y: number; scrollLeft: number; scrollTop: number }>({ x: 0, y: 0, scrollLeft: 0, scrollTop: 0 });

  const handleMouseDown = (e: React.MouseEvent<HTMLDivElement>) => {
    if (e.button !== 0) return;
    const target = e.target as HTMLElement;
    if (target.closest('button') || target.closest('input') || target.closest('a') || target.closest('.cursor-pointer')) return;

    if (!canvasRef.current) return;
    setIsPanning(true);
    panStartRef.current = {
      x: e.clientX,
      y: e.clientY,
      scrollLeft: canvasRef.current.scrollLeft,
      scrollTop: canvasRef.current.scrollTop
    };
  };

  const handleMouseMove = (e: React.MouseEvent<HTMLDivElement>) => {
    if (!isPanning || !canvasRef.current) return;
    e.preventDefault();
    const dx = e.clientX - panStartRef.current.x;
    const dy = e.clientY - panStartRef.current.y;
    canvasRef.current.scrollLeft = panStartRef.current.scrollLeft - dx;
    canvasRef.current.scrollTop = panStartRef.current.scrollTop - dy;
  };

  const handleMouseUpOrLeave = () => {
    setIsPanning(false);
  };

  // Trackpad & Mouse Wheel Horizontal / Vertical Scrolling Listener
  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;

    const handleWheel = (e: WheelEvent) => {
      // If user scrolls horizontally or holds shift
      if (Math.abs(e.deltaX) > 0) {
        canvas.scrollLeft += e.deltaX;
      } else if (e.shiftKey) {
        canvas.scrollLeft += e.deltaY;
        e.preventDefault();
      }
    };

    canvas.addEventListener('wheel', handleWheel, { passive: false });
    return () => canvas.removeEventListener('wheel', handleWheel);
  }, []);

  // Auto-scroll canvas right to reveal newly opened stages smoothly
  useEffect(() => {
    if ((selectedRole || selectedDifficulty) && canvasRef.current) {
      const timer = setTimeout(() => {
        canvasRef.current?.scrollTo({
          left: canvasRef.current.scrollWidth,
          behavior: 'smooth'
        });
      }, 160);
      return () => clearTimeout(timer);
    }
  }, [selectedRole?.id, selectedDifficulty?.id]);

  const passedCount = progress?.rounds.filter(r => r.status === 'passed').length || 0;

  return (
    <div className="h-screen w-screen bg-[#F8FAFC] dark:bg-[#090D16] text-slate-900 dark:text-slate-100 flex flex-col overflow-hidden relative font-sans select-none transition-colors duration-200">
      
      {/* CLEAN SUBTLE DOT MATRIX CANVAS BACKGROUND */}
      <div className="absolute inset-0 pointer-events-none overflow-hidden z-0">
        <div className="absolute inset-0 bg-[radial-gradient(#94a3b8_1px,transparent_1px)] dark:bg-[radial-gradient(#ffffff08_1px,transparent_1px)] [background-size:28px_28px] opacity-40 dark:opacity-40" />
      </div>

      {/* FLOATING TOP OVERLAY CONTROLS (VOKE ELITE LOGO ONLY ON LEFT) */}
      <div className="absolute top-5 left-0 right-0 z-20 px-6 flex items-center justify-between pointer-events-none">
        
        {/* Left Corner: Official Voke Logo */}
        <div className="flex items-center gap-3 pointer-events-auto">
          <div className="flex items-center gap-2.5 cursor-pointer group bg-white/80 dark:bg-slate-900/80 backdrop-blur-md px-3.5 py-1.5 rounded-full border border-slate-200/80 dark:border-slate-800 shadow-sm hover:shadow transition-all" onClick={onNavigateDashboard}>
            <img
              src="/images/voke_logo.png"
              alt="Voke Logo"
              onError={(e) => {
                e.currentTarget.style.display = 'none';
              }}
              className="w-7 h-7 object-contain"
            />
            <span className="font-extrabold text-base text-slate-900 dark:text-white tracking-tight">
              Voke Elite
            </span>
          </div>
        </div>

        {/* Right Corner: Controls, ThemeToggle, Start Over & Dashboard Link */}
        <div className="flex items-center gap-2.5 pointer-events-auto">
          {/* Zoom Slider */}
          <div className="hidden md:flex items-center gap-2 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md border border-slate-200/80 dark:border-slate-800 px-3.5 py-1.5 rounded-full text-xs shadow-sm">
            <ZoomOut className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 transition-colors" onClick={handleZoomOut} />
            <input
              type="range"
              min="0.5"
              max="1.25"
              step="0.05"
              value={zoomLevel}
              onChange={(e) => setZoomLevel(parseFloat(e.target.value))}
              className="w-20 accent-indigo-600 dark:accent-slate-400 cursor-pointer"
            />
            <ZoomIn className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 cursor-pointer hover:text-slate-800 dark:hover:text-slate-200 transition-colors" onClick={handleZoomIn} />
            <span className="font-mono text-[10px] text-slate-700 dark:text-slate-400 font-extrabold ml-1">{Math.round(zoomLevel * 100)}%</span>
          </div>

          {/* Theme Toggle (Light / Dark Mode) */}
          <ThemeToggle className="border border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 relative h-8 w-8 rounded-full transition-all duration-200 hover:scale-105 active:scale-95 flex items-center justify-center cursor-pointer overflow-hidden shadow-sm" />

          {(selectedType || selectedCompany || selectedRole || selectedDifficulty) && (
            <Button
              variant="outline"
              size="sm"
              onClick={onResetSelection}
              className="border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 text-xs rounded-full h-8 font-bold shadow-sm cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5 mr-1.5 text-indigo-500" /> Start Over
            </Button>
          )}

          <Button
            variant="outline"
            size="sm"
            onClick={onNavigateDashboard}
            className="border-slate-200/80 dark:border-slate-800 bg-white/90 dark:bg-slate-900/90 backdrop-blur-md text-slate-700 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 rounded-full text-xs font-bold h-8 shadow-sm cursor-pointer"
          >
            <LogOut className="w-3.5 h-3.5 mr-1.5 text-slate-500" /> Dashboard
          </Button>
        </div>
      </div>

      {/* CANVAS WORKSPACE AREA WITH NOTEBOOKLM FLOATING TOOLBAR */}
      <div
        ref={canvasRef}
        onMouseDown={handleMouseDown}
        onMouseMove={handleMouseMove}
        onMouseUp={handleMouseUpOrLeave}
        onMouseLeave={handleMouseUpOrLeave}
        className={`flex-1 relative overflow-auto z-10 pt-24 pb-36 px-10 min-h-0 ${isPanning ? 'cursor-grabbing' : 'cursor-grab'}`}
      >
        
        {/* NOTEBOOKLM FLOATING LEFT CANVAS CONTROLS */}
        <div className="fixed left-6 top-24 z-30 flex flex-col gap-1.5 p-1.5 rounded-2xl bg-white/95 dark:bg-slate-900/95 backdrop-blur-md border border-slate-200/90 dark:border-slate-800 shadow-md">
          <button
            onClick={handleZoomIn}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            title="Zoom In (+)"
          >
            <Plus className="w-4 h-4" />
          </button>
          <button
            onClick={handleZoomOut}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors"
            title="Zoom Out (-)"
          >
            <Minus className="w-4 h-4" />
          </button>
          <div className="w-full h-px bg-slate-200 dark:bg-slate-800 my-0.5" />
          <button
            onClick={handleResetZoom}
            className="p-2 rounded-xl hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition-colors cursor-pointer"
            title="Fit to Screen"
          >
            <Maximize2 className="w-4 h-4" />
          </button>
        </div>

        {/* HORIZONTAL MIND MAP NODE TREE CONTAINER WITH CONNECTORS */}
        <div
          className="origin-left inline-flex items-start gap-10 md:gap-14 py-6 min-w-max"
          style={{ transform: `scale(${zoomLevel})` }}
        >

          {/* LEFT STAGES CONTAINER (STEP 1, STEP 2, STEP 3, STEP 4) */}
          <div className="inline-flex items-start gap-10 md:gap-14 shrink-0 pt-8 self-start">

            {/* ================= LEVEL 0: INTERVIEW TRACK SELECTION NODES (STEP 1) ================= */}
            <div className="flex flex-col gap-3 shrink-0 z-10">
              <div className="text-[11px] font-mono font-bold text-amber-600 dark:text-amber-400 uppercase tracking-wider mb-0.5 flex items-center gap-1.5 px-1">
                <GraduationCap className="w-4 h-4 text-amber-500" /> Step 1 • Pick Track Level
              </div>

              {INTERVIEW_TYPES.map((typeItem) => {
                const isSelected = selectedType?.id === typeItem.id;
                const isActive = typeItem.active;

                return (
                  <motion.div
                    key={typeItem.id}
                    whileHover={isActive ? { scale: 1.015, y: -1 } : {}}
                    whileTap={isActive ? { scale: 0.99 } : {}}
                    onClick={() => isActive && onSelectType(typeItem)}
                    className={`p-4 rounded-2xl border-2 flex items-center gap-3.5 transition-all duration-200 min-w-[245px] ${
                      isActive ? 'cursor-pointer' : 'cursor-not-allowed border-slate-200 dark:border-slate-800/60 bg-slate-100/70 dark:bg-slate-950/40 opacity-60'
                    } ${
                      isSelected
                        ? 'border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : isActive
                        ? 'border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-amber-400 dark:hover:border-slate-700 shadow-sm'
                        : ''
                    }`}
                  >
                    <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
                      isSelected
                        ? 'bg-amber-500 text-white'
                        : isActive
                        ? 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700'
                        : 'bg-slate-200/80 dark:bg-slate-900 border border-slate-300/60 dark:border-slate-800 text-slate-400'
                    }`}>
                      {typeItem.id === 'internship' ? <GraduationCap className="w-5 h-5" /> : typeItem.id === 'full-time' ? <Briefcase className="w-5 h-5" /> : <Award className="w-5 h-5" />}
                    </div>
                    <div className="flex-1 min-w-0">
                      <div className="font-extrabold text-[13px] text-slate-900 dark:text-slate-100 truncate tracking-tight">{typeItem.title}</div>
                      <div className="mt-0.5">
                        {!isActive && (
                          <span className="inline-flex items-center gap-1 text-[9px] font-mono font-semibold text-slate-500 dark:text-slate-500">
                            <Lock className="w-2.5 h-2.5 text-slate-400" /> Unlocks Soon
                          </span>
                        )}
                      </div>
                    </div>
                    <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                      isSelected
                        ? 'translate-x-0.5 opacity-100 text-amber-600 dark:text-amber-400'
                        : isActive
                        ? 'text-slate-400 opacity-60'
                        : 'text-slate-300 dark:text-slate-700 opacity-40'
                    }`} />
                  </motion.div>
                );
              })}
            </div>

            {/* ================= LEVEL 1: COMPANY NODES (UNFOLDS ONLY WHEN TRACK IS SELECTED) ================= */}
            <AnimatePresence>
              {selectedType && (
                <>
                  {/* CONNECTOR CURVED LINES LEVEL 0 -> LEVEL 1 (DYNAMICALLY HIGHLIGHTED) */}
                  <motion.div
                    initial={{ opacity: 0, scaleX: 0 }}
                    animate={{ opacity: 1, scaleX: 1 }}
                    exit={{ opacity: 0, scaleX: 0 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="w-14 md:w-16 h-64 relative shrink-0 origin-left"
                  >
                    <svg className="w-full h-full overflow-visible">
                      {TOP_COMPANIES.slice(0, 5).map((co, idx) => {
                        const isTarget = selectedCompany?.id === co.id;
                        const targetY = 22 + idx * 56;
                        return (
                          <g key={co.id}>
                            <path
                              d={`M 0 54 C 30 54, 20 ${targetY}, 56 ${targetY}`}
                              fill="none"
                              stroke={isTarget ? '#6366f1' : undefined}
                              className={isTarget ? '' : 'stroke-slate-300 dark:stroke-[#232B3B]'}
                              strokeWidth={isTarget ? '2.5' : '1.5'}
                            />
                            {isTarget && (
                              <>
                                <circle cx="0" cy="54" r="3.5" fill="#f59e0b" />
                                <circle cx="56" cy={targetY} r="3.5" fill="#6366f1" />
                              </>
                            )}
                          </g>
                        );
                      })}
                    </svg>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -15 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col gap-3 shrink-0 z-10"
                  >
                    <div className="text-[11px] font-mono font-bold text-indigo-600 dark:text-indigo-400 uppercase tracking-wider mb-0.5 flex items-center gap-1.5 px-1">
                      <Building className="w-4 h-4 text-indigo-500" /> Step 2 • Pick Target Company
                    </div>

                    {TOP_COMPANIES.slice(0, 5).map((company) => {
                      const isSelected = selectedCompany?.id === company.id;
                      return (
                        <motion.div
                          key={company.id}
                          whileHover={{ scale: 1.015, y: -1 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => onSelectCompany(company)}
                          className={`px-4 py-3 rounded-2xl border-2 flex items-center gap-3.5 cursor-pointer transition-all duration-200 min-w-[235px] ${
                            isSelected
                              ? 'border-indigo-600 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                              : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-indigo-400 dark:hover:border-slate-700 shadow-sm'
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-xl bg-white p-1.5 shrink-0 border-2 overflow-hidden flex items-center justify-center transition-transform ${
                            isSelected ? 'border-indigo-500' : 'border-slate-200 dark:border-slate-700'
                          }`}>
                            <img src={company.logo} alt={company.name} className="w-full h-full object-contain" />
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-extrabold text-[13px] text-slate-900 dark:text-slate-100 truncate tracking-tight">{company.name}</div>
                          </div>
                          <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                            isSelected ? 'translate-x-0.5 opacity-100 text-indigo-600 dark:text-indigo-400' : 'text-slate-400 opacity-60'
                          }`} />
                        </motion.div>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* ================= LEVEL 2: ROLE NODES (UNFOLDS ONLY WHEN COMPANY IS SELECTED) ================= */}
            <AnimatePresence>
              {selectedType && selectedCompany && (
                <>
                  {/* CONNECTOR CURVED LINES LEVEL 1 -> LEVEL 2 (DYNAMICALLY HIGHLIGHTED) */}
                  <motion.div
                    initial={{ opacity: 0, scaleX: 0 }}
                    animate={{ opacity: 1, scaleX: 1 }}
                    exit={{ opacity: 0, scaleX: 0 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="w-14 md:w-16 h-56 relative shrink-0 origin-left"
                  >
                    <svg className="w-full h-full overflow-visible">
                      {(() => {
                        const selectedCoIndex = TOP_COMPANIES.slice(0, 5).findIndex(c => c.id === selectedCompany?.id);
                        const startY = selectedCoIndex >= 0 ? 22 + selectedCoIndex * 56 : 74;
                        return ELITE_ROLES.map((role, idx) => {
                          const isTarget = selectedRole?.id === role.id;
                          const targetY = 32 + idx * 72;
                          return (
                            <g key={role.id}>
                              <path
                                d={`M 0 ${startY} C 30 ${startY}, 20 ${targetY}, 56 ${targetY}`}
                                fill="none"
                                stroke={isTarget ? '#06b6d4' : undefined}
                                className={isTarget ? '' : 'stroke-slate-300 dark:stroke-[#232B3B]'}
                                strokeWidth={isTarget ? '2.5' : '1.5'}
                              />
                              {isTarget && (
                                <>
                                  <circle cx="0" cy={startY} r="3.5" fill="#6366f1" />
                                  <circle cx="56" cy={targetY} r="3.5" fill="#06b6d4" />
                                </>
                              )}
                            </g>
                          );
                        });
                      })()}
                    </svg>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -15 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col gap-3 shrink-0 z-10"
                  >
                    <div className="text-[11px] font-mono font-bold text-cyan-700 dark:text-cyan-400 uppercase tracking-wider mb-0.5 flex items-center gap-1.5 px-1">
                      <Code className="w-4 h-4 text-cyan-600" /> Step 3 • Pick Role for {selectedCompany.name}
                    </div>

                    {ELITE_ROLES.map((role) => {
                      const isSelected = selectedRole?.id === role.id;
                      const isFrontend = role.id === 'frontend-developer';
                      const isBackend = role.id === 'backend-developer';
                      const isFullstack = role.id === 'fullstack-developer';

                      return (
                        <motion.div
                          key={role.id}
                          whileHover={{ scale: 1.015, y: -1 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => onSelectRole(role)}
                          className={`px-4 py-3 rounded-2xl border-2 flex items-center gap-3.5 cursor-pointer transition-all duration-200 min-w-[245px] ${
                            isSelected
                              ? isFrontend
                                ? 'border-cyan-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                : isBackend
                                ? 'border-indigo-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                : 'border-emerald-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                              : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-cyan-400 dark:hover:border-slate-700 shadow-sm'
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
                            isSelected
                              ? isFrontend
                                ? 'bg-cyan-600 text-white'
                                : isBackend
                                ? 'bg-indigo-600 text-white'
                                : 'bg-emerald-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}>
                            {isFrontend && <Layout className="w-5 h-5" />}
                            {isBackend && <Server className="w-5 h-5" />}
                            {isFullstack && <Layers className="w-5 h-5" />}
                          </div>
                          <div className="flex-1 min-w-0">
                            <div className="font-extrabold text-[13px] text-slate-900 dark:text-slate-100 truncate tracking-tight">{role.title}</div>
                          </div>
                          <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                            isSelected ? 'translate-x-0.5 opacity-100 text-cyan-600 dark:text-cyan-400' : 'text-slate-400 opacity-60'
                          }`} />
                        </motion.div>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>

            {/* ================= LEVEL 3: DIFFICULTY NODES (STEP 4 - UNFOLDS ONLY WHEN ROLE IS SELECTED) ================= */}
            <AnimatePresence>
              {selectedType && selectedCompany && selectedRole && (
                <>
                  {/* CONNECTOR CURVED LINES LEVEL 2 -> LEVEL 3 (DYNAMICALLY HIGHLIGHTED) */}
                  <motion.div
                    initial={{ opacity: 0, scaleX: 0 }}
                    animate={{ opacity: 1, scaleX: 1 }}
                    exit={{ opacity: 0, scaleX: 0 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="w-14 md:w-16 h-56 relative shrink-0 origin-left"
                  >
                    <svg className="w-full h-full overflow-visible">
                      {(() => {
                        const selectedRoleIndex = ELITE_ROLES.findIndex(r => r.id === selectedRole?.id);
                        const roleStartY = selectedRoleIndex >= 0 ? 32 + selectedRoleIndex * 72 : 100;
                        return DIFFICULTY_LEVELS.map((diffItem, idx) => {
                          const isTarget = selectedDifficulty?.id === diffItem.id;
                          const targetY = 32 + idx * 76;
                          const diffColor = diffItem.id === 'easy' ? '#10b981' : diffItem.id === 'medium' ? '#f59e0b' : '#f43f5e';
                          return (
                            <g key={diffItem.id}>
                              <path
                                d={`M 0 ${roleStartY} C 30 ${roleStartY}, 20 ${targetY}, 56 ${targetY}`}
                                fill="none"
                                stroke={isTarget ? diffColor : undefined}
                                className={isTarget ? '' : 'stroke-slate-300 dark:stroke-[#232B3B]'}
                                strokeWidth={isTarget ? '2.5' : '1.5'}
                              />
                              {isTarget && (
                                <>
                                  <circle cx="0" cy={roleStartY} r="3.5" fill="#06b6d4" />
                                  <circle cx="56" cy={targetY} r="3.5" fill={diffColor} />
                                </>
                              )}
                            </g>
                          );
                        });
                      })()}
                    </svg>
                  </motion.div>

                  <motion.div
                    initial={{ opacity: 0, x: -15 }}
                    animate={{ opacity: 1, x: 0 }}
                    exit={{ opacity: 0, x: -15 }}
                    transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                    className="flex flex-col gap-3 shrink-0 z-10"
                  >
                    <div className="text-[11px] font-mono font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider mb-0.5 flex items-center gap-1.5 px-1">
                      <Gauge className="w-4 h-4 text-amber-500" /> Step 4 • Pick Difficulty Level
                    </div>

                    {DIFFICULTY_LEVELS.map((diffItem) => {
                      const isSelected = selectedDifficulty?.id === diffItem.id;
                      const isEasy = diffItem.id === 'easy';
                      const isMedium = diffItem.id === 'medium';
                      const isHard = diffItem.id === 'hard';

                      return (
                        <motion.div
                          key={diffItem.id}
                          whileHover={{ scale: 1.015, y: -1 }}
                          whileTap={{ scale: 0.99 }}
                          onClick={() => onSelectDifficulty(diffItem)}
                          className={`px-4 py-3.5 rounded-2xl border-2 flex items-center gap-3.5 cursor-pointer transition-all duration-200 min-w-[260px] ${
                            isSelected
                              ? isEasy
                                ? 'border-emerald-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                : isMedium
                                ? 'border-amber-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                                : 'border-rose-500 bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                              : 'border-slate-300 dark:border-slate-800 bg-white dark:bg-slate-900/80 text-slate-800 dark:text-slate-200 hover:text-slate-900 dark:hover:text-white hover:border-slate-400 dark:hover:border-slate-700 shadow-sm'
                          }`}
                        >
                          <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 transition-transform ${
                            isSelected
                              ? isEasy
                                ? 'bg-emerald-600 text-white'
                                : isMedium
                                ? 'bg-amber-500 text-white'
                                : 'bg-rose-600 text-white'
                              : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 border border-slate-200 dark:border-slate-700'
                          }`}>
                            {isEasy && <Target className="w-5 h-5" />}
                            {isMedium && <Sliders className="w-5 h-5" />}
                            {isHard && <Flame className="w-5 h-5" />}
                          </div>

                          <div className="flex-1 min-w-0">
                            <div className="font-extrabold text-[13px] text-slate-900 dark:text-slate-100">{diffItem.title}</div>
                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium truncate mt-0.5">{diffItem.subtitle}</div>
                          </div>

                          <ChevronRight className={`w-4 h-4 shrink-0 transition-transform ${
                            isSelected
                              ? isEasy
                                ? 'text-emerald-600 dark:text-emerald-400 translate-x-0.5 opacity-100'
                                : isMedium
                                ? 'text-amber-600 dark:text-amber-400 translate-x-0.5 opacity-100'
                                : 'text-rose-600 dark:text-rose-400 translate-x-0.5 opacity-100'
                              : 'text-slate-400 opacity-60'
                          }`} />
                        </motion.div>
                      );
                    })}
                  </motion.div>
                </>
              )}
            </AnimatePresence>
          </div>

          {/* ================= LEVEL 4: 4-STAGE PIPELINE NODES (STEP 5 - UNFOLDS ONLY WHEN DIFFICULTY IS SELECTED) ================= */}
          <AnimatePresence>
            {selectedType && selectedCompany && selectedRole && selectedDifficulty && (
              <>
                {/* CONNECTOR CURVED LINES LEVEL 3 -> LEVEL 4 */}
                {(() => {
                  const diffStartY = selectedDifficulty.id === 'easy' ? 55 : selectedDifficulty.id === 'medium' ? 129 : 203;
                  const diffColor = selectedDifficulty.id === 'easy' ? '#10b981' : selectedDifficulty.id === 'medium' ? '#f59e0b' : '#f43f5e';

                  return (
                    <motion.div
                      initial={{ opacity: 0, scaleX: 0 }}
                      animate={{ opacity: 1, scaleX: 1 }}
                      exit={{ opacity: 0, scaleX: 0 }}
                      transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                      className="w-14 md:w-16 relative shrink-0 origin-left self-start mt-8"
                      style={{ height: '760px' }}
                    >
                      <svg className="w-full h-full overflow-visible">
                        {/* Anchor circle at selected difficulty node output */}
                        <circle cx="0" cy={diffStartY} r="3.5" fill={diffColor} />
                        {/* Curve to Round 1 */}
                        <path
                          d={`M 0 ${diffStartY} C 30 ${diffStartY}, 20 120, 56 120`}
                          fill="none"
                          stroke={diffColor}
                          strokeWidth="2"
                        />
                        <circle cx="56" cy="120" r="3" fill={diffColor} />
                        {/* Curve to Round 2 */}
                        <path
                          d={`M 0 ${diffStartY} C 30 ${diffStartY}, 20 320, 56 320`}
                          fill="none"
                          stroke={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 1 && r.status === 'passed')) ? diffColor : undefined}
                          className={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 1 && r.status === 'passed')) ? '' : 'stroke-slate-300 dark:stroke-slate-700/60'}
                          strokeWidth={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 1 && r.status === 'passed')) ? '2' : '1.5'}
                        />
                        {(isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 1 && r.status === 'passed'))) && (
                          <circle cx="56" cy="320" r="3" fill={diffColor} />
                        )}
                        {/* Curve to Round 3 */}
                        <path
                          d={`M 0 ${diffStartY} C 30 ${diffStartY}, 20 520, 56 520`}
                          fill="none"
                          stroke={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 2 && r.status === 'passed')) ? diffColor : undefined}
                          className={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 2 && r.status === 'passed')) ? '' : 'stroke-slate-300 dark:stroke-slate-700/60'}
                          strokeWidth={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 2 && r.status === 'passed')) ? '2' : '1.5'}
                        />
                        {(isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 2 && r.status === 'passed'))) && (
                          <circle cx="56" cy="520" r="3" fill={diffColor} />
                        )}
                        {/* Curve to Round 4 */}
                        <path
                          d={`M 0 ${diffStartY} C 30 ${diffStartY}, 20 720, 56 720`}
                          fill="none"
                          stroke={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 3 && r.status === 'passed')) ? diffColor : undefined}
                          className={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 3 && r.status === 'passed')) ? '' : 'stroke-slate-300 dark:stroke-slate-700/60'}
                          strokeWidth={isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 3 && r.status === 'passed')) ? '2' : '1.5'}
                        />
                        {(isDevUnlocked || (progress?.rounds?.some(r => r.roundNumber === 3 && r.status === 'passed'))) && (
                          <circle cx="56" cy="720" r="3" fill={diffColor} />
                        )}
                      </svg>
                    </motion.div>
                  );
                })()}

                <motion.div
                  initial={{ opacity: 0, x: -15 }}
                  animate={{ opacity: 1, x: 0 }}
                  exit={{ opacity: 0, x: -15 }}
                  transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
                  className="flex flex-col gap-6 shrink-0 z-10 w-[680px] md:w-[760px] self-start pt-8 pb-32 mr-10"
                >
                  <div className="flex items-center justify-between pb-3.5 border-b border-slate-200 dark:border-slate-800/80 mb-2 px-1">
                    <div className="flex items-center gap-2.5">
                      <div className={`w-6 h-6 rounded-lg border flex items-center justify-center shrink-0 ${
                        selectedDifficulty.id === 'easy'
                          ? 'bg-emerald-500/10 border-emerald-500/30 text-emerald-600 dark:text-emerald-400'
                          : selectedDifficulty.id === 'medium'
                          ? 'bg-amber-500/10 border-amber-500/30 text-amber-600 dark:text-amber-400'
                          : 'bg-rose-500/10 border-rose-500/30 text-rose-600 dark:text-rose-400'
                      }`}>
                        <ShieldCheck className="w-3.5 h-3.5" />
                      </div>
                      <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                        Step 5 • {selectedCompany.name} Pipeline ({selectedDifficulty.title})
                      </span>
                      <span className="text-slate-500 dark:text-slate-500 font-mono text-xs font-medium">({passedCount}/4 Cleared)</span>
                    </div>
                    {isDevUnlocked && (
                      <span className="text-[10px] font-mono bg-amber-500/15 text-amber-700 dark:text-amber-400 border border-amber-500/30 px-2.5 py-0.5 rounded-md font-semibold">
                        DEV UNLOCKED
                      </span>
                    )}
                  </div>

                  {rounds.map((roundDef) => {
                    const roundProgress = progress?.rounds.find(r => r.roundNumber === roundDef.roundNumber) || {
                      status: (roundDef.roundNumber === 1 || isDevUnlocked) ? 'unlocked' : 'locked',
                      attempts: 0
                    };

                    const isPassed = roundProgress.status === 'passed';
                    const isFailed = roundProgress.status === 'failed';
                    const isUnlocked = !isPassed && !isFailed && (isDevUnlocked || roundProgress.status === 'unlocked' || roundDef.roundNumber === 1);
                    const isLocked = !isDevUnlocked && roundProgress.status === 'locked' && roundDef.roundNumber > 1 && !isPassed && !isFailed;

                    const isDiffEasy = selectedDifficulty.id === 'easy';
                    const isDiffMedium = selectedDifficulty.id === 'medium';
                    const isDiffHard = selectedDifficulty.id === 'hard';

                    return (
                      <div
                        key={roundDef.roundId}
                        className={`p-6 md:px-7 md:py-6 rounded-2xl border-2 transition-all duration-200 ${
                          isPassed
                            ? 'border-emerald-500 bg-white dark:bg-slate-900 shadow-sm'
                            : isFailed
                            ? 'border-rose-500 bg-white dark:bg-slate-900 shadow-sm'
                            : isUnlocked
                            ? isDiffEasy
                              ? 'border-emerald-500 bg-white dark:bg-slate-900 shadow-sm'
                              : isDiffMedium
                              ? 'border-amber-500 bg-white dark:bg-slate-900 shadow-sm'
                              : 'border-rose-500 bg-white dark:bg-slate-900 shadow-sm'
                            : 'border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/40 opacity-50 shadow-xs'
                        }`}
                      >
                        {/* TOP ROW: ROUND NUMBER + STATUS */}
                        <div className="flex items-center justify-between gap-4 mb-3.5">
                          <div className="flex items-center gap-2.5">
                            <span className={`w-2 h-2 rounded-full inline-block ${
                              isPassed
                                ? 'bg-emerald-500'
                                : isFailed
                                ? 'bg-rose-500'
                                : isUnlocked
                                ? isDiffEasy
                                  ? 'bg-emerald-500'
                                  : isDiffMedium
                                  ? 'bg-amber-500'
                                  : 'bg-rose-500'
                                : 'bg-slate-400 dark:bg-slate-600'
                            }`} />
                            <span className="text-xs font-mono font-bold text-slate-700 dark:text-slate-300 uppercase tracking-wider">
                              Round {roundDef.roundNumber} of 4
                            </span>
                          </div>
                          <div>
                            {isPassed && (
                              <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-emerald-600 text-white shadow-xs flex items-center gap-1.5">
                                <CheckCircle2 className="w-3.5 h-3.5" /> PASSED
                              </span>
                            )}
                            {isFailed && (
                              <span className="px-3 py-1 rounded-full text-xs font-mono font-bold bg-rose-600 text-white shadow-xs flex items-center gap-1.5">
                                <XCircle className="w-3.5 h-3.5" /> FAILED
                              </span>
                            )}
                            {isUnlocked && (
                              <span className={`px-3 py-1 rounded-full text-xs font-mono font-bold border flex items-center gap-1.5 ${
                                isDiffEasy
                                  ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-300 border-emerald-300 dark:border-emerald-500/40'
                                  : isDiffMedium
                                  ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border-amber-300 dark:border-amber-500/40'
                                  : 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-300 border-rose-300 dark:border-rose-500/40'
                              }`}>
                                <Zap className="w-3.5 h-3.5" /> READY
                              </span>
                            )}
                            {isLocked && (
                              <span className="px-3 py-1 rounded-full text-xs font-mono font-medium text-slate-500 dark:text-slate-500 bg-slate-100 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 flex items-center gap-1.5">
                                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-600" /> LOCKED
                              </span>
                            )}
                          </div>
                        </div>

                        {/* TITLE & DESCRIPTION */}
                        <div className="space-y-1.5 my-3">
                          <h4 className="font-extrabold text-base md:text-[18px] text-slate-900 dark:text-white tracking-tight leading-snug">
                            {roundDef.title}
                          </h4>
                          <p className="text-xs md:text-sm text-slate-600 dark:text-slate-300 leading-relaxed max-w-2xl font-normal">
                            {roundDef.description}
                          </p>
                        </div>

                        {/* BOTTOM ACTIONS BAR WITH PROPER MARGINS */}
                        <div className="pt-4 mt-5 border-t border-slate-200/90 dark:border-slate-800/80 flex items-center justify-between gap-4">
                          <div className="flex items-center gap-2 text-xs text-slate-700 dark:text-slate-300 font-mono font-semibold bg-slate-100 dark:bg-slate-900/90 px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-800 shrink-0">
                            <HelpCircle className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                            <span className="whitespace-nowrap">{roundDef.questionCount} Questions</span>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0">
                            {(isPassed || isFailed) && (
                              <button
                                onClick={() => {
                                  if (roundProgress?.sessionId) {
                                    navigate(`/voice-interview/results/${roundProgress.sessionId}?from=elite`);
                                  } else {
                                    toast.info(`Round ${roundDef.roundNumber} Result: ${roundProgress?.feedback || (roundProgress as any)?.reason || (isPassed ? 'Passed' : 'Failed with score ' + (roundProgress?.score || 0) + '%')}`);
                                  }
                                }}
                                className="h-10 px-4 rounded-xl font-semibold text-xs flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 border border-slate-300/80 dark:border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0 shadow-xs"
                              >
                                <FileText className="w-3.5 h-3.5 text-slate-600 dark:text-slate-400 shrink-0" />
                                <span className="whitespace-nowrap">View Feedback</span>
                              </button>
                            )}

                            {isUnlocked && (
                              <button
                                onClick={() => onStartRound(roundDef)}
                                className={`h-10 px-5 rounded-xl font-bold text-xs flex items-center gap-2 shadow-sm transition-all duration-150 cursor-pointer whitespace-nowrap shrink-0 hover:scale-[1.02] active:scale-[0.98] ${
                                  isDiffEasy
                                    ? 'bg-emerald-600 hover:bg-emerald-500 text-white'
                                    : isDiffMedium
                                    ? 'bg-amber-500 hover:bg-amber-400 text-white'
                                    : 'bg-rose-600 hover:bg-rose-500 text-white'
                                }`}
                              >
                                <Play className="w-3.5 h-3.5 fill-current shrink-0" />
                                <span className="whitespace-nowrap">Start Interview</span>
                              </button>
                            )}

                            {isFailed && (
                              <button
                                onClick={() => onStartRound(roundDef)}
                                className="h-10 px-5 rounded-xl font-bold text-xs flex items-center gap-2 bg-rose-600 hover:bg-rose-500 text-white shadow-sm transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                <span className="whitespace-nowrap">Re-give Round</span>
                              </button>
                            )}

                            {isPassed && (
                              <button
                                onClick={() => onStartRound(roundDef)}
                                className="h-10 px-4.5 rounded-xl font-medium text-xs flex items-center gap-2 bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition-colors cursor-pointer whitespace-nowrap shrink-0"
                              >
                                <RotateCcw className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 shrink-0" />
                                <span className="whitespace-nowrap">Retake Round</span>
                              </button>
                            )}

                            {isLocked && (
                              <div className="h-10 px-4 rounded-xl font-medium text-xs flex items-center gap-2 bg-slate-100 dark:bg-slate-900 text-slate-400 dark:text-slate-500 border border-slate-200 dark:border-slate-800 cursor-not-allowed opacity-60 select-none whitespace-nowrap shrink-0">
                                <Lock className="w-3.5 h-3.5 text-slate-400 dark:text-slate-500 shrink-0" />
                                <span className="whitespace-nowrap">Locked</span>
                              </div>
                            )}
                          </div>
                        </div>
                      </div>
                    );
                  })}

                  {/* FINAL RECOMMENDATION SUMMARY CARD (Unfolds when rounds are attempted or completed) */}
                  {progress && progress.rounds.some(r => r.status === 'passed' || r.status === 'failed') && (
                    <motion.div
                      initial={{ opacity: 0, y: 15 }}
                      animate={{ opacity: 1, y: 0 }}
                      className="p-6 rounded-2xl border-2 border-amber-400 dark:border-amber-500/40 bg-white dark:bg-slate-900 space-y-4 mt-2 shadow-sm"
                    >
                      <div className="flex items-center justify-between">
                        <div className="flex items-center gap-2">
                          <div className="w-7 h-7 rounded-lg bg-amber-500/15 border border-amber-500/30 flex items-center justify-center shrink-0">
                            <Award className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                          </div>
                          <span className="text-sm font-extrabold text-slate-900 dark:text-white">Final Recommendation</span>
                        </div>
                        <Badge className="bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200 dark:border-slate-700 text-[9px] font-mono font-bold uppercase">
                          Weighted Engine
                        </Badge>
                      </div>

                      {/* Score Summary & Decision */}
                      {(() => {
                        const rec = computeFinalRecommendation(progress);
                        return (
                          <div className="space-y-3">
                            <div className="flex items-center justify-between bg-white dark:bg-black/40 p-3.5 rounded-2xl border border-slate-200/90 dark:border-white/5 shadow-xs">
                              <div>
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider">Overall Score</div>
                                <div className="text-xl font-black text-amber-600 dark:text-amber-400">{rec.overallScore}%</div>
                              </div>
                              <div className="text-right">
                                <div className="text-[10px] text-slate-500 dark:text-slate-400 uppercase font-bold tracking-wider mb-1">Hiring Verdict</div>
                                <div className={`text-xs font-black px-3 py-1 rounded-full border shadow-xs ${rec.decisionBadgeColor}`}>
                                  {rec.decision}
                                </div>
                              </div>
                            </div>

                            <p className="text-xs text-slate-700 dark:text-slate-300 leading-relaxed italic bg-slate-50 dark:bg-slate-800/40 p-3 rounded-xl border border-slate-200 dark:border-slate-800">
                              "{rec.decisionDescription}"
                            </p>

                            <div className="text-[10px] text-slate-500 dark:text-slate-400 font-mono font-medium flex justify-between border-t border-slate-200/80 dark:border-white/5 pt-2 px-1">
                              <span>Weights: R1 20% • R2 35% • R3 35% • R4 10%</span>
                            </div>
                          </div>
                        );
                      })()}
                    </motion.div>
                  )}
                </motion.div>
              </>
            )}
          </AnimatePresence>

        </div>
      </div>
    </div>
  );
};
