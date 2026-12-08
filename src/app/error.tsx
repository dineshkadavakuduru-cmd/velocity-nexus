"use client";

import { ActionLink, Button, Page, Panel } from "@/components/ui/Primitives";

export default function ErrorPage({ reset }: { reset: () => void }) {
  return <Page title="Something went wrong"><Panel className="vn-stack"><p>Try loading this page again.</p><div className="vn-actions"><Button tone="primary" onClick={reset}>Retry</Button><ActionLink href="/">Home</ActionLink></div></Panel></Page>;
}
