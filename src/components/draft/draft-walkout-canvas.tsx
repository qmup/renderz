"use client";

import { useEffect, useRef } from "react";

export type WalkoutCanvasPhase = "tunnel" | "stadium";

type Spark = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
};

type FireworkParticle = {
  x: number;
  y: number;
  px: number;
  py: number;
  vx: number;
  vy: number;
  life: number;
  maxLife: number;
  size: number;
  color: string;
};

type Confetti = {
  x: number;
  y: number;
  vx: number;
  vy: number;
  rot: number;
  vrot: number;
  w: number;
  h: number;
  color: string;
  phase: number;
};

const FIREWORK_PALETTE_GOLD = [
  "#fef08a",
  "#fde047",
  "#fbbf24",
  "#fffbeb",
  "#f59e0b",
];
const FIREWORK_PALETTE_SILVER = [
  "#fef08a",
  "#fffbeb",
  "#e0f2fe",
  "#fde68a",
  "#ffffff",
];
const CONFETTI_COLORS = ["#fde047", "#f59e0b", "#e2e8f0", "#ffffff", "#93c5fd"];

function spawnFireworkBurst(
  particles: FireworkParticle[],
  cx: number,
  cy: number,
  scale: number,
  isGold: boolean,
) {
  const palette = isGold ? FIREWORK_PALETTE_GOLD : FIREWORK_PALETTE_SILVER;
  const count = 54 + Math.floor(Math.random() * 20);
  for (let i = 0; i < count; i += 1) {
    const angle = (Math.PI * 2 * i) / count + (Math.random() - 0.5) * 0.14;
    const speed = (1.6 + Math.random() * 3.8) * scale;
    particles.push({
      x: cx,
      y: cy,
      px: cx,
      py: cy,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed - 0.35 * scale,
      life: 0,
      maxLife: 48 + Math.random() * 34,
      size: 1.4 + Math.random() * 1.6,
      color: palette[Math.floor(Math.random() * palette.length)]!,
    });
  }
}

