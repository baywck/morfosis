"use client"

import Link from "next/link";
import Image from "next/image";
import { usePathname } from "next/navigation";
import { useState, useEffect } from "react";
import { LayoutDashboard, Wallet, Receipt, Users, Settings, LogOut, ChevronRight, Balloon, PieChart, Tags, Loader2 } from "lucide-react";
import { cn } from "@/lib/utils";

const sidebarItems = [
  { icon: LayoutDashboard, label: 'Dashboard', href: '/' },
  { icon: Wallet, label: 'Accounts', href: '/accounts' },
  { icon: PieChart, label: 'Planning', href: '/budgets' },
  { icon: Receipt, label: 'Transactions', href: '/transactions' },
  { icon: Tags, label: 'Categories', href: '/categories' },
  { icon: Users, label: 'Family Members', href: '/family' },
  { icon: Balloon, label: 'AI Consultation', href: '/ai-consultation' },
  { icon: Settings, label: 'Settings', href: '/settings' },
];

export function SidebarContent() {
  const pathname = usePathname();
  const [loadingHref, setLoadingHref] = useState<string | null>(null);

  useEffect(() => {
    setLoadingHref(null);
  }, [pathname]);

  return (
    <>
      <div className="flex h-[75px] items-center border-b border-gray-100 bg-white px-6">
        <Link href="/" className="relative h-15 w-50 transition-opacity hover:opacity-80">
            <Image 
                src="/morfosis.webp" 
                alt="Morfosis" 
                fill
                className="object-contain object-center"
                priority
            />
        </Link>
      </div>
      
      <div className="h-full overflow-y-auto bg-white px-4 py-6 text-sm font-medium">
        <span className="mb-4 block px-4 text-xs font-bold text-gray-400 uppercase tracking-widest">
            Menu
        </span>
        <ul className="space-y-1">
          {sidebarItems.map((item) => {
             const isActive = pathname === item.href || (item.href !== '/' && pathname?.startsWith(item.href));
             const isLoading = loadingHref === item.href;
             
             return (
                <li key={item.href}>
                   <Link 
                     href={item.href} 
                     onClick={() => {
                        if (pathname !== item.href) setLoadingHref(item.href);
                     }}
                     className={cn(
                        "flex items-center rounded-lg px-4 py-3 text-slate-600 hover:bg-slate-50 hover:text-blue-600 group transition-all duration-200 ease-in-out",
                        isActive && "bg-blue-50 text-blue-600 font-semibold"
                     )}
                   >
                     <item.icon className={cn("mr-3 h-5 w-5 stroke-[1.5] transition-colors", isActive ? "text-blue-600" : "text-slate-400 group-hover:text-blue-600")} />
                     {item.label}
                     {isLoading && (
                        <div className="ml-auto flex items-center justify-center">
                             <Loader2 className="h-4 w-4 animate-spin text-blue-600" />
                        </div>
                     )}
                     {!isLoading && isActive && (
                        <ChevronRight className="ml-auto h-4 w-4 text-blue-600 animate-in fade-in slide-in-from-left-1 duration-300" />
                     )}
                   </Link>
                </li>
             )
          })}
        </ul>

        <div className="mt-8 border-t border-gray-100 pt-6">
            <span className="mb-4 block px-4 text-xs font-bold text-gray-400 uppercase tracking-widest">
                Account
            </span>
             <button className="w-full flex items-center rounded-lg px-4 py-3 text-slate-600 hover:bg-red-50 hover:text-red-600 transition-all duration-200">
                <LogOut className="mr-3 h-5 w-5 stroke-[1.5] text-slate-400 hover:text-red-600" />
                Sign Out
            </button>
        </div>
      </div>
    </>
  );
}

export function Sidebar() {
  return (
    <aside className="hidden lg:flex fixed left-0 top-0 z-40 h-screen w-[280px] flex-col border-r border-gray-200 bg-white transition-transform">
      <SidebarContent />
    </aside>
  );
}
