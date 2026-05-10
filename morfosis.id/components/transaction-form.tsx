"use client"

import { Button } from "@/components/ui/button"
import DatePicker from "react-datepicker"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList } from "@/components/ui/command"
import { Form, FormControl, FormField, FormItem, FormLabel, FormMessage } from "@/components/ui/form"
import { Input } from "@/components/ui/input"
import { Textarea } from "@/components/ui/textarea"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { cn } from "@/lib/utils"
import { zodResolver } from "@hookform/resolvers/zod"
import { format } from "date-fns"
import Link from "next/link"
import { CalendarIcon, Check, ChevronsUpDown, Wallet, Landmark, Banknote, TrendingUp } from "lucide-react"
import { useEffect, useState } from "react"
import { useForm } from "react-hook-form"
import * as z from "zod"
import { createTransactionAction } from "@/actions/transaction"
import { getBudgetDetailAction } from "@/actions/budget"
import { useToast } from "@/hooks/use-toast"
import { Tabs, TabsList, TabsTrigger } from "@/components/ui/tabs"
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter, SheetClose } from "@/components/ui/sheet"

// Define Category Interface locally or import it if available centrally
interface Category {
    id: string
    name: string
    type: 'income' | 'expense' | 'both'
    icon?: string | null
}

const TransactionFormSchema = z.object({
  amount: z.coerce.number().min(1, "Amount must be greater than 0"),
  date: z.date(),
  description: z.string().optional(),
  type: z.enum(['income', 'expense', 'transfer']),
  category_id: z.string().optional(),
  account_id: z.string().min(1, "Account is required"),
  target_account_id: z.string().optional(),
  budget_id: z.string().optional(),
  is_unplanned: z.boolean().default(false)
})

type TransactionFormValues = z.infer<typeof TransactionFormSchema>

interface TransactionFormProps {
    open: boolean
    onOpenChange: (open: boolean) => void
    accounts: any[]
    categories: Category[]
    budgets: any[] // includes is_default
    onCreated?: (transaction: any) => void
}

