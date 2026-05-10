"use client"

import { MetronicCard } from "@/components/ui/metronic-card"
import { Plus, ArrowUpRight, TrendingUp, Users, DollarSign, Activity, Wallet, ArrowDownRight, PiggyBank } from "lucide-react"
import { useState } from "react"
import { TransactionForm } from "@/components/transaction-form"
import { format, isSameMonth, parseISO } from "date-fns"
import { cn } from "@/lib/utils"

interface DashboardProps {
    accounts: any[]
    transactions: any[]
    categories: any[]
    budgets: any[]
}

export function DashboardClient({ accounts, transactions, categories, budgets }: DashboardProps) {
    const [isTransactionOpen, setIsTransactionOpen] = useState(false)

    // --- Stats Calculation ---
    // 1. Total Balance
    const totalBalance = accounts.reduce((sum, acc) => sum + Number(acc.current_balance), 0)

    // 2. Monthly Cashflow
    const now = new Date()
    const currentMonthTransactions = transactions.filter(t => isSameMonth(new Date(t.date), now))
    
    const income = currentMonthTransactions
        .filter(t => t.type === 'income')
        .reduce((sum, t) => sum + Number(t.amount), 0)

    const expense = currentMonthTransactions
        .filter(t => t.type === 'expense')
        .reduce((sum, t) => sum + Number(t.amount), 0)

    const netSavings = income - expense

    // Formatters
    const formatCurrency = (val: number) => new Intl.NumberFormat("id-ID", { style: "currency", currency: "IDR", maximumFractionDigits: 0 }).format(val)
    
    // Stats Array
    const stats = [
        { 
            title: "Total Balance", 
            value: formatCurrency(totalBalance), 
            sub: `${accounts.length} Active Accounts`,
            icon: Wallet, 
            color: "text-blue-600", 
            bg: "bg-blue-50" 
        },
        { 
            title: "Monthly Income", 
            value: formatCurrency(income), 
            sub: "This Month", 
            icon: ArrowUpRight, 
            color: "text-emerald-600", 
            bg: "bg-emerald-50" 
        },
        { 
            title: "Monthly Expenses", 
            value: formatCurrency(expense), 
            sub: "This Month", 
            icon: ArrowDownRight, 
            color: "text-red-600", 
            bg: "bg-red-50" 
        },
        { 
            title: "Net Savings", 
            value: formatCurrency(netSavings), 
            sub: "This Month", 
            icon: PiggyBank, 
            color: "text-purple-600", 
            bg: "bg-purple-50" 
        },
    ]

    return (
        <div className="space-y-6">
            <div className="flex items-center justify-between space-y-2">
                <div>
                    <h2 className="text-2xl font-bold tracking-tight">Dashboard</h2>
                    <p className="text-muted-foreground">
                        Overview of your financial health.
                    </p>
                </div>
                {/* Action Button for Desktop */}
                <div className="hidden md:block">
                     <button 
                        onClick={() => setIsTransactionOpen(true)}
                        className="flex items-center gap-2 bg-blue-600 hover:bg-blue-700 text-white px-4 py-2 rounded-lg font-medium transition-colors"
                    >
                        <Plus className="h-4 w-4" />
                        New Transaction
                    </button>
                </div>
            </div>

            {/* Stats Row */}
            <div className="grid gap-6 md:grid-cols-2 lg:grid-cols-4">
                {stats.map((stat, i) => (
                    <div key={i} className="rounded-xl border border-gray-200 bg-white p-6 shadow-sm flex items-start justify-between">
                        <div>
                            <span className="text-sm font-medium text-gray-500">{stat.title}</span>
                            <div className="mt-2 flex items-baseline gap-2">
                                <span className={cn("text-xl font-bold text-gray-900 truncate", stat.value.length > 15 && "text-lg")}>
                                    {stat.value}
                                </span>
                            </div>
                            <span className="text-xs font-medium text-gray-400 mt-1 block">{stat.sub}</span>
                        </div>
                        <div className={`p-3 rounded-lg ${stat.bg}`}>
                            <stat.icon className={`h-5 w-5 ${stat.color}`} />
                        </div>
                    </div>
                ))}
            </div>

            {/* Main Content Row */}
            <div className="grid gap-8 lg:grid-cols-3">
                {/* Transaction Table */}
                <div className="lg:col-span-2">
                    <MetronicCard 
                        title="Recent Transactions" 
                        subtitle="Latest financial activities"
                    >
                        <div className="overflow-x-auto">
                           {transactions.length === 0 ? (
                               <div className="text-center py-10 text-gray-400 text-sm">
                                   No transactions found. Start by adding one!
                               </div>
                           ) : (
                                <table className="w-full text-sm text-left">
                                    <thead className="text-xs text-gray-400 uppercase bg-gray-50/50">
                                        <tr>
                                            <th className="px-2 py-3 md:px-4 rounded-l-lg min-w-[140px]">Transaction</th>
                                            <th className="px-2 py-3 md:px-4 min-w-[100px]">Date</th>
                                            <th className="px-2 py-3 md:px-4 min-w-[100px]">Amount</th>
                                            <th className="px-2 py-3 md:px-4 rounded-r-lg min-w-[100px]">Account</th>
                                        </tr>
                                    </thead>
                                    <tbody className="divide-y divide-gray-100">
                                        {transactions.slice(0, 5).map((tx, i) => (
                                            <tr key={tx.id} className="hover:bg-gray-50/50 transition-colors">
                                                <td className="px-2 py-3 md:px-4 md:py-4 font-medium text-gray-900">
                                                    <div className="truncate max-w-[140px] md:max-w-none font-bold">
                                                        {tx.description || (tx.category_name || "Untitled")}
                                                    </div>
                                                    <span className="block text-xs text-gray-400 font-normal mt-0.5 capitalize">
                                                        {tx.type} • {tx.category_name || "Uncategorized"}
                                                    </span>
                                                </td>
                                                <td className="px-2 py-3 md:px-4 md:py-4 text-gray-500 whitespace-nowrap">
                                                    {format(new Date(tx.date), "dd MMM yyyy")}
                                                </td>
                                                <td className={cn(
                                                    "px-2 py-3 md:px-4 md:py-4 font-bold whitespace-nowrap",
                                                    tx.type === 'income' ? "text-emerald-600" : "text-gray-900"
                                                )}>
                                                    {tx.type === 'expense' ? "-" : "+"}
                                                    {new Intl.NumberFormat("id-ID").format(tx.amount)}
                                                </td>
                                                <td className="px-2 py-3 md:px-4 md:py-4 whitespace-nowrap">
                                                    <span className="px-2.5 py-1 rounded-md text-xs font-bold bg-blue-50 text-blue-600 border border-blue-100">
                                                        {tx.account_name}
                                                    </span>
                                                </td>
                                            </tr>
                                        ))}
                                    </tbody>
                                </table>
                           )}
                        </div>
                    </MetronicCard>
                </div>

                {/* Quick Action / Side Widget */}
                <div className="lg:col-span-1 space-y-6">
                     <MetronicCard 
                        title="Quick Actions" 
                        subtitle="Frequently used shortcuts"
                    >
                        <div className="grid grid-cols-2 gap-3">
                            <button 
                                onClick={() => setIsTransactionOpen(true)}
                                className="flex flex-col items-center justify-center p-4 bg-blue-50 hover:bg-blue-100 text-blue-700 rounded-xl border border-blue-100 transition-all group"
                            >
                                <div className="h-10 w-10 bg-white rounded-full flex items-center justify-center mb-2 shadow-sm group-hover:scale-110 transition-transform">
                                    <Plus className="h-5 w-5" />
                                </div>
                                <span className="text-xs font-bold">New Transaction</span>
                            </button>
                            
                            <button className="flex flex-col items-center justify-center p-4 bg-emerald-50 hover:bg-emerald-100 text-emerald-700 rounded-xl border border-emerald-100 transition-all group">
                                <div className="h-10 w-10 bg-white rounded-full flex items-center justify-center mb-2 shadow-sm group-hover:scale-110 transition-transform">
                                    <ArrowUpRight className="h-5 w-5" />
                                </div>
                                <span className="text-xs font-bold">Record Income</span>
                            </button>
                        </div>
                    </MetronicCard>
                </div>
            </div>

            {/* Transaction Modal */}
            <TransactionForm 
                open={isTransactionOpen} 
                onOpenChange={setIsTransactionOpen}
                accounts={accounts}
                categories={categories}
                budgets={budgets}
                onCreated={() => {
                    // Logic to refresh data if needed, but Next.js Server Actions usually handle cache invalidation
                    // We might need to handle a router refresh here if the parent doesn't auto-update
                    // But revalidatePath in action should trigger a refresh.
                }}
            />
        </div>
    )
}
