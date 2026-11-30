'use client';
import Image from 'next/image';
import { useEffect, useMemo, useState, useCallback } from 'react';
import {
  Plane,
  LayoutDashboard,
  Ticket,
  Users,
  Wallet,
  ChartNoAxesCombined,
  TrendingUp,
  SlidersHorizontal,
  Files,
  Settings,
  Search,
  Plus,
  Upload,
  ArrowUpRight,
  ArrowRight,
  Download,
  CalendarDays,
  Sun,
  Moon,
  Menu,
  ShieldCheck,
  Sparkles,
  IndianRupee,
  Clock,
  Check,
  FileText,
  FolderOpen,
  Trash2,
  Mail,
  Phone,
} from 'lucide-react';
import { Toaster, toast } from 'sonner';
import type { Booking, Transaction } from '@/lib/model';
import type { BookingInput } from '@/lib/validation';
import { transactionSchema } from '@/lib/validation';
import { defaultBranding, desktop } from '@/lib/desktop';
import { financials, inr, csv, D, validateTransaction } from '@/lib/finance';
import { totals, monthly, ranked, customers } from '@/lib/analytics';
import { journeyRoute } from '@/lib/journey';
import {
  dateBasisLabel,
  dateInRange,
  localDay,
  nextDeparture,
  reportDay,
  validRangeDay,
  type DateBasis,
} from '@/lib/report-dates';
import { BookingForm } from './booking-form';
import { Card, Kpi, Badge, Modal, Field, Empty } from './ui';
import { TrendChart } from './charts';
import { Intelligence, Forecasting, Simulator } from './intelligence';
import { ReportAppearance } from './report-appearance';
import { ParserPackSettings } from './parser-pack-settings';
const navigation = [
  { id: 'dashboard', label: 'Overview', icon: LayoutDashboard },
  { id: 'bookings', label: 'Bookings', icon: Ticket },
  { id: 'customers', label: 'Customers', icon: Users },
  { id: 'financials', label: 'Financials', icon: Wallet },
  { id: 'analytics', label: 'Analytics & insights', icon: ChartNoAxesCombined },
  { id: 'forecasting', label: 'Forecasting', icon: TrendingUp },
  { id: 'simulator', label: 'What-if simulator', icon: SlidersHorizontal },
  { id: 'documents', label: 'Documents', icon: Files },
  { id: 'settings', label: 'Settings', icon: Settings },
];
const titles: Record<string, [string, string]> = {
  dashboard: [
    'Your business, in focus.',
    'A clear view of your agency. A confident start to your day.',
  ],
  bookings: ['Every journey starts here.', 'Manage the details. Keep your travellers moving.'],
  customers: ['Know your travellers.', 'Build lasting relationships, one journey at a time.'],
  financials: [
    'A healthier bottom line.',
    'Track charges, costs, receipts and refunds with confidence.',
  ],
  analytics: [
    'Find the story in your data.',
    'Understand what works, what changes and where to look next.',
  ],
  forecasting: ['Plan your next chapter.', 'Evaluated baselines. Transparent assumptions.'],
  simulator: ['What if you could see ahead?', 'Turn a business idea into a measurable scenario.'],
  documents: [
    'All the details, together.',
    'Review ticket PDFs and turn their details into bookings.',
  ],
  settings: ['Make this workspace yours.', 'Choose a ticket folder and back up your records.'],
};
function download(name: string, text: string) {
  const url = URL.createObjectURL(new Blob([text], { type: 'text/csv;charset=utf-8' })),
    a = document.createElement('a');
  a.href = url;
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}
function dateLabel(v: string) {
  return new Date(v.slice(0, 10) + 'T12:00:00Z').toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
    timeZone: 'UTC',
  });
}
export function Workspace() {
  const today = localDay();
  const [view, setView] = useState('dashboard'),
    [bookings, setBookings] = useState<Booking[]>([]),
    [loading, setLoading] = useState(true),
    [loadError, setLoadError] = useState(''),
    [dark, setDark] = useState(false),
    [mobile, setMobile] = useState(false),
    [query, setQuery] = useState(''),
    [start, setStart] = useState(''),
    [end, setEnd] = useState(''),
    [status, setStatus] = useState('all'),
    [airline, setAirline] = useState('all'),
    [destination, setDestination] = useState('all'),
    [basis, setBasis] = useState<DateBasis>('booking'),
    [exportFormat, setExportFormat] = useState<'pdf' | 'csv'>('pdf'),
    [exporting, setExporting] = useState(false),
    [branding, setBranding] = useState(defaultBranding),
    [filterOpen, setFilterOpen] = useState(false),
    [form, setForm] = useState<{
      existing?: Booking;
      upload: boolean;
    } | null>(null),
    [selected, setSelected] = useState<string | null>(null),
    [payment, setPayment] = useState<Booking | null>(null),
    [customer, setCustomer] = useState<string | null>(null),
    [confirm, setConfirm] = useState(false),
    [sort, setSort] = useState('date'),
    [page, setPage] = useState(1),
    [saving, setSaving] = useState(false),
    [ticketFolder, setTicketFolder] = useState(''),
    [fileAction, setFileAction] = useState(false);
  const navigate = (id: string) => {
    setView(id);
    setSort('date');
    setPage(1);
    setMobile(false);
    history.replaceState(null, '', '?view=' + id);
  };
  const load = useCallback(async () => {
    setLoading(true);
    setLoadError('');
    try {
      const bridge = desktop();
      const [records, folder, appearance] = await Promise.all([
        bridge.load(),
        bridge.getTicketFolder(),
        bridge.getBranding(),
      ]);
      setBookings(records);
      setTicketFolder(folder);
      setBranding(appearance);
    } catch (e) {
      setLoadError(e instanceof Error ? e.message : 'Could not load records');
    } finally {
      setLoading(false);
    }
  }, []);
  useEffect(() => {
    const v = new URLSearchParams(location.search).get('view');
    if (v && navigation.some((n) => n.id === v)) setView(v);
    setDark(localStorage.getItem('traveliq-theme') === 'dark');
    void load();
  }, [load]);
  useEffect(() => {
    document.documentElement.dataset.theme = dark ? 'dark' : 'light';
    localStorage.setItem('traveliq-theme', dark ? 'dark' : 'light');
  }, [dark]);
  async function persist(next: Booking[], attachment?: { file: File; bookingId: string }) {
    if (loadError || loading) throw new Error('Load the workspace before saving changes.');
    const ticket = attachment
      ? { bookingId: attachment.bookingId, bytes: await attachment.file.arrayBuffer() }
      : undefined;
    await desktop().save(next, ticket);
    setBookings(next);
  }
  async function chooseTicketFolder() {
    setFileAction(true);
    try {
      const folder = await desktop().chooseTicketFolder();
      setTicketFolder(folder);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not select a ticket folder.');
    } finally {
      setFileAction(false);
    }
  }
  async function manageBackup(action: 'backup' | 'restore') {
    setFileAction(true);
    try {
      if (!(await desktop()[action]())) return;
      if (action === 'restore') {
        setSelected(null);
        setPayment(null);
        setCustomer(null);
        setPage(1);
        await load();
        toast.success('Backup restored.');
      } else {
        toast.success('Booking backup saved.');
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Could not complete the backup operation.');
    } finally {
      setFileAction(false);
    }
  }
  const current = selected ? bookings.find((b) => b.id === selected) : undefined;
  const reportBookings = useMemo(() => bookings.filter((b) => !b.archived), [bookings]);
  const filtered = useMemo(
    () =>
      reportBookings.filter((b) => {
        return (
          dateInRange(reportDay(b, basis), start, end) &&
          (status === 'all' || b.status === status) &&
          (airline === 'all' || b.segments.some((s) => s.airline === airline)) &&
          (destination === 'all' || journeyRoute(b).destination === destination) &&
          (!query ||
            [
              b.customerName,
              b.pnr,
              b.id,
              ...b.segments.flatMap((s) => [s.airline, s.origin, s.destination, s.flightNumber]),
            ]
              .join(' ')
              .toLowerCase()
              .includes(query.toLowerCase()))
        );
      }),
    [reportBookings, basis, start, end, status, airline, destination, query],
  );
  const active = filtered,
    summary = totals(filtered),
    trend = monthly(filtered, basis).slice(-12),
    destinations = ranked(filtered, (b) => journeyRoute(b).destination || '—').sort(
      (a, b) => b.bookings - a.bookings,
    ),
    allCustomers = customers(reportBookings, today),
    visibleCustomers = customers(filtered, today),
    upcoming = filtered
      .flatMap((booking) => {
        if (booking.status !== 'confirmed') return [];
        const segment = nextDeparture(booking, today);
        return segment
          ? [
              {
                booking,
                segment,
                route: segment === booking.segments[0] ? journeyRoute(booking) : segment,
              },
            ]
          : [];
      })
      .sort((a, b) => a.segment.departure.localeCompare(b.segment.departure));
  const sorted = [...active].sort((a, b) =>
    sort === 'name'
      ? a.customerName.localeCompare(b.customerName)
      : sort === 'revenue'
        ? financials(b).revenue.comparedTo(financials(a).revenue)
        : sort === 'departure'
          ? (a.segments[0]?.departure || '').localeCompare(b.segments[0]?.departure || '')
          : reportDay(b, sort === 'booked' ? 'booking' : basis).localeCompare(
              reportDay(a, sort === 'booked' ? 'booking' : basis),
            ),
  );
  async function save(data: BookingInput, id?: string, file?: File) {
    if (file && !ticketFolder) {
      throw new Error('Choose a ticket folder below before saving the booking.');
    }
    let saved: Booking;
    {
      const old = id ? bookings.find((b) => b.id === id) : undefined,
        match = bookings.find(
          (b) =>
            b.customerName.trim().toLowerCase() === data.customerName.trim().toLowerCase() &&
            b.phone.replace(/\D/g, '') === data.phone.replace(/\D/g, ''),
        );
      saved = {
        ...data,
        id: id || crypto.randomUUID(),
        customerId: match?.customerId || crypto.randomUUID(),
        agencyCost: D(data.agencyCost).toFixed(2),
        customerCharged: D(data.customerCharged).toFixed(2),
        transactions: old?.transactions || [],
        archived: false,
        version: (old?.version || 0) + 1,
        createdAt: old?.createdAt || new Date().toISOString(),
      };
    }
    const next = id ? bookings.map((b) => (b.id === id ? saved : b)) : [...bookings, saved];
    await persist(next, file ? { file, bookingId: saved.id } : undefined);
    toast.success(
      file ? 'Booking and ticket PDF saved' : id ? 'Booking updated' : 'Booking created',
    );
  }
  async function exportRows() {
    if (!sorted.length || exporting) return;
    if (exportFormat === 'pdf') {
      setExporting(true);
      try {
        const saved = await desktop().exportBookingPdf({
          basis,
          start,
          end,
          rows: sorted.map((booking) => {
            const f = financials(booking);
            return {
              customer: booking.customerName,
              bookedOn: booking.bookedOn,
              departure: reportDay(booking, 'departure'),
              airline: booking.segments[0]?.airline || '',
              charge: f.revenue.toFixed(2),
              profit: f.profit.toFixed(2),
              outstanding: f.outstanding.toFixed(2),
            };
          }),
        });
        if (saved) toast.success('Booking report PDF saved');
      } catch (error) {
        toast.error(error instanceof Error ? error.message : 'Could not save the PDF.');
      } finally {
        setExporting(false);
      }
      return;
    }
    download(
      'traveliq-bookings.csv',
      csv(
        sorted.map((b) => {
          const f = financials(b);
          return {
            booking_id: b.id,
            customer: b.customerName,
            pnr: b.pnr,
            booked_on: b.bookedOn,
            departure: b.segments[0]?.departure,
            airline: b.segments[0]?.airline,
            origin: journeyRoute(b).origin,
            destination: journeyRoute(b).destination,
            via: journeyRoute(b).via.join(' / '),
            status: b.status,
            currency: b.currency,
            original_charge: b.customerCharged,
            original_cost: b.agencyCost,
            adjusted_revenue: f.revenue.toFixed(2),
            adjusted_cost: f.cost.toFixed(2),
            gross_profit: f.profit.toFixed(2),
            gross_margin: f.margin.toFixed(2),
            payments: f.paid.toFixed(2),
            refunds: f.refunds.toFixed(2),
            outstanding: f.outstanding.toFixed(2),
            customer_credit: f.credit.toFixed(2),
            archived: b.archived,
          };
        }),
      ),
    );
    toast.success('Booking report downloaded');
  }
  async function transact(t: Omit<Transaction, 'id'>) {
    if (!payment) return;
    const next = {
      ...payment,
      transactions: [...payment.transactions, { ...t, id: crypto.randomUUID() }],
      version: payment.version + 1,
    };
    validateTransaction(payment, next.transactions.at(-1)!);
    const updated = next;
    await persist(bookings.map((b) => (b.id === payment.id ? updated : b)));
    setPayment(null);
    toast.success('Financial transaction recorded');
  }
  async function confirmAction() {
    setSaving(true);
    try {
      if (current) {
        await persist(bookings.filter((b) => b.id !== current.id));
        setSelected(null);
        setPage(1);
        toast.success('Booking deleted. Reports have been updated.');
      }
      setConfirm(false);
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Unable to complete action');
    } finally {
      setSaving(false);
    }
  }
  const bookingTable = (rows: Booking[], compact = false) => (
    <div className="table-scroll">
      <table>
        <thead>
          <tr>
            <th>
              <button className="table-sort" onClick={() => setSort('name')}>
                Traveller
              </button>
            </th>
            <th>Route / airline</th>
            {!compact && (
              <th>
                <button className="table-sort" onClick={() => setSort('booked')}>
                  Booked date
                </button>
              </th>
            )}
            <th>
              <button className="table-sort" onClick={() => setSort('departure')}>
                Departure
              </button>
            </th>
            <th>
              <button className="table-sort" onClick={() => setSort('revenue')}>
                Customer charged
              </button>
            </th>
            {!compact && <th>Gross profit</th>}
            <th>Status</th>
            <th />
          </tr>
        </thead>
        <tbody>
          {rows.map((b) => {
            const f = financials(b),
              s = b.segments[0],
              route = journeyRoute(b);
            return (
              <tr key={b.id}>
                <td>
                  <div className="person-cell">
                    <span className={'avatar avatar-' + (b.customerName.length % 4)}>
                      {b.customerName
                        .split(' ')
                        .map((n) => n[0])
                        .slice(0, 2)
                        .join('')}
                    </span>
                    <div>
                      <button className="table-link" onClick={() => setSelected(b.id)}>
                        {b.customerName}
                      </button>
                      <small>
                        {b.pnr || b.id.slice(0, 8)} · {b.passengers.length} traveller
                        {b.passengers.length > 1 ? 's' : ''}
                      </small>
                    </div>
                  </div>
                </td>
                <td>
                  <strong>
                    {route.origin} <span className="route-arrow">→</span> {route.destination}
                  </strong>
                  <small>
                    {s?.airline}
                    {b.segments.length > 1 ? ` · +${b.segments.length - 1} leg` : ''}
                  </small>
                  {route.via.length > 0 && <small>via {route.via.join(' · ')}</small>}
                  {route.hasMoreJourneys && <small>Return / additional journey included</small>}
                </td>
                {!compact && <td>{dateLabel(b.bookedOn)}</td>}
                <td>
                  {s ? dateLabel(s.departure) : '—'}
                  <small>{s?.departure.slice(11)} local</small>
                </td>
                <td className="money">
                  {inr(f.revenue)}
                  <small>{f.paymentStatus}</small>
                </td>
                {!compact && (
                  <td className={f.profit.lt(0) ? 'negative' : 'positive'}>
                    {inr(f.profit)}
                    <small>{f.margin.toFixed(1)}% margin</small>
                  </td>
                )}
                <td>
                  <Badge
                    tone={
                      b.status === 'confirmed'
                        ? 'mint'
                        : b.status === 'pending'
                          ? 'amber'
                          : 'neutral'
                    }
                  >
                    {b.status}
                  </Badge>
                </td>
                <td>
                  <button
                    className="icon-button"
                    aria-label={`Open booking ${b.pnr}`}
                    onClick={() => setSelected(b.id)}
                  >
                    <ArrowUpRight size={17} />
                  </button>
                </td>
              </tr>
            );
          })}
        </tbody>
      </table>
      {!rows.length && <Empty />}
    </div>
  );
  return (
    <div className="app-shell">
      <Toaster position="bottom-right" richColors />
      {mobile && (
        <button
          className="sidebar-shade"
          aria-label="Close navigation"
          onClick={() => setMobile(false)}
        />
      )}
      <aside className={'sidebar ' + (mobile ? 'open' : '')}>
        <button
          type="button"
          className="brand"
          aria-label="TravelIQ home"
          onClick={() => navigate('dashboard')}
        >
          {branding.logo ? (
            <Image
              unoptimized
              src={branding.logo}
              width={43}
              height={35}
              alt=""
              className="sidebar-logo"
            />
          ) : (
            <span className="brand-mark">
              <Plane size={23} />
            </span>
          )}
          Travel<span>IQ</span>
          <span className="brand-dot" />
        </button>
        <div className="workspace-switch">
          <div className="workspace-avatar">T</div>
          <div>
            <strong>Agency workspace</strong>
            <small>Saved on this computer</small>
          </div>
        </div>
        <p className="nav-label">WORKSPACE</p>
        <nav>
          {navigation.map((n, i) => (
            <div key={n.id}>
              {i === 4 && <p className="nav-label">INTELLIGENCE</p>}
              {i === 7 && <div className="nav-divider" />}
              <button
                aria-label={n.label}
                className={'nav-item ' + (view === n.id ? 'active' : '')}
                onClick={() => navigate(n.id)}
              >
                <n.icon size={18} />
                <span>{n.label}</span>
                {n.id === 'analytics' && <span className="new-pill">NEW</span>}
              </button>
            </div>
          ))}
        </nav>
        <div className="sidebar-bottom">
          <div className="insight-card">
            <Sparkles size={19} />
            <strong>A little insight goes a long way.</strong>
            <p>Find the patterns behind your best journeys.</p>
            <button onClick={() => navigate('analytics')}>
              Explore intelligence <ArrowRight size={14} />
            </button>
          </div>
          <div className="user-card">
            <span className="user-avatar">T</span>
            <div>
              <strong>TravelIQ Desktop</strong>
              <small>Offline workspace</small>
            </div>
            <ShieldCheck size={16} />
          </div>
        </div>
      </aside>
      <div className="main-shell">
        <header className="topbar">
          <div className="breadcrumb">
            <button
              className="icon-button mobile-menu"
              aria-label="Open navigation"
              onClick={() => setMobile(true)}
            >
              <Menu size={20} />
            </button>
            <span>Workspace</span>
            <span>/</span>
            <strong>{navigation.find((n) => n.id === view)?.label}</strong>
          </div>
          <div className="top-actions">
            <span className="mode-pill">
              <span />
              Offline
            </span>
            <button
              className="icon-button"
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              onClick={() => setDark(!dark)}
            >
              {dark ? <Sun size={18} /> : <Moon size={18} />}
            </button>

            <span className="top-avatar">T</span>
          </div>
        </header>
        <main>
          <div className="page-heading">
            <div>
              <div className="eyebrow">
                {view === 'dashboard'
                  ? 'THE BIG PICTURE'
                  : navigation.find((n) => n.id === view)?.label.toUpperCase()}
              </div>
              <h1>{titles[view]?.[0]}</h1>
              <p>{titles[view]?.[1]}</p>
            </div>
            <div className="heading-actions">
              <button
                disabled={loading || !!loadError || fileAction}
                onClick={() => setForm({ upload: true })}
              >
                <Upload size={16} />
                Import ticket
              </button>
              <button
                className="primary"
                disabled={loading || !!loadError || fileAction}
                onClick={() => setForm({ upload: false })}
              >
                <Plus size={17} />
                New booking
              </button>
            </div>
          </div>
          {[
            'dashboard',
            'bookings',
            'customers',
            'financials',
            'analytics',
            'forecasting',
          ].includes(view) && (
            <>
              <div className="filter-bar">
                <div className="date-filter">
                  <CalendarDays size={16} />
                  <input
                    aria-label={`Start date (${dateBasisLabel[basis]})`}
                    type="date"
                    max="9999-12-31"
                    value={start}
                    onChange={(e) => {
                      if (!validRangeDay(e.target.value)) return;
                      setStart(e.target.value);
                      setPage(1);
                    }}
                  />
                  <span>—</span>
                  <input
                    aria-label={`End date (${dateBasisLabel[basis]})`}
                    type="date"
                    max="9999-12-31"
                    value={end}
                    onChange={(e) => {
                      if (!validRangeDay(e.target.value)) return;
                      setEnd(e.target.value);
                      setPage(1);
                    }}
                  />
                </div>
                <select
                  aria-label="Reporting date basis"
                  value={basis}
                  onChange={(e) => {
                    setBasis(e.target.value as DateBasis);
                    setSort('date');
                    setPage(1);
                  }}
                >
                  <option value="booking">{dateBasisLabel.booking}</option>
                  <option value="departure">{dateBasisLabel.departure}</option>
                </select>
                <button
                  className={filterOpen ? 'selected-button' : ''}
                  onClick={() => setFilterOpen(!filterOpen)}
                >
                  <SlidersHorizontal size={15} />
                  Filters
                  {status !== 'all' || airline !== 'all' || destination !== 'all' ? ' •' : ''}
                </button>
                <div className="export-controls">
                  <button
                    type="button"
                    onClick={() => void exportRows()}
                    disabled={!filtered.length || exporting || loading || !!loadError}
                  >
                    <Download size={15} />
                    {exporting ? 'Saving PDF…' : `Export ${exportFormat.toUpperCase()}`}
                  </button>
                  <select
                    aria-label="Export format"
                    value={exportFormat}
                    disabled={exporting}
                    onChange={(e) => setExportFormat(e.target.value === 'csv' ? 'csv' : 'pdf')}
                  >
                    <option value="pdf">PDF</option>
                    <option value="csv">CSV</option>
                  </select>
                </div>
              </div>
              {filterOpen && (
                <div className="expanded-filters">
                  <Field label="Booking status">
                    <select
                      value={status}
                      onChange={(e) => {
                        setStatus(e.target.value);
                        setPage(1);
                      }}
                    >
                      {['all', 'pending', 'confirmed', 'cancelled', 'refunded'].map((s) => (
                        <option key={s} value={s}>
                          {s === 'all' ? 'All statuses' : s}
                        </option>
                      ))}
                    </select>
                  </Field>
                  <Field label="Airline">
                    <select
                      value={airline}
                      onChange={(e) => {
                        setAirline(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="all">All airlines</option>
                      {[...new Set(bookings.flatMap((b) => b.segments.map((s) => s.airline)))]
                        .sort()
                        .map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                    </select>
                  </Field>
                  <Field label="Destination">
                    <select
                      value={destination}
                      onChange={(e) => {
                        setDestination(e.target.value);
                        setPage(1);
                      }}
                    >
                      <option value="all">All destinations</option>
                      {[...new Set(reportBookings.map((b) => journeyRoute(b).destination))]
                        .filter(Boolean)
                        .sort()
                        .map((s) => (
                          <option key={s}>{s}</option>
                        ))}
                    </select>
                  </Field>
                  <button
                    onClick={() => {
                      setStatus('all');
                      setAirline('all');
                      setDestination('all');
                      setStart('');
                      setEnd('');
                      setQuery('');
                      setPage(1);
                    }}
                  >
                    Clear filters
                  </button>
                </div>
              )}
              {start && end && start > end && (
                <p className="error">Start date must be before end date.</p>
              )}
            </>
          )}
          {loading ? (
            <Card>
              <div className="empty">
                <div className="loader" />
                <p>Loading your workspace…</p>
              </div>
            </Card>
          ) : loadError ? (
            <Card>
              <Empty text={loadError} />
              <button onClick={() => void load()}>Retry loading</button>
            </Card>
          ) : (
            <>
              {view === 'dashboard' && (
                <>
                  <div className="kpi-grid">
                    <Kpi
                      label="Total revenue"
                      value={inr(summary.revenue)}
                      sub="Charges, including adjustments"
                      icon={<IndianRupee size={19} />}
                    />
                    <Kpi
                      label="Gross profit"
                      value={inr(summary.profit)}
                      sub={`${summary.margin.toFixed(1)}% gross profit margin`}
                      icon={<TrendingUp size={19} />}
                      accent
                    />
                    <Kpi
                      label="Total bookings"
                      value={summary.bookings.toLocaleString('en-IN')}
                      sub={`${filtered.reduce((n, b) => n + b.passengers.length, 0)} travellers booked`}
                      icon={<Ticket size={19} />}
                    />
                    <Kpi
                      label="Outstanding payments"
                      value={inr(summary.outstanding)}
                      sub={`${filtered.filter((b) => financials(b).outstanding.gt(0)).length} bookings awaiting payment`}
                      icon={<Clock size={19} />}
                    />
                  </div>
                  <div className="dashboard-charts">
                    <Card
                      title="Business performance"
                      subtitle={`Revenue & gross profit · ${dateBasisLabel[basis]} · last 12 displayed months`}
                      action={
                        <div className="chart-key">
                          <span>Revenue</span>
                          <span>Gross profit</span>
                        </div>
                      }
                    >
                      {trend.length ? <TrendChart data={trend} /> : <Empty />}
                      <div className="chart-footer">
                        <span>
                          Total agency costs <strong>{inr(summary.cost)}</strong>
                        </span>
                        <span>
                          Customer credits <strong>{inr(summary.credit)}</strong>
                        </span>
                        <span className="subtle">INR · gross, before overheads</span>
                      </div>
                    </Card>
                    <Card
                      title="Where the world takes you"
                      subtitle="Most booked destinations"
                      action={<Plane size={18} className="subtle" />}
                    >
                      <div className="destination-list">
                        {destinations.slice(0, 5).map((d, i) => (
                          <div className="destination-item" key={d.name}>
                            <div>
                              <span className="destination-icon">
                                {['◈', '⌁', '◇', '◎', '▧'][i]}
                              </span>
                              <span>
                                <strong>
                                  {(
                                    {
                                      DXB: 'Dubai',
                                      SIN: 'Singapore',
                                      GOI: 'Goa',
                                      DEL: 'New Delhi',
                                      BKK: 'Bangkok',
                                      CMB: 'Colombo',
                                      LHR: 'London',
                                    } as Record<string, string>
                                  )[d.name] || d.name}
                                </strong>
                                <small>{d.name}</small>
                              </span>
                              <b>
                                {d.bookings}
                                <small>bookings</small>
                              </b>
                            </div>
                            <div className="progress-track">
                              <span
                                style={{
                                  width: `${(d.bookings / (destinations[0]?.bookings || 1)) * 100}%`,
                                }}
                              />
                            </div>
                          </div>
                        ))}
                        {!destinations.length && <Empty />}
                      </div>
                      <button className="card-bottom-link" onClick={() => navigate('analytics')}>
                        Explore route insights
                        <ArrowRight size={15} />
                      </button>
                    </Card>
                  </div>
                  <div className="dashboard-lower">
                    <Card
                      title="Recent bookings"
                      subtitle="The latest journeys on your books"
                      action={
                        <button className="text-button" onClick={() => navigate('bookings')}>
                          View all <ArrowRight size={14} />
                        </button>
                      }
                    >
                      {bookingTable(sorted.slice(0, 5), true)}
                    </Card>
                    <Card
                      title="Taking off soon"
                      subtitle={`${upcoming.length} upcoming confirmed journeys · selected bookings`}
                    >
                      <div className="journey-list">
                        {upcoming.slice(0, 3).map(({ booking, segment, route }) => (
                          <button key={booking.id} onClick={() => setSelected(booking.id)}>
                            <span className="journey-date">
                              <strong>{segment.departure.slice(8, 10)}</strong>
                              <small>
                                {new Date(segment.departure).toLocaleDateString('en-IN', {
                                  month: 'short',
                                })}
                              </small>
                            </span>
                            <span>
                              <strong>
                                {route.origin}
                                <span> → </span>
                                {route.destination}
                              </strong>
                              <small>{booking.customerName}</small>
                              <small>
                                {segment.flightNumber} · {segment.departure.slice(11)}
                              </small>
                            </span>
                            <Plane size={17} />
                          </button>
                        ))}
                        {!upcoming.length && <Empty text="No upcoming confirmed journeys." />}
                      </div>
                      <div className="journey-note">
                        <span className="green-dot" />
                        All flight times are local
                      </div>
                    </Card>
                  </div>
                  <p className="footnote">
                    Reports exclude deleted and previously archived bookings. Cancellation status
                    alone does not change revenue: record a charge/cost adjustment and any cash
                    refund separately.
                  </p>
                </>
              )}
              {view === 'bookings' && (
                <Card
                  title="Your bookings"
                  subtitle={`${active.length} active records in this view`}
                  action={
                    <div className="search-box">
                      <Search size={16} />
                      <input
                        aria-label="Search bookings"
                        placeholder="Name, PNR, airline, destination…"
                        value={query}
                        onChange={(e) => {
                          setQuery(e.target.value);
                          setPage(1);
                        }}
                      />
                    </div>
                  }
                >
                  {bookingTable(sorted.slice((page - 1) * 20, page * 20))}
                  <div className="pagination">
                    <span>
                      Page {page} of {Math.max(1, Math.ceil(sorted.length / 20))} · sorted by{' '}
                      {sort === 'date'
                        ? dateBasisLabel[basis].toLowerCase()
                        : sort === 'booked'
                          ? 'booked date'
                          : sort}
                    </span>
                    <div>
                      <button disabled={page <= 1} onClick={() => setPage(page - 1)}>
                        Previous
                      </button>
                      <button
                        disabled={page * 20 >= sorted.length}
                        onClick={() => setPage(page + 1)}
                      >
                        Next
                      </button>
                    </div>
                  </div>
                </Card>
              )}
              {view === 'customers' && (
                <Card
                  title="The people behind the journeys"
                  subtitle={`${visibleCustomers.length} customers · metrics follow the selected booking cohort`}
                  action={
                    <div className="search-box">
                      <Search size={16} />
                      <input
                        aria-label="Search customers"
                        placeholder="Search customer name…"
                        value={query}
                        onChange={(e) => setQuery(e.target.value)}
                      />
                    </div>
                  }
                >
                  <div className="table-scroll">
                    <table>
                      <thead>
                        <tr>
                          <th>Customer</th>
                          <th>Segment</th>
                          <th>Bookings</th>
                          <th>Total spending</th>
                          <th>Gross profit</th>
                          <th>Last booking</th>
                          <th />
                        </tr>
                      </thead>
                      <tbody>
                        {visibleCustomers.map((c) => (
                          <tr key={c.id}>
                            <td>
                              <button className="table-link" onClick={() => setCustomer(c.id)}>
                                {c.name}
                              </button>
                              <small>{c.phone}</small>
                            </td>
                            <td>
                              <Badge tone={c.segment === 'High value' ? 'mint' : 'neutral'}>
                                {c.segment}
                              </Badge>
                            </td>
                            <td>{c.bookings}</td>
                            <td>{inr(c.revenue)}</td>
                            <td>{inr(c.profit)}</td>
                            <td>{dateLabel(c.lastBooking)}</td>
                            <td>
                              <button
                                className="icon-button"
                                aria-label={`View customer ${c.name}`}
                                onClick={() => setCustomer(c.id)}
                              >
                                <ArrowUpRight size={16} />
                              </button>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                    {!visibleCustomers.length && <Empty />}
                  </div>
                </Card>
              )}
              {view === 'financials' && (
                <>
                  <div className="kpi-grid">
                    <Kpi
                      label="Agency costs"
                      value={inr(summary.cost)}
                      sub="Original costs plus adjustments"
                      icon={<Wallet size={18} />}
                    />
                    <Kpi
                      label="Gross profit"
                      value={inr(summary.profit)}
                      sub={`${summary.margin.toFixed(1)}% of adjusted charges`}
                      icon={<TrendingUp size={18} />}
                      accent
                    />
                    <Kpi
                      label="Net customer cash"
                      value={inr(summary.cash)}
                      sub="Payments received less cash refunds"
                      icon={<IndianRupee size={18} />}
                    />
                    <Kpi
                      label="Outstanding balance"
                      value={inr(summary.outstanding)}
                      sub={`${inr(summary.credit)} customer credit`}
                      icon={<Clock size={18} />}
                    />
                  </div>
                  <Card
                    title="Cash movement"
                    subtitle="Selected booking cohort · grouped by payment/refund date, across all transaction dates"
                  >
                    <TrendChart cash data={monthly(filtered, 'payment').slice(-12)} />
                  </Card>
                  <Card
                    title="Financial ledger"
                    subtitle="Amounts are immutable entries. Use an adjustment to correct a charge or agency cost."
                    action={
                      <button
                        onClick={() => {
                          download(
                            'traveliq-transactions.csv',
                            csv(
                              filtered.flatMap((b) =>
                                b.transactions.map((t) => ({
                                  booking_id: b.id,
                                  pnr: b.pnr,
                                  currency: b.currency,
                                  ...t,
                                })),
                              ),
                            ),
                          );
                          toast.success('Transaction ledger downloaded');
                        }}
                      >
                        <Download size={15} />
                        Export transactions
                      </button>
                    }
                  >
                    <div className="table-scroll">
                      <table>
                        <thead>
                          <tr>
                            <th>Booking / customer</th>
                            <th>{dateBasisLabel[basis]}</th>
                            <th>Revenue</th>
                            <th>Agency cost</th>
                            <th>Gross profit</th>
                            <th>Net cash</th>
                            <th>Outstanding / credit</th>
                            <th />
                          </tr>
                        </thead>
                        <tbody>
                          {[...filtered]
                            .sort((a, b) => reportDay(b, basis).localeCompare(reportDay(a, basis)))
                            .slice(0, 50)
                            .map((b) => {
                              const f = financials(b);
                              return (
                                <tr key={b.id}>
                                  <td>
                                    <button
                                      className="table-link"
                                      onClick={() => setSelected(b.id)}
                                    >
                                      {b.pnr || b.id.slice(0, 8)}
                                    </button>
                                    <small>{b.customerName}</small>
                                  </td>
                                  <td>
                                    {reportDay(b, basis) ? dateLabel(reportDay(b, basis)) : '—'}
                                  </td>
                                  <td>{inr(f.revenue)}</td>
                                  <td>{inr(f.cost)}</td>
                                  <td className={f.profit.lt(0) ? 'negative' : 'positive'}>
                                    {inr(f.profit)}
                                  </td>
                                  <td>{inr(f.cash)}</td>
                                  <td>
                                    {inr(f.outstanding)}
                                    <small>
                                      {f.credit.gt(0) ? inr(f.credit) + ' credit' : f.paymentStatus}
                                    </small>
                                  </td>
                                  <td>
                                    <button disabled={b.archived} onClick={() => setPayment(b)}>
                                      Record entry
                                    </button>
                                  </td>
                                </tr>
                              );
                            })}
                        </tbody>
                      </table>
                      {!filtered.length && <Empty />}
                    </div>
                    <p className="footnote">
                      Showing the latest {Math.min(filtered.length, 50)} of {filtered.length}{' '}
                      matching bookings. CSV includes every matching record.
                    </p>
                  </Card>
                </>
              )}
              {view === 'analytics' && (
                <Intelligence
                  bookings={filtered}
                  today={today}
                  onSelect={(b) => setSelected(b.id)}
                />
              )}
              {view === 'forecasting' && (
                <Forecasting
                  bookings={filtered}
                  today={today}
                  basis={basis}
                  start={start}
                  end={end}
                />
              )}
              {view === 'simulator' && <Simulator />}
              {view === 'documents' && (
                <Card title="Import a ticket" subtitle="Review and save a local PDF copy">
                  <div className="document-callout">
                    <FileText size={44} />
                    <h2>Turn a PDF into a booking</h2>
                    <p>
                      Select a ticket with selectable text, review the extracted details, and enter
                      your agency cost and customer charge. The app saves a copy of the original PDF
                      in the folder you choose.
                    </p>
                    <button className="primary" onClick={() => setForm({ upload: true })}>
                      <Upload size={16} />
                      Import a ticket
                    </button>
                    <button onClick={() => navigate('settings')}>
                      <FolderOpen size={16} />
                      Ticket folder settings
                    </button>
                  </div>
                </Card>
              )}
              {view === 'settings' && (
                <>
                  <div className="two-columns">
                    <Card
                      title="Workspace preferences"
                      subtitle="A few things to make the day easier"
                    >
                      <div className="setting-row">
                        <div>
                          <strong>Appearance</strong>
                          <small>{dark ? 'Dark' : 'Light'} mode</small>
                        </div>
                        <button onClick={() => setDark(!dark)}>
                          {dark ? <Sun size={16} /> : <Moon size={16} />}Switch theme
                        </button>
                      </div>
                      <div className="setting-row">
                        <div>
                          <strong>Currency</strong>
                          <small>All records store an explicit currency code.</small>
                        </div>
                        <Badge>INR · Indian rupee</Badge>
                      </div>
                      <div className="setting-row">
                        <div>
                          <strong>Flight times</strong>
                          <small>Local wall time as printed on the ticket.</small>
                        </div>
                        <Badge>Local time</Badge>
                      </div>
                    </Card>
                    <Card title="Ticket PDF folder" subtitle="Choose where new ticket copies go">
                      <div className="setting-row">
                        <div className="ticket-folder-value">
                          <strong>Current folder</strong>
                          <small>{ticketFolder || 'No folder selected yet'}</small>
                        </div>
                        <button disabled={fileAction} onClick={() => void chooseTicketFolder()}>
                          <FolderOpen size={16} />
                          Select folder
                        </button>
                      </div>
                      <div className="notice">
                        <ShieldCheck size={20} />
                        <span>
                          You can select a folder on an external drive. Changing this setting only
                          affects new copies. Bookings and reports stay on your computer.
                        </span>
                      </div>
                    </Card>
                  </div>
                  <ReportAppearance branding={branding} onSave={setBranding} />
                  <ParserPackSettings />
                  <Card title="Booking backups" subtitle="Keep a spare copy on a separate drive">
                    <div className="setting-row">
                      <div>
                        <strong>Back up your records</strong>
                        <small>
                          Ticket PDFs are separate. Copy your ticket folder to back them up.
                        </small>
                      </div>
                      <button disabled={fileAction} onClick={() => void manageBackup('backup')}>
                        <Download size={16} />
                        Save backup
                      </button>
                    </div>
                    <div className="setting-row">
                      <div>
                        <strong>Restore a backup</strong>
                        <small>Restoring replaces the bookings on this computer.</small>
                      </div>
                      <button disabled={fileAction} onClick={() => void manageBackup('restore')}>
                        Restore backup
                      </button>
                    </div>
                  </Card>
                  {bookings.some((b) => b.archived) && (
                    <Card
                      title="Previously archived bookings"
                      subtitle="Excluded from all reports. Open a booking to delete it permanently."
                    >
                      {bookingTable(bookings.filter((b) => b.archived))}
                    </Card>
                  )}

                  <Card
                    title="Accounting & reporting"
                    subtitle="Transparent definitions are part of good decisions"
                  >
                    <div className="definitions">
                      <p>
                        <strong>Gross profit</strong> = adjusted customer charge − adjusted agency
                        cost. It does not include salaries, rent, taxes or other operating expenses.
                      </p>
                      <p>
                        <strong>Cash balance</strong> = payments − cash refunds. A cash refund does
                        not itself change the booking charge; use a separate adjustment when the
                        price changes.
                      </p>
                      <p>
                        <strong>Booking reports</strong> group all current adjusted amounts by the
                        original booking date or first departure date. They are operational cohort
                        reports, not period-close statutory accounts.
                      </p>
                      <p>
                        <strong>Deletion</strong> Deleting a booking removes its passengers, flights
                        and financial entries from the workspace and reports. Ticket PDF copies
                        remain in their folder.
                      </p>
                    </div>
                  </Card>
                </>
              )}
            </>
          )}
          <footer className="page-footer">
            <span>
              <Plane size={13} />
              TravelIQ <span>·</span> A little clarity. A world of possibilities.
            </span>
            <span>
              Desktop edition · Offline
              <span className="green-dot" />
            </span>
          </footer>
        </main>
      </div>
      {form && (
        <BookingForm
          key={form.existing?.id || 'new'}
          existing={form.existing}
          all={bookings}
          today={today}
          upload={form.upload}
          ticketFolder={ticketFolder}
          choosingFolder={fileAction}
          onChooseFolder={chooseTicketFolder}
          onSave={save}
          onClose={() => setForm(null)}
        />
      )}
      {current && !form && !payment && (
        <Modal
          wide
          title={`${current.pnr || 'Booking'} · ${current.customerName}`}
          description={`Internal ID: ${current.id}`}
          onClose={() => setSelected(null)}
        >
          <div className="detail-body">
            <div className="detail-top">
              <Badge tone="mint">
                {current.status}
                {current.archived ? ' · archived' : ''}
              </Badge>
              <span>Booked {dateLabel(current.bookedOn)}</span>
              <span>{current.passengers.length} passenger(s)</span>
            </div>
            <div className="segment-cards">
              {current.segments.map((s, i) => (
                <div className="flight-detail" key={i}>
                  <div>
                    <small>
                      {s.airline} · {s.flightNumber}
                    </small>
                    <strong>
                      {s.origin}
                      <Plane size={20} />
                      {s.destination}
                    </strong>
                  </div>
                  <div>
                    <small>Departure · local time</small>
                    <b>{s.departure.replace('T', ' · ')}</b>
                  </div>
                  <div>
                    <small>Arrival · local time</small>
                    <b>{s.arrival ? s.arrival.replace('T', ' · ') : 'Not recorded'}</b>
                  </div>
                </div>
              ))}
            </div>
            <div className="detail-passengers">
              {current.passengers.map((p, i) => (
                <span key={i}>
                  <Users size={15} />
                  {p.name}
                  {p.ticketNumber && ' · ' + p.ticketNumber}
                </span>
              ))}
            </div>
            <div className="detail-metrics">
              {[
                ['Customer charged', financials(current).revenue],
                ['Agency cost', financials(current).cost],
                ['Gross profit', financials(current).profit],
                ['Outstanding', financials(current).outstanding],
              ].map(([label, value]) => (
                <div key={String(label)}>
                  <small>{String(label)}</small>
                  <strong>{inr(value as ReturnType<typeof D>)}</strong>
                </div>
              ))}
            </div>
            <div className="notice">
              Cancellation and refund statuses do not alter financial values. Record a charge/cost
              adjustment and any cash refund separately.
            </div>
            <h3>Transaction history</h3>
            <div className="table-scroll">
              <table>
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Entry</th>
                    <th>Amount</th>
                    <th>Cost adjustment</th>
                    <th>Reason</th>
                  </tr>
                </thead>
                <tbody>
                  {current.transactions.map((t) => (
                    <tr key={t.id}>
                      <td>{dateLabel(t.date)}</td>
                      <td>{t.type}</td>
                      <td>{inr(t.amount)}</td>
                      <td>{t.costAdjustment ? inr(t.costAdjustment) : '—'}</td>
                      <td>{t.note}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
              {!current.transactions.length && (
                <p className="footnote">No financial entries recorded yet.</p>
              )}
            </div>
            <div className="form-footer">
              <button className="danger" onClick={() => setConfirm(true)}>
                <Trash2 size={15} />
                Delete
              </button>
              <div className="spacer" />
              <button
                disabled={current.archived}
                onClick={() => setForm({ existing: current, upload: false })}
              >
                Edit booking
              </button>
              <button
                disabled={current.archived}
                className="primary"
                onClick={() => setPayment(current)}
              >
                Record financial entry
              </button>
            </div>
          </div>
        </Modal>
      )}
      {payment && (
        <TransactionForm
          booking={payment}
          today={today}
          onSave={transact}
          onClose={() => setPayment(null)}
        />
      )}
      {customer && (
        <Modal
          wide
          title={allCustomers.find((c) => c.id === customer)?.name || 'Customer'}
          description={`Bookings matching the current ${dateBasisLabel[basis].toLowerCase()} filter`}
          onClose={() => setCustomer(null)}
        >
          <div className="detail-body">
            <div className="customer-contact">
              <Phone size={16} />
              {allCustomers.find((c) => c.id === customer)?.phone}
              <Mail size={16} />
              {allCustomers.find((c) => c.id === customer)?.email || 'No email recorded'}
            </div>
            {bookingTable(
              filtered
                .filter((b) => b.customerId === customer)
                .sort((a, b) => reportDay(b, basis).localeCompare(reportDay(a, basis))),
              true,
            )}
          </div>
        </Modal>
      )}
      {confirm && (
        <Modal
          title="Delete this booking?"
          description="This permanently removes the booking and its financial entries from TravelIQ and its reports. Any saved ticket PDF stays in its folder."
          onClose={() => !saving && setConfirm(false)}
        >
          <div className="form-footer">
            <button disabled={saving} onClick={() => setConfirm(false)}>
              Cancel
            </button>
            <button className="primary" disabled={saving} onClick={() => void confirmAction()}>
              <Check size={16} />
              {saving ? 'Working…' : 'Delete booking'}
            </button>
          </div>
        </Modal>
      )}
    </div>
  );
}
function TransactionForm({
  booking,
  today,
  onSave,
  onClose,
}: {
  booking: Booking;
  today: string;
  onSave: (t: Omit<Transaction, 'id'>) => Promise<void>;
  onClose: () => void;
}) {
  const [type, setType] = useState<'payment' | 'refund' | 'adjustment'>('payment'),
    [busy, setBusy] = useState(false),
    [error, setError] = useState('');
  return (
    <Modal
      title="Record a financial entry"
      description={`${booking.pnr} · ${booking.customerName} · Outstanding ${inr(financials(booking).outstanding)}`}
      onClose={() => !busy && onClose()}
    >
      <form
        className="transaction-form"
        onSubmit={async (e) => {
          e.preventDefault();
          if (busy) return;
          setError('');
          const fd = new FormData(e.currentTarget),
            parsed = transactionSchema.safeParse({
              type,
              amount: fd.get('amount'),
              costAdjustment: type === 'adjustment' ? fd.get('costAdjustment') : undefined,
              date: fd.get('date'),
              note: fd.get('note'),
            });
          if (!parsed.success) {
            setError(parsed.error.issues.map((i) => i.message).join('; '));
            return;
          }
          setBusy(true);
          try {
            await onSave(parsed.data);
          } catch (e) {
            setError(e instanceof Error ? e.message : 'Unable to record entry');
          } finally {
            setBusy(false);
          }
        }}
      >
        <Field label="Entry type">
          <select value={type} onChange={(e) => setType(e.target.value as typeof type)}>
            <option value="payment">Payment received</option>
            <option value="refund">Cash refund</option>
            <option value="adjustment">Charge / cost adjustment</option>
          </select>
        </Field>
        <div className="form-grid">
          <Field label={type === 'adjustment' ? 'Change to customer charge (₹)' : 'Amount (₹)'}>
            <input
              name="amount"
              inputMode="decimal"
              required
              placeholder={type === 'adjustment' ? '-500.00' : '500.00'}
            />
          </Field>
          {type === 'adjustment' && (
            <Field label="Change to agency cost (₹)">
              <input name="costAdjustment" inputMode="decimal" required defaultValue="0" />
            </Field>
          )}
          <Field label="Transaction date">
            <input name="date" type="date" defaultValue={today} required />
          </Field>
        </div>
        <Field label="Reason / payment reference">
          <textarea name="note" required minLength={3} maxLength={300} />
        </Field>
        <div className="notice">
          {type === 'adjustment'
            ? 'Use signed amounts: negative decreases a charge or cost. Cash is unaffected. Entries cannot be edited or deleted.'
            : type === 'refund'
              ? 'A refund returns money already received. Adjust the customer charge separately if the booking price also changes.'
              : 'Payments cannot exceed the current outstanding balance.'}
        </div>
        {error && (
          <p className="error" role="alert">
            {error}
          </p>
        )}
        <div className="form-footer">
          <button type="button" onClick={onClose}>
            Cancel
          </button>
          <button className="primary" disabled={busy}>
            {busy ? 'Saving…' : 'Record entry'}
          </button>
        </div>
      </form>
    </Modal>
  );
}
