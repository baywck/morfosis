import { cn } from "@/lib/utils"
// import { Card } from "@/components/ui/card" // Not using raw shadcn card as requested

export function MetronicCard({ title, subtitle, children, actions, className }: { 
  title: string;
  subtitle?: string;
  children: React.ReactNode;
  actions?: React.ReactNode;
  className?: string;
}) {
  return (
    <div className={cn("bg-white rounded-xl border border-gray-200 shadow-sm", className)}>
      {/* Header Card yang khas Metronic: Ada garis border-bottom tipis */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between px-4 py-4 md:px-6 md:py-5 border-b border-gray-100 gap-4 sm:gap-0">
        <div className="flex flex-col">
          <h3 className="text-gray-900 font-bold text-lg leading-none">{title}</h3>
          {subtitle && <span className="text-gray-400 text-xs mt-1 font-medium">{subtitle}</span>}
        </div>
        
        {/* Area untuk tombol aksi di kanan atas card */}
        {actions && (
          <div className="flex items-center gap-2 self-start sm:self-auto">
            {actions}
          </div>
        )}
      </div>

      {/* Body Card */}
      <div className="p-4 md:p-6">
        {children}
      </div>
    </div>
  )
}
