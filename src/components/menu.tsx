"use client";
import { type ReactNode, useId, useRef } from "react";

/** A button with a small sheet of choices below it, or above it where there is no room. */
export function Menu({ label, icon, className = "quiet", children }: { label: string; icon?: ReactNode; className?: string; children: ReactNode }) {
  const id = useId();
  const button = useRef<HTMLButtonElement>(null);
  const sheet = useRef<HTMLDivElement>(null);
  const place = () => {
    const box = button.current?.getBoundingClientRect();
    const node = sheet.current;
    if (!box || !node) return;
    const { offsetWidth: width, offsetHeight: height } = node;
    const below = box.bottom + 4 + height <= window.innerHeight;
    node.style.top = `${Math.max(8, below ? box.bottom + 4 : box.top - 4 - height)}px`;
    node.style.left = `${Math.min(Math.max(8, box.right - width), window.innerWidth - width - 8)}px`;
    node.style.visibility = "";
  };
  return (
    <>
      <button ref={button} type="button" className={className} popoverTarget={id} aria-label={label} title={label}>
        {icon}
        <span className="menu-label">{label}</span>
      </button>
      <div
        ref={sheet}
        id={id}
        popover="auto"
        className="menu"
        onBeforeToggle={(event) => {
          // Its size is only known once it is open: until it has its place, nobody sees it.
          if (event.newState === "open") event.currentTarget.style.visibility = "hidden";
        }}
        onToggle={(event) => {
          if (event.newState === "open") place();
        }}
        onClick={(event) => {
          // A choice closes the sheet. Buttons that open something of their own keep it.
          if (event.target instanceof Element && event.target.closest("[data-choice]")) event.currentTarget.hidePopover();
        }}
      >
        {children}
      </div>
    </>
  );
}

export function MenuItem({ title, note, icon, disabled, onClick }: { title: string; note?: string; icon?: ReactNode; disabled?: boolean; onClick: () => void }) {
  return (
    <button type="button" data-choice="" disabled={disabled} onClick={onClick}>
      {icon}
      <span>
        <strong>{title}</strong>
        {note ? <small>{note}</small> : null}
      </span>
    </button>
  );
}
