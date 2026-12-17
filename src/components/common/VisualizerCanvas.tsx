import React, { useEffect, useRef } from 'react';
import { useAudio } from '../../context/AudioContext';

interface VisualizerCanvasProps {
  className?: string;
  barCount?: number;
  height?: number;
}

export const VisualizerCanvas: React.FC<VisualizerCanvasProps> = ({
  className = '',
  barCount = 32,
  height = 48,
}) => {
  const { isPlaying, currentAccent, themeSettings } = useAudio();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const animationFrameRef = useRef<number | null>(null);

  useEffect(() => {
    if (!themeSettings.visualizerEnabled) return;

    const canvas = canvasRef.current;
    if (!canvas) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    let phases = Array.from({ length: barCount }, () => Math.random() * Math.PI * 2);
    let speeds = Array.from({ length: barCount }, () => 0.05 + Math.random() * 0.1);

    const render = () => {
      const width = canvas.width;
      const h = canvas.height;
      ctx.clearRect(0, 0, width, h);

      const barWidth = width / barCount;

      for (let i = 0; i < barCount; i++) {
        if (isPlaying) {
          phases[i] += speeds[i];
        }

        // Generate height wave
        const amplitude = isPlaying ? Math.abs(Math.sin(phases[i])) * 0.8 + 0.15 : 0.08;
        const currentBarHeight = amplitude * h;

        const x = i * barWidth;
        const y = h - currentBarHeight;

        // Create vertical gradient
        const gradient = ctx.createLinearGradient(0, h, 0, y);
        gradient.addColorStop(0, `${currentAccent.hex}22`);
        gradient.addColorStop(0.5, currentAccent.hex);
        gradient.addColorStop(1, '#ffffff');

        ctx.fillStyle = gradient;

        // Rounded top bars
        const radius = Math.min(3, barWidth / 3);
        ctx.beginPath();
        ctx.roundRect(x + 1, y, Math.max(1, barWidth - 3), currentBarHeight, [radius, radius, 0, 0]);
        ctx.fill();
      }

      animationFrameRef.current = requestAnimationFrame(render);
    };

    render();

    return () => {
      if (animationFrameRef.current) {
        cancelAnimationFrame(animationFrameRef.current);
      }
    };
  }, [isPlaying, currentAccent, barCount, height, themeSettings.visualizerEnabled]);

  if (!themeSettings.visualizerEnabled) return null;

  return (
    <div className={`w-full flex justify-center items-center overflow-hidden ${className}`}>
      <canvas
        ref={canvasRef}
        width={320}
        height={height}
        className="w-full max-w-xs h-12 opacity-90 drop-shadow-md transition-opacity duration-300"
      />
    </div>
  );
};
