"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from "@/components/ui/dialog"
import { 
    Landmark, 
    Wallet, 
    Banknote, 
    TrendingUp, 
    Check,
    Loader2,
    ChevronsUpDown,
    Search
} from "lucide-react"
import { cn } from "@/lib/utils"
import { createAccountAction, updateAccountAction } from "@/actions/account"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"

export type AccountType = 'bank' | 'e-wallet' | 'cash' | 'investment'

const ACCOUNT_TYPES: { type: AccountType; label: string; icon: React.ElementType }[] = [
    { type: 'bank', label: 'Bank', icon: Landmark },
    { type: 'e-wallet', label: 'E-Wallet', icon: Wallet },
    { type: 'cash', label: 'Cash', icon: Banknote },
    { type: 'investment', label: 'Investment', icon: TrendingUp },
]

const EWALLET_KEYWORDS = [
    "gopay", "shopee", "ovo", "dana", "linkaja", "saku", "kredivo", 
    "akulaku", "line", "alfamart", "indomaret", "dan+dan"
]

const NETWORK_KEYWORDS = [
    "visa", "mastercard", "jcb", "american_express", "alto", "prima", "atm_bersama"
]



export type LogoOption = {
    value: string
    label: string
    filename: string
}

interface AccountFormProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    initialData?: {
        id: string
        name: string
        type: string // string from DB, cast to AccountType
        current_balance: number
        logo?: string | null
    } | null
    availableLogos?: LogoOption[]
}

