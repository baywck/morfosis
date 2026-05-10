"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow
} from "@/components/ui/table"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuTrigger,
    DropdownMenuLabel,
    DropdownMenuSeparator,
} from "@/components/ui/dropdown-menu"
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar"
import {
    MoreHorizontal,
    Trash2,
    Shield,
    ShieldOff,
    Loader2,
    Users
} from "lucide-react"
import { InviteModal } from "./invite-modal"
import { updateMemberRoleAction, removeMemberAction } from "@/actions/family"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
    AlertDialogTrigger,
} from "@/components/ui/alert-dialog"

interface Member {
    id: string
    name: string | null
    email: string | null
    image: string | null
    role: "admin" | "member"
}

interface MembersManagerProps {
    initialMembers: Member[]
    currentUserRole: "admin" | "member" | null
    currentUserId: string
}

export function MembersManager({ initialMembers, currentUserRole, currentUserId }: MembersManagerProps) {
    const [members, setMembers] = useState(initialMembers)
    const [loadingId, setLoadingId] = useState<string | null>(null)
    const [memberToRemove, setMemberToRemove] = useState<string | null>(null)
    const router = useRouter()
    const isAdmin = currentUserRole === "admin"

    const handleRoleUpdate = async (memberId: string, newRole: "admin" | "member") => {
        setLoadingId(memberId)
        try {
            const res = await updateMemberRoleAction(memberId, newRole)
            if (res.success) {
                setMembers(members.map(m => m.id === memberId ? { ...m, role: newRole } : m))
                router.refresh()
            } else {
                alert(res.error || "Failed to update role")
            }
        } catch (e) {
            alert("An error occurred")
        } finally {
            setLoadingId(null)
        }
    }

    const confirmRemoveMember = async () => {
        if (!memberToRemove) return

        setLoadingId(memberToRemove)
        try {
            const res = await removeMemberAction(memberToRemove)
            if (res.success) {
                setMembers(members.filter(m => m.id !== memberToRemove))
                router.refresh()
            } else {
                alert(res.error || "Failed to remove member")
            }
        } catch (e) {
            alert("An error occurred")
        } finally {
            setLoadingId(null)
            setMemberToRemove(null)
        }
    }

    return (
        <div className="space-y-6">
            <AlertDialog open={!!memberToRemove} onOpenChange={(open: boolean) => !open && setMemberToRemove(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will remove the user from the family. They will lose access to all family resources immediately.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmRemoveMember}
                            className="bg-red-600 hover:bg-red-700 focus:ring-red-600"
                        >
                            Remove Member
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>

            <div className="flex items-center justify-between">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Family Members</h2>
                    <p className="text-muted-foreground">
                        Manage your family members and their roles.
                    </p>
                </div>
                {isAdmin && (
                    <InviteModal>
                        <Button className="shadow-sm" suppressHydrationWarning>
                            <Users className="mr-2 h-4 w-4" />
                            Invite Member
                        </Button>
                    </InviteModal>
                )}
            </div>

            <div className="rounded-xl border bg-card shadow-sm overflow-hidden">
                <Table>
                    <TableHeader className="bg-gray-50/50">
                        <TableRow>
                            <TableHead className="w-[300px]">User</TableHead>
                            <TableHead>Role</TableHead>
                            <TableHead className="text-right">Actions</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {members.map((member) => (
                            <TableRow key={member.id}>
                                <TableCell className="font-medium">
                                    <div className="flex items-center gap-3">
                                        <Avatar className="h-9 w-9 bg-blue-50 border border-blue-100">
                                            <AvatarImage src={member.image || ""} />
                                            <AvatarFallback className="text-blue-600 font-bold">
                                                {member.name?.substring(0, 2).toUpperCase() || member.email?.substring(0, 2).toUpperCase()}
                                            </AvatarFallback>
                                        </Avatar>
                                        <div className="flex flex-col">
                                            <span className="font-semibold text-gray-900">{member.name || "Unknown"}</span>
                                            <span className="text-xs text-gray-500">{member.email}</span>
                                        </div>
                                    </div>
                                </TableCell>
                                <TableCell>
                                    <Badge
                                        variant={member.role === "admin" ? "default" : "secondary"}
                                        className={member.role === "admin" ? "bg-blue-600 hover:bg-blue-700" : "bg-gray-200 text-gray-700 hover:bg-gray-300"}
                                    >
                                        {member.role === "admin" ? "Admin" : "Member"}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-right">
                                    {isAdmin && member.id !== currentUserId ? (
                                        <DropdownMenu>
                                            <DropdownMenuTrigger asChild>
                                                <Button variant="ghost" size="icon" className="h-8 w-8 hover:bg-gray-100" disabled={loadingId === member.id}>
                                                    {loadingId === member.id ? (
                                                        <Loader2 className="h-4 w-4 animate-spin text-gray-500" />
                                                    ) : (
                                                        <MoreHorizontal className="h-4 w-4 text-gray-500" />
                                                    )}
                                                </Button>
                                            </DropdownMenuTrigger>
                                            <DropdownMenuContent align="end">
                                                <DropdownMenuLabel>Manage Access</DropdownMenuLabel>
                                                <DropdownMenuSeparator />

                                                {member.role === "member" ? (
                                                    <DropdownMenuItem onClick={() => handleRoleUpdate(member.id, "admin")}>
                                                        <Shield className="mr-2 h-4 w-4 text-blue-600" />
                                                        Make Admin
                                                    </DropdownMenuItem>
                                                ) : (
                                                    <DropdownMenuItem onClick={() => handleRoleUpdate(member.id, "member")}>
                                                        <ShieldOff className="mr-2 h-4 w-4 text-orange-600" />
                                                        Revoke Admin
                                                    </DropdownMenuItem>
                                                )}

                                                <DropdownMenuSeparator />
                                                <DropdownMenuItem
                                                    onClick={() => setMemberToRemove(member.id)}
                                                    className="text-red-600 focus:text-red-700 focus:bg-red-50"
                                                >
                                                    <Trash2 className="mr-2 h-4 w-4" />
                                                    Remove Member
                                                </DropdownMenuItem>
                                            </DropdownMenuContent>
                                        </DropdownMenu>
                                    ) : (
                                        <div className="h-8 w-8"></div> // Spacer
                                    )}
                                </TableCell>
                            </TableRow>
                        ))}
                    </TableBody>
                </Table>
            </div>
        </div>
    )
}
