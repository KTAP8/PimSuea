import type { ComponentProps } from 'react';
import { Input } from '@/components/ui/input';
import { useLanguage } from '@/i18n/LanguageContext';
import { cn } from '@/lib/utils';

const HINT = {
  th: 'เฉพาะเบอร์ไทย เพื่อให้ขนส่งติดต่อคุณได้',
  en: 'Thai numbers only, so the courier can call you',
};

/** Phone input with a fixed +66 label and a Thai-only hint. */
export function ThaiPhoneInput({ id, className, 'aria-describedby': describedBy, ...props }: ComponentProps<typeof Input> & { id: string }) {
  const { lang } = useLanguage();
  const hintId = `${id}-hint`;
  return (
    <div>
      <div className="relative">
        <span className="pointer-events-none absolute left-3 top-1/2 -translate-y-1/2 whitespace-nowrap border-r pr-2 text-sm text-muted-foreground">
          🇹🇭 +66
        </span>
        <Input id={id} type="tel" inputMode="tel" autoComplete="tel" placeholder="81 234 5678"
          aria-describedby={cn(hintId, describedBy)} className={cn(className, 'pl-[5.5rem]')} {...props} />
      </div>
      <p id={hintId} className="text-xs text-muted-foreground mt-1">{HINT[lang]}</p>
    </div>
  );
}
