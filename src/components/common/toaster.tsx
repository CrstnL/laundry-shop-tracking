"use client";

import { useEffect, useState } from "react";
import { CircleCheck } from "lucide-react";

const EVENT = "app:toast";

/** Show a short success message (used after a dialog closes, when its own message is no longer visible). */
export function toast(message: string | undefined) {
  if (message && typeof window !== "undefined")
    window.dispatchEvent(new CustomEvent(EVENT, { detail: message }));
}

export function Toaster() {
  const [items, setItems] = useState<{ id: number; text: string }[]>([]);
  useEffect(() => {
    const onToast = (e: Event) => {
      const id = Date.now() + Math.random();
      setItems((cur) => [
        ...cur.slice(-2),
        { id, text: String((e as CustomEvent).detail) },
      ]);
      setTimeout(() => setItems((cur) => cur.filter((i) => i.id !== id)), 4000);
    };
    window.addEventListener(EVENT, onToast);
    return () => window.removeEventListener(EVENT, onToast);
  }, []);
  return (
    <div
      aria-live="polite"
      role="status"
      className="pointer-events-none fixed right-4 bottom-4 z-[60] flex flex-col gap-2"
    >
      {items.map((i) => (
        <p
          key={i.id}
          className="bg-brand-navy flex max-w-sm items-center gap-2 rounded-xl px-4 py-3 text-sm text-white shadow-lg"
        >
          <CircleCheck
            className="size-4 shrink-0 text-emerald-300"
            aria-hidden
          />{" "}
          {i.text}
        </p>
      ))}
    </div>
  );
}
