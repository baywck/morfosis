"use client"

import { useState, useEffect } from "react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { AccountForm } from "./account-form"
import { 
    MoreHorizontal, 
    Trash2, 
    Pencil, 
    Landmark,
    Wallet,
    Banknote,
    TrendingUp,
    GripVertical,
    Plus
} from "lucide-react"

import { cn } from "@/lib/utils"
import { 
    DropdownMenu, 
    DropdownMenuContent, 
    DropdownMenuItem, 
    DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu"
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { deleteAccountAction, updateAccountOrderAction } from "@/actions/account"
import { useRouter } from "next/navigation"
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from "@/components/ui/card"

import {
  DndContext, 
  closestCenter,
  KeyboardSensor,
  PointerSensor,
  useSensor,
  useSensors,
  DragEndEvent
} from '@dnd-kit/core';
import {
  arrayMove,
  SortableContext,
  sortableKeyboardCoordinates,
  verticalListSortingStrategy,
  useSortable
} from '@dnd-kit/sortable';
import { CSS } from '@dnd-kit/utilities';

interface Account {
    id: string
    name: string
    type: string
    current_balance: number
    logo?: string | null
    updated_at: Date
    sort_order?: number
}

export type LogoOption = {
    value: string
    label: string
    filename: string
}

interface AccountListProps {
    initialAccounts: Account[]
    availableLogos: LogoOption[]
}

const formatCurrency = (amount: number) => {
    return new Intl.NumberFormat("id-ID", {
        style: "currency",
        currency: "IDR",
        minimumFractionDigits: 0
    }).format(amount)
}

function BankLogo({ name, type, logo }: { name: string, type: string, logo?: string | null }) {
    // For cash, always return icon immediately
    if (type === 'cash') {
        return <Banknote className="h-5 w-5 text-green-500" />
    }

    const [error, setError] = useState(false)
    
    let src = ""
    if (logo) {
        src = `/bank-logo/${logo}`
    } else {
         const slug = name.toLowerCase().replace(/\s+/g, "_")
         const firstWord = slug.split("_")[0]
         src = `/bank-logo/${firstWord}.png`
    }

    if (error) {
        // Fallback icons based on type
        switch (type) {
            case 'e-wallet': return <Wallet className="h-5 w-5 text-purple-500" />
            case 'cash': return <Banknote className="h-5 w-5 text-green-500" />
            case 'investment': return <TrendingUp className="h-5 w-5 text-blue-500" />
            default: return <Landmark className="h-5 w-5 text-slate-500" />
        }
    }

    return (
        <img 
            src={src} 
            alt={name} 
            className="h-8 w-auto object-contain max-w-[50px]" 
            onError={() => setError(true)}
        />
    )
}

interface SortableAccountCardProps {
    account: Account;
    isDefault: boolean;
    onEdit: (account: Account) => void;
    onDelete: (id: string) => void;
}

function SortableAccountCard({ account, isDefault, onEdit, onDelete }: SortableAccountCardProps) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging
    } = useSortable({ id: account.id });

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 20 : 1, // Higher z-index while dragging
    };

    return (
        <div ref={setNodeRef} style={style}>
            <div 
                className={cn(
                    "group relative flex items-center justify-between p-4 bg-white rounded-xl border transition-all hover:shadow-md",
                    isDefault ? "border-blue-200 ring-1 ring-blue-100 bg-blue-50/30" : "border-slate-200"
                )}
            >
                {/* Left Side: Drag Handle + Info */}
                <div className="flex items-center gap-4 overflow-hidden">
                    {/* Drag Handle */}
                    <div 
                        {...attributes} 
                        {...listeners} 
                        className="cursor-grab active:cursor-grabbing text-slate-300 hover:text-slate-500 transition-colors p-1 -ml-1"
                    >
                        <GripVertical className="h-4 w-4" />
                    </div>

                    {/* Logo */}
                    <div className="flex-shrink-0 w-17 h-10 bg-white rounded-lg border p-1 flex items-center justify-center">
                        <BankLogo name={account.name} type={account.type} logo={account.logo} />
                    </div>

                    {/* Text Info */}
                    <div className="min-w-0">
                        <div className="flex items-center gap-2">
                            <h3 className="font-semibold text-sm text-slate-900 truncate">
                                {account.name}
                            </h3>
                            {isDefault && (
                                <Badge variant="secondary" className="px-1.5 py-0 h-5 text-[10px] bg-blue-100 text-blue-700 hover:bg-blue-100 border-0">
                                    Default
                                </Badge>
                            )}
                        </div>
                        <p className="text-xs text-slate-500 capitalize truncate mt-0.5">
                            {account.type}
                        </p>
                    </div>
                </div>

                {/* Right Side: Balance + Actions */}
                <div className="flex items-center gap-4 md:gap-8 flex-shrink-0 ml-4">
                    <div className="text-right">
                        <p className="font-bold text-slate-900 font-mono text-sm md:text-base">
                            {formatCurrency(Number(account.current_balance))}
                        </p>
                    </div>

                    <DropdownMenu>
                        <DropdownMenuTrigger asChild>
                            <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-400 hover:text-slate-600">
                                <span className="sr-only">Open menu</span>
                                <MoreHorizontal className="h-4 w-4" />
                            </Button>
                        </DropdownMenuTrigger>
                        <DropdownMenuContent align="end">
                            <DropdownMenuItem onClick={() => onEdit(account)}>
                                <Pencil className="mr-2 h-4 w-4" />
                                Edit
                            </DropdownMenuItem>
                            <DropdownMenuItem 
                                onClick={() => onDelete(account.id)}
                                className="text-red-600 focus:text-red-600"
                            >
                                <Trash2 className="mr-2 h-4 w-4" />
                                Delete
                            </DropdownMenuItem>
                        </DropdownMenuContent>
                    </DropdownMenu>
                </div>
            </div>
        </div>
    )
}

