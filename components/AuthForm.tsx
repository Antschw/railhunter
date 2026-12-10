'use client';

import { useState } from 'react';
import {
  AlertCircle,
  ArrowRight,
  BarChart3,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  Mail,
  Map,
  Route,
  Sparkles,
  User,
} from 'lucide-react';
import { Logo } from './Logo';

type Mode = 'login' | 'register';

const features = [
  { icon: Map, title: 'La France ferroviaire', text: 'Tout le réseau ferré national en fond de carte.' },
  { icon: Route, title: 'Vos trajets en surbrillance', text: 'Chaque voyage illumine la portion réellement parcourue.' },
  { icon: BarChart3, title: 'Vos statistiques', text: 'Kilomètres, gares visitées et plus longs trajets.' },
];

export function AuthForm() {
  const [mode, setMode] = useState<Mode>('login');
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const busy = loading || demoLoading;

  function switchMode(next: Mode) {
    setMode(next);
    setError(null);
  }

  async function authenticate(payload: { email: string; password: string; name?: string }, endpoint: Mode) {
    const res = await fetch(`/api/auth/${endpoint}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { error?: string };
    if (!res.ok) throw new Error(data.error ?? 'Une erreur est survenue.');
    window.location.assign('/');
  }

  async function handleSubmit(event: React.FormEvent) {
    event.preventDefault();
    setError(null);
    setLoading(true);
    try {
      await authenticate(
        { email: email.trim(), password, ...(mode === 'register' ? { name: name.trim() } : {}) },
        mode,
      );
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
      setLoading(false);
    }
  }

  async function handleDemo() {
    setError(null);
    setDemoLoading(true);
    try {
      await authenticate({ email: 'demo@railhunter.fr', password: 'demo1234' }, 'login');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Une erreur est survenue.');
      setDemoLoading(false);
    }
  }

  return (
    <div className="min-h-dvh lg:grid lg:grid-cols-[1.05fr_1fr]">
      <aside className="route-grid relative hidden overflow-hidden bg-night-950 px-12 py-10 text-white lg:flex lg:flex-col lg:justify-between">
        <div className="pointer-events-none absolute -right-24 top-24 size-72 rounded-full bg-brand-600/20 blur-3xl" />
        <div className="pointer-events-none absolute -left-16 bottom-16 size-64 rounded-full bg-rose-600/10 blur-3xl" />

        <div className="relative">
          <Logo light />
        </div>

        <div className="relative max-w-lg">
          <span className="mb-6 inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1.5 text-[11px] font-medium uppercase tracking-[0.18em] text-brand-100">
            <Sparkles className="size-3.5" />
            Votre réseau, votre histoire
          </span>
          <h1 className="text-[44px] font-semibold leading-[1.05] tracking-tight">
            Chaque trajet
            <br />
            laisse une <span className="text-brand-200">trace</span>.
          </h1>
          <p className="mt-5 max-w-md text-[15px] leading-relaxed text-slate-300">
            Retrouvez tous les trains que vous avez pris en France sur une seule carte. Ajoutez un
            trajet, et regardez votre réseau personnel se dessiner.
          </p>

          <div className="mt-10 space-y-5">
            {features.map((feature) => (
              <div key={feature.title} className="flex items-start gap-4">
                <span className="mt-0.5 grid size-9 shrink-0 place-items-center rounded-lg border border-white/10 bg-white/5 text-brand-200">
                  <feature.icon className="size-4.5" />
                </span>
                <div>
                  <p className="text-sm font-medium text-white">{feature.title}</p>
                  <p className="mt-0.5 text-[13px] leading-relaxed text-slate-400">{feature.text}</p>
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="relative flex items-center justify-between text-[11px] text-slate-500">
          <span>Données SNCF Réseau · OpenStreetMap</span>
          <span>Version locale</span>
        </div>
      </aside>

      <main className="flex min-h-dvh items-center justify-center px-5 py-10 sm:px-8">
        <div className="w-full max-w-[420px] animate-fade-up">
          <div className="mb-8 flex justify-center lg:hidden">
            <Logo />
          </div>

          <div className="mb-7">
            <h2 className="text-2xl font-semibold tracking-tight text-ink">
              {mode === 'login' ? 'Bon retour à bord' : 'Créez votre carnet de voyage'}
            </h2>
            <p className="mt-1.5 text-sm text-muted">
              {mode === 'login'
                ? 'Connectez-vous pour retrouver votre carte et vos trajets.'
                : 'Quelques secondes suffisent pour commencer votre collection.'}
            </p>
          </div>

          <div className="mb-6 grid grid-cols-2 rounded-xl border border-line bg-white p-1 shadow-sm">
            <button
              type="button"
              onClick={() => switchMode('login')}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                mode === 'login' ? 'bg-ink text-white shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              Connexion
            </button>
            <button
              type="button"
              onClick={() => switchMode('register')}
              className={`rounded-lg px-3 py-2 text-sm font-medium transition ${
                mode === 'register' ? 'bg-ink text-white shadow-sm' : 'text-muted hover:text-ink'
              }`}
            >
              Créer un compte
            </button>
          </div>

          <form onSubmit={handleSubmit} className="space-y-4">
            {mode === 'register' && (
              <div>
                <label htmlFor="name" className="mb-1.5 block text-[13px] font-medium text-slate-700">
                  Prénom ou pseudo <span className="font-normal text-slate-400">(facultatif)</span>
                </label>
                <div className="relative">
                  <User className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                  <input
                    id="name"
                    type="text"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    autoComplete="name"
                    placeholder="Camille"
                    className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-3.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                  />
                </div>
              </div>
            )}

            <div>
              <label htmlFor="email" className="mb-1.5 block text-[13px] font-medium text-slate-700">
                Adresse e-mail
              </label>
              <div className="relative">
                <Mail className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="email"
                  type="email"
                  required
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  autoComplete="email"
                  placeholder="vous@exemple.fr"
                  className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-3.5 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                />
              </div>
            </div>

            <div>
              <label htmlFor="password" className="mb-1.5 block text-[13px] font-medium text-slate-700">
                Mot de passe
              </label>
              <div className="relative">
                <Lock className="pointer-events-none absolute left-3.5 top-1/2 size-4 -translate-y-1/2 text-slate-400" />
                <input
                  id="password"
                  type={showPassword ? 'text' : 'password'}
                  required
                  minLength={8}
                  value={password}
                  onChange={(e) => setPassword(e.target.value)}
                  autoComplete={mode === 'login' ? 'current-password' : 'new-password'}
                  placeholder={mode === 'register' ? '8 caractères minimum' : '••••••••'}
                  className="h-11 w-full rounded-xl border border-line bg-white pl-10 pr-11 text-sm text-ink outline-none transition placeholder:text-slate-400 focus:border-brand-500 focus:ring-4 focus:ring-brand-500/10"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((v) => !v)}
                  aria-label={showPassword ? 'Masquer le mot de passe' : 'Afficher le mot de passe'}
                  className="absolute right-2.5 top-1/2 grid size-7 -translate-y-1/2 place-items-center rounded-md text-slate-400 transition hover:bg-slate-100 hover:text-slate-600"
                >
                  {showPassword ? <EyeOff className="size-4" /> : <Eye className="size-4" />}
                </button>
              </div>
            </div>

            {error && (
              <div className="flex items-start gap-2.5 rounded-xl border border-rose-200 bg-rose-50 px-3.5 py-3 text-[13px] text-rose-700 animate-fade-in">
                <AlertCircle className="mt-0.5 size-4 shrink-0" />
                <span>{error}</span>
              </div>
            )}

            <button
              type="submit"
              disabled={busy}
              className="flex h-11 w-full items-center justify-center gap-2 rounded-xl bg-brand-600 text-sm font-semibold text-white shadow-sm shadow-brand-600/20 transition hover:bg-brand-700 disabled:cursor-not-allowed disabled:opacity-60"
            >
              {loading ? (
                <>
                  <Loader2 className="size-4 animate-spin" />
                  {mode === 'login' ? 'Connexion…' : 'Création…'}
                </>
              ) : (
                <>
                  {mode === 'login' ? 'Se connecter' : 'Créer mon compte'}
                  <ArrowRight className="size-4" />
                </>
              )}
            </button>
          </form>

          <div className="my-6 flex items-center gap-3">
            <span className="h-px flex-1 bg-line" />
            <span className="text-[11px] uppercase tracking-wider text-slate-400">ou</span>
            <span className="h-px flex-1 bg-line" />
          </div>

          <button
            type="button"
            onClick={handleDemo}
            disabled={busy}
            className="flex h-11 w-full items-center justify-center gap-2 rounded-xl border border-line bg-white text-sm font-medium text-slate-700 shadow-sm transition hover:border-slate-300 hover:bg-slate-50 disabled:cursor-not-allowed disabled:opacity-60"
          >
            {demoLoading ? <Loader2 className="size-4 animate-spin" /> : <Sparkles className="size-4 text-brand-600" />}
            Essayer avec le compte de démo
          </button>

          <p className="mt-4 text-center text-[11.5px] leading-relaxed text-slate-400">
            Compte de démo : <span className="font-medium text-slate-500">demo@railhunter.fr</span> ·{' '}
            <span className="font-medium text-slate-500">demo1234</span>
            <br />
            Vos données restent stockées sur cette machine.
          </p>
        </div>
      </main>
    </div>
  );
}
