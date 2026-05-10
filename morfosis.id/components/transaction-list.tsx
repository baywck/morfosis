
"use client"

import { Button } from "@/components/ui/button"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { format } from "date-fns"
import { ArrowLeftRight, ArrowRight, ArrowRightLeft, CreditCard, Plus, Trash2, TrendingDown, TrendingUp } from "lucide-react"
import { useState } from "react"
import { deleteTransactionAction } from "@/actions/transaction"
import { useToast } from "@/hooks/use-toast"
import { TransactionForm } from "./transaction-form"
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

interface TransactionListProps {
    initialTransactions: any[]
    accounts: any[]
    categories: any[]
    budgets: any[]
}

export function TransactionList({ initialTransactions, accounts, categories, budgets }: TransactionListProps) {
    const [transactions, setTransactions] = useState(initialTransactions)
    const [isFormOpen, setIsFormOpen] = useState(false)
    const [deleteId, setDeleteId] = useState<string | null>(null)
    const { toast } = useToast()

    const formatCurrency = (val: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val)

    const handleDelete = async () => {
        if (!deleteId) return
        
        const previousTransactions = transactions
        // Optimistic update
        setTransactions(prev => prev.filter(t => t.id !== deleteId))
        setDeleteId(null)

        const result = await deleteTransactionAction(deleteId)
        if (result.success) {
            toast({ title: "Transaction deleted" })
        } else {
            toast({ variant: "destructive", title: "Error", description: "Failed to delete" })
            // Revert
            setTransactions(previousTransactions)
        }
    }

    const handleTransactionCreated = (newTransaction: any) => {
        setTransactions((prev) => [newTransaction, ...prev])
    }

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between space-y-2">
                <div>
                   <h2 className="text-2xl font-bold tracking-tight">Transactions</h2>
                   <p className="text-muted-foreground">
                     Track your income, expenses, and transfers.
                   </p>
                </div>
                <Button onClick={() => setIsFormOpen(true)}>
                    <Plus className="mr-2 h-4 w-4" /> New Transaction
                </Button>
            </div>

            <div className="rounded-lg border bg-white overflow-hidden">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-slate-50">
                            <TableHead className="w-[40px]"></TableHead>
                            <TableHead>Date</TableHead>
                            <TableHead>Description</TableHead>
                            <TableHead>Account</TableHead>
                            <TableHead>Category / Budget</TableHead>
                            <TableHead className="text-right">Amount</TableHead>
                            <TableHead className="w-[50px]"></TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {transactions.map((t) => (
                            <TableRow key={t.id} className="group hover:bg-slate-50 transition-colors">
                                <TableCell>
                                    <div className={`
                                        w-8 h-8 rounded-full flex items-center justify-center
                                        ${t.type === 'income' ? 'bg-green-100 text-green-600' : ''}
                                        ${t.type === 'expense' ? 'bg-red-100 text-red-600' : ''}
                                        ${t.type === 'transfer' ? 'bg-blue-100 text-blue-600' : ''}
                                    `}>
                                        {t.type === 'income' && <TrendingUp className="h-4 w-4" />}
                                        {t.type === 'expense' && <TrendingDown className="h-4 w-4" />}
                                        {t.type === 'transfer' && <ArrowRightLeft className="h-4 w-4" />}
                                    </div>
                                </TableCell>
                                <TableCell className="font-medium text-slate-600">
                                    {format(new Date(t.date), "EEE, dd MMM yyyy")}
                                </TableCell>
                                <TableCell>
                                    <span className="font-medium text-slate-800">{t.description || (t.type === 'transfer' ? 'Transfer' : 'Untitled')}</span>
                                </TableCell>
                                <TableCell>
                                    {t.type === 'transfer' ? (
                                        <div className="flex items-center gap-2 text-sm text-slate-500">
                                            <span>{t.account_name}</span>
                                            <ArrowRight className="h-3 w-3" />
                                            <span>{t.target_account_name || "Unknown"}</span>
                                        </div>
                                    ) : (
                                        <span className="text-sm text-slate-600">{t.account_name}</span>
                                    )}
                                </TableCell>
                                <TableCell>
                                    {t.type === 'transfer' ? (
                                        <span className="inline-flex items-center px-2 py-1 rounded-full text-xs font-medium bg-blue-50 text-blue-700">
                                            Transfer
                                        </span>
                                    ) : (
                                        <div className="flex flex-col gap-0.5">
                                            {t.category_name && (
                                                <div className="flex items-center text-sm font-medium">
                                                    {t.category_icon && <span className="mr-1.5">{t.category_icon}</span>}
                                                    {t.category_name}
                                                </div>
                                            )}
                                            {t.budget_name && (
                                                 <span className="text-xs text-slate-400">
                                                    Budget: {t.budget_name}
                                                 </span>
                                            )}
                                        </div>
                                    )}
                                </TableCell>
                                <TableCell className={`text-right font-bold ${
                                    t.type === 'income' ? 'text-green-600' : 
                                    t.type === 'expense' ? 'text-red-600' : 'text-blue-600'
                                }`}>
                                    {t.type === 'expense' && "-"}
                                    {t.type === 'income' && "+"}
                                    {formatCurrency(t.amount)}
                                </TableCell>
                                <TableCell>
                                    <Button 
                                        variant="ghost" 
                                        size="icon" 
                                        className="text-slate-300 hover:text-red-500 opacity-0 group-hover:opacity-100 transition-all"
                                        onClick={() => setDeleteId(t.id)}
                                    >
                                        <Trash2 className="h-4 w-4" />
                                    </Button>
                                </TableCell>
                            </TableRow>
                        ))}
                         {transactions.length === 0 && (
                            <TableRow>
                                <TableCell colSpan={7} className="h-32 text-center text-muted-foreground">
                                    No transactions found.
                                </TableCell>
                            </TableRow>
                        )}
                    </TableBody>
                </Table>
            </div>

            <TransactionForm 
                open={isFormOpen} 
                onOpenChange={setIsFormOpen} 
                accounts={accounts}
                categories={categories}
                budgets={budgets} // Passed for auto-suggest
                onCreated={handleTransactionCreated}
            />

            <AlertDialog open={!!deleteId} onOpenChange={(open) => !open && setDeleteId(null)}>
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Delete Transaction?</AlertDialogTitle>
                        <AlertDialogDescription>
                           This will revert the balance update on the affected accounts.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Cancel</AlertDialogCancel>
                        <AlertDialogAction onClick={handleDelete} className="bg-red-600 hover:bg-red-700">Delete</AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </div>
    )
}
