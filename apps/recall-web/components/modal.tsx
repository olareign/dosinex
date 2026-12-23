"use client";

import { X } from "lucide-react";
import { useEffect, useId, useRef } from "react";

export function Modal({ title, onClose, children }: { title: string; onClose: () => void; children: React.ReactNode }) {
  const ref = useRef<HTMLDialogElement>(null);
  const id = useId();
  useEffect(() => {
    const d = ref.current;
    if (d && !d.open) d.showModal();
  }, []);
  return (
    <dialog
      ref={ref}
      aria-labelledby={id}
      onCancel={(e) => {
        e.preventDefault();
        onClose();
      }}
    >
      <div className="row" style={{ marginBottom: 16 }}>
        <h2 id={id}>{title}</h2>
        <button type="button" className="btn icon" aria-label="Close" onClick={onClose}>
          <X size={19} aria-hidden />
        </button>
      </div>
      {children}
    </dialog>
  );
}
