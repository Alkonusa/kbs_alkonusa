"use client";

import { useState } from "react";
import { ROLE_LABELS, type Role } from "@/lib/role-labels";
import { loginAction } from "./actions";

export type DemoAccount = { name: string; username: string; role: Role };

export default function LoginForm({ demos, next }: { demos: DemoAccount[]; next?: string }) {
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");

  return (
    <div className="login-shell">
      <form action={loginAction} className="card login-card">
        <p className="brand-mark">KBS</p>
        <h1>Kas Proyek Mingguan</h1>
        <p className="muted">Masuk dengan akun proyek Anda untuk melanjutkan alur pengajuan kas.</p>
        <input type="hidden" name="next" value={next ?? ""} />
        <div className="field">
          <label htmlFor="username">Username</label>
          <input
            id="username" name="username" autoComplete="username" required autoFocus
            value={username} onChange={(e) => setUsername(e.target.value)}
            placeholder="mis. andi"
          />
        </div>
        <div className="field">
          <label htmlFor="password">Password</label>
          <input
            id="password" name="password" type="password" autoComplete="current-password" required
            value={password} onChange={(e) => setPassword(e.target.value)}
            placeholder="••••••••"
          />
        </div>
        <button type="submit" className="login-submit">Masuk</button>

        {demos.length > 0 ? (
          <>
            <p className="muted demo-title">Akun demo — klik untuk mengisi (password: <code>demo1234</code>)</p>
            <div className="demo-grid">
              {demos.map((d) => (
                <button
                  key={d.username} type="button" className="demo-chip"
                  onClick={() => { setUsername(d.username); setPassword("demo1234"); }}
                >
                  <strong>{d.name}</strong>
                  <span>{ROLE_LABELS[d.role]} · @{d.username}</span>
                </button>
              ))}
            </div>
          </>
        ) : (
          <p className="muted">Belum ada akun demo. Jalankan <code>npm run db:seed</code> terlebih dahulu.</p>
        )}
      </form>
    </div>
  );
}
