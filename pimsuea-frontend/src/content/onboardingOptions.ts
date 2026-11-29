import type { LucideIcon } from 'lucide-react';
import {
  Bot, Building2, Facebook, Gift, Instagram, Megaphone, MessageCircle, Music2, Search, Shirt, Sparkles, Trophy, Users,
} from 'lucide-react';
import type { ReferralSourceValue } from '@/lib/referralSources';

export type PurposeValue = 'university_club' | 'company_team' | 'own_brand' | 'personal';

/** Photo tiles for "What are we making shirts for?". Images are illustrative mood shots, not customers. */
export const PURPOSE_OPTIONS: { value: PurposeValue; image: string; alt: string; icon: LucideIcon }[] = [
  { value: 'university_club', image: '/expat/run.webp', alt: 'Runners in matching shirts after a morning run', icon: Trophy },
  { value: 'company_team', image: '/expat/company.webp', alt: 'A team in matching shirts at an offsite', icon: Building2 },
  { value: 'own_brand', image: '/inspiration/pimsuea-shirt.webp', alt: 'A custom printed brand t-shirt', icon: Shirt },
  { value: 'personal', image: '/expat/family.webp', alt: 'A family wearing matching shirts', icon: Gift },
];

/** Icon tiles for "How did you find us?" — bubble = Tailwind classes for the icon circle. */
export const SOURCE_OPTIONS: { value: ReferralSourceValue; icon: LucideIcon; bubble: string }[] = [
  { value: 'instagram', icon: Instagram, bubble: 'bg-gradient-to-br from-fuchsia-500 via-pink-500 to-amber-400 text-white' },
  { value: 'facebook', icon: Facebook, bubble: 'bg-blue-600 text-white' },
  { value: 'line', icon: MessageCircle, bubble: 'bg-green-500 text-white' },
  { value: 'google_ads', icon: Megaphone, bubble: 'bg-amber-400 text-amber-950' },
  { value: 'tiktok', icon: Music2, bubble: 'bg-gray-900 text-white' },
  { value: 'search', icon: Search, bubble: 'bg-teal-500 text-white' },
  { value: 'ai_assistant', icon: Bot, bubble: 'bg-violet-500 text-white' },
  { value: 'word_of_mouth', icon: Users, bubble: 'bg-orange-500 text-white' },
  { value: 'other', icon: Sparkles, bubble: 'bg-gray-200 text-gray-700' },
];
