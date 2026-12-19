"use client";

import { useEffect, useId, useRef } from "react";
import gsap from "gsap";
import { MAX_SCORE, MAX_STARS, clampScore, scoreToStars, starFill } from "@/lib/score";

function Star({ fill, size, gradientId }: { fill: number; size: number; gradientId: string }) {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" aria-hidden className="score-star shrink-0">
      <defs>
        <linearGradient id={gradientId} x1="0" x2="1" y1="0" y2="0">
          <stop offset={`${fill * 100}%`} stopColor="currentColor" />
          <stop offset={`${fill * 100}%`} stopColor="transparent" />
        </linearGradient>
      </defs>
      <path
        d="M12 2.6 14.7 8l6 .9-4.3 4.2 1 6-5.4-2.8L6.6 19.1l1-6L3.3 8.9l6-.9L12 2.6Z"
        fill={`url(#${gradientId})`}
        stroke="currentColor"
        strokeWidth="1.4"
        strokeLinejoin="round"
      />
    </svg>
  );
}

export function ScoreStars({
  score,
  size = "lg",
  animate = true,
}: {
  score: number;
  size?: "sm" | "md" | "lg";
  animate?: boolean;
}) {
  const root = useRef<HTMLDivElement>(null);
  const uid = useId().replace(/:/g, "");
  const safeScore = clampScore(score);
  const stars = scoreToStars(safeScore);
  const starSize = size === "sm" ? 16 : size === "md" ? 22 : 28;
  const scoreClass = size === "sm" ? "text-2xl" : size === "md" ? "text-4xl" : "text-5xl";

  useEffect(() => {
    if (!animate || !root.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from(".score-star", {
        scale: 0.4,
        opacity: 0,
        rotate: -18,
        stagger: 0.08,
        duration: 0.45,
        ease: "back.out(1.8)",
      });
      gsap.from(".score-number", { y: 12, opacity: 0, duration: 0.45, ease: "power2.out" });
    }, root);
    return () => ctx.revert();
  }, [animate, safeScore]);

  return (
    <div ref={root} className="space-y-2">
      <p className={`score-number font-semibold tracking-tight ${scoreClass}`}>
        {safeScore}
        <span className="ml-1 text-[0.45em] font-medium text-muted">/ {MAX_SCORE} оноо</span>
      </p>
      <div className="flex items-center gap-1 text-accent" aria-label={`${stars} од, ${MAX_STARS} одноос`}>
        {Array.from({ length: MAX_STARS }, (_, index) => (
          <Star key={index} fill={starFill(safeScore, index)} size={starSize} gradientId={`${uid}-${index}`} />
        ))}
        <span className="ml-2 text-sm font-semibold text-ink">
          {stars} / {MAX_STARS} од
        </span>
      </div>
    </div>
  );
}