export function AccountList({ initialAccounts, availableLogos }: AccountListProps) {
    const router = useRouter()
    const [accounts, setAccounts] = useState(initialAccounts)
    const [editingAccount, setEditingAccount] = useState<Account | null>(null)
    const [formOpen, setFormOpen] = useState(false)
    const [deleteId, setDeleteId] = useState<string | null>(null)

    // Sync state with props
    useEffect(() => {
        setAccounts(initialAccounts)
    }, [initialAccounts])

    const sensors = useSensors(
        useSensor(PointerSensor),
        useSensor(KeyboardSensor, {
            coordinateGetter: sortableKeyboardCoordinates,
        })
    );

    const handleDragEnd = async (event: DragEndEvent) => {
        const { active, over } = event;

        if (over && active.id !== over.id) {
            // 1. Calculate new order based on current state
            const oldIndex = accounts.findIndex((item) => item.id === active.id);
            const newIndex = accounts.findIndex((item) => item.id === over.id);
            const newItems = arrayMove(accounts, oldIndex, newIndex);

            // 2. Optimistic Update
            setAccounts(newItems);

            // 3. Prepare data and call server action
            const orderUpdates = newItems.map((item, index) => ({
                id: item.id,
                sort_order: index
            }));

            // Use independent async call to avoid blocking
            try {
                await updateAccountOrderAction(orderUpdates);
            } catch (error) {
                console.error("Failed to update order:", error)
            }
        }
    }

    const handleDelete = async () => {
        if (!deleteId) return
        try {
            const res = await deleteAccountAction(deleteId)
            if (res.success) {
                router.refresh()
            } else {
                alert(res.error)
            }
        } catch (e) {
            console.error(e)
        } finally {
            setDeleteId(null)
        }
    }

    const handleEdit = (account: Account) => {
        setEditingAccount(account)
        setFormOpen(true)
    }

    const handleCreate = () => {
        setEditingAccount(null)
        setFormOpen(true)
    }

    return (
        <div className="space-y-4">
            <div className="flex items-center justify-between space-y-2">
                <div>
                   <h2 className="text-2xl font-bold tracking-tight">Accounts</h2>
                   <p className="text-muted-foreground">
                     Manage your family's bank accounts, e-wallets, and cash.
                   </p>
                </div>
                <Button onClick={handleCreate}>
                    <Plus className="mr-2 h-4 w-4" /> New Account
                </Button>
            </div>

            <DndContext 
                id="account-dnd-context"
                sensors={sensors}
                collisionDetection={closestCenter}
                onDragEnd={handleDragEnd}
            >
                <div className="rounded-md"> {/* Remove border, grid accounts look better without wrapper border */}
                    <SortableContext 
                        items={accounts}
                        strategy={verticalListSortingStrategy}
                    >
                        <div className="space-y-3">
                            {accounts.length === 0 && (
                                <div className="text-center py-12 border rounded-lg border-dashed text-muted-foreground">
                                    No accounts found. Create one to get started.
                                </div>
                            )}
                            {accounts.map((account, index) => (
                                <SortableAccountCard 
                                    key={account.id} 
                                    account={account}
                                    isDefault={index === 0}
                                    onEdit={handleEdit} 
                                    onDelete={(id) => setDeleteId(id)} 
                                />
                            ))}
                        </div>
                    </SortableContext>
                </div>
            </DndContext>

            <AccountForm 
                open={formOpen} 
                onOpenChange={setFormOpen} 
                initialData={editingAccount}
                availableLogos={availableLogos} 
            />

            <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete this account and all associated transactions.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
                            Delete Account
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}

