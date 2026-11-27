import { useAuth } from '@/hooks/useAuth';

export default function StudentProfilePage() {
  const { user } = useAuth();

  return (
    <div className="space-y-6 max-w-2xl">
      <div>
        <h1 className="text-2xl font-bold text-slate-900">Student Profile</h1>
        <p className="text-sm text-muted-foreground">Your account details.</p>
      </div>

      <div className="rounded-xl border bg-white p-6 space-y-4 text-sm">
        <div className="flex justify-between border-b pb-3">
          <span className="text-muted-foreground">Full Name</span>
          <span className="font-semibold">{user?.name}</span>
        </div>
        <div className="flex justify-between border-b pb-3">
          <span className="text-muted-foreground">Email</span>
          <span className="font-semibold">{user?.email}</span>
        </div>
        <div className="flex justify-between">
          <span className="text-muted-foreground">Role</span>
          <span className="font-mono font-semibold">{user?.role}</span>
        </div>
      </div>
    </div>
  );
}

