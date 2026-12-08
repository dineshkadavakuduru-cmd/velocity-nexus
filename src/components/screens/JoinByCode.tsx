"use client";

import { useRouter } from "next/navigation";
import { Button, Input } from "@/components/ui/Primitives";

export function JoinByCode() {
  const router = useRouter();
  return <form className="vn-join" onSubmit={(event) => {
    event.preventDefault();
    const code = String(new FormData(event.currentTarget).get("code")).trim().toUpperCase();
    if (/^[A-Z2-9]{6}$/.test(code)) router.push("/lobby?code=" + code);
  }}>
    <Input name="code" placeholder="Room code" aria-label="Room code" pattern="[A-Za-z2-9]{6}" minLength={6} maxLength={6} required autoCapitalize="characters" />
    <Button type="submit" tone="primary">Join room</Button>
  </form>;
}
