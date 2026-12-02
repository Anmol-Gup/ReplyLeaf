"use client";

import { useId, useState } from "react";

// Question and answer list that opens and closes on click (a + that turns into a -). The answers stay in the page HTML while closed,
// so search and AI engines can still read them; they are only hidden from view and from the keyboard.
export default function FaqList({ items }: { items: { q: string; a: string }[] }) {
  const base = useId();
  const [open, setOpen] = useState<number | null>(null);
  return (
    <div className="lp-faq-list">
      {items.map((f, i) => {
        const isOpen = open === i;
        const panelId = `${base}-panel-${i}`;
        return (
          <div key={f.q} className={`lp-faq-item${isOpen ? " is-open" : ""}`}>
            <h3>
              <button type="button" className="lp-faq-q" aria-expanded={isOpen} aria-controls={panelId} onClick={() => setOpen(isOpen ? null : i)}>
                <span>{f.q}</span>
                <span className="lp-faq-icon" aria-hidden="true" />
              </button>
            </h3>
            <div id={panelId} className="lp-faq-panel" role="region">
              <div className="lp-faq-inner"><p>{f.a}</p></div>
            </div>
          </div>
        );
      })}
    </div>
  );
}
