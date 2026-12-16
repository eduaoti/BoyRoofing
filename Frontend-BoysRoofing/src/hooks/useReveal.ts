"use client";

import { useCallback, useEffect, useState } from "react";

export default function useReveal<T extends HTMLElement>() {
  const [node, setNode] = useState<T | null>(null);

  useEffect(() => {
    if (!node) return;

    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          if (entry.isIntersecting) {
            node.classList.add("reveal-visible");
            observer.disconnect();
          }
        });
      },
      { threshold: 0, rootMargin: "0px 0px -8% 0px" }
    );

    observer.observe(node);
    return () => observer.disconnect();
  }, [node]);

  return useCallback((next: T | null) => {
    setNode(next);
  }, []);
}
