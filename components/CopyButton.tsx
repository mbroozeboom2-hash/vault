"use client";

import { useState } from "react";

export default function CopyButton({
  text,
  label = "Kopieer code",
  className = "btn small",
}: {
  text: string;
  label?: string;
  className?: string;
}) {
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
      setDone(true);
      setTimeout(() => setDone(false), 1500);
    } catch {
      setDone(false);
    }
  };
  return (
    <button type="button" onClick={copy} className={done ? `${className} ok` : className}>
      {done ? "Gekopieerd" : label}
    </button>
  );
}
