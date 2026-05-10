import { auth } from "@/auth";
import { getAccountsAction } from "@/actions/account";
import { getTransactionsAction } from "@/actions/transaction";
import { getCategoriesAction } from "@/actions/category";
import { getBudgetsAction } from "@/actions/budget";
import { DashboardClient } from "@/components/dashboard-client";

export default async function DashboardPage() {
  const session = await auth();
  if (!session?.user?.id) return null;

  const [accounts, transactions, categories, budgets] = await Promise.all([
    getAccountsAction(),
    getTransactionsAction(),
    getCategoriesAction(),
    getBudgetsAction()
  ]);

  return (
    <DashboardClient 
        accounts={accounts} 
        transactions={transactions} 
        categories={categories}
        budgets={budgets} 
    />
  );
}
