
import { auth } from "@/auth"
import { getTransactionsAction } from "@/actions/transaction"
import { getAccountsAction } from "@/actions/account"
import { getBudgetsAction } from "@/actions/budget"
import { getCategoriesAction } from "@/actions/category"
import { TransactionList } from "@/components/transaction-list"
import { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
  title: "Transactions",
  description: "Track income and expenses.",
}

export default async function TransactionsPage() {
  const session = await auth()

  if (!session?.user) {
    redirect("/login")
  }

  // Fetch all required data in parallel
  const [transactions, accounts, categories, budgets] = await Promise.all([
      getTransactionsAction(),
      getAccountsAction(),
      getCategoriesAction(),
      getBudgetsAction()
  ])

  return (
    <div className="flex flex-col gap-5 p-5">
       <TransactionList 
          initialTransactions={transactions}
          accounts={accounts}
          categories={categories}
          budgets={budgets} 
       />
    </div>
  )
}
