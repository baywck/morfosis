"use client"

import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Button } from "@/components/ui/button"
import { Separator } from "@/components/ui/separator"
import { Check, Copy, Loader2, Mail, Link as LinkIcon, Building2 } from "lucide-react"
import { useState, useEffect } from "react"
import { createInviteAction } from "@/actions/invite"
import { getFamiliesAction } from "@/actions/family"

interface InviteModalProps {
    children: React.ReactNode
    onOpenChange?: (open: boolean) => void
}

export function InviteModal({ children }: InviteModalProps) {
  const [isOpen, setIsOpen] = useState(false)
  
  // Selection State
  const [families, setFamilies] = useState<{id:string, name:string, is_default: boolean}[]>([])
  const [selectedFamilyId, setSelectedFamilyId] = useState<string | null>(null)
  const [loadingFamilies, setLoadingFamilies] = useState(false)
  const [step, setStep] = useState<'select' | 'invite'>('select')

  // Invite State
  const [inviteLink, setInviteLink] = useState("")
  const [email, setEmail] = useState("")
  const [loading, setLoading] = useState(false)
  const [copied, setCopied] = useState(false)
  const [message, setMessage] = useState<{ type: 'success' | 'error', text: string } | null>(null)

  // Fetch on open
  useEffect(() => {
    if (isOpen) {
        async function load() {
             setLoadingFamilies(true)
             const fams = await getFamiliesAction()
             setFamilies(fams)
             
             const defaultFam = fams.find((f: any) => f.is_default)
             
             if (defaultFam) {
                 setSelectedFamilyId(defaultFam.id)
                 setStep('invite')
             } else if (fams.length === 1) {
                 setSelectedFamilyId(fams[0].id)
                 setStep('invite')
             } else {
                 setStep('select')
             }
             setLoadingFamilies(false)
        }
        load()
    } else {
        // Reset state on close
        setInviteLink("")
        setEmail("")
        setMessage(null)
    }
  }, [isOpen])

  const generateLink = async () => {
    if (!selectedFamilyId) return
    setLoading(true)
    const res = await createInviteAction({ familyId: selectedFamilyId })
    if (res.link) {
        setInviteLink(res.link)
    }
    setLoading(false)
  }
  
  // Trigger generation on step 'invite' if link is empty
  useEffect(() => {
      if (step === 'invite' && selectedFamilyId && !inviteLink) {
          generateLink()
      }
  }, [step, selectedFamilyId])

  const handleCopy = () => {
    navigator.clipboard.writeText(inviteLink)
    setCopied(true)
    setTimeout(() => setCopied(false), 2000)
  }

  const handleEmailInvite = async (e: React.FormEvent) => {
    e.preventDefault()
    if (!selectedFamilyId) return;

    setLoading(true)
    setMessage(null)
    
    // createInviteAction updated to accept object
    const res = await createInviteAction({ email, familyId: selectedFamilyId })
    
    if (res.error) {
        setMessage({ type: 'error', text: res.error })
    } else {
        setMessage({ type: 'success', text: "Invitation sent!" })
        setEmail("")
    }
    setLoading(false)
  }

  const handleSelectFamily = (id: string) => {
      setSelectedFamilyId(id)
      setStep('invite')
  }

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        {children}
      </DialogTrigger>
      <DialogContent className="sm:max-w-[500px]">
        {loadingFamilies ? (
            <div className="flex justify-center p-8">
                <DialogTitle className="sr-only">Loading Families</DialogTitle>
                <Loader2 className="h-8 w-8 animate-spin text-gray-300" />
            </div>
        ) : step === 'select' ? (
             <>
                <DialogHeader>
                    <DialogTitle>Select Family</DialogTitle>
                    <DialogDescription>
                        Which family would you like to invite members to?
                    </DialogDescription>
                </DialogHeader>
                <div className="space-y-2 py-4">
                    {families.map(f => (
                        <div 
                            key={f.id} 
                            onClick={() => handleSelectFamily(f.id)}
                            className="flex items-center p-3 border rounded-lg hover:bg-gray-50 cursor-pointer transition-colors"
                        >
                            <Building2 className="mr-3 h-5 w-5 text-gray-500" />
                            <span className="font-medium text-gray-900">{f.name}</span>
                        </div>
                    ))}
                </div>
            </>
        ) : (
            <>
                <DialogHeader>
                <DialogTitle>Invite Family Members</DialogTitle>
                <DialogDescription>
                    Invite your spouse or family members to join <b>{families.find(f => f.id === selectedFamilyId)?.name}</b>.
                </DialogDescription>
                </DialogHeader>
                
                {families.length > 1 && (
                    <div className="text-xs text-blue-600 cursor-pointer hover:underline mb-2" onClick={() => setStep('select')}>
                        &larr; Switch Family
                    </div>
                )}
                
                <Tabs defaultValue="link" className="w-full">
                <TabsList className="grid w-full grid-cols-2">
                    <TabsTrigger value="link">Share Link</TabsTrigger>
                    <TabsTrigger value="email">Email Invite</TabsTrigger>
                </TabsList>
                
                <div className="p-4 bg-gray-50/50 rounded-lg mt-4 border border-gray-100">
                    <TabsContent value="link" className="mt-0 space-y-4">
                        <div className="text-center space-y-2">
                            <div className="bg-white p-3 rounded-full w-12 h-12 flex items-center justify-center mx-auto shadow-sm border border-gray-100">
                                <LinkIcon className="h-5 w-5 text-blue-600" />
                            </div>
                            <h3 className="font-medium text-gray-900">Share invite link</h3>
                            <p className="text-sm text-gray-500">
                                Anyone with the link can join this family.
                            </p>
                        </div>
                        
                        <div className="flex items-center space-x-2">
                            <div className="grid flex-1 gap-2">
                            <Label htmlFor="link" className="sr-only">
                                Link
                            </Label>
                            <Input
                                id="link"
                                value={inviteLink}
                                readOnly
                                className="h-9 font-mono text-xs text-gray-600 bg-white"
                            />
                            </div>
                            <Button type="submit" size="sm" className="px-3" onClick={handleCopy}>
                            {copied ? (
                                <Check className="h-4 w-4" />
                            ) : (
                                <Copy className="h-4 w-4" />
                            )}
                            <span className="sr-only">Copy</span>
                            </Button>
                        </div>

                        <Separator className="my-4" />
                        
                         <Button 
                            className="w-full bg-[#25D366] hover:bg-[#20bd5a] text-white font-bold flex items-center gap-2"
                            onClick={() => window.open(`https://wa.me/?text=Join my family on Morfosis! ${inviteLink}`, '_blank')}
                        >
                            <svg viewBox="0 0 24 24" className="h-5 w-5 fill-current">
                                <path d="M17.472 14.382c-.297-.149-1.758-.867-2.03-.967-.273-.099-.471-.148-.67.15-.197.297-.767.966-.94 1.164-.173.199-.347.223-.644.075-.297-.15-1.255-.463-2.39-1.475-.883-.788-1.48-1.761-1.653-2.059-.173-.297-.018-.458.13-.606.134-.133.298-.347.446-.52.149-.174.198-.298.298-.497.099-.198.05-.371-.025-.52-.075-.149-.669-1.612-.916-2.207-.242-.579-.487-.5-.669-.51-.173-.008-.371-.01-.57-.01-.198 0-.52.074-.792.372-.272.297-1.04 1.016-1.04 2.479 0 1.462 1.065 2.875 1.213 3.074.149.198 2.096 3.2 5.077 4.487.709.306 1.262.489 1.694.625.712.227 1.36.195 1.871.118.571-.085 1.758-.719 2.006-1.413.248-.694.248-1.289.173-1.413-.074-.124-.272-.198-.57-.347m-5.421 7.403h-.004a9.87 9.87 0 01-5.031-1.378l-.361-.214-3.741.982.998-3.648-.235-.374a9.86 9.86 0 01-1.51-5.26c.001-5.45 4.436-9.884 9.888-9.884 2.64 0 5.122 1.03 6.988 2.898a9.825 9.825 0 012.893 6.994c-.003 5.45-4.437 9.884-9.885 9.884m8.413-18.297A11.815 11.815 0 0012.05 0C5.495 0 .16 5.335.157 11.892c0 2.096.547 4.142 1.588 5.945L.057 24l6.305-1.654a11.882 11.882 0 005.683 1.448h.005c6.554 0 11.89-5.335 11.893-11.893a11.821 11.821 0 00-3.48-8.413Z"/>
                            </svg>
                            Share on WhatsApp
                        </Button>
                    </TabsContent>
                    
                    <TabsContent value="email" className="mt-0 space-y-4">
                        <div className="text-center space-y-2">
                            <div className="bg-white p-3 rounded-full w-12 h-12 flex items-center justify-center mx-auto shadow-sm border border-gray-100">
                                <Mail className="h-5 w-5 text-blue-600" />
                            </div>
                            <h3 className="font-medium text-gray-900">Send email invitation</h3>
                            <p className="text-sm text-gray-500">
                                Note: This is an example, real email sending requires SMTP setup.
                            </p>
                        </div>

                        <form onSubmit={handleEmailInvite} className="space-y-4">
                             <div className="space-y-2">
                                <Label htmlFor="email">Email address</Label>
                                <Input 
                                    id="email" 
                                    placeholder="partner@example.com" 
                                    type="email"
                                    value={email}
                                    onChange={(e) => setEmail(e.target.value)} 
                                    required
                                />
                            </div>
                            
                             {message && (
                                <div className={`p-3 rounded-md text-sm font-medium ${message.type === 'success' ? 'bg-green-50 text-green-600' : 'bg-red-50 text-red-600'}`}>
                                    {message.text}
                                </div>
                            )}

                            <Button type="submit" className="w-full bg-blue-600 hover:bg-blue-700 font-bold" disabled={loading}>
                                {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : "Send Invitation"}
                            </Button>
                        </form>
                    </TabsContent>
                </div>
                </Tabs>
             </>
        )}
      </DialogContent>
    </Dialog>
  )
}
