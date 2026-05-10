"use client"

import { useEffect, useState } from "react"
import { useSearchParams, useRouter, usePathname } from "next/navigation" // Added usePathname
import { useSession } from "next-auth/react"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { Button } from "@/components/ui/button"
import { Loader2, MailOpen } from "lucide-react"
import { getInviteDetailsAction, joinFamilyAction } from "@/actions/invite"


export function InviteHandler() {
    const searchParams = useSearchParams()
    const inviteToken = searchParams.get("invite")
    const { data: session, status } = useSession()
    const router = useRouter()
    const pathname = usePathname()

    const [open, setOpen] = useState(false)
    const [loading, setLoading] = useState(false)
    const [joinLoading, setJoinLoading] = useState(false)
    const [details, setDetails] = useState<{ family_name: string, inviter_name?: string, is_member?: boolean } | null>(null)
    const [result, setResult] = useState<{ success?: boolean, error?: string, alreadyMember?: boolean } | null>(null)

    useEffect(() => {
        if (inviteToken && status === "authenticated") {
            // Fetch validation
            setLoading(true)
            getInviteDetailsAction(inviteToken).then(data => {
                if (data) {
                    setDetails(data)
                    // Auto-join/switch if already member
                    if (data.is_member) {
                        handleJoin()
                    } else {
                        setOpen(true)
                    }
                }
            }).finally(() => setLoading(false))
        }
    }, [inviteToken, status])

    const handleJoin = async () => {
        if (!inviteToken) return
        setJoinLoading(true)
        try {
            const res = await joinFamilyAction(inviteToken)
            if (res.error) {
                setResult({ error: res.error })
            } else {
                setResult({ success: true, alreadyMember: res.alreadyMember })
                
                // Construct clean URL and reload/redirect to it
                const params = new URLSearchParams(searchParams.toString())
                params.delete("invite")
                const newQuery = params.toString()
                const newUrl = newQuery ? `${pathname}?${newQuery}` : pathname
                
                // Force full reload at new URL to update session/header
                window.location.href = newUrl
            }
        } catch (e) {
            setResult({ error: "Failed to join" })
        } finally {
             // Loading state might not matter if redirecting, but good practice
            setJoinLoading(false)
        }
    }

    const updateUrl = () => {
         const params = new URLSearchParams(searchParams.toString())
         params.delete("invite")
         router.replace(`${pathname}?${params.toString()}`)
    }

    const handleClose = () => {
        setOpen(false)
        updateUrl()
    }

    if (!inviteToken || status !== "authenticated") return null

    return (
        <Dialog open={open} onOpenChange={handleClose}>
            <DialogContent className="sm:max-w-[425px] p-0 overflow-hidden gap-0" onInteractOutside={(e) => e.preventDefault()}>
                <div className="p-6 pt-8 text-center bg-gradient-to-b from-white to-gray-50/50">
                    <div className="mx-auto w-16 h-16 bg-blue-50 rounded-2xl flex items-center justify-center mb-6 shadow-sm border border-blue-100">
                        <MailOpen className="h-8 w-8 text-blue-600" />
                    </div>
                    
                    <DialogHeader className="space-y-2">
                        <DialogTitle className="text-2xl text-center font-bold text-gray-900">
                           {loading ? "Checking Invitation..." : "Family Invitation"}
                        </DialogTitle>
                        <DialogDescription className="text-center text-base">
                            {loading ? "Please wait a moment" : 
                             result?.success ? "Welcome to the family!" :
                             "You've been invited to join a family"}
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="p-6">
                    {loading ? (
                        <div className="flex justify-center py-8">
                            <Loader2 className="h-8 w-8 animate-spin text-blue-600" />
                        </div>
                    ) : result?.success ? (
                         <div className="text-center space-y-4">
                            <div className="bg-green-50 text-green-700 p-4 rounded-xl text-sm font-medium border border-green-100">
                                 {result.alreadyMember ? 
                                    `You are already a member of ${details?.family_name}.` : 
                                    `Successfully joined ${details?.family_name}!`
                                }
                            </div>
                            <p className="text-sm text-gray-500">Redirecting you to your new family dashboard...</p>
                         </div>
                    ) : result?.error ? (
                        <div className="text-center space-y-4">
                            <div className="p-4 rounded-xl bg-red-50 text-red-600 font-medium border border-red-100">
                                {result.error}
                            </div>
                        </div>
                    ) : details ? (
                        <div className="space-y-6">
                            <div className="bg-white border boundary-gray-200 rounded-xl p-5 shadow-sm">
                                <p className="text-xs font-bold text-gray-400 uppercase tracking-wider text-center mb-3">Invitation Details</p>
                                <div className="text-center">
                                    <h3 className="text-xl font-bold text-gray-900 mb-1">{details.family_name}</h3>
                                    {details.inviter_name && (
                                        <p className="text-sm text-gray-500">
                                            Invited by <span className="font-medium text-gray-900">{details.inviter_name}</span>
                                        </p>
                                    )}
                                </div>
                            </div>
                            
                            <div className="text-xs text-center text-gray-400 max-w-[280px] mx-auto leading-relaxed">
                                Joining will add this family to your account. You can switch between your families anytime from the header.
                            </div>
                        </div>
                    ) : (
                        <div className="py-4 text-center text-red-500 font-medium">Invalid or Expired Invitation</div>
                    )}
                </div>

                <DialogFooter className="p-6 pt-2 bg-gray-50/50 flex-col sm:flex-row gap-2 border-t border-gray-100">
                    {result?.success ? (
                        <Button onClick={handleClose} className="w-full bg-green-600 hover:bg-green-700 text-white font-bold h-11">
                            Awesome!
                        </Button>
                    ) : (
                        <div className="flex w-full gap-3">
                            <Button variant="outline" onClick={handleClose} className="flex-1 font-bold h-11 text-gray-600 border-gray-300 hover:bg-gray-50 hover:text-gray-900">
                                Decline
                            </Button>
                            {!result?.error && details && (
                                <Button onClick={handleJoin} disabled={joinLoading} className="flex-1 bg-blue-600 hover:bg-blue-700 text-white font-bold h-11 shadow-lg shadow-blue-600/20">
                                    {joinLoading ? (
                                        <>
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                            Joining...
                                        </>
                                    ) : "Join Family"}
                                </Button>
                            )}
                        </div>
                    )}
                </DialogFooter>
            </DialogContent>
        </Dialog>
    )
}
