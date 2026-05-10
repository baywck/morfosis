
import { auth } from "@/auth"
import { getFamilyMembersAction, getCurrentUserRoleAction } from "@/actions/family"
import { MembersManager } from "@/components/members-manager"
import { redirect } from "next/navigation"

export default async function FamilyPage() {
    const session = await auth()
    if (!session?.user?.id) redirect("/login")

    const [members, role] = await Promise.all([
        getFamilyMembersAction(),
        getCurrentUserRoleAction()
    ])

    return (
        <MembersManager 
            initialMembers={members} 
            currentUserRole={role} 
            currentUserId={session.user.id} 
        />
    )
}
