import { Sidebar } from "@/components/ui/sidebar"
import { Header } from "@/components/ui/header"
import { auth } from "@/auth";
import { SessionProvider } from "next-auth/react";
import { InviteHandler } from "@/components/invite-handler";

import { getCurrentUserRoleAction, getFamiliesAction } from "@/actions/family";

export default async function DashboardLayout({
  children,
}: {
  children: React.ReactNode
}) {
  const session = await auth();
  const [role, families] = await Promise.all([
      getCurrentUserRoleAction(),
      getFamiliesAction()
  ]);
  
  return (
    <SessionProvider session={session}>
        <div className="flex min-h-screen w-full bg-[#f9f9f9]">
        <Sidebar />
        
        <div className="flex flex-col w-full lg:pl-[280px] transition-all">
            <Header user={session?.user} role={role} families={families} />
            
            <main className="flex-1 p-8">
                <div className="mx-auto max-w-7xl">
                    <InviteHandler />
                    {children}
                </div>
            </main>
        </div>
        </div>
    </SessionProvider>
  )
}
