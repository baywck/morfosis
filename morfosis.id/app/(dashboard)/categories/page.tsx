
import { CategoryList } from "@/components/category-list"
import { getCategoriesAction } from "@/actions/category"
import { Metadata } from "next"

export const metadata: Metadata = {
  title: "Categories",
  description: "Manage your transaction categories.",
}

export default async function CategoriesPage() {
  const categories = await getCategoriesAction()

  return (
    <div className="flex-1 space-y-4 p-8 pt-6">
      <CategoryList initialCategories={categories} />
    </div>
  )
}
