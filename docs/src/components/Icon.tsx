// Import individual icons so the standalone reader bundles only this set.
import IconActivity from "@tabler/icons-react/icons/IconActivity";
import IconAdjustmentsHorizontal from "@tabler/icons-react/icons/IconAdjustmentsHorizontal";
import IconArrowRight from "@tabler/icons-react/icons/IconArrowRight";
import IconArrowUpRight from "@tabler/icons-react/icons/IconArrowUpRight";
import IconBook from "@tabler/icons-react/icons/IconBook";
import IconBox from "@tabler/icons-react/icons/IconBox";
import IconBraces from "@tabler/icons-react/icons/IconBraces";
import IconBrandGithub from "@tabler/icons-react/icons/IconBrandGithub";
import IconBrowser from "@tabler/icons-react/icons/IconBrowser";
import IconCheck from "@tabler/icons-react/icons/IconCheck";
import IconCode from "@tabler/icons-react/icons/IconCode";
import IconCopy from "@tabler/icons-react/icons/IconCopy";
import IconDeviceDesktop from "@tabler/icons-react/icons/IconDeviceDesktop";
import IconDots from "@tabler/icons-react/icons/IconDots";
import IconFileText from "@tabler/icons-react/icons/IconFileText";
import IconHierarchy2 from "@tabler/icons-react/icons/IconHierarchy2";
import IconLayoutGrid from "@tabler/icons-react/icons/IconLayoutGrid";
import IconList from "@tabler/icons-react/icons/IconList";
import IconMenu2 from "@tabler/icons-react/icons/IconMenu2";
import IconMoon from "@tabler/icons-react/icons/IconMoon";
import IconPencil from "@tabler/icons-react/icons/IconPencil";
import IconRefresh from "@tabler/icons-react/icons/IconRefresh";
import IconSearch from "@tabler/icons-react/icons/IconSearch";
import IconStack2 from "@tabler/icons-react/icons/IconStack2";
import IconSun from "@tabler/icons-react/icons/IconSun";
import IconTerminal from "@tabler/icons-react/icons/IconTerminal";
import IconWorld from "@tabler/icons-react/icons/IconWorld";
import IconX from "@tabler/icons-react/icons/IconX";
import IconZoomScan from "@tabler/icons-react/icons/IconZoomScan";

const icons = {
  apps: IconLayoutGrid,
  arrowRight: IconArrowRight,
  book: IconBook,
  bridge: IconHierarchy2,
  check: IconCheck,
  close: IconX,
  code: IconCode,
  controls: IconAdjustmentsHorizontal,
  copy: IconCopy,
  document: IconFileText,
  edit: IconPencil,
  external: IconArrowUpRight,
  frameworks: IconBraces,
  github: IconBrandGithub,
  inspect: IconZoomScan,
  list: IconList,
  menu: IconMenu2,
  metal: IconBox,
  monitor: IconDeviceDesktop,
  moon: IconMoon,
  more: IconDots,
  performance: IconActivity,
  refresh: IconRefresh,
  search: IconSearch,
  stack: IconStack2,
  sun: IconSun,
  terminal: IconTerminal,
  web: IconWorld,
  window: IconBrowser,
} as const;

export type IconName = keyof typeof icons;

export function Icon({ name }: { name: IconName }) {
  const Glyph = icons[name];
  return <Glyph size={18} stroke={1.75} data-icon={name} aria-hidden="true" focusable="false" />;
}
