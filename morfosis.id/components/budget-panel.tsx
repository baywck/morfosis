"use client"

import { Button } from "@/components/ui/button"
import { Card, CardContent } from "@/components/ui/card"
import { Input } from "@/components/ui/input"
import { Progress } from "@/components/ui/progress"
import { ScrollArea } from "@/components/ui/scroll-area"
import { Textarea } from "@/components/ui/textarea"
import { Calendar } from "@/components/ui/calendar"
import { Popover, PopoverContent, PopoverTrigger } from "@/components/ui/popover"
import { Command, CommandEmpty, CommandGroup, CommandInput, CommandItem, CommandList, CommandSeparator } from "@/components/ui/command"
import { cn } from "@/lib/utils"
import { format } from "date-fns"
import { CalendarIcon, Check, ChevronsUpDown, GripVertical, Loader2, Plus, Save, Trash2, X, Sparkles } from "lucide-react"
import { useState, useEffect } from "react"
import { createBudgetAction, updateBudgetAction, deleteBudgetAction, getBudgetDetailAction, setDefaultBudgetAction } from "@/actions/budget"
import { createCategoryAction } from "@/actions/category"
import { useToast } from "@/hooks/use-toast"
import {
    DndContext,
    closestCenter,
    KeyboardSensor,
    PointerSensor,
    useSensor,
    useSensors,
    DragEndEvent,
} from "@dnd-kit/core"
import {
    arrayMove,
    SortableContext,
    sortableKeyboardCoordinates,
    useSortable,
    verticalListSortingStrategy,
} from "@dnd-kit/sortable"
import { CSS } from "@dnd-kit/utilities"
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
import { Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter } from "@/components/ui/sheet"

// --- Types ---
interface Budget {
    id: string
    name: string
    start_date: string | Date
    end_date: string | Date
    total_planned: number
    total_spent: number
    item_count: number
    notes?: string
    is_default?: boolean
}

interface Category {
    id: string
    name: string
    type: string
    icon?: string
}

interface BudgetItem {
    id?: string
    category_id: string
    planned_amount: number
    notes?: string
}

interface BudgetPanelProps {
    initialBudgets: Budget[]
    categories: Category[]
}

// Helper to safely format dates
const toDate = (val: string | Date): Date => {
    if (val instanceof Date) return val
    return new Date(val)
}

const formatDate = (val: string | Date, formatStr: string): string => {
    try {
        return format(toDate(val), formatStr)
    } catch {
        return "—"
    }
}

const toDateInputValue = (val: string | Date): string => {
    try {
        const d = toDate(val)
        return format(d, 'yyyy-MM-dd')
    } catch {
        return ""
    }
}


// --- Simple Date Range Input ---
function DateRangeInput({
    startDate,
    endDate,
    onStartChange,
    onEndChange,
}: {
    startDate: string
    endDate: string
    onStartChange: (val: string) => void
    onEndChange: (val: string) => void
}) {
    return (
        <div className="grid grid-cols-2 gap-3">
            <div>
                <label className="text-xs text-slate-500 mb-1 block">Start Date</label>
                <Input
                    type="date"
                    value={startDate}
                    onChange={(e) => onStartChange(e.target.value)}
                    className="bg-slate-50 border-slate-200 focus:bg-white"
                />
            </div>
            <div>
                <label className="text-xs text-slate-500 mb-1 block">End Date</label>
                <Input
                    type="date"
                    value={endDate}
                    onChange={(e) => onEndChange(e.target.value)}
                    className="bg-slate-50 border-slate-200 focus:bg-white"
                />
            </div>
        </div>
    )
}


