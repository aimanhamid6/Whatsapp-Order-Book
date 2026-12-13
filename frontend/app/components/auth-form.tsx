"use client";

import Link from "next/link";
import { FormEvent, useState } from "react";
import { useRouter } from "next/navigation";
import { loginAccount, registerAccount } from "../lib/api";
import { useAuth } from "../lib/auth-context";
import { Icon } from "./icons";

export default function AuthForm({ mode }: { mode: "login" | "register" }) {
  const router = useRouter();
  const { acceptSession } = useAuth();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [businessName, setBusinessName] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState("");
  const register = mode === "register";

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault(); setError(""); setSubmitting(true);
    try {
      const session = register
        ? await registerAccount({ email, password, business_name: businessName })
        : await loginAccount({ email, password });
      acceptSession(session); router.replace("/");
    } catch (cause) { setError(cause instanceof Error ? cause.message : "Could not complete sign in."); }
    finally { setSubmitting(false); }
  }

  return <main className="auth-page">
    <section className="auth-card">
      <Link href="/login" className="brand-lockup auth-brand"><span className="brand-mark">W</span><span className="brand-lockup__text"><strong>Order Book</strong><small>WhatsApp workspace</small></span></Link>
      <p className="eyebrow">{register ? "Create workspace" : "Welcome back"}</p>
      <h1>{register ? "Start your order book" : "Sign in to your workspace"}</h1>
      <p className="auth-description">{register ? "Create an account to keep imported chats and orders private to your business." : "Use your account to continue to your business orders."}</p>
      <form className="auth-form" onSubmit={(event) => void submit(event)}>
        {register && <label>Business name<input required maxLength={160} value={businessName} onChange={(event) => setBusinessName(event.target.value)} autoComplete="organization" /></label>}
        <label>Email<input type="email" required maxLength={254} value={email} onChange={(event) => setEmail(event.target.value)} autoComplete="email" /></label>
        <label>Password<input type="password" required minLength={register ? 8 : 1} maxLength={128} value={password} onChange={(event) => setPassword(event.target.value)} autoComplete={register ? "new-password" : "current-password"} /></label>
        {error && <div className="notice notice--error" role="alert"><Icon name="alert" size={18} /><span>{error}</span></div>}
        <button type="submit" className="btn btn--primary auth-submit" disabled={submitting}>{submitting ? "Please wait…" : register ? "Create account" : "Sign in"}<Icon name="arrow" size={16} /></button>
      </form>
      <p className="auth-switch">{register ? "Already have an account?" : "New to Order Book?"} <Link href={register ? "/login" : "/register"}>{register ? "Sign in" : "Create an account"}</Link></p>
      <p className="auth-security-note">Your account only sees businesses you own or have been added to.</p>
    </section>
  </main>;
}
