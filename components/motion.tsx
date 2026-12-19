"use client";

import { useEffect, useRef, type ReactNode } from "react";
import gsap from "gsap";

export function PageMotion({ children, className = "" }: { children: ReactNode; className?: string }) {
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!root.current) return;
    if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) return;
    const ctx = gsap.context(() => {
      gsap.from("[data-animate='rise']", {
        y: 28,
        opacity: 0,
        duration: 0.7,
        stagger: 0.08,
        ease: "power3.out",
      });
      gsap.from("[data-animate='card']", {
        y: 24,
        opacity: 0,
        duration: 0.6,
        stagger: 0.1,
        delay: 0.15,
        ease: "power2.out",
      });
      if (root.current?.querySelector(".safety-ring")) {
        gsap.to(".safety-ring", {
          rotate: 360,
          transformOrigin: "50% 50%",
          duration: 28,
          repeat: -1,
          ease: "none",
        });
      }
      if (root.current?.querySelector(".safety-float")) {
        gsap.to(".safety-float", {
          y: -8,
          duration: 2.2,
          yoyo: true,
          repeat: -1,
          stagger: 0.4,
          ease: "sine.inOut",
        });
      }
    }, root);
    return () => ctx.revert();
  }, []);

  return (
    <div ref={root} className={className}>
      {children}
    </div>
  );
}
