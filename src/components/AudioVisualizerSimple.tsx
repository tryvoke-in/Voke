import React, { useEffect, useRef } from 'react';

interface AudioVisualizerSimpleProps {
    isUserSpeaking: boolean;
    isAiSpeaking: boolean;
    volume: number;
    size?: 'sm' | 'md' | 'lg';
}

export const AudioVisualizerSimple: React.FC<AudioVisualizerSimpleProps> = ({
    isUserSpeaking,
    isAiSpeaking,
    volume,
    size = 'md'
}) => {
    const canvasRef = useRef<HTMLCanvasElement>(null);
    const animationRef = useRef<number>(0);

    useEffect(() => {
        const canvas = canvasRef.current;
        if (!canvas) return;
        const ctx = canvas.getContext('2d');
        if (!ctx) return;

        const dpr = window.devicePixelRatio || 1;
        const rect = { width: 0, height: 0 };
        let centerX = 0;
        let centerY = 0;
        // The canvas covers the whole card, so follow the card when it changes size.
        const fit = () => {
            const width = canvas.clientWidth;
            const height = canvas.clientHeight;
            if (width === rect.width && height === rect.height) return;
            rect.width = width;
            rect.height = height;
            canvas.width = width * dpr;
            canvas.height = height * dpr;
            ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
            centerX = width / 2;
            centerY = height / 2;
        };
        fit();

        // Shrinks on small cards so the rings stay inside them.
        const maxRadius = size === 'sm' ? 36 : size === 'lg' ? 68 : 52;
        const baseRadius = Math.min(maxRadius, Math.min(rect.width, rect.height) / 6.4);
        let phase = 0;

        // Particle system for ambient depth
        const particleCount = 28;
        const particles = Array.from({ length: particleCount }, (_, i) => ({
            angle: (i / particleCount) * Math.PI * 2,
            distance: baseRadius * (1.1 + Math.random() * 0.9),
            speed: 0.008 + Math.random() * 0.012,
            size: 1.2 + Math.random() * 2,
            alpha: 0.2 + Math.random() * 0.5,
            orbitOffset: Math.random() * Math.PI * 2
        }));

        const render = () => {
            fit();
            ctx.clearRect(0, 0, rect.width, rect.height);

            // Palette definitions based on speaking state (Brand Emerald Green Theme)
            let primaryGlow = '#10B981'; // Emerald 500
            let secondaryGlow = '#0F6B38'; // Brand Forest Green
            let innerCore = '#6EE7B7'; // Emerald 300
            let radiusMultiplier = 1;
            let pulseSpeed = 0.03;

            if (isUserSpeaking) {
                // Energetic bright mint/emerald for candidate speech
                primaryGlow = '#34D399'; // Emerald 400
                secondaryGlow = '#059669'; // Emerald 600
                innerCore = '#A7F3D0'; // Emerald 200
                const normalizedVol = Math.min(Math.max(volume * 1.6, 0.05), 1.2);
                radiusMultiplier = 1 + normalizedVol * 0.55;
                pulseSpeed = 0.12;
            } else if (isAiSpeaking) {
                // Vibrant rich emerald / jade pulse for AI response
                primaryGlow = '#0F6B38'; // Brand Green
                secondaryGlow = '#047857'; // Deep Emerald 700
                innerCore = '#34D399'; // Emerald 400
                radiusMultiplier = 1.15 + Math.sin(phase * 2.5) * 0.14;
                pulseSpeed = 0.08;
            }

            phase += pulseSpeed;

            // 1. Far Ambient Glow, faded out before the card edge so it is never cut off
            const glowRadius = Math.max(1, Math.min(baseRadius * radiusMultiplier * 2.4, Math.min(centerX, centerY)));
            const ambientGrad = ctx.createRadialGradient(
                centerX, centerY, baseRadius * 0.2,
                centerX, centerY, glowRadius
            );
            ambientGrad.addColorStop(0, primaryGlow + '25');
            ambientGrad.addColorStop(0.5, secondaryGlow + '12');
            ambientGrad.addColorStop(1, 'transparent');

            ctx.beginPath();
            ctx.arc(centerX, centerY, glowRadius, 0, Math.PI * 2);
            ctx.fillStyle = ambientGrad;
            ctx.fill();

            // 2. Harmonic Soundwave Rings (Animated Bezier / Circular waves)
            const ringCount = isAiSpeaking || isUserSpeaking ? 4 : 2;
            for (let r = 1; r <= ringCount; r++) {
                const ringScale = 1 + (r * 0.28) * radiusMultiplier;
                const waveOffset = Math.sin(phase * (1 + r * 0.3) + r) * (isUserSpeaking ? 8 : 4);
                
                ctx.beginPath();
                ctx.arc(centerX, centerY, (baseRadius * ringScale) + waveOffset, 0, Math.PI * 2);
                ctx.strokeStyle = r % 2 === 0 ? primaryGlow : secondaryGlow;
                ctx.lineWidth = Math.max(1, 2.2 - r * 0.4);
                ctx.globalAlpha = Math.max(0.08, 0.45 - r * 0.1);
                ctx.stroke();
            }

            // 3. Floating Micro-particles
            particles.forEach((p) => {
                p.angle += p.speed * (isAiSpeaking || isUserSpeaking ? 2.5 : 1);
                const currentDist = p.distance * radiusMultiplier + Math.sin(phase + p.orbitOffset) * 6;
                const px = centerX + Math.cos(p.angle) * currentDist;
                const py = centerY + Math.sin(p.angle) * currentDist;

                ctx.beginPath();
                ctx.arc(px, py, p.size, 0, Math.PI * 2);
                ctx.fillStyle = primaryGlow;
                ctx.globalAlpha = p.alpha * (isAiSpeaking || isUserSpeaking ? 0.9 : 0.4);
                ctx.fill();
            });

            // 4. Mid Inner Halo
            const midGrad = ctx.createRadialGradient(
                centerX, centerY, baseRadius * 0.4,
                centerX, centerY, baseRadius * radiusMultiplier * 1.3
            );
            midGrad.addColorStop(0, primaryGlow + '60');
            midGrad.addColorStop(0.7, secondaryGlow + '40');
            midGrad.addColorStop(1, 'transparent');

            ctx.beginPath();
            ctx.arc(centerX, centerY, baseRadius * radiusMultiplier * 1.3, 0, Math.PI * 2);
            ctx.fillStyle = midGrad;
            ctx.fill();

            // 5. Main Radiant Core Sphere
            const coreRadius = baseRadius * radiusMultiplier * 0.85;
            const coreGrad = ctx.createRadialGradient(
                centerX - coreRadius * 0.28, centerY - coreRadius * 0.28, coreRadius * 0.05,
                centerX, centerY, coreRadius
            );
            coreGrad.addColorStop(0, '#ffffff');
            coreGrad.addColorStop(0.25, innerCore);
            coreGrad.addColorStop(0.7, primaryGlow);
            coreGrad.addColorStop(1, secondaryGlow);

            ctx.beginPath();
            ctx.arc(centerX, centerY, coreRadius, 0, Math.PI * 2);
            ctx.fillStyle = coreGrad;
            ctx.globalAlpha = 0.95;
            ctx.shadowColor = primaryGlow;
            ctx.shadowBlur = isAiSpeaking || isUserSpeaking ? 28 : 14;
            ctx.fill();

            // Reset shadow
            ctx.shadowBlur = 0;
            ctx.globalAlpha = 1.0;

            animationRef.current = requestAnimationFrame(render);
        };

        render();

        return () => {
            cancelAnimationFrame(animationRef.current);
        };
    }, [isUserSpeaking, isAiSpeaking, volume, size]);

    // Fills the nearest positioned parent; anything meant to sit on top needs its own z-index.
    return (
        <div className="absolute inset-0 select-none pointer-events-none">
            <canvas ref={canvasRef} className="w-full h-full" />
        </div>
    );
};