// --- Category Selector with Inline Add ---
function CategorySelector({
    categories,
    value,
    onChange,
    onCreateCategory,
}: {
    categories: Category[]
    value: string
    onChange: (val: string) => void
    onCreateCategory: (name: string) => Promise<Category | null>
}) {
    const [open, setOpen] = useState(false)
    const [search, setSearch] = useState("")
    const [creating, setCreating] = useState(false)
    const selected = categories.find(c => c.id === value)

    const handleCreate = async () => {
        if (!search.trim()) return
        setCreating(true)
        const newCat = await onCreateCategory(search.trim())
        if (newCat) {
            onChange(newCat.id)
            setSearch("")
            setOpen(false)
        }
        setCreating(false)
    }

    const filteredCategories = categories.filter(c => 
        c.name.toLowerCase().includes(search.toLowerCase())
    )
    const showCreateOption = search.trim() && !filteredCategories.some(c => 
        c.name.toLowerCase() === search.toLowerCase()
    )

    return (
        <Popover open={open} onOpenChange={setOpen}>
            <PopoverTrigger asChild>
                <Button
                    variant="outline"
                    role="combobox"
                    className={cn(
                        "flex-1 justify-between min-w-0",
                        !value && "text-muted-foreground"
                    )}
                >
                    <span className="truncate">
                        {selected ? (
                            <span className="flex items-center gap-2">
                                {selected.icon && <span>{selected.icon}</span>}
                                {selected.name}
                            </span>
                        ) : (
                            "Select category..."
                        )}
                    </span>
                    <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
                </Button>
            </PopoverTrigger>
            <PopoverContent className="w-[250px] p-0" align="start">
                <Command shouldFilter={false}>
                    <CommandInput 
                        placeholder="Search or create..." 
                        value={search}
                        onValueChange={setSearch}
                    />
                    <CommandList>
                        {filteredCategories.length === 0 && !showCreateOption && (
                            <CommandEmpty>No categories found.</CommandEmpty>
                        )}
                        <CommandGroup>
                            {filteredCategories.map((category) => (
                                <CommandItem
                                    key={category.id}
                                    value={category.id}
                                    onSelect={() => {
                                        onChange(category.id)
                                        setOpen(false)
                                        setSearch("")
                                    }}
                                >
                                    <Check
                                        className={cn(
                                            "mr-2 h-4 w-4",
                                            category.id === value ? "opacity-100" : "opacity-0"
                                        )}
                                    />
                                    {category.icon && <span className="mr-2">{category.icon}</span>}
                                    {category.name}
                                </CommandItem>
                            ))}
                        </CommandGroup>
                        
                        {showCreateOption && (
                            <>
                                <CommandSeparator />
                                <CommandGroup heading="Create new">
                                    <CommandItem
                                        value={`__create__${search}`}
                                        onSelect={handleCreate}
                                        className="text-primary cursor-pointer"
                                    >
                                        {creating ? (
                                            <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                        ) : (
                                            <Plus className="mr-2 h-4 w-4" />
                                        )}
                                        Create &quot;{search}&quot;
                                    </CommandItem>
                                </CommandGroup>
                            </>
                        )}
                    </CommandList>
                </Command>
            </PopoverContent>
        </Popover>
    )
}

// --- Sortable Allocation Item ---
function SortableAllocationItem({
    item,
    index,
    categories,
    onUpdate,
    onRemove,
    formatCurrency,
    onCreateCategory,
}: {
    item: BudgetItem & { tempId?: string }
    index: number
    categories: Category[]
    onUpdate: (index: number, field: string, value: any) => void
    onRemove: (index: number) => void
    formatCurrency: (val: number) => string
    onCreateCategory: (name: string) => Promise<Category | null>
}) {
    const {
        attributes,
        listeners,
        setNodeRef,
        transform,
        transition,
        isDragging,
    } = useSortable({ id: item.tempId || item.id || `new-${index}` })

    const style = {
        transform: CSS.Transform.toString(transform),
        transition,
        opacity: isDragging ? 0.5 : 1,
        zIndex: isDragging ? 10 : 1,
    }

    return (
        <div
            ref={setNodeRef}
            style={style}
            className="flex items-center gap-3 p-3 bg-white rounded-xl border border-slate-200 shadow-sm hover:shadow-md transition-shadow"
        >
            <button
                type="button"
                {...attributes}
                {...listeners}
                className="cursor-grab active:cursor-grabbing p-1 text-slate-300 hover:text-slate-500 transition-colors"
            >
                <GripVertical className="h-4 w-4" />
            </button>

            <CategorySelector
                categories={categories}
                value={item.category_id}
                onChange={(val) => onUpdate(index, "category_id", val)}
                onCreateCategory={onCreateCategory}
            />

            <Input
                className="w-[140px] text-right font-mono text-sm"
                placeholder="Rp 0"
                value={item.planned_amount ? formatCurrency(item.planned_amount) : ""}
                onChange={(e) => {
                    const val = parseInt(e.target.value.replace(/\D/g, "") || "0", 10)
                    onUpdate(index, "planned_amount", val)
                }}
            />

            <Button
                type="button"
                variant="ghost"
                size="icon"
                className="text-slate-300 hover:text-red-500 transition-colors shrink-0"
                onClick={() => onRemove(index)}
            >
                <Trash2 className="h-4 w-4" />
            </Button>
        </div>
    )
}

