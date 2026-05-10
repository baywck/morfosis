"use client"

import { Check, ChevronsUpDown, PlusCircle, Building2, Trash2 } from "lucide-react"
import { cn } from "@/lib/utils"
import { Button } from "@/components/ui/button"
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
  CommandSeparator,
} from "@/components/ui/command"
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog"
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
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { createFamilyAction, getFamiliesAction, switchFamilyAction, deleteFamilyAction } from "@/actions/family"


type Family = {
    id: string
    name: string
    subscription_plan: string
    is_default: boolean
    role?: "admin" | "member"
}

interface FamilySelectorProps {
    initialFamilies?: Family[]
}

export function FamilySelector({ initialFamilies = [] }: FamilySelectorProps) {
  const router = useRouter()
  const [open, setOpen] = useState(false)
  const [showNewFamilyDialog, setShowNewFamilyDialog] = useState(false)
  
  // State for delete confirmation
  const [familyToDelete, setFamilyToDelete] = useState<string | null>(null)

  const [families, setFamilies] = useState<Family[]>(initialFamilies)
  
  // Initialize selection from initialFamilies
  const [selectedFamily, setSelectedFamily] = useState<Family | undefined>(() => {
      if (initialFamilies.length > 0) {
          return initialFamilies.find(f => f.is_default) || initialFamilies[0]
      }
      return undefined
  })
  
  const [loading, setLoading] = useState(false) // Initial load
  
  // New Family Form
  const [newFamilyName, setNewFamilyName] = useState("")
  const [createLoading, setCreateLoading] = useState(false)

  // Fetch Families if not provided or to refresh
  useEffect(() => {
    if (initialFamilies.length > 0) return; // Skip if we have initial data

    async function fetchFamilies() {
        setLoading(true)
        try {
            const data = await getFamiliesAction()
            setFamilies(data)
            const current = data.find((f: Family) => f.is_default) || data[0]
            setSelectedFamily(current)
        } catch (e) {
            console.error("Failed to fetch families", e)
        } finally {
            setLoading(false)
        }
    }
    fetchFamilies()
  }, [initialFamilies.length])

  const handleSwitchFamily = async (family: Family) => {
    setSelectedFamily(family) // Optimistic update
    setOpen(false)
    await switchFamilyAction(family.id)
    router.refresh()
  }

  const confirmDeleteFamily = async () => {
    if (!familyToDelete) return
    
    try {
        const res = await deleteFamilyAction(familyToDelete)
        if (res.error) {
            alert(res.error)
        } else {
             // Refresh data
             const data = await getFamiliesAction()
             setFamilies(data)
             
             const stillExists = data.find((f: Family) => f.id === selectedFamily?.id)
             if (!stillExists) {
                  const newDefault = data.find((f: Family) => f.is_default) || data[0]
                  setSelectedFamily(newDefault)
             }
             
             setFamilyToDelete(null)
             router.refresh() // Sync server components
        }
    } catch (e) {
        console.error(e)
    }
  }

  const handleCreateFamily = async () => {
    setCreateLoading(true)
    try {
        const res = await createFamilyAction(newFamilyName)
        if (res.error) {
            alert(res.error) // Fallback
        } else {
             setShowNewFamilyDialog(false)
             setNewFamilyName("")
             // Refresh list
             const data = await getFamiliesAction()
             setFamilies(data)
             // Select new one
             const newFam = data.find((f: Family) => f.id === res.familyId)
             if (newFam) setSelectedFamily(newFam)
             router.refresh()
        }
    } catch (e) {
        console.error(e)
    } finally {
        setCreateLoading(false)
    }
  }

  if (loading) return <div className="w-[200px] h-10 animate-pulse bg-gray-100 rounded-md"></div>

  return (
    <>
    <AlertDialog open={!!familyToDelete} onOpenChange={(open: boolean) => !open && setFamilyToDelete(null)}>
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
          <AlertDialogDescription>
            This action cannot be undone. This will permanently delete the family
            and remove all data associated with it.
          </AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={confirmDeleteFamily} className="bg-red-600 hover:bg-red-700">
            Delete Family
          </AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>

    <Dialog open={showNewFamilyDialog} onOpenChange={setShowNewFamilyDialog}>
        <Popover open={open} onOpenChange={setOpen}>
        <PopoverTrigger asChild>
            <Button
            variant="outline"
            role="combobox"
            aria-expanded={open}
            aria-label="Select a family"
            className={cn("w-[200px] justify-between", !selectedFamily && "text-muted-foreground")}
            suppressHydrationWarning
            >
            <Building2 className="mr-2 h-4 w-4 shrink-0 opacity-50" />
            {selectedFamily ? selectedFamily.name : "Select Family"}
            <ChevronsUpDown className="ml-auto h-4 w-4 shrink-0 opacity-50" />
            </Button>
        </PopoverTrigger>
        <PopoverContent className="w-[200px] p-0">
            <Command>
            <CommandList>
                <CommandInput placeholder="Search family..." />
                <CommandEmpty>No family found.</CommandEmpty>
                <CommandGroup heading="Families">
                {families.map((family) => (
                    <CommandItem
                    key={family.id}
                    onSelect={() => handleSwitchFamily(family)}
                    className="text-sm cursor-pointer group"
                    >
                    <div className="flex items-center justify-between w-full">
                        <div className="flex items-center">
                            <Building2 className="mr-2 h-4 w-4 opacity-50" />
                            {family.name}
                        </div>
                        <div className="flex items-center gap-2">
                            {families.length > 1 && family.role === 'admin' && (
                                <button 
                                    onClick={(e) => {
                                        e.stopPropagation()
                                        setFamilyToDelete(family.id)
                                    }}
                                    className="opacity-0 group-hover:opacity-100 p-1 text-gray-400 hover:text-red-500 transition-opacity"
                                    title="Delete Family"
                                >
                                    <Trash2 className="h-3 w-3" />
                                </button>
                            )}
                            <Check
                                className={cn(
                                "h-4 w-4",
                                selectedFamily?.id === family.id
                                    ? "opacity-100"
                                    : "opacity-0"
                                )}
                            />
                        </div>
                    </div>
                    </CommandItem>
                ))}
                </CommandGroup>
            </CommandList>
            <CommandSeparator />
            <CommandList>
                <CommandGroup>
                <CommandItem
                    onSelect={() => {
                    setOpen(false)
                    setShowNewFamilyDialog(true)
                    }}
                    className="cursor-pointer"
                >
                    <PlusCircle className="mr-2 h-5 w-5" />
                    Create Family
                </CommandItem>
                </CommandGroup>
            </CommandList>
            </Command>
        </PopoverContent>
        </Popover>

        <DialogContent>
            <DialogHeader>
            <DialogTitle>Create family</DialogTitle>
            <DialogDescription>
                Add a new family to manage separate finances.
            </DialogDescription>
            </DialogHeader>
            <div className="py-4 space-y-4">
                <div className="space-y-2">
                    <Label htmlFor="name">Family Name</Label>
                    <Input 
                        id="name" 
                        placeholder="e.g. Smith Household" 
                        value={newFamilyName}
                        onChange={(e) => setNewFamilyName(e.target.value)}
                    />
                </div>
            </div>
            <DialogFooter>
            <Button variant="outline" onClick={() => setShowNewFamilyDialog(false)}>Cancel</Button>
            <Button onClick={handleCreateFamily} disabled={createLoading}>
                {createLoading ? "Creating..." : "Create Family"}
            </Button>
            </DialogFooter>
        </DialogContent>
    </Dialog>
    </>
  )
}
