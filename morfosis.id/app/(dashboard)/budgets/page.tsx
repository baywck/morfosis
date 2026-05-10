
import { auth } from "@/auth"
import { getBudgetsAction } from "@/actions/budget"
import { getCategoriesAction } from "@/actions/category"
import { BudgetPanel } from "@/components/budget-panel"
import { Metadata } from "next"
import { redirect } from "next/navigation"

export const metadata: Metadata = {
  title: "Budgets & Allocations",
  description: "Plan and track your spending.",
}

export default async function BudgetsPage() {
  const session = await auth()

  if (!session?.user) {
    redirect("/login")
  }

  // Fetch data in parallel
  const [budgets, categories] = await Promise.all([
      getBudgetsAction(),
      getCategoriesAction()
  ])

  return (
    <div className="flex flex-col gap-5 p-5">
       <BudgetPanel initialBudgets={budgets} categories={categories} />
    </div>
  )
}

