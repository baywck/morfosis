import React from 'react';
import { LucideIcon, LucideProps } from 'lucide-react-native';
import {
    Utensils,
    Car,
    ShoppingBag,
    House,
    HeartPulse,
    Gamepad2,
    GraduationCap,
    Zap,
    Smartphone,
    Baby,
    Dog,
    Plane,
    Gift,
    Banknote,
    TrendingUp,
    Briefcase,
    Wallet,
    Tag,
    CircleDollarSign,
    Coffee,
    Ticket,
    Shirt,
    ShieldCheck,
    Hammer,
    Gem,
    Heart,
    PiggyBank,
    Fuel,
    Users,
    ParkingCircle,
    User,
    Bike,
    UserSearch,
    Siren,
    HandHeart,
    Sparkles,
    CreditCard,
    Tv,
    Castle,
    Wrench,
    Droplets,
    FileText,
    Key,
    Wifi
} from 'lucide-react-native';

interface CategoryIconProps extends LucideProps {
    name?: string;
    emoji?: string;
    size?: number;
    color?: string;
    fallback?: LucideIcon;
}

const ICON_MAP: Record<string, LucideIcon> = {
    // --- User Default Categories ---
    'uang saku istri': Heart,
    'tabungan & investasi': PiggyBank,
    'belanja bulanan': ShoppingBag,
    'bensin / bbm': Fuel,
    'service mobil': Car,
    'bayar arisan': Users,
    'parkir & tol': ParkingCircle,
    'uang saku suami': User,
    'makan harian': Utensils,
    'ojek online / taksi': Bike,
    'bisnis / freelance': Briefcase,
    'hasil investasi': TrendingUp,
    'gaji art': UserSearch,
    'dana darurat': Siren,
    'sewa / kontrakan': House,
    'sedekah / donasi': HandHeart,
    'bonus & tunjangan': Sparkles,
    'bayar cicilan / utang': CreditCard,
    'netflix & streaming': Tv,
    'iuran warga (ipl)': Castle,
    'bayar listrik': Zap,
    'hobi & hiburan': Gamepad2,
    'pendidikan / spp': GraduationCap,
    'service motor': Wrench,
    'skincare & personal care': Sparkles,
    'gaji pokok': Banknote,
    'bayar air (pdam)': Droplets,
    'pajak kendaraan': FileText,
    'cicilan kpr': Key,
    'dapat arisan': Users,
    'bayar internet': Wifi,
    'hadiah / cashback': Gift,
    'uang saku anak': Baby,
    'pulsa & data': Smartphone,

    // --- Common Emojis & Keywords ---
    // Food & Drink
    'food': Utensils,
    'restaurant': Utensils,
    'groceries': ShoppingBag,
    'coffee': Coffee,
    'snack': Coffee,
    '🍔': Utensils,
    '🍕': Utensils,
    '☕': Coffee,
    '🍎': Utensils,

    // Transport
    'transport': Car,
    'travel': Plane,
    'fuel': Zap,
    'parking': Car,
    '🚗': Car,
    '🚕': Car,
    '✈️': Plane,
    '⛽': Zap,

    // Shopping
    'shopping': ShoppingBag,
    'clothes': Shirt,
    'electronics': Smartphone,
    '🛍️': ShoppingBag,
    '👕': Shirt,
    '📱': Smartphone,

    // Home
    'home': House,
    'rent': House,
    'utilities': Zap,
    'maintenance': Hammer,
    '🏠': House,
    '⚡': Zap,
    '🛠️': Hammer,

    // Health
    'health': HeartPulse,
    'medical': HeartPulse,
    'pharmacy': HeartPulse,
    'gym': HeartPulse,
    '🏥': HeartPulse,
    '💊': HeartPulse,

    // Entertainment
    'entertainment': Gamepad2,
    'hobbies': Gamepad2,
    'cinema': Ticket,
    'music': Ticket,
    '🎮': Gamepad2,
    '🎬': Ticket,

    // Education
    'education': GraduationCap,
    'books': GraduationCap,
    '🎓': GraduationCap,
    '📚': GraduationCap,

    // Family
    'family': Baby,
    'baby': Baby,
    'pets': Dog,
    '👶': Baby,
    '🐕': Dog,
    '🐈': Dog,

    // Gifts & Donations
    'gift': Gift,
    'donation': Gift,
    '🎁': Gift,

    // Finance
    'salary': Banknote,
    'income': TrendingUp,
    'investment': TrendingUp,
    'business': Briefcase,
    'debt': Wallet,
    'savings': Wallet,
    'tax': CircleDollarSign,
    '💰': Banknote,
    '📈': TrendingUp,
    '💼': Briefcase,
    '🏦': Wallet,

    // Others
    'subscription': Zap,
    'insurance': ShieldCheck,
    'beauty': Gem,
    'personal': Gem,
    '🏷️': Tag,
    'etc': Tag,
};

export const CategoryIcon = ({ name, emoji, size = 20, color = "#6b7280", fallback = Tag, ...props }: CategoryIconProps) => {
    let IconComponent: LucideIcon = fallback;

    // Try to match by emoji first
    if (emoji && ICON_MAP[emoji]) {
        IconComponent = ICON_MAP[emoji];
    }
    // Then try to match by name (case insensitive)
    else if (name) {
        const lowercaseName = name.toLowerCase();

        // Exact match
        if (ICON_MAP[lowercaseName]) {
            IconComponent = ICON_MAP[lowercaseName];
        } else {
            // Partial match
            const matchedKey = Object.keys(ICON_MAP).find(key =>
                lowercaseName.includes(key) && key.length > 2
            );
            if (matchedKey) {
                IconComponent = ICON_MAP[matchedKey];
            }
        }
    }

    return <IconComponent size={size} color={color} {...props} />;
};
