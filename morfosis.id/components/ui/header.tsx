"use client";

import { Bell, Search, Menu, LogOut, ChevronDown, User, Users } from 'lucide-react';
import { cn } from "@/lib/utils";
import { Sheet, SheetContent, SheetTrigger, SheetTitle, SheetDescription } from "@/components/ui/sheet";
import { SidebarContent } from "@/components/ui/sidebar";
import { signOut } from "next-auth/react";
import { 
  DropdownMenu, 
  DropdownMenuContent, 
  DropdownMenuItem, 
  DropdownMenuLabel, 
  DropdownMenuSeparator, 
  DropdownMenuTrigger 
} from "@/components/ui/dropdown-menu";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import Link from 'next/link';
import { InviteModal } from '../invite-modal';
import { useState } from 'react';
import { FamilySelector } from '../family-selector';

interface HeaderProps {
    user?: {
        name?: string | null;
        email?: string | null;
        image?: string | null;
    }
    role?: "admin" | "member" | null
    families?: {id:string, name:string, subscription_plan:string, is_default: boolean}[]
}

export function Header({ user, role, families = [] }: HeaderProps) {
  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const isAdmin = role === "admin";

  const initials = user?.name 
    ? user.name.split(' ').map(n => n[0]).join('').substring(0, 2).toUpperCase()
    : user?.email?.substring(0, 2).toUpperCase() || "??";

  return (
    <header className="sticky top-0 z-30 flex h-[70px] w-full items-center justify-between border-b border-gray-200 bg-white/80 px-4 md:px-8 py-4 backdrop-blur-md">
      <div className="flex items-center gap-4">
        {/* Mobile menu trigger */}
        <div className="lg:hidden">
            <Sheet>
                <SheetTrigger asChild>
                    <button className="p-1 text-gray-500 hover:text-blue-600" suppressHydrationWarning>
                        <Menu className="h-6 w-6 stroke-[1.5]" />
                    </button>
                </SheetTrigger>
                <SheetContent side="left" className="w-[280px] p-0">
                    <SidebarContent />
                </SheetContent>
            </Sheet>
        </div>

        {/* Breadcrumb styling */}
        <div className="flex flex-col">
            <h1 className="text-lg font-bold text-gray-900">Dashboard</h1>
            <nav className="hidden md:flex text-xs text-gray-400 font-medium">
                Home <span className="mx-2">/</span> Overview
            </nav>
        </div>
      </div>

      <div className="flex items-center gap-6">
         {/* Family Selector replaces Search */}
        <div className="hidden md:flex items-center">
            <FamilySelector initialFamilies={families} />
        </div>

        <button className="relative text-gray-500 hover:text-blue-600 transition-colors">
            <Bell className="h-5 w-5 stroke-[1.5]" />
            <span className="absolute -right-0.5 -top-0.5 h-2 w-2 rounded-full bg-red-500 ring-2 ring-white"></span>
        </button>

        <div className="flex items-center pl-6 border-l border-gray-200">
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <button className="focus:outline-none flex items-center gap-3" suppressHydrationWarning>
                        <div className="text-right hidden md:block">
                            <p className="text-sm font-bold text-gray-900 leading-none">{user?.name || "Guest"}</p>
                            <p className="text-xs text-gray-400 mt-1 font-medium text-right capitalize">
                                {role || "Member"}
                            </p>
                        </div>
                        
                        <Avatar className="h-10 w-10 border border-blue-200 bg-blue-50">
                            <AvatarImage src={user?.image || ""} />
                            <AvatarFallback className="text-blue-600 font-bold bg-blue-100">{initials}</AvatarFallback>
                        </Avatar>
                        
                        <ChevronDown className="h-4 w-4 text-gray-400 hidden md:block" />
                    </button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-56">
                    <DropdownMenuLabel>My Account</DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    <Link href="/profile">
                        <DropdownMenuItem className="cursor-pointer">
                            <User className="mr-2 h-4 w-4" />
                            <span>Profile</span>
                        </DropdownMenuItem>
                    </Link>
                    
                    {isAdmin && (
                        <InviteModal>
                            <DropdownMenuItem onSelect={(e) => e.preventDefault()} className="cursor-pointer">
                                <Users className="mr-2 h-4 w-4" />
                                <span>Invite Family</span>
                            </DropdownMenuItem>
                        </InviteModal>
                    )}

                    <DropdownMenuSeparator />
                    <DropdownMenuItem 
                        className="text-red-600 cursor-pointer focus:text-red-600 focus:bg-red-50"
                        onClick={() => signOut({ callbackUrl: "/login" })}
                    >
                        <LogOut className="mr-2 h-4 w-4" />
                        <span>Log out</span>
                    </DropdownMenuItem>
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
      </div>
    </header>
  );
}
