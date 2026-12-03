import {
  ArrowCounterClockwise, ArrowRight, ArrowsLeftRight, Buildings, CalendarBlank, CalendarCheck, Calculator, CaretLeft,
  CaretRight, ChatCircleText, Check, CheckCircle, Clock, Code, Database, House, LinkSimple, Moon, Package,
  SlidersHorizontal, SquaresFour, Star, Sun, Thermometer, User, UsersThree, WarningCircle, Wrench, X, type Icon as PhIcon,
} from "@phosphor-icons/react";

/**
 * One icon family for the whole app: Phosphor (MIT). Duotone gives each symbol a soft tinted body,
 * so icons read as objects; small controls (chevrons, check, close) stay bold line icons.
 */
const ICONS = {
  left: CaretLeft, right: CaretRight, x: X, check: Check, checkCircle: CheckCircle, alertCircle: WarningCircle,
  sun: Sun, moon: Moon, reset: ArrowCounterClockwise, settings: SlidersHorizontal, arrow: ArrowRight, clock: Clock, code: Code,
  sms: ChatCircleText, user: User, users: UsersThree, link: LinkSimple, thermo: Thermometer, star: Star, db: Database,
  calc: Calculator, calendar: CalendarBlank, calendarClock: CalendarCheck, home: House, building: Buildings,
  window: SquaresFour, box: Package, swap: ArrowsLeftRight, wrench: Wrench,
} satisfies Record<string, PhIcon>;

const LINE = new Set<string>(["left", "right", "x", "check", "arrow", "swap"]);

export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 16 }: { name: IconName; size?: number }) {
  const C = ICONS[name];
  return <C className="icon" size={size} weight={LINE.has(name) ? "bold" : "duotone"} aria-hidden="true" />;
}
