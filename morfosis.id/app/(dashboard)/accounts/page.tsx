import { getAccountsAction } from "@/actions/account"
import { AccountList } from "@/components/account-list"
import { Metadata } from "next"
import fs from "fs"
import path from "path"

export const metadata: Metadata = {
  title: "Accounts",
  description: "Manage your bank accounts and wallets.",
}

export type LogoOption = {
    value: string
    label: string
    filename: string
}

async function getLogos(): Promise<LogoOption[]> {
    try {
        const logoDir = path.join(process.cwd(), "public", "bank-logo")
        const files = await fs.promises.readdir(logoDir)
        
        const logoMap = new Map<string, string>() // value -> filename

        // First pass: collect all files, priority to svg
        files.forEach(file => {
             if (!file.endsWith(".png") && !file.endsWith(".svg")) return
             
             const ext = path.extname(file)
             const value = path.basename(file, ext) // "bca" form "bca.png"

             if (!logoMap.has(value)) {
                 logoMap.set(value, file)
             } else {
                 // If we have one, prefer SVG
                 if (file.endsWith(".svg")) {
                     logoMap.set(value, file)
                 }
             }
        })

        // Convert to array and sort
        return Array.from(logoMap.entries())
            .map(([value, filename]) => {
                // Humanize: "akulaku_paylater" -> "Akulaku Paylater"
                const label = value
                    .split(/[_-]/)
                    .map(word => word.charAt(0).toUpperCase() + word.slice(1).toLowerCase())
                    .join(" ")
                
                return { value, label, filename }
            })
            .sort((a, b) => a.label.localeCompare(b.label))

    } catch (e) {
        return []
    }
}

export default async function AccountsPage() {
  const accounts = await getAccountsAction()
  const logos = await getLogos()

  return (
    <div className="flex-1 space-y-4 p-8 pt-6">
      <AccountList initialAccounts={accounts} availableLogos={logos} />
    </div>
  )
}
