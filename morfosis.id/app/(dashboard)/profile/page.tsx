import { auth } from "@/auth";
import { MetronicCard } from "@/components/ui/metronic-card";
import { ProfileForm } from "@/components/profile-form";
import { SessionProvider } from "next-auth/react";

export default async function ProfilePage() {
  const session = await auth();
  const user = session?.user;

  if (!user) return null;

  return (
    <div className="max-w-2xl mx-auto space-y-6">
       <div className="flex items-center justify-between space-y-2">
        <div>
          <h2 className="text-2xl font-bold tracking-tight">Profile Settings</h2>
          <p className="text-muted-foreground">
            Manage your account settings and preferences.
          </p>
        </div>
      </div>

      <MetronicCard title="Personal Information" subtitle="Update your personal details">
        <SessionProvider session={session}>
            <ProfileForm user={{ name: user.name, email: user.email }} />
        </SessionProvider>
      </MetronicCard>
    </div>
  );
}

