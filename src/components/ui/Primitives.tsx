"use client";

import Link from "next/link";
import { useEffect, useRef } from "react";
import type { ComponentProps, ReactNode } from "react";

type Tone = "primary" | "secondary" | "quiet";
const actionClass = (tone: Tone, className: string) => ["vn-button", "vn-button-" + tone, className].join(" ");

export function Button({ tone = "secondary", className = "", type = "button", ...props }: ComponentProps<"button"> & { tone?: Tone }) {
  return <button type={type} className={actionClass(tone, className)} {...props} />;
}

export function ActionLink({ tone = "secondary", className = "", ...props }: ComponentProps<typeof Link> & { tone?: Tone }) {
  return <Link className={actionClass(tone, className)} {...props} />;
}

export function Panel({ className = "", ...props }: ComponentProps<"section">) {
  return <section className={"vn-panel " + className} {...props} />;
}

export function Chip({ className = "", ...props }: ComponentProps<"span">) {
  return <span className={"vn-chip " + className} {...props} />;
}

export function Input({ className = "", ...props }: ComponentProps<"input">) {
  return <input className={"vn-field " + className} {...props} />;
}

export function Select({ className = "", ...props }: ComponentProps<"select">) {
  return <select className={"vn-field " + className} {...props} />;
}

export function Tabs({ label, children }: { label: string; children: ReactNode }) {
  return <div role="group" aria-label={label} className="vn-tabs">{children}</div>;
}

export function StatBar({ label, value, max, display }: { label: string; value: number; max: number; display: string }) {
  const percent = Math.max(0, Math.min(100, value / max * 100));
  return <div className="vn-stat">
    <div><span>{label}</span><strong>{display}</strong></div>
    <span aria-hidden className="vn-meter"><span style={{ width: percent + "%" }} /></span>
  </div>;
}

export function Modal({ title, children, onClose }: { title: string; children: ReactNode; onClose: () => void }) {
  const dialog = useRef<HTMLDialogElement>(null);
  useEffect(() => {
    const node = dialog.current;
    const previous = document.activeElement;
    node?.showModal();
    return () => {
      node?.close();
      if (previous instanceof HTMLElement && previous.isConnected) previous.focus();
    };
  }, []);
  return <dialog ref={dialog} className="vn-dialog" aria-label={title}
    onCancel={event => { event.preventDefault(); onClose(); }}>
    <Panel className="vn-stack">
      <header className="vn-row"><h2>{title}</h2><Button autoFocus tone="quiet" onClick={onClose}>Close</Button></header>
      {children}
    </Panel>
  </dialog>;
}

export function Toast({ children, danger = false }: { children: ReactNode; danger?: boolean }) {
  return <p className={"vn-toast" + (danger ? " vn-danger" : "")} role={danger ? "alert" : "status"}>{children}</p>;
}

export function Navigation() {
  return <header className="vn-site-header"><nav className="vn-shell" aria-label="Main navigation">
    <Link href="/" className="vn-wordmark">Velocity Nexus</Link>
    <div><Link href="/garage">Garage</Link><Link href="/tracks">Tracks</Link><Link href="/lobby">Multiplayer</Link></div>
  </nav></header>;
}

export function Page({ title, description, children }: { title: string; description?: string; children: ReactNode }) {
  return <><Navigation /><main className="vn-shell vn-page vn-enter">
    <header className="vn-page-heading"><h1>{title}</h1>{description && <p>{description}</p>}</header>
    {children}
  </main></>;
}
