import { Pool } from "@neondatabase/serverless"
import * as fs from 'fs'
import * as path from 'path'

// Load .env.local manually
try {
    const envPath = path.resolve(process.cwd(), '.env.local')
    if (fs.existsSync(envPath)) {
        const envContent = fs.readFileSync(envPath, 'utf-8')
        envContent.split('\n').forEach(line => {
            const match = line.match(/^([^=]+)=(.*)$/)
            if (match) {
                const key = match[1].trim()
                const value = match[2].trim().replace(/^['"](.*)['"]$/, '$1')
                if (!process.env[key]) {
                    process.env[key] = value
                }
            }
        })
    }
} catch (e) {
    console.warn("Failed to load .env.local", e)
}

const pool = new Pool({ connectionString: process.env.DATABASE_URL })

const SYSTEM_CATEGORIES = [
  // INCOME
  { name: "Gaji Pokok", type: "income" },
  { name: "Bonus & Tunjangan", type: "income" },
  { name: "Bisnis / Freelance", type: "income" },
  { name: "Hasil Investasi", type: "income" },
  { name: "Dapat Arisan", type: "income" },
  { name: "Hadiah / Cashback", type: "income" },

  // EXPENSE - Utilities & Housing
  { name: "Bayar Listrik", type: "expense" },
  { name: "Bayar Internet", type: "expense" },
  { name: "Bayar Air (PDAM)", type: "expense" },
  { name: "Sewa / Kontrakan", type: "expense" },
  { name: "Cicilan KPR", type: "expense" },
  { name: "Iuran Warga (IPL)", type: "expense" },

  // EXPENSE - Transport & Kendaraan
  { name: "Bensin / BBM", type: "expense" },
  { name: "Service Mobil", type: "expense" },
  { name: "Service Motor", type: "expense" },
  { name: "Pajak Kendaraan", type: "expense" },
  { name: "Ojek Online / Taksi", type: "expense" },
  { name: "Parkir & Tol", type: "expense" },

  // EXPENSE - Family & Allowances
  { name: "Belanja Bulanan", type: "expense" },
  { name: "Makan Harian", type: "expense" },
  { name: "Uang Saku Suami", type: "expense" },
  { name: "Uang Saku Istri", type: "expense" },
  { name: "Uang Saku Anak", type: "expense" },
  { name: "Pendidikan / SPP", type: "expense" },
  { name: "Gaji ART", type: "expense" },

  // EXPENSE - Lifestyle & Subs
  { name: "Netflix & Streaming", type: "expense" },
  { name: "Skincare & Personal Care", type: "expense" },
  { name: "Hobi & Hiburan", type: "expense" },
  { name: "Pulsa & Data", type: "expense" },

  // EXPENSE - Financial & Social
  { name: "Tabungan & Investasi", type: "expense" },
  { name: "Bayar Cicilan / Utang", type: "expense" },
  { name: "Sedekah / Donasi", type: "expense" },
  { name: "Bayar Arisan", type: "expense" },
  { name: "Dana Darurat", type: "expense" }
]

async function main() {
    const client = await pool.connect()
    try {
        console.log("Seeding system categories...")
        let i = 0
        for (const cat of SYSTEM_CATEGORIES) {
            // Check existence
            const res = await client.query(
                "SELECT 1 FROM categories WHERE name = $1 AND type = $2 AND family_id IS NULL",
                [cat.name, cat.type]
            )
            
            if (res.rowCount === 0) {
                await client.query(
                    "INSERT INTO categories (name, type, family_id, created_at, sort_order) VALUES ($1, $2, NULL, NOW(), $3)",
                    [cat.name, cat.type, i++]
                )
                console.log(`Idserted: ${cat.name}`)
            } else {
                console.log(`Skipped (Exists): ${cat.name}`)
            }
        }
        console.log("Done.")
    } catch (e) {
        console.error(e)
    } finally {
        client.release()
        await pool.end()
    }
}

main()
