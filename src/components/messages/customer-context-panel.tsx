"use client";

import { useState } from "react";
import { CalendarPlus, Loader2 } from "lucide-react";
import { BookingDetailSheet } from "@/components/bookings/booking-detail-sheet";
import { BookingFormDialog } from "@/components/bookings/booking-form-dialog";
import { Avatar, AvatarFallback, AvatarImage } from "@/components/ui/avatar";
import { Button } from "@/components/ui/button";
import { useInboxCustomerContext } from "@/hooks/use-customers";
import type { InboxCustomerBooking } from "@/lib/customers";
import { CustomerLabels } from "@/components/customers/customer-labels";

function date(value: string | null | undefined, timezone: string, withTime = false) {
  if (!value || Number.isNaN(new Date(value).getTime())) return "Not recorded";
  try {
    return new Intl.DateTimeFormat("en-GB", { timeZone: timezone, dateStyle: "medium", ...(withTime ? { timeStyle: "short" } : {}) }).format(new Date(value));
  } catch {
    return new Date(value).toLocaleDateString();
  }
}

function money(value: number, currency: string) {
  try { return new Intl.NumberFormat("en", { style: "currency", currency }).format(value); }
  catch { return `${currency} ${value.toLocaleString()}`; }
}

function photoUrl(value?: string | null) {
  try { const url = new URL(value || ""); return url.protocol === "https:" && !url.username && !url.password ? url.href : undefined; }
  catch { return undefined; }
}

function Row({ label, value }: { label: string; value: string | number }) {
  return <div className="flex justify-between gap-3 text-sm"><dt className="text-muted-foreground">{label}</dt><dd className="min-w-0 break-words text-right">{value}</dd></div>;
}

function BookingCard({ booking, timezone, onSelect }: { booking: InboxCustomerBooking; timezone: string; onSelect: (id: string) => void }) {
  return <button type="button" onClick={() => onSelect(booking._id)} className="w-full rounded-lg border p-3 text-left text-sm hover:bg-muted/50">
    <span className="block font-medium">{booking.serviceName}</span>
    <span className="mt-1 block text-xs text-muted-foreground">{date(booking.scheduledAt, timezone, true)}{booking.staffName ? ` · ${booking.staffName}` : ""}</span>
    <span className="mt-1 block text-xs capitalize text-muted-foreground">{booking.status.replaceAll("_", " ")} · {booking.paymentStatus.replaceAll("_", " ")}</span>
  </button>;
}

export function CustomerContextPanel({ customerId }: { customerId: string }) {
  const { data, isLoading, isError, refetch } = useInboxCustomerContext(customerId);
  const [bookingOpen, setBookingOpen] = useState(false);
  const [bookingId, setBookingId] = useState<string | null>(null);
  if (isLoading) return <div className="grid min-h-40 place-items-center"><Loader2 className="size-5 animate-spin text-muted-foreground" /></div>;
  if (isError || !data) return <div className="p-4 text-sm"><p>Customer details could not be loaded.</p><Button variant="outline" size="sm" className="mt-3" onClick={() => void refetch()}>Try again</Button></div>;
  const { customer, timezone, currency, upcomingBooking, recentBookings } = data;
  const photo = photoUrl(customer.photoUrl);
  const initials = customer.name.split(/\s+/).filter(Boolean).slice(0, 2).map((part) => part[0]).join("").toUpperCase() || "C";
  const whatsappConsent = customer.optedOut ? "Opted out" : customer.whatsappOptIn ? "Opted in" : "Not opted in";
  return <div className="space-y-5 p-4">
    <div className="flex items-center gap-3">
      <Avatar className="size-14"><AvatarImage src={photo} referrerPolicy="no-referrer" alt={customer.name} /><AvatarFallback>{initials}</AvatarFallback></Avatar>
      <div className="min-w-0"><h2 className="break-words font-semibold">{customer.name}</h2><p className="text-xs text-muted-foreground capitalize">{customer.status} · {customer.source.replaceAll("_", " ")}</p>{!photo && <p className="mt-1 text-xs text-muted-foreground">No photo available</p>}</div>
    </div>
    <CustomerLabels customerId={customer._id} labelIds={customer.labelIds} />
    <section className="space-y-2"><h3 className="text-sm font-semibold">Contact & consent</h3><dl className="space-y-2">
      <Row label="Phone" value={customer.phone || "Not recorded"} /><Row label="WhatsApp" value={customer.whatsappNumber || "Not recorded"} /><Row label="Email" value={customer.email || "Not recorded"} />
      <Row label="WhatsApp consent" value={whatsappConsent} /><Row label="Data consent" value={customer.consentGiven ? "Given" : "Not recorded"} />
      {customer.whatsappOptInSource && <Row label="Consent source" value={customer.whatsappOptInSource.replaceAll("_", " ")} />}{customer.whatsappOptInAt && <Row label="Consent date" value={date(customer.whatsappOptInAt, timezone)} />}
    </dl></section>
    <section className="space-y-2 border-t pt-4"><h3 className="text-sm font-semibold">Customer history</h3><dl className="space-y-2">
      <Row label="Last visit" value={date(customer.lastVisit, timezone)} /><Row label="Visits" value={customer.totalVisits ?? 0} /><Row label="Appointments" value={customer.totalAppointments ?? 0} /><Row label="Total spent" value={money(customer.totalSpent ?? 0, currency)} /><Row label="Customer since" value={date(customer.createdAt, timezone)} />
      {customer.tags?.length > 0 && <Row label="Tags" value={customer.tags.join(", ").replaceAll("_", " ")} />}
    </dl>{customer.notes && <p className="whitespace-pre-wrap break-words text-sm"><span className="text-muted-foreground">Notes: </span>{customer.notes}</p>}</section>
    <section className="space-y-2 border-t pt-4"><div className="flex items-center justify-between gap-2"><h3 className="text-sm font-semibold">Bookings</h3><Button type="button" size="sm" variant="outline" onClick={() => setBookingOpen(true)}><CalendarPlus className="size-4" /> New</Button></div>
      <p className="text-xs font-medium text-muted-foreground">Upcoming</p>{upcomingBooking ? <BookingCard booking={upcomingBooking} timezone={timezone} onSelect={setBookingId} /> : <p className="text-sm text-muted-foreground">No upcoming booking.</p>}
      <p className="pt-2 text-xs font-medium text-muted-foreground">Recent history</p>{recentBookings.length ? recentBookings.map((booking) => <BookingCard key={booking._id} booking={booking} timezone={timezone} onSelect={setBookingId} />) : <p className="text-sm text-muted-foreground">No past bookings.</p>}
    </section>
    <BookingFormDialog open={bookingOpen} onOpenChange={setBookingOpen} defaultCustomer={{ id: customer._id, label: `${customer.name} · ${customer.phone}` }} />
    <BookingDetailSheet bookingId={bookingId} onOpenChange={(open) => { if (!open) setBookingId(null); }} />
  </div>;
}
