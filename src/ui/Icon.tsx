import {
  ArrowLeftRight, ArrowRight, Building2, Calculator, CalendarClock, CalendarDays, Check, ChevronLeft, ChevronRight,
  CircleAlert, CircleCheck, Clock, Code, Database, Grid2x2, House, Link2, MessageSquare, Moon, Package, RotateCcw,
  SlidersHorizontal, Star, Sun, Thermometer, User, Users, Wrench, X, Zap, type LucideIcon,
} from "lucide-react";

/** One icon family for the whole app: Lucide (ISC licence), same stroke everywhere. */
const ICONS = {
  left: ChevronLeft, right: ChevronRight, x: X, check: Check, checkCircle: CircleCheck, alertCircle: CircleAlert,
  sun: Sun, moon: Moon, reset: RotateCcw, settings: SlidersHorizontal, arrow: ArrowRight, clock: Clock, code: Code,
  bolt: Zap, sms: MessageSquare, user: User, users: Users, link: Link2, thermo: Thermometer, star: Star, db: Database,
  calc: Calculator, calendar: CalendarDays, calendarClock: CalendarClock, home: House, building: Building2,
  window: Grid2x2, box: Package, swap: ArrowLeftRight, wrench: Wrench,
} satisfies Record<string, LucideIcon>;

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const C = ICONS[name];
  return <C className="icon" size={size} strokeWidth={size <= 14 ? 2.1 : 1.85} aria-hidden="true" />;
}
