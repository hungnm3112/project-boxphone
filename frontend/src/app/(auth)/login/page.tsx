import { Cpu, ShieldCheck } from 'lucide-react';
import { LoginForm } from '@/components/auth/login_form';

export default function LoginPage() {
  return (
    <main className="flex min-h-screen items-center justify-center bg-surface px-4 py-12">
      <div className="w-full max-w-md rounded-2xl border border-surface-border bg-surface-card p-6 shadow-2xl sm:p-8">
        <div className="flex items-center gap-3">
          <div className="flex h-11 w-11 shrink-0 items-center justify-center rounded-xl bg-primary/20 text-primary">
            <Cpu className="h-6 w-6 shrink-0" />
          </div>
          <div>
            <h1 className="text-lg font-bold text-white">
              BoxPhone Orchestrator
            </h1>
            <p className="text-xs text-secondary">
              Cổng điều khiển tập trung cụm 38+ thiết bị Android LAN
            </p>
          </div>
        </div>

        <LoginForm />

        <div className="mt-6 flex items-center gap-2 rounded-lg border border-surface-border bg-surface px-3 py-2.5 text-xs text-secondary">
          <ShieldCheck className="h-4 w-4 shrink-0 text-success" />
          <span>
            Bảo mật phiên bằng JWT Rotation &amp; HttpOnly Cookie nội bộ.
          </span>
        </div>
      </div>
    </main>
  );
}
