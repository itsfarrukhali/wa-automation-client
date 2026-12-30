"use client";
import { ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DropdownMenu, DropdownMenuTrigger, DropdownMenuContent, DropdownMenuRadioGroup, DropdownMenuRadioItem } from "@/components/ui/dropdown-menu";
import { cn } from "@/lib/utils";
export function ChoiceMenu({ value, onChange, options, label, disabled, className }: { value: string; onChange: (value: string) => void; options: { value: string; label: string; disabled?: boolean }[]; label: string; disabled?: boolean; className?: string }) {
  return <DropdownMenu><DropdownMenuTrigger asChild><Button type="button" variant="outline" disabled={disabled} aria-label={label} className={cn("h-9 min-w-0 justify-between gap-2 font-normal", className)}><span className="truncate">{options.find((option) => option.value === value)?.label || label}</span><ChevronDown className="size-3.5 shrink-0 opacity-50" /></Button></DropdownMenuTrigger><DropdownMenuContent align="start" className="max-h-72 bg-white text-foreground shadow-xl min-w-[var(--radix-dropdown-menu-trigger-width)] overflow-y-auto"><DropdownMenuRadioGroup value={value} onValueChange={onChange}>{options.map((option) => <DropdownMenuRadioItem key={option.value} value={option.value} disabled={option.disabled}>{option.label}</DropdownMenuRadioItem>)}</DropdownMenuRadioGroup></DropdownMenuContent></DropdownMenu>;
}