export function DraftWalkoutCanvas({
  phase,
  isGold,
  tunnelProgressRef,
}: {
  phase: WalkoutCanvasPhase;
  isGold: boolean;
  /** Progress 0..1 across Stage 2 tunnel (0.65..1 opens tunnel ceiling + fires flames). */
  tunnelProgressRef: React.RefObject<number>;
}) {
  const canvasRef = useRef<HTMLCanvasElement>(null);

  useEffect(() => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    const ctx = canvas.getContext("2d");
    if (!ctx) return;

    let rafId = 0;
    let width = 0;
    let height = 0;
    const sparks: Spark[] = [];
    const fireworks: FireworkParticle[] = [];
    const confetti: Confetti[] = [];
    let lastBurstAt = 0;
    let seededStadium = false;

    const resize = () => {
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      width = canvas.clientWidth || window.innerWidth;
      height = canvas.clientHeight || window.innerHeight;
      canvas.width = Math.max(1, Math.floor(width * dpr));
      canvas.height = Math.max(1, Math.floor(height * dpr));
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    };
    resize();
    window.addEventListener("resize", resize);

    const initConfetti = () => {
      confetti.length = 0;
      for (let i = 0; i < 85; i += 1) {
        confetti.push({
          x: Math.random() * width,
          y: Math.random() * height,
          vx: (Math.random() - 0.5) * 0.9,
          vy: 1.1 + Math.random() * 2.1,
          rot: Math.random() * Math.PI * 2,
          vrot: (Math.random() - 0.5) * 0.14,
          w: 4 + Math.random() * 5,
          h: 2.5 + Math.random() * 3.5,
          color: CONFETTI_COLORS[Math.floor(Math.random() * CONFETTI_COLORS.length)]!,
          phase: Math.random() * Math.PI * 2,
        });
      }
    };

    const drawTunnel = (now: number) => {
      const progress = tunnelProgressRef.current ?? 0;
      const vx = width * 0.5;
      const vy = height * 0.48;
      const exitOpen = Math.max(0, Math.min(1, (progress - 0.62) / 0.25));
      const flamesOn = Math.max(0, Math.min(1, (progress - 0.64) / 0.15));
      const sparksOn = progress > 0.08 && progress < 0.42;

      // Background
      const bg = ctx.createLinearGradient(0, 0, 0, height);
      bg.addColorStop(0, exitOpen > 0.1 ? "#070d1f" : "#05070d");
      bg.addColorStop(0.5, "#0b1120");
      bg.addColorStop(1, "#04060b");
      ctx.fillStyle = bg;
      ctx.fillRect(0, 0, width, height);

      // Night stadium stands visible ahead as tunnel roof opens
      if (exitOpen > 0.02) {
        ctx.save();
        ctx.globalAlpha = exitOpen;
        const bowlGrad = ctx.createRadialGradient(vx, vy * 0.85, 20, vx, vy, width * 0.72);
        bowlGrad.addColorStop(0, "rgba(30, 58, 138, 0.35)");
        bowlGrad.addColorStop(0.6, "rgba(15, 23, 42, 0.75)");
        bowlGrad.addColorStop(1, "rgba(2, 6, 23, 0.95)");
        ctx.fillStyle = bowlGrad;
        ctx.fillRect(0, 0, width, vy * 1.15);

        // Distant stadium floodlight strips
        ctx.fillStyle = "rgba(255,255,255,0.88)";
        for (let i = 0; i < 18; i += 1) {
          const lx = width * (0.04 + i * 0.052);
          const ly = height * 0.34 + Math.abs(i - 8.5) * 1.6;
          ctx.fillRect(lx, ly, width * 0.028, 3);
        }
        ctx.restore();
      }

      // Glossy tiled floor
      const floorGrad = ctx.createLinearGradient(0, vy, 0, height);
      floorGrad.addColorStop(0, "#0b101d");
      floorGrad.addColorStop(0.35, "#111827");
      floorGrad.addColorStop(1, "#06080f");
      ctx.fillStyle = floorGrad;
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(vx - width * 0.14, vy + height * 0.03);
      ctx.lineTo(vx + width * 0.14, vy + height * 0.03);
      ctx.lineTo(width, height);
      ctx.closePath();
      ctx.fill();

      // Floor reflections (left blue, right orange)
      const leftRef = ctx.createLinearGradient(0, vy, vx, height);
      leftRef.addColorStop(0, "rgba(37, 99, 235, 0.32)");
      leftRef.addColorStop(0.6, "rgba(59, 130, 246, 0.08)");
      leftRef.addColorStop(1, "rgba(59, 130, 246, 0)");
      ctx.fillStyle = leftRef;
      ctx.beginPath();
      ctx.moveTo(0, height);
      ctx.lineTo(vx - width * 0.14, vy + height * 0.03);
      ctx.lineTo(vx, vy + height * 0.03);
      ctx.lineTo(vx, height);
      ctx.closePath();
      ctx.fill();

      const rightRef = ctx.createLinearGradient(width, vy, vx, height);
      rightRef.addColorStop(0, "rgba(249, 115, 22, 0.34)");
      rightRef.addColorStop(0.6, "rgba(245, 158, 11, 0.09)");
      rightRef.addColorStop(1, "rgba(245, 158, 11, 0)");
      ctx.fillStyle = rightRef;
      ctx.beginPath();
      ctx.moveTo(width, height);
      ctx.lineTo(vx + width * 0.14, vy + height * 0.03);
      ctx.lineTo(vx, vy + height * 0.03);
      ctx.lineTo(vx, height);
      ctx.closePath();
      ctx.fill();

      // Scrolling floor perspective lines & glow rails
      const speedT = (now * 0.0016) % 1;
      ctx.strokeStyle = "rgba(255,255,255,0.06)";
      ctx.lineWidth = 1;
      for (let i = 0; i < 10; i += 1) {
        const z = ((i / 10 + speedT) % 1) ** 2.1;
        const y = vy + height * 0.03 + z * (height - (vy + height * 0.03));
        const halfW = width * (0.14 + z * 0.42);
        ctx.beginPath();
        ctx.moveTo(vx - halfW, y);
        ctx.lineTo(vx + halfW, y);
        ctx.stroke();

        // Floor indicator triangles (blue left, orange right)
        if (i % 2 === 0 && z > 0.12) {
          const triSize = 4 + z * 8;
          ctx.fillStyle = `rgba(96, 165, 250, ${0.4 + z * 0.5})`;
          ctx.beginPath();
          ctx.moveTo(vx - halfW * 0.65, y);
          ctx.lineTo(vx - halfW * 0.65 + triSize, y - triSize * 0.5);
          ctx.lineTo(vx - halfW * 0.65 + triSize, y + triSize * 0.5);
          ctx.closePath();
          ctx.fill();

          ctx.fillStyle = `rgba(251, 191, 36, ${0.4 + z * 0.5})`;
          ctx.beginPath();
          ctx.moveTo(vx + halfW * 0.65, y);
          ctx.lineTo(vx + halfW * 0.65 - triSize, y - triSize * 0.5);
          ctx.lineTo(vx + halfW * 0.65 - triSize, y + triSize * 0.5);
          ctx.closePath();
          ctx.fill();
        }
      }

      // Left Blue LED Wall & Right Orange LED Wall (recede smoothly as tunnel opens)
      const wallAlpha = 1 - exitOpen * 0.72;
      if (wallAlpha > 0.05) {
        ctx.save();
        ctx.globalAlpha = wallAlpha;

        // Left wall (Electric Blue)
        const leftWall = ctx.createLinearGradient(0, 0, vx - width * 0.14, vy);
        leftWall.addColorStop(0, "#1d4ed8");
        leftWall.addColorStop(0.55, "#3b82f6");
        leftWall.addColorStop(1, "#1e3a8a");
        ctx.fillStyle = leftWall;
        ctx.beginPath();
        ctx.moveTo(0, height * 0.02);
        ctx.lineTo(vx - width * 0.13, vy - height * 0.07);
        ctx.lineTo(vx - width * 0.13, vy + height * 0.02);
        ctx.lineTo(0, height * 0.58);
        ctx.closePath();
        ctx.fill();

        // Right wall (Warm Orange / Gold)
        const rightWall = ctx.createLinearGradient(width, 0, vx + width * 0.14, vy);
        rightWall.addColorStop(0, "#ea580c");
        rightWall.addColorStop(0.5, "#f59e0b");
        rightWall.addColorStop(1, "#9a3412");
        ctx.fillStyle = rightWall;
        ctx.beginPath();
        ctx.moveTo(width, height * 0.02);
        ctx.lineTo(vx + width * 0.13, vy - height * 0.07);
        ctx.lineTo(vx + width * 0.13, vy + height * 0.02);
        ctx.lineTo(width, height * 0.58);
        ctx.closePath();
        ctx.fill();

        // Top LED neon strips on both walls
        ctx.lineWidth = 4;
        ctx.strokeStyle = "#60a5fa";
        ctx.beginPath();
        ctx.moveTo(0, height * 0.01);
        ctx.lineTo(vx - width * 0.13, vy - height * 0.075);
        ctx.stroke();

        ctx.strokeStyle = "#fbbf24";
        ctx.beginPath();
        ctx.moveTo(width, height * 0.01);
        ctx.lineTo(vx + width * 0.13, vy - height * 0.075);
        ctx.stroke();

        // Ceiling structural arches rushing past
        ctx.strokeStyle = "rgba(148, 163, 184, 0.25)";
        ctx.lineWidth = 3;
        for (let i = 0; i < 6; i += 1) {
          const z = ((i / 6 + speedT) % 1) ** 2;
          const leftX = vx - width * (0.13 + z * 0.42);
          const rightX = vx + width * (0.13 + z * 0.42);
          const archY = vy - height * (0.075 + z * 0.44);
          ctx.beginPath();
          ctx.moveTo(leftX, archY + z * 24);
          ctx.quadraticCurveTo(vx, archY - z * 18, rightX, archY + z * 24);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Lower wall plinths + scrolling >> and << chevrons
      ctx.fillStyle = "#0b0f19";
      ctx.beginPath();
      ctx.moveTo(0, height * 0.58);
      ctx.lineTo(vx - width * 0.14, vy + height * 0.02);
      ctx.lineTo(vx - width * 0.14, vy + height * 0.04);
      ctx.lineTo(0, height * 0.78);
      ctx.closePath();
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(width, height * 0.58);
      ctx.lineTo(vx + width * 0.14, vy + height * 0.02);
      ctx.lineTo(vx + width * 0.14, vy + height * 0.04);
      ctx.lineTo(width, height * 0.78);
      ctx.closePath();
      ctx.fill();

      for (let i = 0; i < 5; i += 1) {
        const z = ((i / 5 + speedT) % 1) ** 1.8;
        if (z < 0.15) continue;
        const chevH = 12 + z * 26;
        const lx = vx - width * (0.15 + z * 0.36);
        const ly = vy + height * 0.035 + z * (height * 0.64 - (vy + height * 0.035));
        ctx.strokeStyle = `rgba(147, 197, 253, ${0.35 + z * 0.6})`;
        ctx.lineWidth = 2 + z * 2;
        ctx.beginPath();
        ctx.moveTo(lx - chevH * 0.35, ly - chevH * 0.5);
        ctx.lineTo(lx, ly);
        ctx.lineTo(lx - chevH * 0.35, ly + chevH * 0.5);
        ctx.stroke();

        const rx = vx + width * (0.15 + z * 0.36);
        ctx.strokeStyle = `rgba(253, 224, 71, ${0.35 + z * 0.6})`;
        ctx.beginPath();
        ctx.moveTo(rx + chevH * 0.35, ly - chevH * 0.5);
        ctx.lineTo(rx, ly);
        ctx.lineTo(rx + chevH * 0.35, ly + chevH * 0.5);
        ctx.stroke();
      }

      // Lower tunnel spark fountains during Nation Flag
      if (sparksOn) {
        for (let s = 0; s < 5; s += 1) {
          const isLeft = Math.random() < 0.5;
          const sx = isLeft
            ? width * (0.04 + Math.random() * 0.22)
            : width * (0.74 + Math.random() * 0.22);
          const sy = height * (0.56 + Math.random() * 0.16);
          sparks.push({
            x: sx,
            y: sy,
            vx: (isLeft ? 1 : -1) * (1.2 + Math.random() * 3.5),
            vy: -(1.5 + Math.random() * 4.2),
            life: 0,
            maxLife: 20 + Math.random() * 18,
            size: 1.5 + Math.random() * 2.2,
            color: Math.random() < 0.5 ? "#fef08a" : "#ffffff",
          });
        }
      }
      for (let i = sparks.length - 1; i >= 0; i -= 1) {
        const sp = sparks[i]!;
        sp.life += 1;
        sp.x += sp.vx;
        sp.y += sp.vy;
        sp.vy += 0.18;
        if (sp.life >= sp.maxLife) {
          sparks.splice(i, 1);
          continue;
        }
        ctx.globalAlpha = 1 - sp.life / sp.maxLife;
        ctx.fillStyle = sp.color;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, sp.size, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;

      // Dual rows of rising golden pyrotechnic flames during Club Crest
      if (flamesOn > 0.02) {
        ctx.save();
        ctx.globalCompositeOperation = "lighter";
        const depths = [0.22, 0.42, 0.64, 0.88];
        for (const z of depths) {
          const flicker = 0.86 + Math.sin(now * 0.028 + z * 19) * 0.16;
          const sway = Math.sin(now * 0.018 + z * 13) * (3 + z * 6);
          const flameH = (70 + z * 210) * flamesOn * flicker;
          const flameW = (9 + z * 24) * flicker;
          const baseY = vy + height * 0.02 + z * (height * 0.62 - (vy + height * 0.02));
          const offsetX = width * (0.14 + z * 0.26);

          for (const side of [-1, 1]) {
            const fx = vx + side * offsetX;
            const tipX = fx + sway * side;
            const tipY = baseY - flameH;

            // Outer fiery orange-gold plume
            const outer = ctx.createLinearGradient(fx, baseY, tipX, tipY);
            outer.addColorStop(0, "rgba(255, 250, 220, 0.95)");
            outer.addColorStop(0.28, "rgba(253, 224, 71, 0.85)");
            outer.addColorStop(0.68, "rgba(249, 115, 22, 0.5)");
            outer.addColorStop(1, "rgba(234, 88, 12, 0)");
            ctx.fillStyle = outer;
            ctx.beginPath();
            ctx.moveTo(fx - flameW * 0.65, baseY);
            ctx.quadraticCurveTo(fx - flameW * 1.15, baseY - flameH * 0.45, tipX, tipY);
            ctx.quadraticCurveTo(fx + flameW * 1.15, baseY - flameH * 0.45, fx + flameW * 0.65, baseY);
            ctx.closePath();
            ctx.fill();

            // Hot white-yellow core tongue
            const core = ctx.createLinearGradient(fx, baseY, tipX, baseY - flameH * 0.65);
            core.addColorStop(0, "rgba(255, 255, 255, 0.98)");
            core.addColorStop(0.6, "rgba(254, 240, 138, 0.75)");
            core.addColorStop(1, "rgba(254, 240, 138, 0)");
            ctx.fillStyle = core;
            ctx.beginPath();
            ctx.moveTo(fx - flameW * 0.3, baseY);
            ctx.quadraticCurveTo(fx - flameW * 0.45, baseY - flameH * 0.3, tipX, baseY - flameH * 0.65);
            ctx.quadraticCurveTo(fx + flameW * 0.45, baseY - flameH * 0.3, fx + flameW * 0.3, baseY);
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }
    };

    const drawStadium = (now: number) => {
      if (!seededStadium) {
        seededStadium = true;
        initConfetti();
        const s = Math.max(0.7, Math.min(1.25, width / 900));
        spawnFireworkBurst(fireworks, width * 0.34, height * 0.2, s, isGold);
        spawnFireworkBurst(fireworks, width * 0.64, height * 0.17, s * 1.1, isGold);
        lastBurstAt = now;
      }

      if (now - lastBurstAt > 780) {
        lastBurstAt = now;
        const s = Math.max(0.65, Math.min(1.25, width / 900));
        spawnFireworkBurst(
          fireworks,
          width * (0.16 + Math.random() * 0.68),
          height * (0.1 + Math.random() * 0.26),
          s * (0.85 + Math.random() * 0.35),
          isGold,
        );
      }

      const vx = width * 0.5;
      const horizonY = height * 0.58;

      // Night sky gradient
      const sky = ctx.createLinearGradient(0, 0, 0, horizonY);
      sky.addColorStop(0, "#03060f");
      sky.addColorStop(0.55, "#0b1428");
      sky.addColorStop(1, "#162038");
      ctx.fillStyle = sky;
      ctx.fillRect(0, 0, width, height);

      // Stadium floodlight halo + glowing light banks
      const floodHalo = ctx.createRadialGradient(vx, horizonY * 0.68, 10, vx, horizonY * 0.68, width * 0.6);
      floodHalo.addColorStop(0, "rgba(255, 255, 255, 0.22)");
      floodHalo.addColorStop(0.5, "rgba(59, 130, 246, 0.09)");
      floodHalo.addColorStop(1, "rgba(0, 0, 0, 0)");
      ctx.fillStyle = floodHalo;
      ctx.fillRect(0, 0, width, horizonY);

      ctx.save();
      ctx.shadowColor = "rgba(255, 255, 255, 0.9)";
      ctx.shadowBlur = 12;
      ctx.fillStyle = "rgba(255, 255, 255, 0.85)";
      for (let i = 0; i < 16; i += 1) {
        const lx = width * (0.05 + i * 0.058);
        const ly = height * 0.37 + Math.abs(i - 7.5) * 1.4;
        ctx.fillRect(lx, ly, width * 0.022, 2.5);
      }
      ctx.restore();

      // Sky Fireworks — dense chrysanthemum starburst trails
      ctx.save();
      ctx.globalCompositeOperation = "lighter";
      ctx.lineCap = "round";
      for (let i = fireworks.length - 1; i >= 0; i -= 1) {
        const p = fireworks[i]!;
        p.px = p.x;
        p.py = p.y;
        p.life += 1;
        p.vx *= 0.962;
        p.vy = p.vy * 0.962 + 0.044;
        p.x += p.vx;
        p.y += p.vy;
        if (p.life >= p.maxLife) {
          fireworks.splice(i, 1);
          continue;
        }
        const alpha = Math.max(0, 1 - p.life / p.maxLife);
        const tailX = p.x - p.vx * 5.2;
        const tailY = p.y - p.vy * 5.2;
        const trail = ctx.createLinearGradient(tailX, tailY, p.x, p.y);
        trail.addColorStop(0, "rgba(255, 255, 255, 0)");
        trail.addColorStop(1, p.color);
        ctx.strokeStyle = trail;
        ctx.globalAlpha = alpha * 0.95;
        ctx.lineWidth = p.size * 1.15;
        ctx.beginPath();
        ctx.moveTo(tailX, tailY);
        ctx.lineTo(p.x, p.y);
        ctx.stroke();

        // Bright spark head
        ctx.fillStyle = "#ffffff";
        ctx.globalAlpha = alpha * 0.9;
        ctx.beginPath();
        ctx.arc(p.x, p.y, p.size * 0.7, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();

      // Angled Left Blue & Right Orange Stadium LED Wings
      const leftLed = ctx.createLinearGradient(0, height * 0.42, width * 0.36, height * 0.56);
      leftLed.addColorStop(0, "rgba(37, 99, 235, 0.92)");
      leftLed.addColorStop(1, "rgba(56, 189, 248, 0.45)");
      ctx.fillStyle = leftLed;
      ctx.beginPath();
      ctx.moveTo(0, height * 0.44);
      ctx.lineTo(width * 0.34, height * 0.52);
      ctx.lineTo(width * 0.28, height * 0.63);
      ctx.lineTo(0, height * 0.67);
      ctx.closePath();
      ctx.fill();

      const rightLed = ctx.createLinearGradient(width, height * 0.42, width * 0.64, height * 0.56);
      rightLed.addColorStop(0, "rgba(234, 88, 12, 0.92)");
      rightLed.addColorStop(1, "rgba(250, 204, 21, 0.5)");
      ctx.fillStyle = rightLed;
      ctx.beginPath();
      ctx.moveTo(width, height * 0.44);
      ctx.lineTo(width * 0.66, height * 0.52);
      ctx.lineTo(width * 0.72, height * 0.63);
      ctx.lineTo(width, height * 0.67);
      ctx.closePath();
      ctx.fill();

      // Soft CO2 smoke jets behind podium sides
      for (const side of [-1, 1]) {
        const sx = vx + side * width * 0.24;
        const sy = height * 0.54 + Math.sin(now * 0.002 + side) * 6;
        const smoke = ctx.createRadialGradient(sx, sy, 6, sx, sy, width * 0.14);
        smoke.addColorStop(0, "rgba(226, 232, 240, 0.24)");
        smoke.addColorStop(1, "rgba(226, 232, 240, 0)");
        ctx.fillStyle = smoke;
        ctx.beginPath();
        ctx.arc(sx, sy, width * 0.14, 0, Math.PI * 2);
        ctx.fill();
      }

      // Glossy foreground stadium floor
      const floor = ctx.createLinearGradient(0, horizonY, 0, height);
      floor.addColorStop(0, "#0b1120");
      floor.addColorStop(0.5, "#0f172a");
      floor.addColorStop(1, "#05070d");
      ctx.fillStyle = floor;
      ctx.fillRect(0, horizonY, width, height - horizonY);

      // Central Stepped Podium (3 glowing steps: blue-left -> gold-right)
      const stepWidths = [width * 0.28, width * 0.34, width * 0.4];
      for (let i = 0; i < 3; i += 1) {
        const sw = Math.min(stepWidths[i]!, 460 + i * 56);
        const sy = height * 0.66 + i * 16;
        const stepGrad = ctx.createLinearGradient(vx - sw / 2, sy, vx + sw / 2, sy);
        stepGrad.addColorStop(0, "#38bdf8");
        stepGrad.addColorStop(0.5, isGold ? "#fbbf24" : "#94a3b8");
        stepGrad.addColorStop(1, "#f59e0b");
        ctx.fillStyle = "#0a0e1a";
        ctx.fillRect(vx - sw / 2, sy, sw, 12);
        ctx.fillStyle = stepGrad;
        ctx.fillRect(vx - sw / 2, sy + 11, sw, 2);
      }

      // Foreground Confetti
      for (const c of confetti) {
        c.y += c.vy;
        c.x += c.vx + Math.sin(now * 0.002 + c.phase) * 0.45;
        c.rot += c.vrot;
        if (c.y > height + 12) {
          c.y = -10;
          c.x = Math.random() * width;
        }
        ctx.save();
        ctx.translate(c.x, c.y);
        ctx.rotate(c.rot);
        ctx.fillStyle = c.color;
        ctx.globalAlpha = 0.85;
        ctx.fillRect(-c.w / 2, -c.h / 2, c.w, c.h * Math.abs(Math.cos(c.rot * 1.4)));
        ctx.restore();
      }
      ctx.globalAlpha = 1;
    };

    const tick = (now: number) => {
      if (phase === "tunnel") {
        drawTunnel(now);
      } else {
        drawStadium(now);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => {
      window.cancelAnimationFrame(rafId);
      window.removeEventListener("resize", resize);
    };
  }, [phase, isGold, tunnelProgressRef]);

  return (
    <canvas
      ref={canvasRef}
      aria-hidden
      className="pointer-events-none absolute inset-0 h-full w-full"
    />
  );
}