// --- Main Component ---
export function BudgetPanel({ initialBudgets, categories: initialCategories }: BudgetPanelProps) {
    const [budgets, setBudgets] = useState<Budget[]>(initialBudgets)
    const [categories, setCategories] = useState<Category[]>(initialCategories)
    const [selectedBudgetId, setSelectedBudgetId] = useState<string | null>(null)
    const [isCreating, setIsCreating] = useState(false)
    const [loading, setLoading] = useState(false)
    const [deleteId, setDeleteId] = useState<string | null>(null)
    const { toast } = useToast()

    // Form state
    const [formName, setFormName] = useState("")
    const [formStartDate, setFormStartDate] = useState("")
    const [formEndDate, setFormEndDate] = useState("")
    const [formNotes, setFormNotes] = useState("")
    const [formItems, setFormItems] = useState<(BudgetItem & { tempId: string })[]>([])

    // DnD sensors
    const sensors = useSensors(
        useSensor(PointerSensor, { activationConstraint: { distance: 8 } }),
        useSensor(KeyboardSensor, { coordinateGetter: sortableKeyboardCoordinates })
    )

    const formatCurrency = (val: number) =>
        new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val)

    const getPercentage = (spent: number, planned: number) => {
        if (planned === 0) return 0
        return Math.min((spent / planned) * 100, 100)
    }

    // Load budget details
    useEffect(() => {
        if (selectedBudgetId) {
            loadBudgetDetail(selectedBudgetId)
        }
    }, [selectedBudgetId])

    const loadBudgetDetail = async (id: string) => {
        setLoading(true)
        const detail = await getBudgetDetailAction(id)
        if (detail) {
            setFormName(detail.name)
            setFormStartDate(toDateInputValue(detail.start_date))
            setFormEndDate(toDateInputValue(detail.end_date))
            setFormNotes(detail.notes || "")
            setFormItems(
                (detail.items || []).map((item: any, i: number) => ({
                    ...item,
                    tempId: `existing-${item.id || i}`,
                }))
            )
            setIsCreating(false)
        }
        setLoading(false)
    }

    const resetForm = () => {
        setFormName("")
        setFormStartDate("")
        setFormEndDate("")
        setFormNotes("")
        setFormItems([])
    }

    const handleNewBudget = () => {
        setSelectedBudgetId(null)
        setIsCreating(true)
        resetForm()
    }

    const handleCancel = () => {
        setSelectedBudgetId(null)
        setIsCreating(false)
        resetForm()
    }

    const handleSave = async () => {
        if (!formName || !formStartDate || !formEndDate) {
            toast({ variant: "destructive", title: "Please fill in all required fields" })
            return
        }

        setLoading(true)
        try {
            const formData = new FormData()
            formData.append("name", formName)
            formData.append("start_date", formStartDate)
            formData.append("end_date", formEndDate)
            if (formNotes) formData.append("notes", formNotes)
            formData.append("items", JSON.stringify(formItems.map(i => ({
                category_id: i.category_id,
                planned_amount: i.planned_amount,
                notes: i.notes || ""
            }))))

            let result
            if (selectedBudgetId) {
                result = await updateBudgetAction(selectedBudgetId, formData)
            } else {
                result = await createBudgetAction(formData)
            }

            if (result.success) {
                toast({ title: selectedBudgetId ? "Budget updated" : "Budget created" })
                window.location.reload()
            } else {
                toast({ variant: "destructive", title: "Error", description: result.error })
            }
        } finally {
            setLoading(false)
        }
    }

    const handleDelete = async () => {
        if (!deleteId) return
        const result = await deleteBudgetAction(deleteId)
        if (result.success) {
            toast({ title: "Budget deleted" })
            setDeleteId(null)
            window.location.reload()
        } else {
            toast({ variant: "destructive", title: "Error" })
        }
    }

    // Category creation handler
    const handleCreateCategory = async (name: string): Promise<Category | null> => {
        const formData = new FormData()
        formData.append("name", name)
        formData.append("type", "expense")
        const result = await createCategoryAction(formData)
        if (result.success && result.category) {
            setCategories([...categories, result.category])
            toast({ title: `Category "${name}" created` })
            return result.category
        }
        toast({ variant: "destructive", title: "Failed to create category" })
        return null
    }

    // Allocation handlers
    const addItem = () => {
        setFormItems([...formItems, { category_id: "", planned_amount: 0, tempId: `new-${Date.now()}` }])
    }

    const updateItem = (index: number, field: string, value: any) => {
        const updated = [...formItems]
        updated[index] = { ...updated[index], [field]: value }
        setFormItems(updated)
    }

    const removeItem = (index: number) => {
        setFormItems(formItems.filter((_, i) => i !== index))
    }

    const handleDragEnd = (event: DragEndEvent) => {
        const { active, over } = event
        if (over && active.id !== over.id) {
            setFormItems((items) => {
                const oldIndex = items.findIndex((i) => (i.tempId || i.id) === active.id)
                const newIndex = items.findIndex((i) => (i.tempId || i.id) === over.id)
                return arrayMove(items, oldIndex, newIndex)
            })
        }
    }

    const showPanel = selectedBudgetId || isCreating
    const totalPlanned = formItems.reduce((sum, i) => sum + (i.planned_amount || 0), 0)

    return (
        <>
            {/* Main Content */}
            <div className="h-[calc(100vh-160px)]">
                <div className="flex items-center justify-between space-y-2 mb-5">
                    <div>
                        <h2 className="text-2xl font-bold tracking-tight">Budgets & Allocations</h2>
                        <p className="text-muted-foreground">Manage your spending plans.</p>
                    </div>
                    <Button onClick={handleNewBudget}>
                        <Plus className="mr-2 h-4 w-4" /> New Budget
                    </Button>
                </div>

                <ScrollArea className="h-[calc(100%-80px)]">
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4 pr-4">
                        {budgets.map((budget) => {
                            const isSelected = selectedBudgetId === budget.id
                            const percentage = getPercentage(budget.total_spent, budget.total_planned)
                            
                            return (
                                <Card
                                    key={budget.id}
                                    onClick={() => setSelectedBudgetId(budget.id)}
                                    className={cn(
                                        "cursor-pointer transition-all hover:shadow-lg group",
                                        isSelected 
                                            ? "border-primary/50 bg-primary/5 shadow-md" 
                                            : "hover:border-slate-300"
                                    )}
                                >
                                    <CardContent className="p-4">
                                        <div className="flex items-start justify-between mb-3">
                                            <div>
                                                <div className="flex items-center gap-2">
                                                    <h3 className="font-semibold text-slate-800 group-hover:text-primary transition-colors">
                                                        {budget.name}
                                                    </h3>
                                                    {budget.is_default && (
                                                        <span className="px-1.5 py-0.5 rounded-full bg-blue-100 text-[10px] font-bold text-blue-700 uppercase tracking-wide">
                                                            Default
                                                        </span>
                                                    )}
                                                </div>
                                                <p className="text-xs text-slate-500 mt-0.5">
                                                    {formatDate(budget.start_date, "MMM d")} – {formatDate(budget.end_date, "MMM d, yyyy")}
                                                </p>
                                            </div>
                                            <div className="flex items-center gap-2" onClick={(e) => e.stopPropagation()}>
                                                 <label className="flex items-center cursor-pointer relative">
                                                    <input 
                                                        type="checkbox"
                                                        className="sr-only peer"
                                                        checked={!!budget.is_default}
                                                        onChange={async () => {
                                                            const res = await setDefaultBudgetAction(budget.id)
                                                            if (res.success) {
                                                                toast({ title: "Default budget updated" })
                                                                // Optimistic update local state
                                                                setBudgets(prev => prev.map(b => ({
                                                                    ...b,
                                                                    is_default: b.id === budget.id
                                                                })))
                                                            } else {
                                                                toast({ variant: "destructive", title: "Failed to set default" })
                                                            }
                                                        }}
                                                    />
                                                    <div className="w-9 h-5 bg-slate-200 peer-focus:outline-none peer-focus:ring-2 peer-focus:ring-blue-300 rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-4 after:w-4 after:transition-all peer-checked:bg-blue-600"></div>
                                                </label>
                                            </div>
                                        </div>
                                        
                                        <div className="space-y-2">
                                            <Progress 
                                                value={percentage} 
                                                className={cn(
                                                    "h-2",
                                                    percentage > 90 ? "[&>div]:bg-red-500" : 
                                                    percentage > 70 ? "[&>div]:bg-amber-500" : ""
                                                )} 
                                            />
                                            <div className="flex justify-between text-xs">
                                                <span className="text-slate-500">
                                                    {formatCurrency(budget.total_spent)} spent
                                                </span>
                                                <span className="font-medium text-slate-700">
                                                    {formatCurrency(budget.total_planned)}
                                                </span>
                                            </div>
                                        </div>
                                    </CardContent>
                                </Card>
                            )
                        })}

                        {budgets.length === 0 && (
                            <div className="col-span-full flex flex-col items-center justify-center py-20 border-2 border-dashed rounded-xl bg-slate-50/50">
                                <Sparkles className="h-12 w-12 text-slate-300 mb-4" />
                                <p className="text-slate-500 font-medium text-lg">No budgets yet</p>
                                <p className="text-sm text-slate-400 mt-1 mb-4">Create your first budget to start planning</p>
                                <Button onClick={handleNewBudget}>
                                    <Plus className="mr-2 h-4 w-4" /> Create Budget
                                </Button>
                            </div>
                        )}
                    </div>
                </ScrollArea>
            </div>

            {/* Sheet for Edit/Create */}
            <Sheet open={!!showPanel} onOpenChange={(open) => !open && handleCancel()}>
                <SheetContent className="w-full sm:max-w-[560px] p-0 flex flex-col h-full" side="right">
                    {/* Header */}
                   <SheetHeader className="px-6 py-4 border-b border-slate-100 bg-slate-50/50 flex-none space-y-0 flex flex-row items-center justify-between">
                        <div className="flex flex-col text-left">
                            <SheetTitle>
                                {isCreating ? "New Budget" : "Edit Budget"}
                            </SheetTitle>
                            <SheetDescription>
                                {totalPlanned > 0 ? `Total: ${formatCurrency(totalPlanned)}` : (isCreating ? "Create a new spending plan" : "Update your budget details")}
                            </SheetDescription>
                        </div>
                         {selectedBudgetId && (
                            <Button
                                variant="ghost"
                                size="icon"
                                className="text-slate-400 hover:text-red-500 mr-2"
                                onClick={() => setDeleteId(selectedBudgetId)}
                            >
                                <Trash2 className="h-4 w-4" />
                            </Button>
                        )}
                    </SheetHeader>

                    {/* Content - Scrollable */}
                    <div className="flex-1 overflow-y-auto">
                         <div className="p-6 space-y-6">
                            {/* Budget Name */}
                            <div>
                                <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                                    Budget Name
                                </label>
                                <Input
                                    placeholder="e.g. January 2026, Bali Trip"
                                    value={formName}
                                    onChange={(e) => setFormName(e.target.value)}
                                    className="bg-slate-50 border-slate-200 focus:bg-white"
                                />
                            </div>

                            {/* Date Range */}
                            <div>
                                <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                                    Duration
                                </label>
                                <DateRangeInput
                                    startDate={formStartDate}
                                    endDate={formEndDate}
                                    onStartChange={setFormStartDate}
                                    onEndChange={setFormEndDate}
                                />
                            </div>

                            {/* Notes */}
                            <div>
                                <label className="text-sm font-medium text-slate-700 mb-1.5 block">
                                    Notes <span className="text-slate-400 font-normal">(optional)</span>
                                </label>
                                <Textarea
                                    placeholder="Add any notes..."
                                    value={formNotes}
                                    onChange={(e) => setFormNotes(e.target.value)}
                                    rows={2}
                                    className="bg-slate-50 border-slate-200 focus:bg-white resize-none"
                                />
                            </div>

                            {/* Allocations */}
                            <div className="space-y-4">
                                <div className="flex items-center justify-between">
                                    <div>
                                        <h4 className="font-semibold text-slate-800">Allocations</h4>
                                        <p className="text-xs text-slate-500">Drag to reorder</p>
                                    </div>
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        onClick={addItem}
                                    >
                                        <Plus className="mr-1 h-4 w-4" /> Add
                                    </Button>
                                </div>

                                {formItems.length === 0 ? (
                                    <div 
                                        className="flex flex-col items-center justify-center py-10 border-2 border-dashed rounded-xl bg-slate-50/50 cursor-pointer hover:bg-slate-100/50 transition-colors"
                                        onClick={addItem}
                                    >
                                        <Plus className="h-8 w-8 text-slate-300 mb-2" />
                                        <p className="text-sm text-slate-500">Click to add allocation</p>
                                    </div>
                                ) : (
                                    <DndContext
                                        sensors={sensors}
                                        collisionDetection={closestCenter}
                                        onDragEnd={handleDragEnd}
                                    >
                                        <SortableContext
                                            items={formItems.map((i) => i.tempId || i.id || "")}
                                            strategy={verticalListSortingStrategy}
                                        >
                                            <div className="space-y-2">
                                                {formItems.map((item, index) => (
                                                    <SortableAllocationItem
                                                        key={item.tempId || item.id}
                                                        item={item}
                                                        index={index}
                                                        categories={categories}
                                                        onUpdate={updateItem}
                                                        onRemove={removeItem}
                                                        formatCurrency={formatCurrency}
                                                        onCreateCategory={handleCreateCategory}
                                                    />
                                                ))}
                                            </div>
                                        </SortableContext>
                                    </DndContext>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* Footer - Fixed at bottom of Sheet */}
                    <SheetFooter className="px-6 py-4 border-t border-slate-100 bg-white flex-none flex flex-row items-center justify-between sm:justify-between">
                       <div className="text-sm text-slate-500">
                             {formItems.length} allocation{formItems.length !== 1 ? 's' : ''}
                        </div>
                        <div className="flex gap-2">
                            <Button variant="outline" onClick={handleCancel}>
                                Cancel
                            </Button>
                            <Button onClick={handleSave} disabled={loading}>
                                {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                <Save className="mr-2 h-4 w-4" />
                                Save
                            </Button>
                        </div>
                    </SheetFooter>
                </SheetContent>
            </Sheet>

            {/* Delete Confirmation */}
            <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete this budget?</AlertDialogTitle>
                        <AlertDialogDescription>
                            This will permanently delete the budget and all its allocations.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">
                            Delete
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    )
}