export function TransactionForm({ open, onOpenChange, accounts, categories, budgets, onCreated }: TransactionFormProps) {
    const [loading, setLoading] = useState(false)
    const { toast } = useToast()
    const [budgetItems, setBudgetItems] = useState<any[]>([])
    const [isLoadingBudget, setIsLoadingBudget] = useState(false)

    // Find default budget
    const defaultBudget = budgets.find(b => b.is_default) || budgets[0]

    const form = useForm<TransactionFormValues>({
        resolver: zodResolver(TransactionFormSchema) as any,
        defaultValues: {
            amount: 0,
            date: new Date(),
            description: "",
            type: "expense",
            account_id: accounts.length > 0 ? accounts[0].id : "",
            category_id: "",
            target_account_id: "",
            budget_id: defaultBudget?.id || "",
            is_unplanned: false
        }
    })

    const type = form.watch("type")
    const budgetId = form.watch("budget_id")
    const isUnplanned = form.watch("is_unplanned")
    const categoryId = form.watch("category_id")
    const amount = form.watch("amount") // Watch amount for balance validation

    // Sort accounts implicitly handled by parent, but we can verify default selection
    useEffect(() => {
        if (open) {
            form.reset({
                amount: 0,
                date: new Date(),
                description: "",
                type: "expense",
                account_id: accounts.length > 0 ? accounts[0].id : "",
                category_id: "",
                target_account_id: "",
                budget_id: defaultBudget?.id || "",
                is_unplanned: budgets.length === 0 // Force true if no budgets
            })
        }
    }, [open, accounts, defaultBudget, form, budgets])

    // Fetch Budget Items when Budget ID changes or Form Opens
    useEffect(() => {
        const fetchBudgetItems = async () => {
            if (budgetId && budgetId !== "no_budget") {
                setIsLoadingBudget(true)
                try {
                    const detail = await getBudgetDetailAction(budgetId)
                    if (detail && detail.items) {
                        setBudgetItems(detail.items)
                    } else {
                        setBudgetItems([])
                    }
                } finally {
                    setIsLoadingBudget(false)
                }
            } else {
                setBudgetItems([])
            }
        }
        
        if (open && !isUnplanned && type === 'expense' && budgetId) {
            fetchBudgetItems()
        }
    }, [budgetId, isUnplanned, type, open])

    // Filter categories based on transaction type first
    const compatibleCategories = categories.filter(c => {
        if (type === 'income') return c.type === 'income' || c.type === 'both'
        if (type === 'expense') return c.type === 'expense' || c.type === 'both'
        return true
    })


    // Determine available categories logic
    // Determine available categories logic
    const availableCategories: any[] = isUnplanned || type === 'income' || !budgetId || budgetId === "no_budget"
        ? compatibleCategories.map(c => ({ ...c, group: "Categories" }))
        : budgetItems.length > 0 
            ? budgetItems
                .map(bi => {
                    const percent = bi.planned_amount > 0 ? (bi.spent_amount / bi.planned_amount) * 100 : 0
                    const isFull = percent >= 95
                    const baseName = bi.category_name || categories.find(c => c.id === bi.category_id)?.name || "Unknown"
                    return {
                        id: bi.category_id,
                        name: baseName,
                        type: 'expense',
                        isFull,
                        percent,
                        planned: bi.planned_amount,
                        spent: bi.spent_amount,
                        group: isFull ? "Fully Allocated" : "Available"
                    }
                })
                .sort((a, b) => {
                     // Sort: not full first, then full
                     if (a.isFull === b.isFull) return 0
                     return a.isFull ? 1 : -1
                })
            : compatibleCategories.map(c => ({ ...c, group: "Categories" })) // Fallback
    
    // Auto-fill description placeholder
    const selectedCategoryName = availableCategories.find((c: any) => c.id === categoryId)?.name

    const onSubmit = async (data: TransactionFormValues) => {
        setLoading(true)
        
        // Validate balance for expense/transfer
        const selectedAcc = accounts.find(a => a.id === data.account_id)
        if (data.type !== 'income' && selectedAcc && selectedAcc.current_balance < data.amount) {
            form.setError("amount", { message: "Insufficient balance" })
            setLoading(false)
            return
        }

        try {
            const formData = new FormData()
            formData.append("amount", data.amount.toString())
            formData.append("date", format(data.date, "yyyy-MM-dd"))
            
            // Description logic
            const finalDesc = data.description || selectedCategoryName || (data.type === 'transfer' ? 'Transfer' : 'Untitled')
            formData.append("description", finalDesc)
            
            formData.append("type", data.type)
            formData.append("account_id", data.account_id)
            
            if (data.type === 'transfer') {
                if (!data.target_account_id) {
                    form.setError("target_account_id", { message: "Target account required" })
                    setLoading(false)
                    return
                }
                formData.append("target_account_id", data.target_account_id)
            } else {
                if (data.category_id) formData.append("category_id", data.category_id)
                
                if (!data.is_unplanned && data.budget_id && data.budget_id !== "no_budget") {
                    formData.append("budget_id", data.budget_id)
                }
            }

            const result = await createTransactionAction(formData)

            if (result.success) {
                toast({ title: "Transaction saved" })
                if (onCreated && result.transaction) {
                    onCreated(result.transaction)
                }
                onOpenChange(false)
            } else {
                toast({ variant: "destructive", title: "Error", description: result.error })
            }
        } catch (error) {
            toast({ variant: "destructive", title: "Error", description: "Something went wrong" })
        } finally {
            setLoading(false)
        }
    }

    return (
        <Sheet open={open} onOpenChange={onOpenChange}>
            <SheetContent className="w-full sm:max-w-xl overflow-y-auto" side="right">
                <SheetHeader className="mb-6">
                    <SheetTitle>New Transaction</SheetTitle>
                    <SheetDescription>Record your income, expense, or transfer.</SheetDescription>
                </SheetHeader>

                <Form {...form}>
                    <form onSubmit={form.handleSubmit(onSubmit)} className="space-y-6">
                        
                         {/* Type Selector */}
                         <Tabs value={type} onValueChange={(v) => form.setValue("type", v as any)} className="w-full">
                            <TabsList className="grid w-full grid-cols-3">
                                <TabsTrigger value="expense" className="data-[state=active]:bg-red-100 data-[state=active]:text-red-700">Expense</TabsTrigger>
                                <TabsTrigger value="income" className="data-[state=active]:bg-green-100 data-[state=active]:text-green-700">Income</TabsTrigger>
                                <TabsTrigger value="transfer" className="data-[state=active]:bg-blue-100 data-[state=active]:text-blue-700">Transfer</TabsTrigger>
                            </TabsList>
                        </Tabs>

                        {/* Amount */}
                        <FormField
                            control={form.control as any}
                            name="amount"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Amount</FormLabel>
                                    <FormControl>
                                        <div className="relative">
                                            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-muted-foreground text-sm font-medium">Rp</span>
                                            <Input 
                                                placeholder="0" 
                                                className="text-right text-4xl font-bold h-20 pl-8"
                                                autoFocus
                                                value={field.value ? new Intl.NumberFormat("id-ID").format(field.value) : ""} 
                                                onChange={(e) => {
                                                    const val = parseInt(e.target.value.replace(/\D/g, "") || "0", 10)
                                                    field.onChange(val)
                                                }}
                                            />
                                        </div>
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Account Selector (Visual) */}
                        <FormField
                            control={form.control as any}
                            name="account_id"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>{type === 'transfer' ? "From Account" : "Account"}</FormLabel>
                                    <div className="grid grid-cols-2 gap-3">
                                        {accounts.map((acc) => {
                                            const isSelected = field.value === acc.id
                                            // Disable if expense/transfer and insufficient balance
                                            const isDisabled = type !== 'income' && acc.current_balance < amount
                                            
                                            return (
                                                <div 
                                                    key={acc.id}
                                                    onClick={() => !isDisabled && field.onChange(acc.id)}
                                                    className={cn(
                                                        "cursor-pointer border rounded-xl p-3 flex items-center gap-3 transition-all relative",
                                                        isDisabled 
                                                            ? "opacity-50 grayscale cursor-not-allowed bg-slate-100 border-slate-200" 
                                                            : "hover:bg-slate-50",
                                                        !isDisabled && isSelected ? "border-blue-600 bg-blue-50 ring-1 ring-blue-600" : "bg-white",
                                                        // Keep selected style somewhat visible even if disabled (e.g. if amount typed after selection), 
                                                        // but grayscale implies issue.
                                                        isDisabled && isSelected ? "ring-0 border-slate-300 bg-slate-100" : ""
                                                    )}
                                                >
                                                    <div className="flex-shrink-0 w-10 h-10 bg-white rounded-lg border p-1 flex items-center justify-center">
                                                        {acc.logo ? (
                                                            <img 
                                                                src={`/bank-logo/${acc.logo}`} 
                                                                alt={acc.name} 
                                                                className="max-w-full max-h-full object-contain"
                                                            />
                                                        ) : (
                                                             acc.type === 'e-wallet' ? <Wallet className="h-5 w-5 text-purple-500" /> :
                                                             acc.type === 'cash' ? <Banknote className="h-5 w-5 text-green-500" /> :
                                                             acc.type === 'investment' ? <TrendingUp className="h-5 w-5 text-blue-500" /> :
                                                             <Landmark className="h-5 w-5 text-slate-500" />
                                                        )}
                                                    </div>
                                                    <div className="min-w-0 flex-1">
                                                        <p className={cn("text-xs font-medium truncate", isSelected && !isDisabled ? "text-blue-900" : "text-slate-700")}>
                                                            {acc.name}
                                                        </p>
                                                        <p className={cn(
                                                            "text-xs font-mono truncate", 
                                                            isSelected && !isDisabled ? "text-blue-700" : "text-slate-500",
                                                            isDisabled && "text-red-500" // Highlight balance issue? Or just gray? User said disabled. Gray is safest.
                                                        )}>
                                                            {new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(acc.current_balance)}
                                                        </p>
                                                    </div>
                                                    {isSelected && !isDisabled && <Check className="absolute top-2 right-2 h-4 w-4 text-blue-600" />}
                                                </div>
                                            )
                                        })}
                                    </div>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                         {/* Date */}
                        <FormField
                            control={form.control as any}
                            name="date"
                            render={({ field }) => (
                                <FormItem className="flex flex-col">
                                    <FormLabel>Date</FormLabel>
                                    <DatePicker
                                        selected={field.value}
                                        onChange={(date: Date | null) => field.onChange(date)}
                                        dateFormat="dd/MM/yyyy"
                                        customInput={
                                            <Button
                                                variant={"outline"}
                                                className={cn(
                                                    "w-full pl-3 text-left font-normal",
                                                    !field.value && "text-muted-foreground"
                                                )}
                                            >
                                                {field.value ? (
                                                    format(field.value, "EEE, dd MMM yyyy")
                                                ) : (
                                                    <span>Pick a date</span>
                                                )}
                                                <CalendarIcon className="ml-auto h-4 w-4 opacity-50" />
                                            </Button>
                                        }
                                    />
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        {/* Planning / Budget Logic (Expense Only) */}
                        {type === 'expense' && (
                            <div className="space-y-4 p-4 bg-slate-50 rounded-lg border border-slate-100">
                                {budgets.length === 0 ? (
                                    <div className="rounded-md bg-amber-50 p-3 border border-amber-200">
                                        <div className="flex">
                                            <div className="flex-shrink-0">
                                                <TrendingUp className="h-5 w-5 text-amber-400" aria-hidden="true" />
                                            </div>
                                            <div className="ml-3">
                                                <h3 className="text-sm font-medium text-amber-800">No Financial Plan Found</h3>
                                                <div className="mt-2 text-sm text-amber-700">
                                                    <p>
                                                        You haven&apos;t set up any budget planning yet. We highly recommend creating a financial plan to track your expenses effectively.
                                                    </p>
                                                </div>
                                                <div className="mt-4">
                                                    <div className="-mx-2 -my-1.5 flex">
                                                        <Link
                                                            href="/budgets"
                                                            className="rounded-md bg-amber-100 px-2 py-1.5 text-sm font-medium text-amber-800 hover:bg-amber-200 focus:outline-none focus:ring-2 focus:ring-amber-600 focus:ring-offset-2 focus:ring-offset-amber-50"
                                                        >
                                                            Go to Planning Manager <span aria-hidden="true">&rarr;</span>
                                                        </Link>
                                                    </div>
                                                </div>
                                            </div>
                                        </div>
                                        {/* Force Unplanned Hidden Field since checkbox is hidden */}
                                        <input type="hidden" {...form.register("is_unplanned")} value="true" /> 
                                    </div>
                                ) : (
                                    <>
                                        <div className="flex items-center justify-between">
                                            <h4 className="text-sm font-semibold text-slate-800">Planning</h4>
                                            
                                            {/* Unplanned Toggle */}
                                            <FormField
                                                control={form.control as any}
                                                name="is_unplanned"
                                                render={({ field }) => (
                                                    <FormItem className="flex items-center gap-2 space-y-0">
                                                        <FormLabel className="text-xs font-normal text-slate-500 cursor-pointer">Unplanned Transaction</FormLabel>
                                                        <FormControl>
                                                             <label className="flex items-center cursor-pointer relative">
                                                                <input 
                                                                    type="checkbox"
                                                                    className="sr-only peer"
                                                                    checked={field.value}
                                                                    onChange={field.onChange}
                                                                />
                                                                <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                                                            </label>
                                                        </FormControl>
                                                    </FormItem>
                                                )}
                                            />
                                        </div>

                                        {!isUnplanned && (
                                             <FormField
                                                control={form.control as any}
                                                name="budget_id"
                                                render={({ field }) => (
                                                    <FormItem>
                                                        <FormLabel>Budget Allocation</FormLabel>
                                                        <SelectWithSearch 
                                                            data={budgets} 
                                                            value={field.value || ""} 
                                                            onChange={field.onChange} 
                                                            placeholder="Select budget..."
                                                        />
                                                        <FormMessage />
                                                        {isLoadingBudget && <p className="text-xs text-muted-foreground animate-pulse">Loading budget items...</p>}
                                                    </FormItem>
                                                )}
                                            />
                                        )}
                                    </>
                                )}

                                {/* Category (Filtered) - Moved inside Planning for Expense */}
                                <FormField
                                    control={form.control as any}
                                    name="category_id"
                                    render={({ field }) => (
                                        <FormItem>
                                            <FormLabel>Category</FormLabel>
                                            <SelectWithSearch 
                                                data={availableCategories} 
                                                value={field.value || ""} 
                                                onChange={field.onChange} 
                                                placeholder="Select category..."
                                            />
                                            <FormMessage />
                                        </FormItem>
                                    )}
                                />
                            </div>
                        )}

                        {/* Transfer Target */}
                        {type === 'transfer' && (
                            <FormField
                                control={form.control as any}
                                name="target_account_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>To Account</FormLabel>
                                        <SelectWithSearch 
                                            data={accounts.filter(a => a.id !== form.getValues("account_id"))} 
                                            value={field.value || ""} 
                                            onChange={field.onChange} 
                                            placeholder="Select destination..."
                                        />
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}

                        {/* Category for Income (Outside Planning) */}
                        {type === 'income' && (
                             <FormField
                                control={form.control as any}
                                name="category_id"
                                render={({ field }) => (
                                    <FormItem>
                                        <FormLabel>Category</FormLabel>
                                        <SelectWithSearch 
                                            data={availableCategories} 
                                            value={field.value || ""} 
                                            onChange={field.onChange} 
                                            placeholder="Select category..."
                                        />
                                        <FormMessage />
                                    </FormItem>
                                )}
                            />
                        )}

                        {/* Description */}
                        <FormField
                            control={form.control as any}
                            name="description"
                            render={({ field }) => (
                                <FormItem>
                                    <FormLabel>Description</FormLabel>
                                    <FormControl>
                                        <Textarea 
                                            placeholder={selectedCategoryName || "Note..."} 
                                            className="resize-none"
                                            {...field} 
                                        />
                                    </FormControl>
                                    <FormMessage />
                                </FormItem>
                            )}
                        />

                        <SheetFooter className="mt-8">
                            <SheetClose asChild>
                                <Button type="button" variant="outline" onClick={() => onOpenChange(false)}>Cancel</Button>
                            </SheetClose>
                            <Button type="submit" disabled={loading} className="w-full sm:w-auto">
                                <Check className="mr-2 h-4 w-4" />
                                {loading ? "Saving..." : "Save Transaction"}
                            </Button>
                        </SheetFooter>

                    </form>
                </Form>
            </SheetContent>
        </Sheet>
    )
}

function SelectWithSearch({ data, value, onChange, placeholder }: { data: any[], value: string, onChange: (val: string) => void, placeholder: string }) {
    const [open, setOpen] = useState(false)
    const selected = data.find(d => d.id === value)

    // Group data
    const grouped = data.reduce((acc, item) => {
        const group = item.group || "Overall"
        if (!acc[group]) acc[group] = []
        acc[group].push(item)
        return acc
    }, {} as Record<string, any[]>)

    // Sort groups logic
    const groupOrder = ["Available", "Categories", "Fully Allocated"]
    const sortedGroups = Object.keys(grouped).sort((a, b) => {
        const idxA = groupOrder.indexOf(a)
        const idxB = groupOrder.indexOf(b)
        // If both in order list, compare index
        if (idxA !== -1 && idxB !== -1) return idxA - idxB
        // If a in list, it comes first
        if (idxA !== -1) return -1 
        if (idxB !== -1) return 1
        // Alphabetical
        return a.localeCompare(b)
    })

    return (
        <Popover open={open} onOpenChange={setOpen} modal={true}>
            <PopoverTrigger asChild>
                <FormControl>
                    <Button
                        variant="outline"
                        role="combobox"
                        className={cn(
                            "w-full justify-between h-auto py-2 px-3 relative", 
                            !value && "text-muted-foreground"
                        )}
                    >
                        <div className="flex flex-col items-start w-full gap-1 pr-6">
                             <div className="flex items-center justify-between w-full">
                                <span className="truncate font-normal text-sm">
                                    {selected ? selected.name : placeholder}
                                </span>
                                {selected && selected.percent !== undefined && (
                                    <span className={cn("text-xs font-mono", selected.percent >= 100 ? "text-red-600" : "text-slate-500")}>
                                        {Math.round(selected.percent)}%
                                    </span>
                                )}
                             </div>
                             {selected && selected.percent !== undefined && (
                                <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                                    <div 
                                        className={cn("h-full", selected.percent >= 100 ? "bg-red-500" : "bg-blue-500")} 
                                        style={{ width: `${Math.min(selected.percent, 100)}%` }}
                                    />
                                </div>
                             )}
                        </div>
                        <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50 absolute right-3 top-1/2 -translate-y-1/2" />
                    </Button>
                </FormControl>
            </PopoverTrigger>
            <PopoverContent className="p-0" align="start" style={{ width: 'var(--radix-popover-trigger-width)' }}>
                <Command>
                    <CommandInput placeholder="Search..." />
                    <CommandList className="max-h-[300px] overflow-y-auto overscroll-contain">
                        <CommandEmpty>No match found.</CommandEmpty>
                        {sortedGroups.map(group => (
                            <CommandGroup key={group} heading={group}>
                                {grouped[group].map((item: any) => (
                                    <CommandItem
                                        value={item.id + " " + item.name} 
                                        key={item.id}
                                        onSelect={() => {
                                            onChange(item.id)
                                            setOpen(false)
                                        }}
                                        className={cn(
                                            "flex flex-col gap-1 py-2 cursor-pointer",
                                            item.isFull ? "opacity-75 bg-slate-50" : ""
                                        )}
                                    >
                                        <div className="flex items-center justify-between w-full">
                                            <span className={cn("text-sm font-medium truncate pr-2", item.isFull && "text-slate-500")}>
                                                {item.name}
                                            </span>
                                            {item.id === value && <Check className="h-4 w-4 text-blue-600 flex-shrink-0" />}
                                        </div>
                                        
                                        {item.percent !== undefined && (
                                            <div className="w-full space-y-1">
                                                <div className="flex justify-between text-xs text-slate-500">
                                                    <span>{Math.round(item.percent)}%</span>
                                                     <span className="font-mono text-[10px]">
                                                        {new Intl.NumberFormat("id-ID", { compactDisplay: "short", notation: "compact", maximumFractionDigits: 1 }).format(item.spent)} 
                                                        /
                                                        {new Intl.NumberFormat("id-ID", { compactDisplay: "short", notation: "compact", maximumFractionDigits: 1 }).format(item.planned)}
                                                    </span>
                                                </div>
                                                <div className="w-full h-1 bg-slate-100 rounded-full overflow-hidden">
                                                    <div 
                                                        className={cn("h-full transition-all", item.percent >= 100 ? "bg-red-500" : "bg-blue-500")} 
                                                        style={{ width: `${Math.min(item.percent, 100)}%` }}
                                                    />
                                                </div>
                                            </div>
                                        )}
                                    </CommandItem>
                                ))}
                            </CommandGroup>
                        ))}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )
}