export function AccountForm({ open, onOpenChange, initialData, availableLogos = [] }: AccountFormProps) {
    const [name, setName] = useState("")
    const [type, setType] = useState<AccountType>("bank")
    const [balance, setBalance] = useState("0")
    const [logo, setLogo] = useState<string | null>(null)
    const [loading, setLoading] = useState(false)
    const [openCombobox, setOpenCombobox] = useState(false)

    // Auto-detect logo based on name input
    useEffect(() => {
        // Only auto-select if we don't have a manually set logo or if it was auto-set
        if (!initialData && name) {
             const lowerName = name.toLowerCase()
             
             // Sort logos by length desc to match 'bni_syariah' (longer) before 'bni' (shorter)
             // This prevents partial matches from claiming the logo prematurely
             const sortedLogos = [...availableLogos].sort((a, b) => b.value.length - a.value.length)

             const match = sortedLogos.find(l => {
                 // Clean up the value for matching: "Bank_Jateng" -> "bank jateng"
                 const cleanValue = l.value.toLowerCase().replace(/[_-]/g, " ")
                 return lowerName.includes(cleanValue)
             })

             if (match) {
                 setLogo(match.filename)
             }
        }
    }, [name, availableLogos, initialData])

    useEffect(() => {
        if (open && initialData) {
            setName(initialData.name)
            setType(initialData.type as AccountType)
            // Format initial balance
            const formatted = new Intl.NumberFormat("id-ID", {
                style: "currency",
                currency: "IDR",
                minimumFractionDigits: 0,
                maximumFractionDigits: 0
            }).format(initialData.current_balance)
            setBalance(formatted)
            setLogo(initialData.logo || null)
        } else if (open) {
            // Reset on open new
            setName("")
            setType("bank")
            setBalance("")
            setLogo(null)
        }
    }, [open, initialData])

    const handleSubmit = async (e: React.FormEvent) => {
        e.preventDefault()
        setLoading(true)

        // Parse formatted balance back to number string
        const cleanBalance = balance.replace(/\D/g, "") || "0"

        const formData = new FormData()
        formData.append("name", name)
        formData.append("type", type)
        formData.append("current_balance", cleanBalance)
        if (logo) formData.append("logo", logo)

        try {
            let res
            if (initialData) {
                res = await updateAccountAction(initialData.id, formData)
            } else {
                res = await createAccountAction(formData)
            }

            if (res.error) {
                alert(res.error)
            } else {
                onOpenChange(false)
            }
        } catch (e) {
            console.error(e)
            alert("An error occurred")
        } finally {
            setLoading(false)
        }
    }

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[500px]">
                <DialogHeader>
                    <DialogTitle>{initialData ? "Edit Account" : "Create Account"}</DialogTitle>
                    <DialogDescription>
                        {initialData ? "Update your account details." : "Add a new account to track your finances."}
                    </DialogDescription>
                </DialogHeader>
                
                <form onSubmit={handleSubmit} className="space-y-6 py-4">
                    <div className="space-y-4">
                        <Label>Account Type</Label>
                        <div className="grid grid-cols-2 gap-3">
                            {ACCOUNT_TYPES.map((t) => {
                                const Icon = t.icon
                                const isSelected = type === t.type
                                return (
                                    <div
                                        key={t.type}
                                        onClick={() => setType(t.type)}
                                        className={cn(
                                            "cursor-pointer rounded-xl border p-4 flex items-center justify-between transition-all hover:bg-slate-50",
                                            isSelected ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "bg-white"
                                        )}
                                    >
                                        <div className="flex items-center gap-3">
                                            <div className={cn(
                                                "p-2 rounded-lg", 
                                                isSelected ? "bg-blue-100 text-blue-600" : "bg-slate-100 text-slate-500"
                                            )}>
                                                <Icon className="h-5 w-5" />
                                            </div>
                                            <span className={cn(
                                                "font-medium text-sm",
                                                isSelected ? "text-blue-900" : "text-slate-700"
                                            )}>{t.label}</span>
                                        </div>
                                        {isSelected && <Check className="h-4 w-4 text-blue-600" />}
                                    </div>
                                )
                            })}
                        </div>
                    </div>

                    <div className="grid grid-cols-2 gap-4">
                        <div className="space-y-2">
                            <Label htmlFor="name">Account Name</Label>
                            <Input 
                                id="name" 
                                placeholder="e.g. BCA Main" 
                                value={name}
                                onChange={(e) => setName(e.target.value)}
                                required
                            />
                        </div>
                        <div className="space-y-2">
                            <Label htmlFor="balance">Current Balance</Label>
                            <Input 
                                id="balance" 
                                type="text"
                                placeholder="Rp 0"
                                value={balance}
                                onChange={(e) => {
                                    // Remove non-digits
                                    const rawValue = e.target.value.replace(/\D/g, "")
                                    if (!rawValue) {
                                        setBalance("")
                                        return
                                    }
                                    // Format as IDR: Rp 1.000.000
                                    const numberValue = parseInt(rawValue, 10)
                                    const formatted = new Intl.NumberFormat("id-ID", {
                                        style: "currency",
                                        currency: "IDR",
                                        minimumFractionDigits: 0,
                                        maximumFractionDigits: 0
                                    }).format(numberValue)
                                    
                                    setBalance(formatted)
                                }}
                                required
                            />
                        </div>
                    </div>

                    {(type === 'bank' || type === 'e-wallet') && (
                         <div className="space-y-2">
                            <Label>Bank Logo (Optional)</Label>
                            <Popover open={openCombobox} onOpenChange={setOpenCombobox}>
                                <PopoverTrigger asChild>
                                    <Button
                                        variant="outline"
                                        role="combobox"
                                        aria-expanded={openCombobox}
                                        className={cn(
                                            "w-full justify-between h-auto py-3 px-3",
                                            logo ? "bg-slate-50 border-blue-200" : ""
                                        )}
                                    >
                                        {logo ? (
                                            <div className="flex items-center gap-3 w-full">
                                                <div className="h-10 w-16 bg-white border rounded-md p-1 flex items-center justify-center shadow-sm">
                                                    <img 
                                                        src={`/bank-logo/${logo}`} 
                                                        alt={logo} 
                                                        className="max-h-full max-w-full object-contain" 
                                                    />
                                                </div>
                                                <div className="flex flex-col items-start truncate">
                                                    <span className="font-medium text-slate-900 truncate w-full text-left">
                                                        {availableLogos.find(l => l.filename === logo)?.label || logo}
                                                    </span>
                                                    <span className="text-xs text-slate-500">Click to change</span>
                                                </div>
                                            </div>
                                        ) : (
                                            <span className="text-muted-foreground">Select Bank Logo...</span>
                                        )}
                                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                                    </Button>
                                </PopoverTrigger>
                                <PopoverContent className="w-[450px] p-0" align="start">
                                    <Command>
                                        <CommandInput placeholder="Search bank name..." />
                                        <CommandList className="max-h-[300px]">
                                            <CommandEmpty>No logo found.</CommandEmpty>
                                            
                                            {(() => {
                                                const ewallets = availableLogos.filter(l => EWALLET_KEYWORDS.some(k => l.value.includes(k)))
                                                const networks = availableLogos.filter(l => NETWORK_KEYWORDS.some(k => l.value.includes(k)))
                                                const banks = availableLogos.filter(l => !ewallets.includes(l) && !networks.includes(l))

                                                return (
                                                    <>
                                                        {type === 'e-wallet' && ewallets.length > 0 && (
                                                            <CommandGroup heading="E-Wallets & Fintech">
                                                                <div className="grid grid-cols-4 gap-2 p-2">
                                                                    {ewallets.map(l => (
                                                                        <CommandItem
                                                                            key={l.value}
                                                                            value={l.label}
                                                                            onSelect={() => {
                                                                                setLogo(logo === l.filename ? null : l.filename)
                                                                                setOpenCombobox(false)
                                                                            }}
                                                                            className={cn(
                                                                                "flex flex-col items-center justify-center p-2 h-20 rounded-lg cursor-pointer border transition-all hover:bg-slate-50",
                                                                                logo === l.filename ? "border-blue-500 bg-blue-50" : "border-slate-200"
                                                                            )}
                                                                        >
                                                                            <div className="w-full h-full flex items-center justify-center p-1">
                                                                                 <img src={`/bank-logo/${l.filename}`} alt={l.label} title={l.label} className="max-w-full max-h-full object-contain" />
                                                                            </div>
                                                                        </CommandItem>
                                                                    ))}
                                                                </div>
                                                            </CommandGroup>
                                                        )}

                                                        {type !== 'e-wallet' && banks.length > 0 && (
                                                            <CommandGroup heading="Banks">
                                                                <div className="grid grid-cols-4 gap-2 p-2">
                                                                    {banks.map(l => (
                                                                         <CommandItem
                                                                            key={l.value}
                                                                            value={l.label}
                                                                            onSelect={() => {
                                                                                setLogo(logo === l.filename ? null : l.filename)
                                                                                setOpenCombobox(false)
                                                                            }}
                                                                            className={cn(
                                                                                "flex flex-col items-center justify-center p-2 h-20 rounded-lg cursor-pointer border transition-all hover:bg-slate-50",
                                                                                logo === l.filename ? "border-blue-500 bg-blue-50" : "border-slate-200"
                                                                            )}
                                                                        >
                                                                            <div className="w-full h-full flex items-center justify-center p-1">
                                                                                 <img src={`/bank-logo/${l.filename}`} alt={l.label} title={l.label} className="max-w-full max-h-full object-contain" />
                                                                            </div>
                                                                        </CommandItem>
                                                                    ))}
                                                                </div>
                                                            </CommandGroup>
                                                        )}

                                                        {type === 'e-wallet' && banks.length > 0 && (
                                                             <CommandGroup heading="Banks (Other)">
                                                                 <div className="grid grid-cols-4 gap-2 p-2">
                                                                    {banks.map(l => (
                                                                         <CommandItem
                                                                            key={l.value}
                                                                            value={l.label}
                                                                            onSelect={() => {
                                                                                setLogo(logo === l.filename ? null : l.filename)
                                                                                setOpenCombobox(false)
                                                                            }}
                                                                            className={cn(
                                                                                "flex flex-col items-center justify-center p-2 h-20 rounded-lg cursor-pointer border transition-all hover:bg-slate-50",
                                                                                logo === l.filename ? "border-blue-500 bg-blue-50" : "border-slate-200"
                                                                            )}
                                                                        >
                                                                            <div className="w-full h-full flex items-center justify-center p-1">
                                                                                 <img src={`/bank-logo/${l.filename}`} alt={l.label} title={l.label} className="max-w-full max-h-full object-contain" />
                                                                            </div>
                                                                        </CommandItem>
                                                                    ))}
                                                                </div>
                                                             </CommandGroup>
                                                        )}

                                                        {type !== 'e-wallet' && ewallets.length > 0 && (
                                                             <CommandGroup heading="E-Wallets (Other)">
                                                                 <div className="grid grid-cols-4 gap-2 p-2">
                                                                    {ewallets.map(l => (
                                                                         <CommandItem
                                                                            key={l.value}
                                                                            value={l.label}
                                                                            onSelect={() => {
                                                                                setLogo(logo === l.filename ? null : l.filename)
                                                                                setOpenCombobox(false)
                                                                            }}
                                                                            className={cn(
                                                                                "flex flex-col items-center justify-center p-2 h-20 rounded-lg cursor-pointer border transition-all hover:bg-slate-50",
                                                                                logo === l.filename ? "border-blue-500 bg-blue-50" : "border-slate-200"
                                                                            )}
                                                                        >
                                                                            <div className="w-full h-full flex items-center justify-center p-1">
                                                                                 <img src={`/bank-logo/${l.filename}`} alt={l.label} title={l.label} className="max-w-full max-h-full object-contain" />
                                                                            </div>
                                                                        </CommandItem>
                                                                    ))}
                                                                </div>
                                                             </CommandGroup>
                                                        )}
                                                    </>
                                                )
                                            })()}
                                        </CommandList>
                                    </Command>
                                </PopoverContent>
                            </Popover>
                        </div>
                    )}

                    <DialogFooter>
                        <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>
                            Cancel
                        </Button>
                        <Button type="submit" disabled={loading}>
                            {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {initialData ? "Save Changes" : "Create Account"}
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    )
}
